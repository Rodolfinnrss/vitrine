/* Cliente RFB (VNC) mínimo. Veja rfb.h. */
#include "rfb.h"
#include "des.h"

#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include <netinet/in.h>
#include <netinet/tcp.h>
#include <sys/socket.h>
#include <sys/time.h>
#include <sys/types.h>

#ifndef DROIDLINK_PS5
#include <netdb.h>
#endif

#ifndef MSG_NOSIGNAL
#define MSG_NOSIGNAL 0
#endif

#define ENC_RAW              0
#define ENC_COPYRECT         1
#define ENC_HEXTILE          5
#define ENC_ZRLE             16
#define ENC_DESKTOPSIZE      (-223)
#define ENC_LASTRECT         (-224)
#define ENC_EXT_DESKTOPSIZE  (-308)

#define MAX_FB_DIM           8192
#define MAX_ZRLE_CHUNK       (64u << 20)

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

static void set_error(rfb_client_t *c, const char *fmt, ...) {
  va_list ap;
  va_start(ap, fmt);
  vsnprintf(c->error, sizeof c->error, fmt, ap);
  va_end(ap);
}

static uint16_t be16(const uint8_t *p) {
  return (uint16_t)((p[0] << 8) | p[1]);
}

static uint32_t be32(const uint8_t *p) {
  return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) |
         ((uint32_t)p[2] << 8) | p[3];
}

static void put16(uint8_t *p, unsigned v) {
  p[0] = (uint8_t)(v >> 8);
  p[1] = (uint8_t)v;
}

static void put32(uint8_t *p, uint32_t v) {
  p[0] = (uint8_t)(v >> 24);
  p[1] = (uint8_t)(v >> 16);
  p[2] = (uint8_t)(v >> 8);
  p[3] = (uint8_t)v;
}

/* Pixels chegam em 32 bpp little-endian (pedimos assim no SetPixelFormat). */
static uint32_t le32(const uint8_t *p) {
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) |
         ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static int grow(void **buf, size_t *cap, size_t need, size_t elem) {
  if (need <= *cap) {
    return 0;
  }
  size_t ncap = *cap ? *cap : 4096;
  while (ncap < need) {
    ncap *= 2;
  }
  void *p = realloc(*buf, ncap * elem);
  if (!p) {
    return -1;
  }
  *buf = p;
  *cap = ncap;
  return 0;
}

/* ------------------------------------------------------------------ */
/* E/S de rede                                                          */
/* ------------------------------------------------------------------ */

static int read_exact(rfb_client_t *c, void *dst, size_t n) {
  uint8_t *p = dst;

  while (n > 0) {
    if (c->rpos == c->rlen) {
      ssize_t r;
      /* Leituras grandes vão direto ao destino, sem passar pelo buffer. */
      int direct = n >= sizeof c->rbuf;
      do {
        r = recv(c->sock, direct ? (void *)p : (void *)c->rbuf,
                 direct ? n : sizeof c->rbuf, 0);
      } while (r < 0 && errno == EINTR);

      if (r <= 0) {
        if (!c->closing) {
          if (r == 0) {
            set_error(c, "O servidor encerrou a conexão.");
          } else if (errno == EAGAIN || errno == EWOULDBLOCK) {
            set_error(c, "A porta aceitou a conexão mas não respondeu como "
                         "VNC. Confira o IP e a porta.");
          } else {
            set_error(c, "Erro de rede: %s", strerror(errno));
          }
        }
        return -1;
      }
      if (direct) {
        p += r;
        n -= (size_t)r;
        continue;
      }
      c->rpos = 0;
      c->rlen = (size_t)r;
    }

    size_t k = c->rlen - c->rpos;
    if (k > n) {
      k = n;
    }
    memcpy(p, c->rbuf + c->rpos, k);
    c->rpos += k;
    p += k;
    n -= k;
  }
  return 0;
}

static int skip_bytes(rfb_client_t *c, size_t n) {
  uint8_t junk[4096];
  while (n > 0) {
    size_t k = n < sizeof junk ? n : sizeof junk;
    if (read_exact(c, junk, k)) {
      return -1;
    }
    n -= k;
  }
  return 0;
}

static int read_u8(rfb_client_t *c, uint8_t *v) {
  return read_exact(c, v, 1);
}

static int read_u32(rfb_client_t *c, uint32_t *v) {
  uint8_t b[4];
  if (read_exact(c, b, 4)) {
    return -1;
  }
  *v = be32(b);
  return 0;
}

/* Lê uma string "U32 tamanho + texto" (motivos de erro do servidor). */
static int read_reason(rfb_client_t *c, char *out, size_t outlen) {
  uint32_t len;
  if (read_u32(c, &len)) {
    return -1;
  }
  size_t keep = len < outlen - 1 ? len : outlen - 1;
  if (read_exact(c, out, keep)) {
    return -1;
  }
  out[keep] = 0;
  return skip_bytes(c, len - keep);
}

static int send_all(rfb_client_t *c, const void *buf, size_t n) {
  const uint8_t *p = buf;
  int ret = 0;

  SDL_LockMutex(c->send_lock);
  if (c->sock < 0) {
    ret = -1;
  }
  while (ret == 0 && n > 0) {
    ssize_t r = send(c->sock, p, n, MSG_NOSIGNAL);
    if (r < 0 && errno == EINTR) {
      continue;
    }
    if (r <= 0) {
      ret = -1;
      break;
    }
    p += r;
    n -= (size_t)r;
  }
  SDL_UnlockMutex(c->send_lock);
  return ret;
}

/* "192.168.0.20" -> in_addr, sem depender de inet_pton. */
static int parse_ipv4(const char *s, struct in_addr *out) {
  uint32_t ip = 0;
  for (int part = 0; part < 4; part++) {
    if (*s < '0' || *s > '9') {
      return -1;
    }
    unsigned v = 0;
    int digits = 0;
    while (*s >= '0' && *s <= '9') {
      v = v * 10 + (unsigned)(*s++ - '0');
      if (++digits > 3 || v > 255) {
        return -1;
      }
    }
    ip = (ip << 8) | v;
    if (part < 3 && *s++ != '.') {
      return -1;
    }
  }
  if (*s) {
    return -1;
  }
  out->s_addr = htonl(ip);
  return 0;
}

static void set_recv_timeout(int s, int seconds) {
  struct timeval tv;
  tv.tv_sec = seconds;
  tv.tv_usec = 0;
  setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv);
}

static int tcp_connect(rfb_client_t *c, const char *host, int port,
                       int timeout_ms) {
  struct sockaddr_in sa;
  memset(&sa, 0, sizeof sa);
  sa.sin_family = AF_INET;
  sa.sin_port = htons((uint16_t)port);

  if (parse_ipv4(host, &sa.sin_addr)) {
#ifdef DROIDLINK_PS5
    set_error(c, "Use o IP numérico do Android (ex.: 192.168.0.20), "
                 "não \"%s\".", host);
    return -1;
#else
    struct addrinfo hints, *res = NULL;
    memset(&hints, 0, sizeof hints);
    hints.ai_family = AF_INET;
    hints.ai_socktype = SOCK_STREAM;
    if (getaddrinfo(host, NULL, &hints, &res) || !res) {
      set_error(c, "Endereço não encontrado: %s", host);
      return -1;
    }
    sa.sin_addr = ((struct sockaddr_in *)res->ai_addr)->sin_addr;
    freeaddrinfo(res);
#endif
  }

  int s = socket(AF_INET, SOCK_STREAM, 0);
  if (s < 0) {
    set_error(c, "socket: %s", strerror(errno));
    return -1;
  }

  int flags = fcntl(s, F_GETFL, 0);
  fcntl(s, F_SETFL, flags | O_NONBLOCK);

  int r = connect(s, (struct sockaddr *)&sa, sizeof sa);
  if (r < 0 && errno != EINPROGRESS) {
    set_error(c, "Não foi possível conectar em %s:%d (%s).", host, port,
              strerror(errno));
    close(s);
    return -1;
  }
  if (r < 0) {
    struct pollfd pfd;
    pfd.fd = s;
    pfd.events = POLLOUT;
    pfd.revents = 0;
    do {
      r = poll(&pfd, 1, timeout_ms);
    } while (r < 0 && errno == EINTR);
    if (r <= 0) {
      set_error(c, "Sem resposta de %s:%d. O servidor VNC está ligado "
                   "e na mesma rede?", host, port);
      close(s);
      return -1;
    }
    int err = 0;
    socklen_t len = sizeof err;
    getsockopt(s, SOL_SOCKET, SO_ERROR, &err, &len);
    if (err) {
      set_error(c, "Não foi possível conectar em %s:%d (%s).", host, port,
                strerror(err));
      close(s);
      return -1;
    }
  }
  fcntl(s, F_SETFL, flags);

  int one = 1;
  setsockopt(s, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
  set_recv_timeout(s, 10);  /* só durante o handshake */
  int rcvbuf = 1 << 20;
  setsockopt(s, SOL_SOCKET, SO_RCVBUF, &rcvbuf, sizeof rcvbuf);
#ifdef SO_NOSIGPIPE
  setsockopt(s, SOL_SOCKET, SO_NOSIGPIPE, &one, sizeof one);
#endif
  return s;
}

/* ------------------------------------------------------------------ */
/* Framebuffer                                                          */
/* ------------------------------------------------------------------ */

static void mark_dirty(rfb_client_t *c, int x, int y, int w, int h) {
  if (!c->dirty) {
    c->dx0 = x;
    c->dy0 = y;
    c->dx1 = x + w;
    c->dy1 = y + h;
    c->dirty = 1;
    return;
  }
  if (x < c->dx0) c->dx0 = x;
  if (y < c->dy0) c->dy0 = y;
  if (x + w > c->dx1) c->dx1 = x + w;
  if (y + h > c->dy1) c->dy1 = y + h;
}

static int resize_fb(rfb_client_t *c, int w, int h) {
  if (w <= 0 || h <= 0 || w > MAX_FB_DIM || h > MAX_FB_DIM) {
    set_error(c, "Resolução inválida enviada pelo servidor (%dx%d).", w, h);
    return -1;
  }
  uint32_t *fb = calloc((size_t)w * h, sizeof *fb);
  if (!fb) {
    set_error(c, "Sem memória para %dx%d.", w, h);
    return -1;
  }
  SDL_LockMutex(c->fb_lock);
  free(c->fb);
  c->fb = fb;
  c->fb_w = w;
  c->fb_h = h;
  c->resized = 1;
  c->dirty = 0;
  mark_dirty(c, 0, 0, w, h);
  SDL_UnlockMutex(c->fb_lock);
  return 0;
}

/* Copia um retângulo decodificado (stride w) para o framebuffer. */
static void commit_rect(rfb_client_t *c, int x, int y, int w, int h,
                        const uint32_t *src) {
  SDL_LockMutex(c->fb_lock);
  for (int row = 0; row < h; row++) {
    memcpy(c->fb + (size_t)(y + row) * c->fb_w + x, src + (size_t)row * w,
           (size_t)w * 4);
  }
  mark_dirty(c, x, y, w, h);
  SDL_UnlockMutex(c->fb_lock);
}

static int ensure_tmp(rfb_client_t *c, size_t pixels) {
  if (grow((void **)&c->tmp, &c->tmp_cap, pixels ? pixels : 1, 4)) {
    set_error(c, "Sem memória.");
    return -1;
  }
  return 0;
}

/* ------------------------------------------------------------------ */
/* Decodificadores                                                      */
/* ------------------------------------------------------------------ */

static int decode_raw(rfb_client_t *c, int x, int y, int w, int h) {
  size_t n = (size_t)w * h;
  if (ensure_tmp(c, n) || read_exact(c, c->tmp, n * 4)) {
    return -1;
  }
  /* Em máquinas little-endian (x86 do PS5 e PCs) os bytes já são uint32. */
  commit_rect(c, x, y, w, h, c->tmp);
  return 0;
}

static int decode_copyrect(rfb_client_t *c, int x, int y, int w, int h) {
  uint8_t b[4];
  if (read_exact(c, b, 4)) {
    return -1;
  }
  int sx = be16(b), sy = be16(b + 2);
  if (sx + w > c->fb_w || sy + h > c->fb_h) {
    set_error(c, "CopyRect fora da tela.");
    return -1;
  }

  SDL_LockMutex(c->fb_lock);
  if (sy < y) {
    for (int row = h - 1; row >= 0; row--) {
      memmove(c->fb + (size_t)(y + row) * c->fb_w + x,
              c->fb + (size_t)(sy + row) * c->fb_w + sx, (size_t)w * 4);
    }
  } else {
    for (int row = 0; row < h; row++) {
      memmove(c->fb + (size_t)(y + row) * c->fb_w + x,
              c->fb + (size_t)(sy + row) * c->fb_w + sx, (size_t)w * 4);
    }
  }
  mark_dirty(c, x, y, w, h);
  SDL_UnlockMutex(c->fb_lock);
  return 0;
}

static void fill(uint32_t *dst, int stride, int w, int h, uint32_t color) {
  for (int row = 0; row < h; row++) {
    uint32_t *p = dst + (size_t)row * stride;
    for (int col = 0; col < w; col++) {
      p[col] = color;
    }
  }
}

static int decode_hextile(rfb_client_t *c, int x, int y, int w, int h) {
  uint32_t bg = 0, fg = 0;
  uint8_t buf[256 * 6];

  if (ensure_tmp(c, (size_t)w * h)) {
    return -1;
  }

  for (int ty = 0; ty < h; ty += 16) {
    int th = h - ty < 16 ? h - ty : 16;
    for (int tx = 0; tx < w; tx += 16) {
      int tw = w - tx < 16 ? w - tx : 16;
      uint32_t *base = c->tmp + (size_t)ty * w + tx;
      uint8_t sub;

      if (read_u8(c, &sub)) {
        return -1;
      }

      if (sub & 1) { /* Raw */
        if (read_exact(c, buf, (size_t)tw * th * 4)) {
          return -1;
        }
        for (int row = 0; row < th; row++) {
          for (int col = 0; col < tw; col++) {
            base[(size_t)row * w + col] = le32(buf + (row * tw + col) * 4);
          }
        }
        continue;
      }

      if (sub & 2) {
        if (read_exact(c, buf, 4)) {
          return -1;
        }
        bg = le32(buf);
      }
      if (sub & 4) {
        if (read_exact(c, buf, 4)) {
          return -1;
        }
        fg = le32(buf);
      }
      fill(base, w, tw, th, bg);

      if (sub & 8) {
        uint8_t count;
        if (read_u8(c, &count)) {
          return -1;
        }
        int coloured = (sub & 16) != 0;
        size_t per = coloured ? 6 : 2;
        if (read_exact(c, buf, per * count)) {
          return -1;
        }
        const uint8_t *p = buf;
        for (int i = 0; i < count; i++) {
          uint32_t color = fg;
          if (coloured) {
            color = le32(p);
            p += 4;
          }
          int sx = p[0] >> 4, sy = p[0] & 15;
          int sw = (p[1] >> 4) + 1, sh = (p[1] & 15) + 1;
          p += 2;
          if (sx + sw > tw) sw = tw - sx;
          if (sy + sh > th) sh = th - sy;
          if (sw > 0 && sh > 0) {
            fill(base + (size_t)sy * w + sx, w, sw, sh, color);
          }
        }
      }
    }
  }

  commit_rect(c, x, y, w, h, c->tmp);
  return 0;
}

/* Escreve 'run' pixels seguidos a partir do índice *i de um tile tw x th. */
static void put_run(uint32_t *base, int stride, int tw, int *i, int run,
                    uint32_t color) {
  int idx = *i;
  int row = idx / tw, col = idx % tw;
  while (run > 0) {
    int span = tw - col;
    if (span > run) {
      span = run;
    }
    uint32_t *dst = base + (size_t)row * stride + col;
    for (int k = 0; k < span; k++) {
      dst[k] = color;
    }
    run -= span;
    idx += span;
    col += span;
    if (col == tw) {
      col = 0;
      row++;
    }
  }
  *i = idx;
}

static int zrle_inflate(rfb_client_t *c, size_t len, size_t *produced) {
  if (!c->zs_ready) {
    memset(&c->zs, 0, sizeof c->zs);
    if (inflateInit(&c->zs) != Z_OK) {
      set_error(c, "zlib: falha ao iniciar.");
      return -1;
    }
    c->zs_ready = 1;
  }

  c->zs.next_in = c->zin;
  c->zs.avail_in = (uInt)len;
  size_t out = 0;

  for (;;) {
    if (out == c->zout_cap &&
        grow((void **)&c->zout, &c->zout_cap, out + 65536, 1)) {
      set_error(c, "Sem memória.");
      return -1;
    }
    c->zs.next_out = c->zout + out;
    c->zs.avail_out = (uInt)(c->zout_cap - out);
    int r = inflate(&c->zs, Z_SYNC_FLUSH);
    out = (size_t)(c->zs.next_out - c->zout);

    if (r == Z_STREAM_END) {
      break;
    }
    if (r != Z_OK && r != Z_BUF_ERROR) {
      set_error(c, "ZRLE: dados compactados inválidos (%d).", r);
      return -1;
    }
    if (c->zs.avail_out > 0 && (c->zs.avail_in == 0 || r == Z_BUF_ERROR)) {
      break;
    }
  }
  *produced = out;
  return 0;
}

static int decode_zrle(rfb_client_t *c, int x, int y, int w, int h) {
  uint32_t len;
  size_t n;

  if (read_u32(c, &len)) {
    return -1;
  }
  if (len > MAX_ZRLE_CHUNK) {
    set_error(c, "ZRLE: bloco grande demais.");
    return -1;
  }
  if (grow((void **)&c->zin, &c->zin_cap, len ? len : 1, 1)) {
    set_error(c, "Sem memória.");
    return -1;
  }
  if (read_exact(c, c->zin, len) || zrle_inflate(c, len, &n) ||
      ensure_tmp(c, (size_t)w * h)) {
    return -1;
  }

  const uint8_t *p = c->zout, *end = c->zout + n;
  const int hi = c->cpixel_hi;

#define NEED(k) do { if ((size_t)(end - p) < (size_t)(k)) goto truncated; } while (0)
#define CPIXEL(v) do { NEED(3); (v) = (uint32_t)p[0] | ((uint32_t)p[1] << 8) | \
                       ((uint32_t)p[2] << 16); if (hi) (v) <<= 8; p += 3; } while (0)
#define RUNLEN(v) do { uint8_t b_; (v) = 1; do { NEED(1); b_ = *p++; (v) += b_; } \
                       while (b_ == 255); } while (0)

  for (int ty = 0; ty < h; ty += 64) {
    int th = h - ty < 64 ? h - ty : 64;
    for (int tx = 0; tx < w; tx += 64) {
      int tw = w - tx < 64 ? w - tx : 64;
      int total = tw * th;
      uint32_t *base = c->tmp + (size_t)ty * w + tx;
      uint32_t pal[128];
      uint8_t sub;

      NEED(1);
      sub = *p++;

      if (sub == 0) { /* raw */
        NEED((size_t)total * 3);
        for (int row = 0; row < th; row++) {
          for (int col = 0; col < tw; col++) {
            uint32_t v;
            CPIXEL(v);
            base[(size_t)row * w + col] = v;
          }
        }
      } else if (sub == 1) { /* cor sólida */
        uint32_t v;
        CPIXEL(v);
        fill(base, w, tw, th, v);
      } else if (sub <= 16) { /* paleta empacotada */
        for (int i = 0; i < sub; i++) {
          CPIXEL(pal[i]);
        }
        int bits = sub == 2 ? 1 : sub <= 4 ? 2 : 4;
        int mask = (1 << bits) - 1;
        size_t rowbytes = ((size_t)tw * bits + 7) / 8;
        NEED(rowbytes * th);
        for (int row = 0; row < th; row++) {
          const uint8_t *r = p + rowbytes * row;
          for (int col = 0; col < tw; col++) {
            int bit = col * bits;
            int idx = (r[bit >> 3] >> (8 - bits - (bit & 7))) & mask;
            base[(size_t)row * w + col] = idx < sub ? pal[idx] : pal[0];
          }
        }
        p += rowbytes * th;
      } else if (sub == 128) { /* RLE simples */
        int i = 0;
        while (i < total) {
          uint32_t v;
          int run;
          CPIXEL(v);
          RUNLEN(run);
          if (run > total - i) {
            goto corrupt;
          }
          put_run(base, w, tw, &i, run, v);
        }
      } else if (sub >= 130) { /* RLE com paleta */
        int palsize = sub - 128;
        for (int k = 0; k < palsize; k++) {
          CPIXEL(pal[k]);
        }
        int i = 0;
        while (i < total) {
          int run = 1, idx;
          NEED(1);
          idx = *p++;
          if (idx & 128) {
            idx &= 127;
            RUNLEN(run);
          }
          if (idx >= palsize || run > total - i) {
            goto corrupt;
          }
          put_run(base, w, tw, &i, run, pal[idx]);
        }
      } else {
        goto corrupt;
      }
    }
  }

#undef NEED
#undef CPIXEL
#undef RUNLEN

  commit_rect(c, x, y, w, h, c->tmp);
  return 0;

truncated:
  set_error(c, "ZRLE: dados incompletos.");
  return -1;
corrupt:
  set_error(c, "ZRLE: tile inválido.");
  return -1;
}

/* ------------------------------------------------------------------ */
/* Mensagens                                                            */
/* ------------------------------------------------------------------ */

static int request_update(rfb_client_t *c, int incremental) {
  uint8_t m[10];
  m[0] = 3;
  m[1] = incremental ? 1 : 0;
  put16(m + 2, 0);
  put16(m + 4, 0);
  put16(m + 6, (unsigned)c->fb_w);
  put16(m + 8, (unsigned)c->fb_h);
  return send_all(c, m, sizeof m);
}

static int handle_update(rfb_client_t *c) {
  uint8_t hdr[3];
  if (read_exact(c, hdr, 3)) {
    return -1;
  }
  int nrects = be16(hdr + 1);

  for (int i = 0; i < nrects; i++) {
    uint8_t rh[12];
    if (read_exact(c, rh, 12)) {
      return -1;
    }
    int x = be16(rh), y = be16(rh + 2), w = be16(rh + 4), h = be16(rh + 6);
    int32_t enc = (int32_t)be32(rh + 8);
    if (c->debug) {
      printf("[rfb] rect %d/%d enc=%d %d,%d %dx%d\n", i + 1, nrects, (int)enc,
             x, y, w, h);
    }

    if (enc == ENC_RAW || enc == ENC_COPYRECT || enc == ENC_HEXTILE ||
        enc == ENC_ZRLE) {
      if (x + w > c->fb_w || y + h > c->fb_h) {
        set_error(c, "Retângulo fora da tela (%d,%d %dx%d).", x, y, w, h);
        return -1;
      }
    }

    int r;
    switch (enc) {
    case ENC_RAW:      r = decode_raw(c, x, y, w, h); break;
    case ENC_COPYRECT: r = decode_copyrect(c, x, y, w, h); break;
    case ENC_HEXTILE:  r = decode_hextile(c, x, y, w, h); break;
    case ENC_ZRLE:     r = decode_zrle(c, x, y, w, h); break;

    case ENC_DESKTOPSIZE:
      r = 0;
      if (w != c->fb_w || h != c->fb_h) {
        r = resize_fb(c, w, h);
        c->need_full = 1;
      }
      break;

    case ENC_EXT_DESKTOPSIZE: {
      uint8_t sh[4];
      if (read_exact(c, sh, 4) || skip_bytes(c, (size_t)sh[0] * 16)) {
        return -1;
      }
      r = 0;
      /* y = status (0 = ok). Alguns servidores (x11vnc) mandam este
         retângulo em toda resposta não incremental: só age se o tamanho
         mudou, senão pedir tela cheia de novo vira um laço sem fim. */
      if (y == 0 && (w != c->fb_w || h != c->fb_h)) {
        r = resize_fb(c, w, h);
        c->need_full = 1;
      }
      break;
    }

    case ENC_LASTRECT:
      return 0;

    default:
      set_error(c, "Codificação não suportada enviada pelo servidor (%d).",
                (int)enc);
      return -1;
    }
    if (r) {
      return -1;
    }
  }
  return 0;
}

/* ------------------------------------------------------------------ */
/* API                                                                  */
/* ------------------------------------------------------------------ */

int rfb_init(rfb_client_t *c) {
  memset(c, 0, sizeof *c);
  c->sock = -1;
  c->allow = RFB_ALLOW_ALL;
  c->rshift = 16;
  c->gshift = 8;
  c->bshift = 0;
  c->fb_lock = SDL_CreateMutex();
  c->send_lock = SDL_CreateMutex();
  return c->fb_lock && c->send_lock ? 0 : -1;
}

void rfb_destroy(rfb_client_t *c) {
  rfb_disconnect(c);
  free(c->fb);
  free(c->tmp);
  free(c->zin);
  free(c->zout);
  if (c->fb_lock) SDL_DestroyMutex(c->fb_lock);
  if (c->send_lock) SDL_DestroyMutex(c->send_lock);
  c->fb = NULL;
  c->tmp = NULL;
  c->zin = c->zout = NULL;
}

static int handshake(rfb_client_t *c, const char *password) {
  char ver[13] = {0};
  int major = 0, minor = 0;

  if (read_exact(c, ver, 12)) {
    return -1;
  }
  if (sscanf(ver, "RFB %3d.%3d", &major, &minor) != 2 || major != 3) {
    for (int i = 0; i < 12; i++) {
      if ((unsigned char)ver[i] < 32 || (unsigned char)ver[i] > 126) ver[i] = '?';
    }
    set_error(c, "A porta não respondeu como servidor VNC (\"%.11s\").", ver);
    return -1;
  }
  minor = minor >= 8 ? 8 : minor >= 7 ? 7 : 3;
  c->ver_minor = minor;

  char reply[13];
  snprintf(reply, sizeof reply, "RFB 003.%03d\n", minor);
  if (send_all(c, reply, 12)) {
    set_error(c, "Erro de rede no handshake.");
    return -1;
  }

  uint32_t sectype = 0;
  char reason[192] = "";

  if (minor == 3) {
    if (read_u32(c, &sectype)) {
      return -1;
    }
    if (sectype == 0) {
      read_reason(c, reason, sizeof reason);
      set_error(c, "O servidor recusou a conexão: %s", reason);
      return -1;
    }
  } else {
    uint8_t n, types[255];
    if (read_u8(c, &n)) {
      return -1;
    }
    if (n == 0) {
      read_reason(c, reason, sizeof reason);
      set_error(c, "O servidor recusou a conexão: %s", reason);
      return -1;
    }
    if (read_exact(c, types, n)) {
      return -1;
    }
    int has_none = 0, has_vnc = 0;
    for (int i = 0; i < n; i++) {
      has_none |= types[i] == 1;
      has_vnc |= types[i] == 2;
    }
    if (has_vnc && password && *password) {
      sectype = 2;
    } else if (has_none) {
      sectype = 1;
    } else if (has_vnc) {
      sectype = 2;
    } else {
      c->auth_failed = 1;
      set_error(c, "O servidor só aceita conexões criptografadas (TLS/RSA). "
                   "Desative a criptografia e use senha VNC comum.");
      return -1;
    }
    uint8_t choice = (uint8_t)sectype;
    if (send_all(c, &choice, 1)) {
      set_error(c, "Erro de rede no handshake.");
      return -1;
    }
  }

  if (sectype == 2) {
    uint8_t challenge[16];
    if (!password || !*password) {
      c->auth_failed = 1;
      set_error(c, "O servidor pede senha. Informe a senha VNC.");
      return -1;
    }
    if (read_exact(c, challenge, 16)) {
      return -1;
    }
    vnc_encrypt_challenge(challenge, password);
    if (send_all(c, challenge, 16)) {
      set_error(c, "Erro de rede na autenticação.");
      return -1;
    }
  } else if (sectype != 1) {
    c->auth_failed = 1;
    set_error(c, "Tipo de segurança não suportado (%u).", (unsigned)sectype);
    return -1;
  }

  /* SecurityResult: sempre no 3.8; no 3.3/3.7 só quando há senha. */
  if (sectype == 2 || minor >= 8) {
    uint32_t result;
    if (read_u32(c, &result)) {
      return -1;
    }
    if (result != 0) {
      if (minor >= 8) {
        read_reason(c, reason, sizeof reason);
      }
      c->auth_failed = 1;
      set_error(c, "Senha recusada pelo servidor%s%s", *reason ? ": " : ".",
                reason);
      return -1;
    }
  }

  /* ClientInit: compartilhado = 1 (não derruba outros visualizadores). */
  uint8_t shared = 1;
  if (send_all(c, &shared, 1)) {
    set_error(c, "Erro de rede no handshake.");
    return -1;
  }

  /* ServerInit */
  uint8_t si[24];
  if (read_exact(c, si, 24)) {
    return -1;
  }
  int w = be16(si), h = be16(si + 2);
  uint32_t namelen = be32(si + 20);
  size_t keep = namelen < sizeof c->name - 1 ? namelen : sizeof c->name - 1;
  if (read_exact(c, c->name, keep) || skip_bytes(c, namelen - keep)) {
    return -1;
  }
  c->name[keep] = 0;

  if (resize_fb(c, w, h)) {
    return -1;
  }

  /* SetPixelFormat: 32 bpp, profundidade 24, little-endian, true-colour. */
  uint8_t pf[20] = {0};
  pf[0] = 0;
  pf[4] = 32;
  pf[5] = 24;
  pf[6] = 0;
  pf[7] = 1;
  put16(pf + 8, 255);
  put16(pf + 10, 255);
  put16(pf + 12, 255);
  pf[14] = (uint8_t)c->rshift;
  pf[15] = (uint8_t)c->gshift;
  pf[16] = (uint8_t)c->bshift;
  int maxshift = c->rshift;
  if (c->gshift > maxshift) maxshift = c->gshift;
  if (c->bshift > maxshift) maxshift = c->bshift;
  c->cpixel_hi = maxshift > 16;

  /* SetEncodings, na ordem de preferência. */
  int32_t encs[8];
  int n = 0;
  if (c->allow & RFB_ALLOW_ZRLE) encs[n++] = ENC_ZRLE;
  if (c->allow & RFB_ALLOW_HEXTILE) encs[n++] = ENC_HEXTILE;
  if (c->allow & RFB_ALLOW_COPYRECT) encs[n++] = ENC_COPYRECT;
  encs[n++] = ENC_RAW;
  encs[n++] = ENC_DESKTOPSIZE;
  encs[n++] = ENC_EXT_DESKTOPSIZE;

  uint8_t se[4 + 8 * 4];
  se[0] = 2;
  se[1] = 0;
  put16(se + 2, (unsigned)n);
  for (int i = 0; i < n; i++) {
    put32(se + 4 + 4 * i, (uint32_t)encs[i]);
  }

  if (send_all(c, pf, sizeof pf) || send_all(c, se, 4 + 4 * (size_t)n) ||
      request_update(c, 0)) {
    set_error(c, "Erro de rede ao configurar a sessão.");
    return -1;
  }
  return 0;
}

int rfb_connect(rfb_client_t *c, const char *host, int port,
                const char *password, int timeout_ms) {
  c->error[0] = 0;
  c->auth_failed = 0;
  c->rpos = c->rlen = 0;
  c->need_full = 0;

  int s = tcp_connect(c, host, port, timeout_ms);
  if (s < 0) {
    return -1;
  }
  SDL_LockMutex(c->send_lock);
  c->sock = s;
  SDL_UnlockMutex(c->send_lock);

  if (c->closing) {
    set_error(c, "Cancelado.");
    return -1;
  }
  if (handshake(c, password)) {
    return -1;
  }
  /* Conectado: o Android pode ficar parado sem mandar nada, sem prazo. */
  set_recv_timeout(c->sock, 0);
  return 0;
}

int rfb_run(rfb_client_t *c) {
  for (;;) {
    uint8_t type;
    if (read_u8(c, &type)) {
      return -1;
    }

    switch (type) {
    case 0: /* FramebufferUpdate */
      if (handle_update(c)) {
        return -1;
      }
      if (request_update(c, !c->need_full)) {
        if (!c->closing) set_error(c, "Erro de rede.");
        return -1;
      }
      c->need_full = 0;
      break;

    case 1: { /* SetColourMapEntries: não usamos paleta, só descarta */
      uint8_t b[5];
      if (read_exact(c, b, 5) || skip_bytes(c, (size_t)be16(b + 3) * 6)) {
        return -1;
      }
      break;
    }

    case 2: /* Bell */
      break;

    case 3: { /* ServerCutText */
      uint8_t b[7];
      if (read_exact(c, b, 7) || skip_bytes(c, be32(b + 3))) {
        return -1;
      }
      break;
    }

    default:
      set_error(c, "Mensagem desconhecida do servidor (%d).", type);
      return -1;
    }
  }
}

void rfb_disconnect(rfb_client_t *c) {
  SDL_LockMutex(c->send_lock);
  if (c->sock >= 0) {
    close(c->sock);
    c->sock = -1;
  }
  SDL_UnlockMutex(c->send_lock);
  if (c->zs_ready) {
    inflateEnd(&c->zs);
    c->zs_ready = 0;
  }
  c->rpos = c->rlen = 0;
}

void rfb_shutdown(rfb_client_t *c) {
  c->closing = 1;
  SDL_LockMutex(c->send_lock);
  if (c->sock >= 0) {
    shutdown(c->sock, SHUT_RDWR);
  }
  SDL_UnlockMutex(c->send_lock);
}

int rfb_send_pointer(rfb_client_t *c, int buttons, int x, int y) {
  uint8_t m[6];
  if (x < 0) x = 0;
  if (y < 0) y = 0;
  m[0] = 5;
  m[1] = (uint8_t)buttons;
  put16(m + 2, (unsigned)x);
  put16(m + 4, (unsigned)y);
  return send_all(c, m, sizeof m);
}

int rfb_send_key(rfb_client_t *c, uint32_t keysym, int down) {
  uint8_t m[8];
  m[0] = 4;
  m[1] = down ? 1 : 0;
  m[2] = m[3] = 0;
  put32(m + 4, keysym);
  return send_all(c, m, sizeof m);
}

int rfb_parse_address(const char *addr, char *host, size_t hostlen,
                      int *port) {
  const char *colon = strchr(addr, ':');
  size_t n = colon ? (size_t)(colon - addr) : strlen(addr);

  while (n > 0 && (addr[n - 1] == ' ')) n--;
  while (*addr == ' ' && n > 0) { addr++; n--; }
  if (n == 0 || n >= hostlen) {
    return -1;
  }
  memcpy(host, addr, n);
  host[n] = 0;

  *port = 5900;
  if (colon) {
    int dbl = colon[1] == ':';
    const char *num = colon + 1 + dbl;
    char *end;
    long v = strtol(num, &end, 10);
    if (end == num || *end || v < 0 || v > 65535) {
      return -1;
    }
    /* Convenção do VNC: "host:1" é o display 1 (porta 5901). */
    *port = (!dbl && v < 100) ? 5900 + (int)v : (int)v;
  }
  return 0;
}

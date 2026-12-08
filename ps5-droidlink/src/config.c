/* Configuração (veja config.h). */
#include "config.h"
#include "rfb.h"

#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/types.h>

#ifdef DROIDLINK_PS5
#define CONFIG_DIR  "/data/droidlink"
#define CONFIG_FILE CONFIG_DIR "/droidlink.ini"
#endif

void config_defaults(config_t *c) {
  memset(c, 0, sizeof *c);
  c->port = 5900;
  c->layout = KB_LAYOUT_ABNT2;
  c->mouse_speed = 1.0;
  c->allow = RFB_ALLOW_ALL;
  c->win_w = 1280;
  c->win_h = 720;
#ifdef DROIDLINK_PS5
  snprintf(c->path, sizeof c->path, "%s", CONFIG_FILE);
#else
  const char *env = getenv("DROIDLINK_CONFIG");
  const char *home = getenv("HOME");
  if (env && *env) {
    snprintf(c->path, sizeof c->path, "%s", env);
  } else if (home && *home) {
    snprintf(c->path, sizeof c->path, "%s/.config/droidlink.ini", home);
  } else {
    snprintf(c->path, sizeof c->path, "droidlink.ini");
  }
#endif
}

static char *trim(char *s) {
  while (*s == ' ' || *s == '\t') s++;
  char *e = s + strlen(s);
  while (e > s && (e[-1] == ' ' || e[-1] == '\t' || e[-1] == '\r' ||
                   e[-1] == '\n')) {
    *--e = 0;
  }
  return s;
}

static unsigned parse_encodings(const char *list, int *ok) {
  unsigned allow = 0;
  char buf[128];
  snprintf(buf, sizeof buf, "%s", list);
  *ok = 1;
  for (char *tok = strtok(buf, ","); tok; tok = strtok(NULL, ",")) {
    tok = trim(tok);
    if (!strcmp(tok, "zrle")) allow |= RFB_ALLOW_ZRLE;
    else if (!strcmp(tok, "hextile")) allow |= RFB_ALLOW_HEXTILE;
    else if (!strcmp(tok, "copyrect")) allow |= RFB_ALLOW_COPYRECT;
    else if (!strcmp(tok, "raw")) ;
    else if (!strcmp(tok, "all")) allow |= RFB_ALLOW_ALL;
    else *ok = 0;
  }
  return allow;
}

static void set_key(config_t *c, const char *key, const char *val) {
  if (!strcmp(key, "host")) {
    snprintf(c->host, sizeof c->host, "%s", val);
  } else if (!strcmp(key, "port")) {
    int p = atoi(val);
    if (p > 0 && p < 65536) c->port = p;
  } else if (!strcmp(key, "password")) {
    snprintf(c->password, sizeof c->password, "%s", val);
  } else if (!strcmp(key, "layout")) {
    kb_layout_from_name(val, &c->layout);
  } else if (!strcmp(key, "mouse_speed")) {
    double s = atof(val);
    if (s > 0.05 && s < 20) c->mouse_speed = s;
  } else if (!strcmp(key, "encodings")) {
    int ok;
    unsigned a = parse_encodings(val, &ok);
    if (ok) c->allow = a;
  }
}

int config_load(config_t *c) {
  FILE *f = fopen(c->path, "r");
  if (!f) {
    return -1;
  }
  char line[512];
  while (fgets(line, sizeof line, f)) {
    char *s = trim(line);
    if (!*s || *s == '#' || *s == ';' || *s == '[') {
      continue;
    }
    char *eq = strchr(s, '=');
    if (!eq) {
      continue;
    }
    *eq = 0;
    set_key(c, trim(s), trim(eq + 1));
  }
  fclose(f);
  return 0;
}

int config_save(const config_t *c) {
#ifdef DROIDLINK_PS5
  mkdir(CONFIG_DIR, 0777);
#endif
  FILE *f = fopen(c->path, "w");
  if (!f) {
    return -1;
  }
  fprintf(f, "# DroidLink: último Android conectado\n");
  fprintf(f, "host=%s\n", c->host);
  fprintf(f, "port=%d\n", c->port);
  fprintf(f, "password=%s\n", c->password);
  fprintf(f, "layout=%s\n", kb_layout_name(c->layout));
  fprintf(f, "mouse_speed=%.2f\n", c->mouse_speed);
  fclose(f);
  return 0;
}

static int ends_with(const char *s, const char *suffix) {
  size_t n = strlen(s), m = strlen(suffix);
  return n >= m && !strcmp(s + n - m, suffix);
}

int config_parse_args(config_t *c, int argc, char **argv, char *err,
                      size_t errlen) {
  /* O lançador do PS5 pode ou não repetir o nome do .elf nos argumentos;
     tudo que termina em .elf é ignorado. */
  for (int i = 1; i < argc; i++) {
    const char *a = argv[i];
    const char *next = i + 1 < argc ? argv[i + 1] : NULL;

    if (!a || !*a || ends_with(a, ".elf")) {
      continue;
    }
    if (!strcmp(a, "-h") || !strcmp(a, "--help")) {
      return 1;
    }
    if (!strcmp(a, "-p") || !strcmp(a, "--password")) {
      if (!next) goto missing;
      snprintf(c->password, sizeof c->password, "%s", next);
      i++;
    } else if (!strcmp(a, "-l") || !strcmp(a, "--layout")) {
      if (!next) goto missing;
      if (kb_layout_from_name(next, &c->layout)) {
        snprintf(err, errlen, "Layout de teclado desconhecido: %s", next);
        return -1;
      }
      i++;
    } else if (!strcmp(a, "-s") || !strcmp(a, "--speed")) {
      if (!next) goto missing;
      set_key(c, "mouse_speed", next);
      i++;
    } else if (!strcmp(a, "-e") || !strcmp(a, "--encodings")) {
      int ok;
      if (!next) goto missing;
      c->allow = parse_encodings(next, &ok);
      if (!ok) {
        snprintf(err, errlen, "Codificação desconhecida em: %s", next);
        return -1;
      }
      i++;
    } else if (!strcmp(a, "-w") || !strcmp(a, "--window")) {
      int w, h;
      if (!next || sscanf(next, "%dx%d", &w, &h) != 2 || w < 160 ||
          h < 120) {
        snprintf(err, errlen, "Use --window LARGURAxALTURA");
        return -1;
      }
      c->win_w = w;
      c->win_h = h;
      i++;
    } else if (!strcmp(a, "-c") || !strcmp(a, "--config")) {
      i++; /* já tratado antes de carregar o arquivo */
    } else if (a[0] == '-') {
      snprintf(err, errlen, "Opção desconhecida: %s", a);
      return -1;
    } else {
      if (rfb_parse_address(a, c->host, sizeof c->host, &c->port)) {
        snprintf(err, errlen, "Endereço inválido: %s", a);
        return -1;
      }
    }
  }
  return 0;

missing:
  snprintf(err, errlen, "Falta o valor de uma opção.");
  return -1;
}

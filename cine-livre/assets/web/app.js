'use strict';

/* Cine Livre: catálogo de filmes do Internet Archive (coleção "feature_films").
 * Lista: API de scrape (paginada por cursor, sem o limite de 10 mil da busca comum).
 * Detalhes e arquivos de vídeo: API de metadados.
 */

const IA = 'https://archive.org';
// só itens com algum vídeo que o player abre (MP4, MKV ou WebM)
const BASE_Q = 'collection:feature_films AND mediatype:movies'
  + ' AND format:(MPEG4 OR "h.264" OR "h.264 IA" OR "h.264 MPEG4" OR "512Kb MPEG4" OR Matroska OR WebM)';
const PAGE = 1000;        // itens por requisição (a API exige no mínimo 100; abaixo de 500 o cursor falha)
const RENDER_STEP = 48;   // cartões desenhados por vez
const PREFETCH_AT = 300;  // busca a próxima página quando restarem menos que isso no buffer

const SORTS = {
  popular: 'downloads desc',
  added: 'addeddate desc',
  az: 'titleSorter asc',
  newest: 'year desc',
  oldest: 'year asc',
};

const CATEGORIES = [
  { id: 'all', label: 'Todos' },
  { id: 'fav', label: 'Minha lista', icon: '♥', local: true },
  { id: 'hist', label: 'Assistidos', icon: '↺', local: true },
  { id: 'horror', label: 'Terror', q: 'subject:(horror OR terror)' },
  { id: 'comedy', label: 'Comédia', q: 'subject:(comedy OR comédia)' },
  { id: 'noir', label: 'Noir', q: 'subject:(noir)' },
  { id: 'crime', label: 'Crime', q: 'subject:(crime OR gangster OR mystery)' },
  { id: 'western', label: 'Faroeste', q: 'subject:(western OR faroeste)' },
  { id: 'scifi', label: 'Ficção científica', q: 'subject:("science fiction" OR sci-fi OR scifi)' },
  { id: 'action', label: 'Ação e aventura', q: 'subject:(action OR adventure)' },
  { id: 'drama', label: 'Drama', q: 'subject:(drama)' },
  { id: 'romance', label: 'Romance', q: 'subject:(romance)' },
  { id: 'war', label: 'Guerra', q: 'subject:(war OR guerra)' },
  { id: 'silent', label: 'Cinema mudo', q: 'subject:(silent)' },
  { id: 'anim', label: 'Animação', q: 'subject:(animation OR cartoon OR anime)' },
  { id: 'doc', label: 'Documentário', q: 'subject:(documentary OR documentário)' },
  { id: 'martial', label: 'Artes marciais', q: 'subject:("martial arts" OR "kung fu" OR karate OR ninja)' },
  { id: 'br', label: 'Em português', q: 'language:(portuguese OR por OR português OR portugues)' },
];

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const native = window.Android || null;

/* ---------------- armazenamento local ---------------- */

const store = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; }
  },
  set(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* sem armazenamento */ }
  },
};
const favs = {
  all: () => store.get('favs'),
  has: (id) => favs.all().some((x) => x.id === id),
  toggle(item) {
    let list = favs.all();
    const on = !list.some((x) => x.id === item.id);
    list = list.filter((x) => x.id !== item.id);
    if (on) list.unshift({ id: item.id, title: item.title, year: item.year });
    store.set('favs', list);
    return on;
  },
};
const watched = {
  all: () => store.get('hist'),
  add(item) {
    const list = watched.all().filter((x) => x.id !== item.id);
    list.unshift({ id: item.id, title: item.title, year: item.year });
    store.set('hist', list.slice(0, 100));
  },
};

/* ---------------- utilidades ---------------- */

function first(v) { return Array.isArray(v) ? v[0] : v; }
function cleanTitle(t) {
  t = String(first(t) || '').replace(/\s+/g, ' ').trim();
  return t.replace(/^["'“”]+\s*/, '').replace(/\s*["'“”]+$/, '') || 'Sem título';
}
function yearOf(v) {
  const m = String(first(v) || '').match(/\d{4}/);
  return m ? m[0] : '';
}
function toSeconds(v) {
  if (v == null) return 0;
  const s = String(v).trim();
  if (s.includes(':')) return s.split(':').reduce((acc, p) => acc * 60 + (parseFloat(p) || 0), 0);
  return parseFloat(s) || 0;
}
function fmtDuration(sec) {
  sec = Math.round(sec);
  if (!sec) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h) return m ? `${h}h ${m}min` : `${h}h`;
  return m ? `${m}min` : `${sec}s`;
}
function fmtRuntime(raw) {
  const s = String(first(raw) || '').trim();
  if (!s) return '';
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(s)) return fmtDuration(toSeconds(s));
  const min = s.match(/^(\d+)\s*(min|minutes|minutos|mins)?\.?$/i);
  if (min) return fmtDuration(parseInt(min[1], 10) * 60);
  return s.length <= 24 ? s : '';
}
function nf(n) { return Number(n).toLocaleString('pt-BR'); }
function thumbUrl(id) { return `${IA}/services/img/${encodeURIComponent(id)}`; }
function fileUrl(id, name) {
  return `${IA}/download/${encodeURIComponent(id)}/${name.split('/').map(encodeURIComponent).join('/')}`;
}
function qs(params) {
  return Object.keys(params).map((k) => `${k}=${encodeURIComponent(params[k])}`).join('&');
}
/* Requisições: no Android vão pelo app (HttpURLConnection, sem CORS); se falhar,
 * tenta pelo fetch do WebView. No navegador, só fetch. */
let httpSeq = 0;
const httpWaiting = new Map();
window.__httpDone = function (id, ok, text) {
  const w = httpWaiting.get(id);
  if (!w) return;
  httpWaiting.delete(id);
  if (ok) w.resolve(text); else w.reject(new Error(text || 'falha de rede'));
};
function nativeGet(url) {
  return new Promise((resolve, reject) => {
    const id = 'h' + (++httpSeq);
    httpWaiting.set(id, { resolve, reject });
    try { native.httpGet(url, id); } catch (e) { httpWaiting.delete(id); reject(e); }
  });
}
async function browserGet(url, signal) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 45000);
  const onAbort = () => ctl.abort();
  if (signal) signal.addEventListener('abort', onAbort);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch (e) {
    if (e.name === 'AbortError' && !(signal && signal.aborted)) throw new Error('tempo esgotado');
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}
async function getJSON(url, signal) {
  let text;
  if (native && typeof native.httpGet === 'function') {
    try {
      text = await nativeGet(url);
    } catch (e) {
      if (signal && signal.aborted) throw e;
      try { text = await browserGet(url, signal); } catch (e2) { throw new Error(`${e.message} | ${e2.message}`); }
    }
  } else {
    text = await browserGet(url, signal);
  }
  if (signal && signal.aborted) throw new Error('cancelado');
  return JSON.parse(text);
}
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

/* Converte a busca do usuário numa consulta segura (sem operadores do Lucene). */
function searchClause(text) {
  const words = text.toLowerCase()
    .replace(/[+\-&|!(){}\[\]^"~*?:\\/<>=]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['and', 'or', 'not', 'to'].includes(w));
  if (!words.length) return '';
  const w = words.join(' ');
  return `(title:(${w}) OR creator:(${w}) OR subject:(${w}))`;
}

/* ---------------- lista paginada ---------------- */

class Feed {
  constructor(q, sort) {
    this.q = q;
    this.sort = sort;
    this.items = [];
    this.seen = new Set();
    this.cursor = null;
    this.done = false;
    this.total = null;
    this.pending = null;
    this.error = null;
  }
  more() {
    if (this.done) return Promise.resolve();
    if (!this.pending) {
      this.error = null;
      this.pending = this.fetchPage()
        .catch((e) => { this.error = e; })
        .finally(() => { this.pending = null; });
    }
    return this.pending;
  }
  async fetchPage() {
    const params = { fields: 'identifier,title,year', q: this.q, count: PAGE, sorts: this.sort };
    if (this.cursor) params.cursor = this.cursor;
    const data = await getJSON(`${IA}/services/search/v1/scrape?${qs(params)}`);
    if (data.error) throw new Error(data.error);
    if (this.total == null) this.total = data.total || 0;
    let added = 0;
    for (const it of data.items || []) {
      if (!it.identifier || this.seen.has(it.identifier)) continue;
      this.seen.add(it.identifier);
      this.items.push({ id: it.identifier, title: cleanTitle(it.title), year: yearOf(it.year) });
      added++;
    }
    this.cursor = data.cursor || null;
    if (!this.cursor || added === 0) this.done = true;
  }
}

class LocalFeed {
  constructor(items) {
    this.items = items;
    this.total = items.length;
    this.done = true;
    this.error = null;
  }
  more() { return Promise.resolve(); }
}

/* ---------------- estado e grade ---------------- */

const state = { cat: 'all', sort: 'popular', query: '' };
let feed = null;
let rendered = 0;
let generation = 0;
let booting = false;     // true até a primeira página de uma lista nova ser desenhada

const grid = $('#grid');
const empty = $('#empty');
const spinner = $('#spinner');
const statusEl = $('#status');

function buildChips() {
  const box = $('#chips');
  for (const c of CATEGORIES) {
    const b = el('button', 'chip' + (c.icon ? ' special' : ''), c.label);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.dataset.id = c.id;
    if (c.icon) b.dataset.icon = c.icon;
    b.addEventListener('click', () => {
      if (state.cat === c.id && !c.local && !state.query) return;
      state.cat = c.id;
      // categoria do acervo limpa a busca (a busca vale para o acervo todo)
      if (!c.local && state.query) {
        state.query = '';
        qInput.value = '';
        $('#clear').hidden = true;
      }
      reload();
      b.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    });
    box.appendChild(b);
  }
}

function syncChips() {
  for (const b of document.querySelectorAll('.chip')) {
    b.setAttribute('aria-selected', String(b.dataset.id === state.cat));
  }
}

function currentQuery() {
  const parts = [BASE_Q];
  const cat = CATEGORIES.find((c) => c.id === state.cat);
  if (cat && cat.q) parts.push(cat.q);
  const s = searchClause(state.query);
  if (s) parts.push(s);
  if (state.sort === 'newest' || state.sort === 'oldest') parts.push('year:[1870 TO 2100]');
  return parts.join(' AND ');
}

function makeFeed() {
  const cat = CATEGORIES.find((c) => c.id === state.cat);
  if (cat && cat.local) {
    let items = cat.id === 'fav' ? favs.all() : watched.all();
    const s = state.query.trim().toLowerCase();
    if (s) items = items.filter((x) => x.title.toLowerCase().includes(s));
    return new LocalFeed(items);
  }
  return new Feed(currentQuery(), SORTS[state.sort]);
}

function skeletons(n) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < n; i++) {
    const c = el('div', 'card skel');
    c.append(el('div', 'thumb'), el('div', 't'), el('div', 'y'));
    frag.appendChild(c);
  }
  return frag;
}

function card(item) {
  const b = el('button', 'card');
  b.type = 'button';
  const th = el('div', 'thumb');
  const img = new Image();
  img.loading = 'lazy';
  img.decoding = 'async';
  img.alt = '';
  img.onload = () => img.classList.add('ok');
  img.onerror = () => { img.remove(); th.classList.add('noimg'); };
  img.src = thumbUrl(item.id);
  th.appendChild(img);
  b.append(th, el('div', 't', item.title));
  if (item.year) b.appendChild(el('div', 'y', item.year));
  b.addEventListener('click', () => openDetail(item));
  return b;
}

function updateStatus() {
  const cat = CATEGORIES.find((c) => c.id === state.cat);
  $('.sortrow').classList.toggle('hide-sort', !!(cat && cat.local));
  if (!feed || feed.total == null) { statusEl.textContent = 'Carregando...'; return; }
  const n = feed.total;
  const what = n === 1 ? 'filme' : 'filmes';
  statusEl.textContent = state.query.trim()
    ? `${nf(n)} ${what} para “${state.query.trim()}”`
    : `${nf(n)} ${what}`;
}

function showEmpty(title, text, retry, detail) {
  empty.innerHTML = '';
  empty.append(el('b', null, title), el('span', null, text));
  if (detail) empty.appendChild(el('small', 'err-detail', `Detalhe: ${detail}`));
  if (retry) {
    const b = el('button', null, 'Tentar de novo');
    b.addEventListener('click', retry);
    empty.appendChild(b);
  }
  empty.hidden = false;
}

async function reload() {
  const gen = ++generation;
  booting = true;
  syncChips();
  feed = makeFeed();
  rendered = 0;
  empty.hidden = true;
  grid.innerHTML = '';
  window.scrollTo(0, 0);
  if (!(feed instanceof LocalFeed)) grid.appendChild(skeletons(12));
  updateStatus();
  await feed.more();
  if (gen !== generation) return;
  booting = false;
  grid.innerHTML = '';
  if (feed.error && !feed.items.length) {
    statusEl.textContent = '';
    showEmpty('Não foi possível carregar', 'Verifique sua conexão com a internet.', reload, feed.error.message);
    return;
  }
  updateStatus();
  if (!feed.items.length) {
    if (state.cat === 'fav') showEmpty('Sua lista está vazia', 'Toque no ♥ de um filme para guardá-lo aqui.');
    else if (state.cat === 'hist') showEmpty('Nada assistido ainda', 'Os filmes que você abrir no player aparecem aqui.');
    else showEmpty('Nenhum filme encontrado', 'Tente outras palavras ou outra categoria.');
    return;
  }
  renderMore();
}

function renderMore() {
  if (!feed) return;
  const frag = document.createDocumentFragment();
  const end = Math.min(rendered + RENDER_STEP, feed.items.length);
  for (let i = rendered; i < end; i++) frag.appendChild(card(feed.items[i]));
  grid.appendChild(frag);
  rendered = end;
  if (!feed.done && feed.items.length - rendered < PREFETCH_AT) feed.more();
}

async function onNearBottom() {
  if (!feed || booting || !empty.hidden) return;
  if (rendered < feed.items.length) { renderMore(); return; }
  if (feed.done) return;
  const gen = generation;
  spinner.hidden = false;
  await feed.more();
  spinner.hidden = true;
  if (gen !== generation) return;
  if (feed.error) { toast('Falha ao carregar mais filmes. Role para tentar de novo.'); return; }
  renderMore();
  checkBottom();
}

function checkBottom() {
  const r = $('#sentinel').getBoundingClientRect();
  if (r.top < window.innerHeight + 1500) onNearBottom();
}

new IntersectionObserver((entries) => {
  if (entries.some((e) => e.isIntersecting)) onNearBottom();
}, { rootMargin: '1500px 0px' }).observe($('#sentinel'));
window.addEventListener('scroll', () => {
  $('#bar').classList.toggle('stuck', window.scrollY > 40);
}, { passive: true });

/* ---------------- busca e ordenação ---------------- */

const qInput = $('#q');
let searchTimer;
qInput.addEventListener('input', () => {
  $('#clear').hidden = !qInput.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(applySearch, 450);
});
qInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { clearTimeout(searchTimer); applySearch(); qInput.blur(); }
});
$('#clear').addEventListener('click', () => {
  qInput.value = '';
  $('#clear').hidden = true;
  applySearch();
});
function applySearch() {
  const v = qInput.value.trim();
  if (v === state.query) return;
  state.query = v;
  // a busca vale para o acervo todo (nas listas locais, filtra a própria lista)
  const cat = CATEGORIES.find((c) => c.id === state.cat);
  if (v && cat && !cat.local) state.cat = 'all';
  reload();
}
$('#sort').addEventListener('change', (e) => {
  state.sort = e.target.value;
  reload();
});

/* ---------------- escolha dos arquivos de vídeo ---------------- */

const VIDEO_RE = /\.(mp4|m4v|mov|mkv|webm|avi|mpe?g|ogv|flv|wmv|3gp|ts|vob|divx)$/i;
const MP4_RE = /\.(mp4|m4v)$/i;
const SUB_RE = /\.(srt|vtt)$/i;

/* Nota de cada arquivo para o player (ExoPlayer). 0 = não abre. */
function score(f) {
  const fmt = String(f.format || '').toLowerCase();
  if (MP4_RE.test(f.name)) {
    if (fmt === 'h.264 ia') return 60;
    if (fmt === 'h.264') return 55;
    if (fmt.includes('h.264')) return 50;
    if (fmt.includes('512kb')) return 20;
    return 40;
  }
  if (/\.(mkv|webm|mov)$/i.test(f.name)) return 25;
  if (/\.avi$/i.test(f.name)) return 8;
  return 0;
}

/* Endereços diretos nos servidores do item (evitam o redirecionamento de archive.org/download). */
function directUrls(meta, name) {
  if (!meta.dir) return [];
  const path = name.split('/').map(encodeURIComponent).join('/');
  return [meta.d1, meta.d2].filter(Boolean).map((h) => `https://${h}${meta.dir}/${path}`);
}

const SUB_LANGS = {
  pt: ['pt', 'por', 'ptbr', 'portugues', 'português', 'portuguese', 'brazilian', 'brasil', 'legendado'],
  en: ['en', 'eng', 'english', 'asr'],
  es: ['es', 'spa', 'esp', 'spanish', 'español', 'espanol'],
  fr: ['fr', 'fre', 'fra', 'french'],
  de: ['de', 'ger', 'deu', 'german'],
  it: ['ita', 'italian', 'italiano'],
};
const SUB_NAMES = { pt: 'Português', en: 'Inglês', es: 'Espanhol', fr: 'Francês', de: 'Alemão', it: 'Italiano' };

function subInfo(id, f) {
  const n = f.name.toLowerCase();
  const tokens = n.replace(SUB_RE, '').split(/[._\-\s()[\]]+/).filter(Boolean).slice(-2);
  let lang = null;
  for (const code of Object.keys(SUB_LANGS)) {
    if (tokens.some((t) => SUB_LANGS[code].includes(t))) { lang = code; break; }
  }
  const auto = /\.(asr|autogenerated)\.(srt|vtt)$/.test(n);
  return {
    url: fileUrl(id, f.name),
    type: /\.vtt$/.test(n) ? 'vtt' : 'srt',
    lang,
    label: (lang ? SUB_NAMES[lang] : 'Legenda') + (auto ? ' (automática)' : ''),
  };
}

/* Devolve os vídeos do item: um por arquivo original. Cada um traz uma lista de
 * endereços em ordem de preferência (o player tenta o próximo se um falhar) e
 * as legendas. Versões repetidas do mesmo filme viram uma só. */
function pickVideos(meta) {
  const id = meta.metadata.identifier;
  const all = (meta.files || []).filter((f) => String(f.private) !== 'true');
  const files = all.filter((f) => VIDEO_RE.test(f.name));
  const subFiles = all.filter((f) => SUB_RE.test(f.name));
  const groups = new Map();
  for (const f of files) {
    const key = f.source === 'derivative' && f.original ? f.original : f.name;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  let videos = [];
  for (const [key, list] of groups) {
    const ranked = list.filter((f) => score(f) > 0).sort((a, b) => score(b) - score(a)
      || prefH({ height: parseInt(b.height, 10) || 0 }) - prefH({ height: parseInt(a.height, 10) || 0 }));
    const best = ranked[0] || list[0];
    const urls = [];
    ranked.forEach((f, k) => {
      urls.push(fileUrl(id, f.name));
      if (k === 0) urls.push(...directUrls(meta, f.name));
    });
    const length = toSeconds(best.length) || Math.max(...list.map((f) => toSeconds(f.length)));
    videos.push({
      key,
      score: score(best),
      height: parseInt(best.height, 10) || 0,
      length,
      urls,
      fallback: fileUrl(id, best.name),
    });
  }
  // várias resoluções do mesmo filme (mesma duração): fica a melhor, as outras viram reserva
  const merged = [];
  const tier = (v) => (v.score >= 50 ? 2 : v.urls.length ? 1 : 0);
  for (const v of videos.sort((a, b) => (tier(b) - tier(a)) || (prefH(b) - prefH(a)) || (b.score - a.score))) {
    const dup = merged.find((m) => v.length > 0 && m.length > 0
      && Math.abs(m.length - v.length) < Math.max(5, m.length * 0.005));
    if (!dup) merged.push(v);
    else for (const u of v.urls) if (!dup.urls.includes(u)) dup.urls.push(u);
  }
  videos = merged.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true, sensitivity: 'base' }));
  const single = videos.length === 1;
  return videos.map((v) => {
    const base = v.key.replace(/\.[^.]+$/, '').toLowerCase();
    const subs = subFiles
      .filter((f) => single || f.name.toLowerCase().startsWith(base))
      .map((f) => subInfo(id, f));
    return {
      url: v.urls[0] || v.fallback,
      urls: v.urls.slice(0, 6),
      subs,
      label: v.key.replace(/\.[^.]+$/, '').replace(/\.ia$/i, '').replace(/[_]+/g, ' ').trim(),
      length: v.length,
      playable: v.urls.length > 0,
    };
  });
}
// prefere até 720p (bom para celular); acima disso, quanto menor melhor
function prefH(v) { return v.height <= 720 ? v.height : 1440 - v.height; }

function pickPoster(meta) {
  const imgs = (meta.files || []).filter((f) => f.source === 'original'
    && /^(jpeg|png)$/i.test(f.format || '')
    && !/(^|\/)__ia_thumb\.jpg$/.test(f.name)
    && !/\.thumbs\//.test(f.name)
    && (parseInt(f.size, 10) || 0) > 15000);
  if (!imgs.length) return null;
  imgs.sort((a, b) => (parseInt(b.size, 10) || 0) - (parseInt(a.size, 10) || 0));
  return fileUrl(meta.metadata.identifier, imgs[0].name);
}

function descText(raw) {
  let html = Array.isArray(raw) ? raw.join('\n\n') : String(raw || '');
  html = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n\n');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/* ---------------- tela de detalhes ---------------- */

const detail = $('#detail');
let current = null;       // { item, videos }
let detailCtl = null;

function openDetail(item) {
  current = { item, videos: [] };
  if (detailCtl) detailCtl.abort();
  detailCtl = new AbortController();
  const signal = detailCtl.signal;

  $('#dscroll').scrollTop = 0;
  const th = thumbUrl(item.id);
  $('#d-bg').src = th;
  $('#d-img').src = th;
  $('#d-title').textContent = item.title;
  $('#d-title').classList.toggle('long', item.title.length > 70);
  const meta = $('#d-meta');
  meta.innerHTML = '';
  if (item.year) meta.appendChild(el('span', null, item.year));
  $('#d-desc').textContent = '';
  $('#d-desc').classList.remove('clamp');
  $('#d-more').hidden = true;
  $('#d-note').hidden = true;
  $('#d-parts').hidden = true;
  $('#d-parts').innerHTML = '';
  $('#d-ext').hidden = true;
  setPlay(false, 'Carregando...');
  syncFav();

  detail.hidden = false;
  document.body.classList.add('locked');
  requestAnimationFrame(() => requestAnimationFrame(() => detail.classList.add('open')));

  loadDetail(item, signal);
}

async function loadDetail(item, signal) {
  let data;
  try {
    data = await getJSON(`${IA}/metadata/${encodeURIComponent(item.id)}`, signal);
  } catch (e) {
    if (signal.aborted) return;
    setPlay(false, 'Sem conexão');
    note(`Não foi possível carregar este filme. Verifique sua conexão e tente de novo.\nDetalhe: ${e.message}`);
    return;
  }
  if (signal.aborted || !current || current.item !== item) return;
  const md = data.metadata || {};
  if (!md.identifier) {
    setPlay(false, 'Indisponível');
    note('Este item não está mais disponível no Internet Archive.');
    return;
  }

  const title = cleanTitle(md.title || item.title);
  $('#d-title').textContent = title;
  $('#d-title').classList.toggle('long', title.length > 70);
  item.title = title;
  if (!item.year) item.year = yearOf(md.year);

  const poster = pickPoster(data);
  if (poster) {
    const p = new Image();
    p.onload = () => { if (current && current.item === item) $('#d-img').src = poster; };
    p.src = poster;
  }

  let videos = [];
  try { videos = pickVideos(data); } catch (e) { videos = []; }
  current.videos = videos;

  const meta = $('#d-meta');
  meta.innerHTML = '';
  const total = videos.length === 1 ? videos[0].length : 0;
  const bits = [
    item.year,
    fmtRuntime(md.runtime) || fmtDuration(total),
    [].concat(md.language || []).slice(0, 2).map(langName).join(', '),
    md.color === 'B&W' || /^b&w|black/i.test(String(md.color || '')) ? 'Preto e branco' : '',
  ].filter(Boolean);
  for (const b of bits) meta.appendChild(el('span', null, b));

  const desc = descText(md.description);
  const d = $('#d-desc');
  d.textContent = desc || 'Sem descrição.';
  if (desc.length > 420) {
    d.classList.add('clamp');
    $('#d-more').hidden = false;
  }

  const playable = videos.filter((v) => v.playable);
  if (!videos.length) {
    setPlay(false, 'Sem vídeo');
    note('Este item não tem arquivo de vídeo disponível no momento.');
    return;
  }
  if (playable.length) {
    setPlay(true, playable.length > 1 ? 'Assistir parte 1' : 'Assistir');
  } else {
    setPlay(false, 'Formato não suportado');
    note('O vídeo deste item está num formato que o player do celular não abre. Use o botão ao lado para abrir em outro app (por exemplo, o VLC).');
  }
  $('#d-ext').hidden = false;

  if (videos.length > 1) {
    const box = $('#d-parts');
    box.appendChild(el('h3', null, `${videos.length} vídeos neste item`));
    videos.forEach((v, i) => {
      const row = el('button', 'part' + (v.playable ? '' : ' ext'));
      row.type = 'button';
      const icon = el('span', 'pi');
      icon.innerHTML = v.playable
        ? '<svg viewBox="0 0 24 24"><path d="M8 5.5v13c0 .8.9 1.3 1.5.8l10.2-6.5c.6-.4.6-1.2 0-1.6L9.5 4.7C8.9 4.3 8 4.7 8 5.5z"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M14 3h7v7h-2V6.4l-9.3 9.3-1.4-1.4L17.6 5H14V3z"/></svg>';
      row.append(icon, el('span', 'pn', v.label || `Parte ${i + 1}`), el('span', 'pd', fmtDuration(v.length)));
      row.addEventListener('click', () => (v.playable ? play(i) : openExternal(v.url)));
      box.appendChild(row);
    });
    box.hidden = false;
  }
}

const LANGS = {
  eng: 'Inglês', english: 'Inglês', por: 'Português', portuguese: 'Português', spa: 'Espanhol', spanish: 'Espanhol',
  fre: 'Francês', fra: 'Francês', french: 'Francês', ger: 'Alemão', deu: 'Alemão', german: 'Alemão',
  ita: 'Italiano', italian: 'Italiano', jpn: 'Japonês', japanese: 'Japonês', rus: 'Russo', russian: 'Russo',
  chi: 'Chinês', zho: 'Chinês', chinese: 'Chinês', kor: 'Coreano', korean: 'Coreano', zxx: 'Sem diálogos',
};
function langName(l) {
  const k = String(l).trim().toLowerCase();
  return LANGS[k] || String(l).trim();
}

function note(text) {
  const n = $('#d-note');
  n.textContent = text;
  n.hidden = false;
}

function setPlay(enabled, label) {
  const b = $('#d-play');
  b.disabled = !enabled;
  b.querySelector('span').textContent = label;
}

function syncFav() {
  const on = current && favs.has(current.item.id);
  $('#d-fav').classList.toggle('on', !!on);
  $('#d-fav').setAttribute('aria-pressed', String(!!on));
}

function closeDetail() {
  if (detail.hidden) return false;
  if (detailCtl) detailCtl.abort();
  detail.classList.remove('open');
  document.body.classList.remove('locked');
  setTimeout(() => { if (!detail.classList.contains('open')) detail.hidden = true; }, 300);
  current = null;
  if (state.cat === 'fav' || state.cat === 'hist') reload();
  return true;
}

$('#d-back').addEventListener('click', closeDetail);
$('#d-play').addEventListener('click', () => {
  if (!current) return;
  const i = current.videos.findIndex((v) => v.playable);
  if (i >= 0) play(i);
});
$('#d-fav').addEventListener('click', () => {
  if (!current) return;
  const on = favs.toggle(current.item);
  syncFav();
  toast(on ? 'Adicionado à Minha lista' : 'Removido da Minha lista');
});
$('#d-ext').addEventListener('click', () => {
  if (!current || !current.videos.length) return;
  const v = current.videos.find((x) => x.playable) || current.videos[0];
  openExternal(v.url);
});
$('#d-more').addEventListener('click', () => {
  $('#d-desc').classList.remove('clamp');
  $('#d-more').hidden = true;
});
$('#d-source').addEventListener('click', (e) => {
  e.preventDefault();
  if (!current) return;
  const url = `${IA}/details/${encodeURIComponent(current.item.id)}`;
  if (native) native.openLink(url); else window.open(url, '_blank');
});

/* ---------------- reprodução ---------------- */

function play(index) {
  const { item, videos } = current;
  const list = videos.filter((v) => v.playable);
  const start = list.indexOf(videos[index]);
  watched.add(item);
  const payload = {
    id: item.id,
    title: item.title,
    index: Math.max(0, start),
    parts: list.map((v, i) => ({
      label: list.length > 1 ? v.label || `${item.title} · Parte ${i + 1}` : item.title,
      urls: v.urls,
      subs: v.subs,
    })),
  };
  if (native) { native.play(JSON.stringify(payload)); return; }
  webPlayer(payload.parts[payload.index].urls[0]);
}

function openExternal(url) {
  if (native) native.openExternal(url);
  else window.open(url, '_blank');
}

function webPlayer(url) {
  const box = el('div', 'webplayer');
  const v = el('video');
  v.controls = true;
  v.autoplay = true;
  v.src = url;
  const x = el('button', null, '×');
  x.addEventListener('click', () => box.remove());
  box.append(v, x);
  document.body.appendChild(box);
}

/* Botão "voltar" do Android: devolve true se o app tratou o toque. */
window.__back = function () {
  const wp = document.querySelector('.webplayer');
  if (wp) { wp.remove(); return true; }
  if (closeDetail()) return true;
  if (state.query) { qInput.value = ''; $('#clear').hidden = true; state.query = ''; reload(); return true; }
  if (state.cat !== 'all') { state.cat = 'all'; reload(); return true; }
  return false;
};

/* ---------------- início ---------------- */

buildChips();
reload();

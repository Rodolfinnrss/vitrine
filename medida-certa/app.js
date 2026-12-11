/* Medida Certa: interface. */
{
'use strict';
const { ITEMS, CATS } = window.MC_DATA;
const FIG = window.MC_FIG;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } }
};
const embedded = (() => { try { return window.top !== window.self; } catch { return true; } })();

/* ---------- estado ---------- */
const CAT = Object.fromEntries(CATS.map(c => [c.key, c]));
const st = Object.assign({ cat: 'rol', kind: {}, unit: 'mm', vals: { rol: { d: '25', D: '52', B: '15' } }, example: true, mcat: 'rol', ccat: '*', ncat: 'tri' }, store.get('mc.state.v1', {}));
let custom = store.get('mc.custom.v1', []);
if (!Array.isArray(custom)) custom = [];
const save = () => store.set('mc.state.v1', st);
const saveCustom = () => store.set('mc.custom.v1', custom);

const IDX = {};
for (const it of ITEMS) (IDX[it.cat + '/' + it.kind] ||= []).push(it);
const BYID = new Map(ITEMS.map(i => [i.id, i]));
const getItem = id => BYID.get(id) || custom.find(i => i.id === id);

const kindOf = (c, k) => CAT[c].kinds.find(x => x.key === k);
const curKind = c => {
  const k = st.kind[c];
  if (k === '*' && CAT[c].shared && CAT[c].kinds.length > 1) return '*';
  return kindOf(c, k) ? k : (CAT[c].shared && CAT[c].kinds.length > 1 ? '*' : CAT[c].kinds[0].key);
};
const fieldsOf = (c, k) => {
  const C = CAT[c], K = k === '*' ? null : kindOf(c, k);
  const base = (K && K.fields) || C.fields || C.kinds[0].fields;
  return base.map(f => { const o = K?.labels?.[f.k]; return o ? { ...f, n: o[0], t: o[1] } : f; });
};
const figOf = (c, k) => (k === '*' ? CAT[c].fig : kindOf(c, k)?.fig || CAT[c].fig);
const vkey = (c = st.cat) => (CAT[c].shared ? c : c + '/' + curKind(c));
const COUNT = { n: 'estrias', N: 'nervuras', Z: 'dentes' };

/* ---------- números e unidades ---------- */
const nf = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3, useGrouping: false });
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1, useGrouping: false });
const mm = v => nf.format(v);
const frac = v => {
  const x = v / 25.4;
  for (const den of [1, 2, 4, 8, 16]) {
    const n = Math.round(x * den);
    if (n > 0 && Math.abs(n / den - x) * 25.4 < 0.03) { const w = Math.floor(n / den), r = n - w * den; return (w || '') + (r ? (w ? '-' : '') + r + '/' + den : '') + '″'; }
  }
  return nf.format(+x.toFixed(3)) + '″';
};
const isInch = v => { const x = v / 25.4; return Math.abs(Math.round(x * 16) / 16 - x) * 25.4 < 0.03 && Math.abs(v - Math.round(v)) > 0.04; };
const show = (v, f, unit = st.unit) => (f.u === 'n' ? String(v) : Array.isArray(v) ? v.map(x => show(x, f, unit)).join('–') : unit === 'pol' ? frac(v) : mm(v));
const parse = (s, f, unit = st.unit) => {
  if (s == null || String(s).trim() === '') return null;
  const t = String(s).trim().replace(/[″"]/g, '').replace(',', '.');
  if (f.u === 'n') { const v = parseInt(t, 10); return v > 0 ? v : null; }
  if (unit === 'pol') {
    let m = t.match(/^(\d+)(?:\s+|-)(\d+)\/(\d+)$/); if (m && +m[3]) return (+m[1] + m[2] / m[3]) * 25.4;
    m = t.match(/^(\d+)\/(\d+)$/); if (m && +m[2]) return m[1] / m[2] * 25.4;
    const v = parseFloat(t); return isFinite(v) && v > 0 ? v * 25.4 : null;
  }
  const v = parseFloat(t); return isFinite(v) && v > 0 ? v : null;
};
const valsOf = (raw, fields) => { const o = {}; for (const f of fields) { const v = parse(raw?.[f.k], f); if (v != null) o[f.k] = v; } return o; };
const labels = (fields, v) => Object.fromEntries(fields.map(f => [f.k, f.u === 'n' ? `${f.n} = ${v[f.k] ?? '?'} ${COUNT[f.k] || ''}`.trim() : `${f.n}${v[f.k] != null ? ' = ' + show(v[f.k], f) : ''}`]));

/* ---------- busca por medida ---------- */
const tolOf = (f, ref) => (f.tol ? f.tol(ref) : Math.max(0.25, ref * 0.008));
const score = (it, vals, fields) => {
  let sum = 0, n = 0, exact = true; const parts = [];
  for (const f of fields) {
    const v = vals[f.k], iv = it.dims[f.k];
    if (v == null || iv == null) continue;
    const dl = Array.isArray(iv) ? (v < iv[0] ? v - iv[0] : v > iv[1] ? v - iv[1] : 0) : v - iv;
    const ref = Array.isArray(iv) ? v : iv;
    let ok, z;
    if (f.u === 'n') { ok = dl === 0; z = ok ? 0 : 2 + Math.abs(dl); }
    else { const t = tolOf(f, ref); z = Math.abs(dl) / t; ok = z <= 1; }
    if (!ok) exact = false;
    sum += z * z; n++; parts.push({ f, dl, ok });
  }
  return { s: n ? Math.sqrt(sum / n) : Infinity, n, exact, parts };
};
const search = (c, kk, raw) => {
  const C = CAT[c], kinds = kk === '*' ? C.kinds : [kindOf(c, kk)];
  const out = [];
  for (const K of kinds) {
    const fields = fieldsOf(c, K.key), vals = valsOf(raw, fields);
    if (!Object.keys(vals).length) continue;
    const mv = K.derive ? K.derive(vals) : vals, mf = K.derive ? K.mfields : fields;
    if (Object.keys(mv).length) for (const it of IDX[c + '/' + K.key] || []) { const r = score(it, mv, mf); if (r.n) out.push({ it, K, ...r, want: Object.keys(mv).length }); }
    for (const it of custom) if (it.cat === c && it.kind === K.key) { const r = score(it, vals, fields); if (r.n) out.push({ it, K, ...r, want: Object.keys(vals).length }); }
  }
  const ord = K => C.kinds.indexOf(K);
  out.sort((a, b) => a.s - b.s || (b.it.mine ? 1 : 0) - (a.it.mine ? 1 : 0) || ord(a.K) - ord(b.K) || a.it.code.localeCompare(b.it.code, 'pt', { numeric: true }));
  return out;
};
const grade = r => (r.exact && r.n >= r.want ? 'ex' : r.s <= 3 ? 'nr' : 'fr');
const GRADE = { ex: 'Exata', nr: 'Próxima', fr: 'Distante' };

/* ---------- ícones ---------- */
const ICON = {
  rol: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="6.3" r="1.2"/><circle cx="17.7" cy="12" r="1.2"/><circle cx="12" cy="17.7" r="1.2"/><circle cx="6.3" cy="12" r="1.2"/>',
  ret: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="7" stroke-dasharray="1.5 1.5"/>',
  cru: '<path d="M12 6v12M6 12h12"/><rect x="9" y="2" width="6" height="4" rx="1"/><rect x="9" y="18" width="6" height="4" rx="1"/><rect x="2" y="9" width="4" height="6" rx="1"/><rect x="18" y="9" width="4" height="6" rx="1"/>',
  tri: '<circle cx="12" cy="13" r="3.5"/><path d="M12 9.5V5M15 15l4 2.5M9 15l-4 2.5"/><rect x="8.5" y="2" width="7" height="3" rx="1"/><rect x="17" y="16" width="5" height="4" rx="1" transform="rotate(30 19.5 18)"/><rect x="2" y="16" width="5" height="4" rx="1" transform="rotate(-30 4.5 18)"/>',
  man: '<path d="M3 20h18M7 20l1.6-5.2a5.5 5.5 0 1 1 6.8 0L17 20"/><circle cx="12" cy="10.5" r="2.4"/>',
  sel: '<path d="M2 12h20"/><path d="M5 7l1.5 10M8 7l1.5 10M11 7l1.5 10"/><rect x="15" y="5" width="4" height="14" rx="1"/>',
  cor: '<rect x="2.5" y="6" width="19" height="12" rx="6"/><rect x="6" y="9" width="12" height="6" rx="3"/>',
  buc: '<ellipse cx="17" cy="12" rx="3" ry="7"/><path d="M17 5H7a3 7 0 0 0 0 14h10"/><ellipse cx="17" cy="12" rx="1.4" ry="3.5"/>'
};
const chip = (key, name, sel, count = '') => `<button type="button" class="chip" role="tab" data-c="${key}" aria-selected="${sel}">${ICON[key] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[key]}</svg>` : ''}${esc(name)}${count !== '' ? ` <span class="ct">${count}</span>` : ''}</button>`;

/* ---------- toast ---------- */
let toastT;
const toast = (msg, act, fn) => {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button type="button">${esc(act)}</button>` : ''}`;
  if (act) $('button', t).onclick = () => { fn(); t.classList.remove('on'); };
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), act ? 6000 : 2400);
};
const copy = async text => {
  try { await navigator.clipboard.writeText(text); toast('Copiado'); }
  catch { toast('Não foi possível copiar: selecione o texto e copie'); }
};

/* ---------- linha de peça ---------- */
const dimsText = (it, fields, unit = st.unit) => fields.filter(f => it.dims[f.k] != null).map(f => `${f.n} ${show(it.dims[f.k], f, unit)}`).join(' · ');
const SING = { rol: 'Rolamento', ret: 'Retentor', cru: 'Cruzeta', tri: 'Trizeta', man: 'Mancal', sel: 'Selo mecânico', cor: 'Correia', buc: 'Bucha' };
const itemFields = it => { const K = kindOf(it.cat, it.kind); return K?.derive && !it.mine ? K.mfields : fieldsOf(it.cat, it.kind); };
const rowHTML = (it, r) => {
  const K = kindOf(it.cat, it.kind), fl = itemFields(it);
  let dm;
  if (r) dm = r.parts.map(p => `<span class="${p.ok ? 'y' : 'x'}">${esc(p.f.n)} ${esc(show(it.dims[p.f.k], p.f))}${p.ok ? '' : ` (sua ${p.dl > 0 ? '+' : '−'}${esc(p.f.u === 'n' ? Math.abs(p.dl) : nf1.format(Math.abs(p.dl)) + ' mm')})`}</span>`).join('');
  else dm = fl.filter(f => it.dims[f.k] != null).map(f => `<span>${esc(f.n)} ${esc(show(it.dims[f.k], f))}</span>`).join('');
  const tag = it.mine ? '<span class="tag my">Meu estoque</span>' : r ? `<span class="tag ${grade(r)}">${GRADE[grade(r)]}</span>` : '';
  return `<button type="button" class="res" data-id="${esc(it.id)}"><span class="c">${esc(it.code)}</span>${tag}<span class="k">${esc(CAT[it.cat].name)} · ${esc(K ? K.name : '')}</span><span class="dm">${dm}</span></button>`;
};

/* ---------- tela Buscar ---------- */
let shown = 15, lastList = [];
const renderCats = () => {
  $('#cats').innerHTML = CATS.map(c => chip(c.key, c.name, c.key === st.cat)).join('');
  const sel = $('#cats [aria-selected=true]');
  if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
};
const renderKind = () => {
  const C = CAT[st.cat], k = curKind(st.cat);
  const opts = (C.shared && C.kinds.length > 1 ? [`<option value="*">Todos os tipos (${C.kinds.reduce((a, K) => a + (IDX[C.key + '/' + K.key] || []).length, 0)})</option>`] : [])
    .concat(C.kinds.map(K => `<option value="${K.key}">${esc(K.name)} · ${esc(K.series)}</option>`));
  $('#kind').innerHTML = opts.join('');
  $('#kind').value = k;
  $('#kind').disabled = opts.length < 2;
};
const renderFields = () => {
  const fields = fieldsOf(st.cat, curKind(st.cat)), raw = st.vals[vkey()] || {};
  $('#fields').innerHTML = fields.map(f => `<label class="fld" for="f-${f.k}"><span class="fl"><b>${esc(f.n)}</b>${esc(f.t)}</span><span class="fi"><input id="f-${f.k}" data-k="${f.k}" value="${esc(raw[f.k] ?? '')}" inputmode="${f.u === 'n' ? 'numeric' : st.unit === 'pol' ? 'text' : 'decimal'}" enterkeyhint="search" placeholder="${f.u === 'n' ? '0' : st.unit === 'pol' ? '1-1/8' : '0,0'}" autocomplete="off" autocorrect="off" spellcheck="false"><i>${f.u === 'n' ? 'qtd' : st.unit === 'pol' ? 'pol' : 'mm'}</i></span></label>`).join('');
  $('#hint').textContent = st.example && Object.values(raw).some(Boolean) ? 'Exemplo preenchido: apague e digite as suas medidas.' : st.unit === 'pol' ? 'Em polegada: 1-1/8, 3/4 ou 1,125.' : 'Preencha o que tiver: uma medida já filtra.';
};
const update = () => {
  const c = st.cat, kk = curKind(c), fields = fieldsOf(c, kk), raw = st.vals[vkey()] || {};
  const vals = valsOf(raw, fields);
  $('#fig').innerHTML = FIG.draw(figOf(c, kk), labels(fields, vals), vals, null, `Desenho de ${CAT[c].name.toLowerCase()} com as cotas`);
  lastList = Object.keys(vals).length ? search(c, kk, raw) : [];
  renderBest(c, kk, vals);
  renderResults();
};
const renderBest = (c, kk, vals) => {
  const top = lastList[0], C = CAT[c];
  const K = top ? top.K : kk === '*' ? null : kindOf(c, kk);
  const des = K?.designate || C.designate;
  const kvals = K ? valsOf(st.vals[vkey()] || {}, fieldsOf(c, K.key)) : vals;
  const buy = des ? des(kvals, top?.it, K) : null;
  const box = $('#best');
  if (!Object.keys(vals).length) { box.innerHTML = `<p class="lab">Peça</p><p class="code sm">Digite as medidas</p><p class="sub">${esc(C.intro)}</p>`; return; }
  const exact = lastList.filter(r => grade(r) === 'ex');
  const kinds = [...new Set(exact.map(r => r.K.name))];
  let h = '';
  if (top) {
    const g = grade(top), fl = itemFields(top.it);
    h += `<p class="lab">${g === 'ex' ? (exact.length > 1 ? `Exata · ${exact.length} peças com essas medidas` : 'Exata') : g === 'nr' ? 'Mais próxima' : 'Nada perto: a mais próxima é'}</p>`;
    h += `<p class="code${top.it.code.length > 12 ? ' sm' : ''}">${esc(top.it.code)}</p><p class="sub">${esc(top.K.name)} · ${esc(dimsText(top.it, fl))} ${st.unit === 'pol' ? '' : 'mm'}</p>`;
    if (kinds.length > 1) h += `<p class="note">Mesmas medidas em ${kinds.length} tipos (${esc(kinds.join(', '))}). Compare com o desenho ou escolha o tipo acima.</p>`;
    else if (top.n < top.want) h += `<p class="note">Comparado só por ${esc(top.parts.map(p => p.f.n).join(', '))}. As outras medidas ficam para conferência.</p>`;
  } else h += `<p class="lab">Nenhuma peça cadastrada com essas medidas</p>`;
  if (buy && buy !== top?.it.code) h += `<div class="buy"><span>Peça como</span><b>${esc(buy)}</b><button type="button" class="copy" data-copy="${esc(buy)}">Copiar</button></div>`;
  else if (top) h += `<div class="buy"><button type="button" class="copy" data-open="${esc(top.it.id)}">Ver detalhes</button><button type="button" class="copy" data-copy="${esc(top.it.code + ' · ' + dimsText(top.it, itemFields(top.it), 'mm') + ' mm')}">Copiar</button></div>`;
  if (!top && c === 'tri') h += `<p class="note">Trizetas não seguem norma única. Cadastre as do seu estoque na aba Estoque para o app achar por medida.</p>`;
  box.innerHTML = h;
};
const renderResults = () => {
  const list = lastList, n = list.length;
  $('#rcount').textContent = n ? `${n} comparadas` : '';
  $('#rtitle').textContent = n ? 'Mais próximas' : 'Resultados';
  $('#res').innerHTML = n ? list.slice(0, shown).map(r => rowHTML(r.it, r)).join('') : `<p class="empty">${Object.keys(valsOf(st.vals[vkey()] || {}, fieldsOf(st.cat, curKind(st.cat)))).length ? 'Nenhuma peça deste tipo no catálogo. Cadastre no Estoque.' : 'As peças aparecem aqui, da mais parecida para a menos parecida.'}</p>`;
  $('#more').hidden = n <= shown;
};
const renderSearch = () => { renderCats(); renderKind(); renderFields(); update(); };

$('#cats').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; st.cat = b.dataset.c; shown = 15; save(); renderSearch(); });
$('#kind').addEventListener('change', e => { st.kind[st.cat] = e.target.value; shown = 15; save(); renderFields(); update(); });
$('#fields').addEventListener('input', e => {
  const k = e.target.dataset.k; if (!k) return;
  (st.vals[vkey()] ||= {})[k] = e.target.value;
  if (st.example) { st.example = false; $('#hint').textContent = 'Preencha o que tiver: uma medida já filtra.'; }
  shown = 15; save(); update();
});
$('#fields').addEventListener('submit', e => { e.preventDefault(); document.activeElement?.blur(); $('#best').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
$('#clear').addEventListener('click', () => { st.vals[vkey()] = {}; st.example = false; save(); renderFields(); update(); $('#fields input')?.focus(); });
$('#more').addEventListener('click', () => { shown += 15; renderResults(); });
document.addEventListener('click', e => {
  const r = e.target.closest('[data-id]'); if (r && r.classList.contains('res')) { openItem(r.dataset.id); return; }
  const cp = e.target.closest('[data-copy]'); if (cp) { copy(cp.dataset.copy); return; }
  const op = e.target.closest('[data-open]'); if (op) openItem(op.dataset.open);
});

/* ---------- unidades ---------- */
const renderUnits = () => $$('.units button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.u === st.unit)));
$('.units').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.dataset.u === st.unit) return;
  const from = st.unit, to = b.dataset.u;
  for (const [key, raw] of Object.entries(st.vals)) {
    const [c, k] = key.split('/'); if (!CAT[c]) continue;
    for (const f of fieldsOf(c, k || curKind(c))) {
      if (f.u === 'n' || raw[f.k] == null || raw[f.k] === '') continue;
      const v = parse(raw[f.k], f, from);
      if (v != null) raw[f.k] = to === 'pol' ? frac(v).replace('″', '') : mm(+v.toFixed(3));
    }
  }
  st.unit = to; save(); renderUnits(); renderFields(); update();
  if (!$('#v-catalogo').hidden) renderCatalog(); if (!$('#v-mais').hidden) renderMine();
});

/* ---------- detalhes ---------- */
const sheet = $('#sheet');
const openItem = id => {
  const it = getItem(id); if (!it) return;
  const C = CAT[it.cat], K = kindOf(it.cat, it.kind), fl = itemFields(it);
  const v = {}; for (const f of fl) if (it.dims[f.k] != null && !Array.isArray(it.dims[f.k])) v[f.k] = it.dims[f.k];
  const L = Object.fromEntries(fl.map(f => [f.k, it.dims[f.k] == null ? f.n : f.u === 'n' ? `${f.n} = ${it.dims[f.k]} ${COUNT[f.k] || ''}` : `${f.n} = ${show(it.dims[f.k], f)}`]));
  const desc = `${it.code} · ${SING[it.cat]} ${K ? K.name.toLowerCase() : ''} · ${dimsText(it, fl, 'mm')} mm`;
  const extra = Object.entries(it.dims).filter(([k]) => !fl.some(f => f.k === k)).map(([k, x]) => `<tr><td>${esc(k)}</td><td>Medida complementar</td><td class="num">${esc(mm(x))}</td><td class="num">${esc(frac(x))}</td></tr>`).join('');
  sheet.innerHTML = `<div class="sheet"><div class="shead"><div><p>${esc(C.name)} · ${esc(K ? K.name : '')}</p><h3>${esc(it.code)}</h3></div><button type="button" class="close" data-close aria-label="Fechar">×</button></div>
    <div class="figcard"><div class="fig">${FIG.draw(K ? K.fig : C.fig, L, v, null, 'Desenho cotado da peça')}</div></div>
    <div class="tbl"><table><thead><tr><th>Cota</th><th>Medida</th><th class="num">mm</th><th class="num">pol</th></tr></thead><tbody>${fl.filter(f => it.dims[f.k] != null).map(f => `<tr><td>${esc(f.n)}</td><td>${esc(f.t)}</td><td class="num">${esc(f.u === 'n' ? it.dims[f.k] : Array.isArray(it.dims[f.k]) ? it.dims[f.k].map(mm).join('–') : mm(it.dims[f.k]))}</td><td class="num">${f.u === 'n' ? '' : esc(Array.isArray(it.dims[f.k]) ? it.dims[f.k].map(frac).join('–') : frac(it.dims[f.k]))}</td></tr>`).join('')}${extra}</tbody></table></div>
    ${it.v ? `<p class="var">${esc(it.v)}</p>` : ''}${it.note ? `<p class="var"><b>Obs.:</b> ${esc(it.note)}</p>` : ''}
    <div class="btns"><button type="button" class="solid" data-copy="${esc(desc)}">Copiar descrição</button><button type="button" class="ghost" data-like="${esc(it.id)}">Buscar parecidas</button>${it.mine ? `<button type="button" class="ghost" data-del="${esc(it.id)}">Excluir do estoque</button>` : ''}</div></div>`;
  if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
};
const closeSheet = () => { if (sheet.open) { if (typeof sheet.close === 'function') sheet.close(); else sheet.removeAttribute('open'); } };
sheet.addEventListener('click', e => {
  if (e.target === sheet || e.target.closest('[data-close]')) { closeSheet(); return; }
  const lk = e.target.closest('[data-like]');
  if (lk) {
    const it = getItem(lk.dataset.like); if (!it) return;
    st.cat = it.cat; st.kind[it.cat] = it.kind; const fl = fieldsOf(it.cat, it.kind); const raw = {};
    for (const f of fl) { const x = it.dims[f.k]; if (x == null) continue; const y = Array.isArray(x) ? x[0] : x; raw[f.k] = f.u === 'n' ? String(y) : st.unit === 'pol' ? frac(y).replace('″', '') : mm(y); }
    st.vals[vkey(it.cat)] = raw; st.example = false; save(); closeSheet();
    if (location.hash !== '#buscar') location.hash = 'buscar'; else route();
    renderSearch(); return;
  }
  const dl = e.target.closest('[data-del]');
  if (dl) { delMine(dl.dataset.del); closeSheet(); }
});

/* ---------- Catálogo ---------- */
let cshown = 60;
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[\s\-./]/g, '');
const renderCatalog = () => {
  const counts = {}; for (const it of ITEMS) counts[it.cat] = (counts[it.cat] || 0) + 1; for (const it of custom) counts[it.cat] = (counts[it.cat] || 0) + 1;
  $('#ccats').innerHTML = chip('*', 'Todas', st.ccat === '*', ITEMS.length + custom.length) + CATS.map(c => chip(c.key, c.name, st.ccat === c.key, counts[c.key] || 0)).join('');
  const q = $('#q').value.trim();
  let list = custom.concat(ITEMS).filter(it => st.ccat === '*' || it.cat === st.ccat);
  if (q) {
    const nums = q.match(/^\s*\d+(?:[.,]\d+)?(?:\s*[x×*\s]\s*\d+(?:[.,]\d+)?)+\s*$/i) ? q.split(/[x×*\s]+/i).filter(Boolean).map(s => parseFloat(s.replace(',', '.'))) : null;
    if (nums) list = list.filter(it => { const d = itemFields(it).map(f => it.dims[f.k]).filter(x => x != null && !Array.isArray(x)); return nums.every((n, i) => d[i] != null && Math.abs(d[i] - n) <= Math.max(0.3, n * 0.01)); });
    else { const nq = norm(q); list = list.filter(it => norm(it.code).includes(nq) || norm(kindOf(it.cat, it.kind)?.name || '').includes(nq) || (nq.length > 3 && norm(it.v || '').includes(nq)) || norm(it.note || '').includes(nq)); }
  }
  $('#ccount').textContent = `${list.length} ${list.length === 1 ? 'peça' : 'peças'}${q ? (list.length === 1 ? ' encontrada' : ' encontradas') : ''}`;
  $('#clist').innerHTML = list.length ? list.slice(0, cshown).map(it => rowHTML(it)).join('') : '<p class="empty">Nada encontrado. Tente só o número (6205) ou as medidas separadas por x (25x52x15).</p>';
  $('#cmore').hidden = list.length <= cshown;
};
$('#q').addEventListener('input', () => { cshown = 60; renderCatalog(); });
$('#ccats').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; st.ccat = b.dataset.c; cshown = 60; save(); renderCatalog(); });
$('#cmore').addEventListener('click', () => { cshown += 60; renderCatalog(); });

/* ---------- Como medir ---------- */
const GUIDE = {
  rol: {
    tools: ['Paquímetro (0,02 mm ou melhor)', 'Pano e desengraxante', 'Micrômetro para eixos grandes'],
    steps: [['d', 'Diâmetro interno', 'Coloque as orelhas internas do paquímetro dentro do furo. Abra até encostar, balance de leve e leia o maior valor. Repita girando 90°.'],
      ['D', 'Diâmetro externo', 'Feche as bicas externas no anel de fora, no meio da largura, sem pegar o chanfro da borda.'],
      ['B', 'Largura', 'Meça de uma face à outra do anel. No rolamento cônico, monte cone e capa e meça a largura total T. No axial, meça a altura H com as duas arruelas juntas.']],
    tips: ['Procure o código gravado na face do anel (ex.: 6205-2RS C3): é a forma mais segura de identificar.', 'Rolamento destruído? Meça o eixo (= d) e o alojamento (= D). A largura do assento dá B.', 'Medidas “quebradas”, como 19,05 ou 25,4, indicam peça em polegada: use o botão pol.', 'Mesmas medidas, tipos diferentes: 6205, 1205, 7205 B e NU 205 têm 25 × 52 × 15. Olhe os elementos rolantes (esferas, duas carreiras, rolos) e compare com o desenho.'],
    table: [['Sufixo', 'O que significa'], [['ZZ, 2Z', 'Blindagem metálica nos dois lados'], ['RS, 2RS, 2RSH, DDU, LLU', 'Vedação de borracha (um ou dois lados)'], ['N, NR', 'Canal no anel externo / canal com anel elástico'], ['C3, C4', 'Folga interna maior que a normal (motores, calor)'], ['K', 'Furo cônico 1:12, montado com bucha de fixação'], ['E', 'Projeto reforçado, maior capacidade de carga'], ['M, J, TN, TVP', 'Gaiola de latão, aço ou poliamida'], ['P6, P5, P4', 'Classes de precisão'], ['W33', 'Canal e furos de lubrificação no anel externo']]]
  },
  ret: {
    tools: ['Paquímetro', 'Lanterna para ver o lábio'],
    steps: [['d', 'Diâmetro do eixo', 'Meça o eixo onde o lábio trabalha, e não o furo do retentor: a borracha deforma. Se houver sulco de desgaste, meça ao lado dele.'],
      ['D', 'Diâmetro externo', 'Meça o retentor por fora, ou o furo do alojamento onde ele entra.'],
      ['b', 'Largura', 'Meça a altura do retentor de face a face, sem apertar a borracha.']],
    tips: ['Segundo lábio sem mola é o guarda-pó: peça perfil BASL (ou AS).', 'Externo de borracha (BA) veda melhor em alumínio; externo metálico (B1, B2) fica mais firme.', 'A mola fica sempre voltada para o lado do óleo.', 'Calor acima de 100 °C ou fluido agressivo: peça em FKM (Viton).', 'Eixo com sulco: use luva de reparo ou monte o retentor 1 a 2 mm deslocado.']
  },
  cru: {
    tools: ['Paquímetro', 'Saca-cruzeta ou morsa', 'Martelo de borracha'],
    steps: [['D', 'Diâmetro da capa', 'Com a cruzeta fora do cardan, meça o diâmetro externo do copo (capa de agulhas).'],
      ['L', 'Comprimento', 'Com duas capas opostas encaixadas até o fundo, meça de ponta a ponta, por fora das capas.']],
    tips: ['Meça os dois pares de capas: há cruzetas mistas (ex.: 1330 × 1350) com capas diferentes.', 'Observe a trava: anel elástico por fora (no garfo), por dentro (na capa), ou presilha com parafuso.', 'Veja se tem graxeira e onde: no centro, na capa ou sem graxeira (selada).', 'Em polegada: 27 mm = 1-1/16″, 30,2 mm = 1-3/16″, 34,9 mm = 1-3/8″.']
  },
  tri: {
    tools: ['Paquímetro', 'Alicate de anel elástico', 'Caneta para marcar'],
    steps: [['n', 'Número de estrias', 'Conte os dentes do furo central. Marque um dente com caneta para não se perder.'],
      ['R', 'Diâmetro do rolete', 'Meça o rolete por fora, no ponto de maior diâmetro.'],
      ['W', 'Largura do rolete', 'Meça de uma face à outra do rolete.'],
      ['E', 'Diâmetro sobre as estrias', 'Meça a ponta do semieixo por cima dos dentes (ou o furo da trizeta nas pontas dos dentes).']],
    tips: ['Trizetas não seguem norma única: confira também a aplicação do veículo e o lado (roda ou câmbio).', 'O diâmetro interno da tulipa, onde os roletes correm, deve ser um pouco maior que o rolete.', 'Rolete esférico ou cilíndrico? Observe o perfil: separa modelos com a mesma medida.', 'Cadastre as trizetas que você vende na aba Estoque: o app passa a encontrá-las por medida.']
  },
  man: {
    tools: ['Paquímetro', 'Trena', 'Esquadro'],
    steps: [['d', 'Diâmetro do eixo', 'Meça o eixo ou o furo do rolamento. O código do rolamento dá o furo: UC205 → 05 × 5 = 25 mm.'],
      ['H', 'Altura do centro', 'Meça da base até o topo do eixo e subtraia metade do diâmetro do eixo.'],
      ['J', 'Distância entre furos', 'Meça da borda de um furo até a mesma borda do outro furo: isso é a distância de centro a centro.']],
    tips: ['Flange (UCF, UCFL): L é o lado ou o comprimento total; J é a distância entre furos do mesmo lado.', 'O número do corpo vem fundido na peça (P205, F205, FL205).', 'Furo em polegada: UC205-16 = 1″ (o número depois do traço é em dezesseis avos de polegada).', 'Caixa SN: o eixo passa por uma bucha de fixação; d é o eixo, não o furo do rolamento.']
  },
  sel: {
    tools: ['Paquímetro', 'Régua de profundidade'],
    steps: [['d1', 'Diâmetro do eixo', 'Meça o eixo ou o furo da parte que gira.'],
      ['D', 'Diâmetro da sede', 'Meça por fora a peça fixa (sede ou contraface), com o anel O ou o copo de borracha.'],
      ['L', 'Comprimento de trabalho', 'Do início da parte que gira até a face de trás da sede, com a mola comprimida como estava montada.']],
    tips: ['Identifique o tipo: mola cônica única, fole de borracha, multimolas ou cartucho.', 'Faces: carvão × cerâmica (água limpa), SiC × SiC (abrasivos), metal duro (alta pressão).', 'Mola cônica tem sentido de giro (direita ou esquerda): confira antes de montar.', 'Anote marca, modelo e potência da bomba: ajuda a confirmar o selo.']
  },
  cor: {
    tools: ['Paquímetro', 'Fita métrica flexível (de costura)', 'Giz'],
    steps: [['W', 'Largura do topo', 'Meça a parte mais larga da correia.'],
      ['H', 'Altura', 'Meça a espessura, do dorso até a ponta do V.'],
      ['P', 'Perímetro externo', 'Passe a fita métrica por fora, em volta da correia esticada. Se medir por dentro, some 2 × π × altura.']],
    tips: ['Poly-V: conte as nervuras e meça a largura total. O app calcula o passo (PK = 3,56 mm) e monta o código, ex.: 6PK1045.', 'Dentada: conte os dentes (marque um com giz) e meça 10 dentes de centro a centro; passo = medida ÷ 10.', 'Correia velha estica até 2%: arredonde para baixo e confira o código impresso no dorso.', 'Em jogo de correias no mesmo eixo, troque todas juntas.'],
    table: [['Perfil', 'Largura × altura'], [['Z', '10 × 6 mm'], ['A', '13 × 8 mm'], ['B', '17 × 11 mm'], ['C', '22 × 14 mm'], ['D', '32 × 19 mm'], ['E', '38 × 23 mm'], ['SPZ / 3V', '10 × 8 mm'], ['SPA', '13 × 10 mm'], ['SPB / 5V', '16 × 13 mm'], ['SPC', '22 × 18 mm'], ['8V', '25 × 23 mm']]]
  },
  buc: {
    tools: ['Paquímetro', 'Chave de gancho (porca KM)'],
    steps: [['d1', 'Diâmetro do eixo', 'A bucha de fixação é escolhida pelo eixo; o furo do rolamento é maior e cônico.'],
      ['B1', 'Largura', 'Meça a bucha de ponta a ponta, sem a porca.']],
    tips: ['Rolamento com K no código usa bucha H: 12xx K → H2xx; 13xx K, 22xx K e 222xx K → H3xx; 23xx K e 223xx K → H23xx.', 'Taper-Lock: o número na face (ex.: 2012) é o tamanho. Meça o eixo para o furo e o rasgo de chaveta.', 'Autolubrificante: meça interno, externo e comprimento. 2015 DU = 20 × 23 × 15 mm.']
  }
};
const renderGuide = () => {
  $('#herofig').innerHTML = FIG.draw('caliper', {}, {}, null, 'Paquímetro medindo o diâmetro externo de um rolamento');
  $('#mcats').innerHTML = CATS.map(c => chip(c.key, c.name, c.key === st.mcat)).join('');
  const c = st.mcat, C = CAT[c], G = GUIDE[c], K = C.kinds[0], fields = fieldsOf(c, K.key);
  const L = labels(fields, {});
  for (const f of fields) if (f.u === 'n') L[f.k] = `${f.n} = ${COUNT[f.k] || ''}`;
  let h = `<div class="gintro"><h2>${esc(C.name)}</h2><p>${esc(C.intro)}</p></div><div class="tools">${G.tools.map(t => `<span>${esc(t)}</span>`).join('')}</div>`;
  h += G.steps.map(([k, t, d], i) => `<div class="step"><div class="figcard"><div class="fig">${FIG.draw(K.fig, L, {}, k, `Onde medir ${t.toLowerCase()}`)}</div></div><div><h3><b>${i + 1}</b>${esc(t)} (${esc(fields.find(f => f.k === k)?.n || k)})</h3><p>${esc(d)}</p></div></div>`).join('');
  h += `<div class="step"><div><h3>Dicas</h3></div><ul class="tips">${G.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
  if (G.table) h += `<div class="tbl"><table><thead><tr>${G.table[0].map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${G.table[1].map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  h += `<p><button type="button" class="solid" data-go="${c}">Buscar ${esc(C.name.toLowerCase())} pela medida</button></p>`;
  $('#guide').innerHTML = h;
};
$('#mcats').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; st.mcat = b.dataset.c; save(); renderGuide(); });
$('#guide').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return; st.cat = b.dataset.go; save(); location.hash = 'buscar'; });

/* ---------- Estoque ---------- */
let lastDel = null;
const renderMineForm = () => {
  if (!CAT[st.ncat]) st.ncat = 'tri';
  $('#ccat').innerHTML = CATS.map(c => `<option value="${c.key}">${esc(c.name)}</option>`).join('');
  $('#ccat').value = st.ncat;
  const C = CAT[st.ncat], nk = st.kind['n-' + st.ncat] && kindOf(st.ncat, st.kind['n-' + st.ncat]) ? st.kind['n-' + st.ncat] : C.kinds[0].key;
  $('#ckind').innerHTML = C.kinds.map(K => `<option value="${K.key}">${esc(K.name)}</option>`).join('');
  $('#ckind').value = nk;
  $('#cfields').innerHTML = fieldsOf(st.ncat, nk).map(f => `<label class="fld" for="n-${f.k}"><span class="fl"><b>${esc(f.n)}</b>${esc(f.t)}</span><span class="fi"><input id="n-${f.k}" data-k="${f.k}" inputmode="${f.u === 'n' ? 'numeric' : st.unit === 'pol' ? 'text' : 'decimal'}" placeholder="${f.u === 'n' ? '0' : st.unit === 'pol' ? '1-1/8' : '0,0'}"><i>${f.u === 'n' ? 'qtd' : st.unit === 'pol' ? 'pol' : 'mm'}</i></span></label>`).join('');
};
const renderMine = () => {
  renderMineForm();
  $('#mycount').textContent = custom.length ? `(${custom.length})` : '';
  $('#mylist').innerHTML = custom.length ? custom.slice().reverse().map(it => rowHTML(it)).join('') : '<p class="empty">Nenhuma peça cadastrada ainda. Exemplo: uma trizeta com 22 estrias e rolete de 34,9 mm.</p>';
  $('#about').textContent = `${ITEMS.length} peças no catálogo de fábrica${custom.length ? ` e ${custom.length} no seu estoque` : ''}.`;
  $('#bdown').hidden = embedded;
};
const delMine = id => {
  const i = custom.findIndex(x => x.id === id); if (i < 0) return;
  lastDel = [i, custom[i]]; custom.splice(i, 1); saveCustom(); renderMine();
  toast('Peça excluída', 'Desfazer', () => { custom.splice(lastDel[0], 0, lastDel[1]); saveCustom(); renderMine(); });
};
$('#ccat').addEventListener('change', e => { st.ncat = e.target.value; save(); renderMineForm(); });
$('#ckind').addEventListener('change', e => { st.kind['n-' + st.ncat] = e.target.value; save(); renderMineForm(); });
$('#cform').addEventListener('submit', e => {
  e.preventDefault();
  const c = $('#ccat').value, k = $('#ckind').value, dims = {};
  for (const f of fieldsOf(c, k)) { const v = parse($('#n-' + f.k).value, f); if (v != null) dims[f.k] = +v.toFixed(3); }
  const code = $('#ccode').value.trim();
  if (!code) { $('#ccode').focus(); return; }
  if (!Object.keys(dims).length) { toast('Digite pelo menos uma medida'); $('#cfields input')?.focus(); return; }
  custom.push({ id: 'u' + Date.now().toString(36), cat: c, kind: k, code, dims, note: $('#cnote').value.trim(), mine: true });
  saveCustom(); $('#ccode').value = ''; $('#cnote').value = ''; renderMine(); toast('Salvo no estoque');
});
const importList = text => {
  let arr; try { arr = JSON.parse(text); } catch { toast('Backup inválido: não é JSON'); return; }
  if (!Array.isArray(arr)) { toast('Backup inválido'); return; }
  let n = 0;
  for (const x of arr) {
    if (!x || !CAT[x.cat] || !kindOf(x.cat, x.kind) || typeof x.code !== 'string' || !x.dims || typeof x.dims !== 'object') continue;
    const dims = {}; for (const f of fieldsOf(x.cat, x.kind)) { const v = Number(x.dims[f.k]); if (isFinite(v) && v > 0) dims[f.k] = v; }
    if (!Object.keys(dims).length) continue;
    const id = typeof x.id === 'string' && /^u[\w]+$/.test(x.id) ? x.id : 'u' + Date.now().toString(36) + n;
    if (custom.some(y => y.id === id)) continue;
    custom.push({ id, cat: x.cat, kind: x.kind, code: x.code.slice(0, 80), dims, note: String(x.note || '').slice(0, 200), mine: true }); n++;
  }
  saveCustom(); renderMine(); toast(n ? `${n} peças importadas` : 'Nada novo para importar');
};
$('#bcopy').addEventListener('click', () => copy(JSON.stringify(custom)));
$('#bdown').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(custom, null, 1)], { type: 'application/json' }));
  a.download = 'medida-certa-estoque.json'; document.body.append(a); a.click(); a.remove();
});
$('#bfile').addEventListener('change', async e => { const f = e.target.files[0]; if (f) importList(await f.text()); e.target.value = ''; });
$('#bimp').addEventListener('click', () => { const t = $('#bpaste').value.trim(); if (t) { importList(t); $('#bpaste').value = ''; } });

/* ---------- navegação ---------- */
const TABS = ['buscar', 'catalogo', 'medir', 'mais'];
function route() {
  const t = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'buscar';
  for (const x of TABS) $('#v-' + x).hidden = x !== t;
  $$('#tabs a').forEach(a => (a.dataset.tab === t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  closeSheet();
  if (t === 'buscar') renderSearch();
  if (t === 'catalogo') renderCatalog();
  if (t === 'medir') renderGuide();
  if (t === 'mais') renderMine();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
renderUnits();
route();

if (!embedded && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch { /* sem cache offline */ }
}
}

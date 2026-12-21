// Interface do Brasa: liga a máquina emulada à página.
import { Machine, STAGES } from './machine.js';
import { byteSource } from './disc.js';
import { isXEX, titleIdText, regionText } from './xex.js';
import { isELF } from './elf.js';
import { disasm } from './disasm.js';
import { DISCO_TESTE, AUTOTESTE, ESPERADO, bytes } from './assets.js';

{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hex = (v, n = 8) => (v >>> 0).toString(16).toUpperCase().padStart(n, '0');
  const kb = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B';

  const canvas = $('screen');
  const ctx = canvas.getContext('2d');
  let image = null;

  const STATE_LABEL = {
    pending: 'aguardando', ok: 'ok', skip: 'não precisa', fail: 'falhou', blocked: 'bloqueada',
    missing: 'não existe ainda', partial: 'parcial', ready: 'pronta', running: 'rodando',
  };

  // ---- máquina --------------------------------------------------------
  const machine = new Machine({
    onPresent(mem, addr, w, h) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; image = null; }
      if (!image) image = ctx.createImageData(w, h);
      mem.read(addr, w * h * 4, new Uint8Array(image.data.buffer));
      ctx.putImageData(image, 0, 0);
      frameCount++;
      if (!shown) { $('idle').hidden = true; shown = true; }
    },
    onConsole(text) { log(text, 'out'); },
    onLog(msg, kind) { log(msg + '\n', kind === 'info' ? 'sys' : kind); },
    onStage(id, state, detail) { renderStage(id, state, detail); },
  });

  $('engine').textContent = machine.useJit ? 'Recompilador para JavaScript ativo' : 'Interpretador (esta página não permite recompilar)';

  // ---- console --------------------------------------------------------
  const logEl = $('log');
  let logLen = 0;
  function log(text, kind = 'out') {
    const span = document.createElement('span');
    if (kind !== 'out') span.className = kind;
    span.textContent = text;
    logEl.append(span);
    logLen += text.length;
    while (logLen > 60000 && logEl.firstChild) { logLen -= logEl.firstChild.textContent.length; logEl.firstChild.remove(); }
    logEl.scrollTop = logEl.scrollHeight;
  }
  $('clear-log').onclick = () => { logEl.textContent = ''; logLen = 0; };

  // ---- etapas do boot -------------------------------------------------
  const stagesEl = $('stages');
  stagesEl.innerHTML = STAGES.map(([id, title], i) =>
    `<li id="stage-${id}" class="pending"><span class="n">${i + 1}</span><span class="t">${esc(title)}</span><span class="s">${STATE_LABEL.pending}</span><span class="d">Abra um disco para começar.</span></li>`).join('');
  function renderStage(id, state, detail) {
    const li = $('stage-' + id);
    if (!li) return;
    li.className = state;
    li.querySelector('.s').textContent = STATE_LABEL[state] || state;
    li.querySelector('.d').textContent = detail || (state === 'pending' ? 'Aguardando as etapas anteriores.' : '');
  }

  // ---- tela ociosa / erros ---------------------------------------------
  let shown = false;
  function idle(title, text, error = false) {
    $('idle-title').textContent = title;
    $('idle-text').textContent = text;
    $('idle').classList.toggle('error', error);
    $('idle').hidden = false;
    shown = false;
  }

  // ---- loop principal --------------------------------------------------
  let running = false;
  let lastBoot = null;
  let frameCount = 0, instrCount = 0, lastStat = performance.now(), lastFrame = 0;

  function setRunning(on) {
    running = on && !machine.cpu.halted;
    $('pause').textContent = running ? 'Pausar' : 'Continuar';
    $('pause').disabled = !machine.program || machine.cpu.halted;
    $('reset').disabled = !lastBoot;
    $('st-state').textContent = machine.cpu.halted ? (machine.exited !== null ? 'terminou' : 'parado') : running ? 'rodando' : 'pausado';
    if (running) renderStage('cpu', 'running', machine.useJit ? 'Recompilador para JavaScript ativo' : 'Interpretador');
    refreshCPU();
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (running) {
      if (now - lastFrame >= 31) {
        lastFrame = now;
        try {
          instrCount += machine.runFor(26);
        } catch (e) {
          showCrash(e);
        }
        if (machine.cpu.halted) setRunning(false);
      }
    }
    if (now - lastStat >= 1000) {
      const dt = (now - lastStat) / 1000;
      $('st-fps').textContent = Math.round(frameCount / dt);
      $('st-mips').textContent = (instrCount / dt / 1e6).toFixed(instrCount / dt < 1e7 ? 1 : 0);
      $('st-mem').textContent = (machine.mem.usedBytes / 1048576).toFixed(1);
      frameCount = 0; instrCount = 0; lastStat = now;
      if (running && currentTab === 'cpu') refreshCPU();
    }
  }
  requestAnimationFrame(tick);

  function showCrash(e) {
    running = false;
    const where = e.pc !== undefined ? ` em 0x${hex(e.pc)}` : '';
    log(`Erro na CPU${where}: ${e.message}\n`, 'err');
    idle('O programa travou', `${e.message}${where}. Veja as abas CPU e Console.`, true);
    setRunning(false);
  }

  // ---- carregar programas ---------------------------------------------
  async function bootDisc(src, label) {
    running = false;
    idle('Lendo o disco…', label);
    resetDiscPanel();
    let disc, xexEntry;
    try {
      ({ disc, xexEntry } = await machine.openDisc(src));
    } catch (e) {
      idle('Não consegui ler este disco', e.message, true);
      log(e.message + '\n', 'err');
      return;
    }
    renderFiles(disc, []);
    idle('Lendo o executável…', 'default.xex');
    const data = await disc.readFile(xexEntry, 256 * 1024 * 1024);
    await bootXex(data, 'default.xex', true, label);
  }

  async function bootXex(data, name, fromDisc, label) {
    let info;
    try {
      info = machine.inspectXEX(data);
      renderXexInfo(info, name, label, data.length);
    } catch (e) { /* bootXEX mostra o erro */ }
    try {
      machine.bootXEX(data, name, fromDisc);
    } catch (e) {
      log(e.message + '\n', 'err');
      const what = info?.exec ? `Título ${titleIdText(info.exec.titleId)}` : name;
      idle('Este jogo ainda não liga no Brasa', `${what}: ${e.message}`, true);
      setRunning(false);
      return;
    }
    lastBoot = () => bootXex(data, name, fromDisc, label);
    startProgram();
  }

  function bootElf(data, name) {
    try {
      machine.bootELF(data, name);
    } catch (e) {
      idle('Não consegui carregar', e.message, true);
      return;
    }
    renderElfInfo(name, data.length);
    lastBoot = () => bootElf(data, name);
    startProgram();
  }

  function startProgram() {
    idle('Ligando…', 'Executando o código PowerPC');
    log(`Iniciando ${machine.program.name}\n`, 'sys');
    lastFrame = 0;
    setRunning(true);
  }

  $('test-disc').onclick = () => bootDisc(byteSource(bytes(DISCO_TESTE)), 'Disco de teste do Brasa (Entrega Expressa)');
  $('pause').onclick = () => setRunning(!running);
  $('reset').onclick = () => { if (lastBoot) lastBoot(); };

  $('file').onchange = async (ev) => {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    log(`Arquivo escolhido: ${file.name} (${kb(file.size)})\n`, 'sys');
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    if (isXEX(head)) {
      if (file.size > 256 * 1024 * 1024) { idle('Arquivo grande demais', 'XEX com mais de 256 MB', true); return; }
      return bootXex(new Uint8Array(await file.arrayBuffer()), file.name, false, file.name);
    }
    if (isELF(head)) return bootElf(new Uint8Array(await file.arrayBuffer()), file.name);
    return bootDisc(byteSource(file), file.name);
  };

  // ---- painel do disco --------------------------------------------------
  function resetDiscPanel() {
    $('disc-title').textContent = 'Lendo…';
    $('disc-info').innerHTML = '';
    $('imports').innerHTML = '<p class="muted">—</p>';
  }

  function infoRows(rows) {
    $('disc-info').innerHTML = rows.filter((r) => r[1] !== undefined).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  }

  function renderXexInfo(x, name, label, size) {
    $('disc-title').textContent = label || name;
    const fmt = x.format || {};
    const enc = fmt.encryption === 1 ? 'sim (chave do console)' : 'não';
    const comp = ['nenhuma', 'básica', 'LZX', 'delta'][fmt.compression ?? 0] ?? '?';
    const ver = x.exec ? `${x.exec.version >>> 28}.${(x.exec.version >>> 24) & 15}.${(x.exec.version >>> 8) & 0xFFFF}.${x.exec.version & 0xFF}` : undefined;
    infoRows([
      ['ID do título', x.exec ? titleIdText(x.exec.titleId) : '—'],
      ['Disco', x.exec ? `${x.exec.discNumber} de ${x.exec.discCount}` : undefined],
      ['Versão', ver],
      ['ID da mídia', x.exec ? hex(x.exec.mediaId) : undefined],
      ['Executável original', x.peName],
      ['Tamanho do XEX', kb(size)],
      ['Imagem na memória', x.security ? kb(x.security.imageSize) : undefined],
      ['Carrega em', '0x' + hex(x.base)],
      ['Ponto de entrada', x.entry !== undefined ? '0x' + hex(x.entry) : undefined],
      ['Pilha', x.stackSize ? kb(x.stackSize) : undefined],
      ['Criptografia', enc],
      ['Compressão', comp],
      ['Regiões', x.security ? regionText(x.security.region) : undefined],
      ['Recursos embutidos', x.resources?.length ? x.resources.map((r) => r.name).join(', ') : undefined],
    ]);
    const libs = x.imports || [];
    const max = Math.max(1, ...libs.map((l) => l.records.length));
    $('imports').innerHTML = libs.length
      ? libs.map((l) => `<div class="lib"><div style="flex:1"><b>${esc(l.name)}</b> <span class="muted">versão ${esc(l.version)}</span><div class="bar"><i style="width:${(l.records.length / max) * 100}%"></i></div></div><span class="mono">${l.records.length} importações</span></div>`).join('')
      : '<p class="muted">Este executável não importa funções do sistema.</p>';
  }

  function renderElfInfo(name, size) {
    $('disc-title').textContent = name;
    infoRows([['Formato', 'ELF PowerPC (homebrew)'], ['Tamanho', kb(size)], ['Ponto de entrada', '0x' + hex(machine.program.entry)]]);
    $('imports').innerHTML = '<p class="muted">Programas ELF do Brasa usam chamadas diretas ao emulador.</p>';
    $('files').innerHTML = '<li class="muted">Arquivo avulso, sem disco.</li>';
    $('path').textContent = '/';
  }

  async function renderFiles(disc, stack) {
    const dir = stack[stack.length - 1];
    $('path').textContent = '/' + stack.map((e) => e.name).join('/');
    let entries;
    try { entries = await disc.list(dir); } catch (e) { $('files').innerHTML = `<li class="muted">${esc(e.message)}</li>`; return; }
    entries.sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
    const items = [];
    if (stack.length) items.push(`<li><button class="dir" data-up="1"><span>.. (voltar)</span><span></span></button></li>`);
    entries.forEach((e, i) => items.push(`<li><button class="${e.dir ? 'dir' : ''}" data-i="${i}"><span>${esc(e.name)}${e.dir ? '/' : ''}</span><span>${e.dir ? 'pasta' : kb(e.size)}</span></button></li>`));
    $('files').innerHTML = items.join('') || '<li class="muted">Pasta vazia.</li>';
    $('files').onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.up) return renderFiles(disc, stack.slice(0, -1));
      const e = entries[+b.dataset.i];
      if (e.dir) renderFiles(disc, [...stack, e]);
    };
  }

  // ---- painel da CPU ----------------------------------------------------
  let prevRegs = null;
  function refreshCPU() {
    if (currentTab !== 'cpu') return;
    const c = machine.cpu;
    const regs = [];
    const now = [];
    for (let i = 0; i < 32; i++) {
      const v = hex(c.hi[i]) + hex(c.lo[i]);
      now.push(v);
      regs.push(`<div class="${prevRegs && prevRegs[i] !== v ? 'chg' : ''}"><b>r${i}</b><span>${v}</span></div>`);
    }
    regs.push(`<div><b>pc</b><span>${hex(c.pc)}</span></div>`, `<div><b>lr</b><span>${hex(c.lr)}</span></div>`,
      `<div><b>ctr</b><span>${hex(c.ctrH)}${hex(c.ctr)}</span></div>`, `<div><b>cr</b><span>${hex(c.cr)}</span></div>`,
      `<div><b>xer</b><span>${hex(c.xer)}</span></div>`, `<div><b>instr.</b><span>${c.icount.toLocaleString('pt-BR')}</span></div>`);
    for (let i = 0; i < 8; i++) regs.push(`<div><b>f${i}</b><span>${fmtF(c.f[i])}</span></div>`);
    $('regs').innerHTML = regs.join('');
    prevRegs = now;
    const lines = [];
    for (let k = -6; k <= 9; k++) {
      const a = (c.pc + k * 4) >>> 0;
      const ins = machine.mem.r32(a);
      const t = `${hex(a)}  ${hex(ins)}  ${disasm(ins, a)}`;
      lines.push(k === 0 ? `<span class="cur">${esc(t)}</span>` : esc(t));
    }
    $('dis').innerHTML = lines.join('\n');
    if (machine.jit) {
      const fb = [...machine.jit.fallbacks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => `${k} (${n}×)`).join(', ');
      $('jit-stats').textContent = `${machine.jit.blocks} blocos compilados, ${machine.jit.compiledInstr} instruções traduzidas.` + (fb ? ` Mais usadas pelo interpretador dentro dos blocos (opcode): ${fb}.` : '');
    } else $('jit-stats').textContent = 'Recompilador indisponível nesta página: usando o interpretador.';
  }
  function fmtF(x) { return Number.isInteger(x) && Math.abs(x) < 1e15 ? String(x) : x.toPrecision(8); }

  $('step').onclick = () => {
    if (!machine.program) return;
    setRunning(false);
    try { machine.step(); } catch (e) { showCrash(e); }
    refreshCPU();
  };
  $('step-many').onclick = () => {
    if (!machine.program) return;
    setRunning(false);
    try { for (let i = 0; i < 100 && !machine.cpu.halted; i++) machine.cpu.run(1000); } catch (e) { showCrash(e); }
    refreshCPU();
  };

  // ---- abas ---------------------------------------------------------------
  let currentTab = 'boot';
  function showTab(name) {
    currentTab = name;
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
    for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== 'tab-' + name;
    if (name === 'cpu') refreshCPU();
  }
  document.querySelector('.tabs').onclick = (ev) => {
    const b = ev.target.closest('button[data-tab]');
    if (b) showTab(b.dataset.tab);
  };
  window.claude?.hot?.snapshot?.(() => ({ tab: currentTab }));
  const startTab = (d) => { if (d?.tab) showTab(d.tab); };
  if (window.claude?.hot?.ready) window.claude.hot.ready(startTab); else startTab(window.claude?.hot?.data);

  // ---- controles ------------------------------------------------------------
  const held = new Map(); // pointerId -> bit
  const keyBits = { ArrowUp: 1, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 8, KeyZ: 16, Space: 16, KeyX: 32, Enter: 64 };
  let keys = 0;
  function sync() {
    let b = keys;
    for (const v of held.values()) b |= v;
    machine.buttons = b;
    machine.latched |= b;
    for (const el of document.querySelectorAll('.pad button')) el.classList.toggle('on', (b & +el.dataset.btn) !== 0);
  }
  const pad = $('pad');
  pad.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button[data-btn]');
    if (!b) return;
    e.preventDefault();
    b.setPointerCapture?.(e.pointerId);
    held.set(e.pointerId, +b.dataset.btn);
    sync();
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, (e) => { held.delete(e.pointerId); sync(); });
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (!keyBits[e.code] || e.target.closest('input, textarea')) return;
    if (running) e.preventDefault();
    keys |= keyBits[e.code];
    sync();
  });
  addEventListener('keyup', (e) => { if (keyBits[e.code]) { keys &= ~keyBits[e.code]; sync(); } });
  addEventListener('blur', () => { keys = 0; held.clear(); sync(); });

  // ---- autoteste ------------------------------------------------------------
  $('run-test').onclick = async () => {
    const btn = $('run-test');
    btn.disabled = true;
    const rows = $('test-rows');
    const names = { ints: 'Inteiros 32/64 bits', algo: 'Algoritmos', float: 'Ponto flutuante' };
    rows.innerHTML = Object.keys(AUTOTESTE).map((k) => `<tr><td>${names[k]}</td><td id="t-${k}-0">…</td><td id="t-${k}-1">…</td></tr>`).join('');
    for (const k of Object.keys(AUTOTESTE)) {
      for (const jit of [false, true]) {
        const cell = $(`t-${k}-${jit ? 1 : 0}`);
        if (jit && !machine.useJit) { cell.textContent = 'indisponível'; continue; }
        cell.textContent = 'rodando…';
        await new Promise((r) => setTimeout(r, 30));
        let out = '';
        const m = new Machine({ onConsole: (t) => { out += t; } });
        m.useJit = jit;
        m.bootELF(bytes(AUTOTESTE[k]), k);
        const t0 = performance.now();
        try {
          while (!m.cpu.halted && performance.now() - t0 < 60000) {
            m.runFor(40);
            await new Promise((r) => setTimeout(r, 0));
          }
        } catch (e) { out += '\nERRO: ' + e.message; }
        const ms = performance.now() - t0;
        const ok = out === ESPERADO[k];
        cell.className = ok ? 'pass' : 'failx';
        cell.textContent = ok ? 'igual ao qemu' : 'DIFERENTE';
        const speed = document.createElement('small');
        speed.textContent = `${(m.cpu.icount / ms / 1000).toFixed(0)} MIPS`;
        cell.append(speed);
        if (!ok) log(`Autoteste ${k} (${jit ? 'recompilador' : 'interpretador'}) diferente:\n${out}\n`, 'err');
      }
    }
    btn.disabled = false;
  };

  setRunning(false);
}

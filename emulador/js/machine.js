// A máquina emulada: junta memória, CPU, recompilador, kernel e o boot.

import { Memory } from './memory.js';
import { CPU } from './cpu.js';
import { JIT, jitAvailable } from './jit.js';
import { Kernel } from './kernel.js';
import { loadELF, isELF, parseELF } from './elf.js';
import { isXEX, parseXEX, buildImage, linkImports, XexLoadError } from './xex.js';
import { Disc } from './disc.js';

// Etapas do boot, na ordem. O estado de cada uma aparece na tela.
export const STAGES = [
  ['disc', 'Ler o disco (sistema de arquivos XDVDFS)'],
  ['header', 'Ler o executável (cabeçalho XEX2)'],
  ['decrypt', 'Decifrar o código (AES)'],
  ['decompress', 'Descomprimir (LZX)'],
  ['load', 'Carregar o programa na memória'],
  ['imports', 'Ligar as funções do sistema (kernel)'],
  ['cpu', 'Executar na CPU Xenon (PowerPC)'],
  ['gpu', 'Gráficos (GPU Xenos)'],
  ['audio', 'Áudio (XMA)'],
];

export class Machine {
  constructor(hooks = {}) {
    this.hooks = hooks;
    this.mem = new Memory(640);
    this.cpu = new CPU(this.mem);
    this.kernel = new Kernel(this);
    this.useJit = jitAvailable();
    this.jit = this.useJit ? new JIT(this.cpu) : null;
    this.cpu.onSyscall = (c, ins, pc) => this.kernel.syscall(c, ins, pc ?? c.pc);
    this.cpu.onTrap = (c, ins, pc) => {
      this.log(`Trap em 0x${(pc >>> 0).toString(16)} (o programa pediu para parar)`, 'warn');
      c.halted = true;
    };
    this.buttons = 0;
    this.latched = 0; // botões apertados desde a última leitura (um toque rápido não se perde)
    this.stages = {};
    this.program = null;
    this.exited = null;
    this.frames = 0;
  }

  log(msg, kind = 'info') {
    this.hooks.onLog?.(msg, kind);
  }

  console(bytes) {
    this.hooks.onConsole?.(new TextDecoder().decode(bytes));
  }

  present(addr, w, h) {
    this.frames++;
    if (w === 0 || h === 0 || w > 1920 || h > 1080) return;
    this.hooks.onPresent?.(this.mem, addr >>> 0, w, h);
  }

  exit(code) {
    this.exited = code;
    this.cpu.halted = true;
    this.log(`O programa terminou (código ${code}).`, code === 0 ? 'ok' : 'warn');
  }

  stage(id, state, detail = '') {
    this.stages[id] = { state, detail };
    this.hooks.onStage?.(id, state, detail);
  }

  resetState() {
    this.mem.reset();
    this.cpu.reset();
    this.jit?.reset();
    this.kernel.reset();
    this.exited = null;
    this.frames = 0;
    this.latched = 0;
    this.program = null;
    this.stages = {};
    for (const [id] of STAGES) this.stage(id, 'pending');
  }

  // Prepara a pilha e os registradores iniciais de um título.
  setupThread(entry, stackSize = 256 * 1024) {
    const top = 0x70000000;
    this.mem.fill(top - stackSize, stackSize, 0);
    this.cpu.pc = entry >>> 0;
    this.cpu.setU32(1, top - 0x100);
    this.cpu.setU32(12, entry >>> 0);
    this.cpu.msr = 0x9032;
  }

  bootELF(bytes, name = 'programa.elf') {
    this.resetState();
    this.stage('disc', 'skip', 'Arquivo avulso, sem disco');
    try {
      const elf = parseELF(bytes);
      this.stage('header', 'ok', `ELF PowerPC ${elf.is64 ? '64' : '32'} bits (homebrew)`);
    } catch (e) {
      this.stage('header', 'fail', e.message);
      throw e;
    }
    this.stage('decrypt', 'skip', 'Não é criptografado');
    this.stage('decompress', 'skip', 'Não é comprimido');
    const info = loadELF(bytes, this.mem, this.cpu);
    this.stage('load', 'ok', `Entrada em 0x${info.entry.toString(16)}`);
    this.stage('imports', 'skip', 'Usa chamadas diretas do Brasa');
    this.stage('cpu', 'ready', this.useJit ? 'Recompilador para JavaScript ativo' : 'Interpretador');
    this.stage('gpu', 'partial', 'Imagem simples na memória (sem Xenos)');
    this.stage('audio', 'missing', 'Não emulado');
    this.program = { kind: 'elf', name, entry: info.entry };
    return this.program;
  }

  // Lê só os cabeçalhos de um XEX (para mostrar as informações).
  inspectXEX(bytes) {
    return parseXEX(bytes);
  }

  bootXEX(bytes, name = 'default.xex', fromDisc = false) {
    if (!fromDisc) {
      this.resetState();
      this.stage('disc', 'skip', 'Arquivo avulso, sem disco');
    }
    let x;
    try {
      x = parseXEX(bytes);
      const id = x.exec ? x.exec.titleId.toString(16).toUpperCase().padStart(8, '0') : '?';
      this.stage('header', 'ok', `Título ${id}, entrada em 0x${(x.entry >>> 0).toString(16)}`);
    } catch (e) {
      this.stage('header', 'fail', e.message);
      throw e;
    }
    let img;
    try {
      const enc = x.format?.encryption ?? 0;
      if (enc === 0) this.stage('decrypt', 'skip', 'Não é criptografado');
      img = buildImage(bytes, x);
      const comp = x.format?.compression ?? 0;
      this.stage('decompress', comp === 0 ? 'skip' : 'ok', comp === 0 ? 'Não é comprimido' : 'Compressão básica (blocos de zeros)');
    } catch (e) {
      if (e instanceof XexLoadError) {
        this.stage(e.stage, 'fail', e.message);
        if (e.stage === 'decrypt') this.stage('decompress', 'blocked', 'Depende da etapa anterior');
        for (const s of ['load', 'imports', 'cpu']) this.stage(s, 'blocked', 'Depende das etapas anteriores');
        this.stage('gpu', 'missing', 'Não emulada');
        this.stage('audio', 'missing', 'Não emulado');
      }
      this.program = { kind: 'xex', name, xex: x, failed: true };
      throw e;
    }
    this.mem.write(x.base, img);
    this.stage('load', 'ok', `${(img.length / 1024).toFixed(0)} KB em 0x${(x.base >>> 0).toString(16)}`);
    const linked = linkImports(x, this.mem, this.kernel);
    const libs = (x.imports || []).map((l) => l.name).join(', ');
    this.stage('imports', linked.length ? 'partial' : 'skip', linked.length ? `${linked.length} funções de ${libs}: viram chamadas não implementadas` : 'Nenhuma importação');
    this.setupThread(x.entry, x.stackSize || 256 * 1024);
    this.stage('cpu', 'ready', this.useJit ? 'Recompilador para JavaScript ativo' : 'Interpretador');
    this.stage('gpu', 'partial', 'Imagem simples na memória (sem Xenos)');
    this.stage('audio', 'missing', 'Não emulado');
    this.program = { kind: 'xex', name, xex: x, entry: x.entry };
    return this.program;
  }

  async openDisc(src) {
    this.resetState();
    let disc;
    try {
      disc = await Disc.open(src);
    } catch (e) {
      this.stage('disc', 'fail', e.message);
      throw e;
    }
    const xe = await disc.find('default.xex');
    if (!xe) {
      this.stage('disc', 'fail', 'O disco não tem default.xex na raiz');
      throw new Error('default.xex não encontrado no disco');
    }
    const size = xe.size < 1048576 ? `${Math.max(1, Math.round(xe.size / 1024))} KB` : `${(xe.size / 1048576).toFixed(1)} MB`;
    this.stage('disc', 'ok', `${disc.layout}; default.xex com ${size}`);
    return { disc, xexEntry: xe };
  }

  // Executa até um quadro ser apresentado ou o tempo acabar.
  runFor(ms) {
    const cpu = this.cpu;
    if (cpu.halted) return 0;
    const t0 = performance.now();
    let n = 0;
    cpu.stopReq = false;
    const engine = this.useJit ? this.jit : cpu;
    try {
      do {
        n += engine.run(50000);
      } while (!cpu.stopReq && !cpu.halted && performance.now() - t0 < ms);
    } catch (e) {
      cpu.halted = true;
      this.stage('cpu', 'fail', e.message);
      throw e;
    }
    return n;
  }

  step() {
    if (this.cpu.halted) return;
    this.cpu.step();
  }
}

export { isELF, isXEX };

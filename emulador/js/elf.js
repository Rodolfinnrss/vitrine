// Carregador de executáveis ELF PowerPC big-endian (32 ou 64 bits).
// Usado para programas caseiros (homebrew) e para os testes da CPU.

export function isELF(bytes) {
  return bytes.length > 16 && bytes[0] === 0x7F && bytes[1] === 0x45 && bytes[2] === 0x4C && bytes[3] === 0x46;
}

export function parseELF(bytes) {
  if (!isELF(bytes)) throw new Error('Não é um arquivo ELF');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const is64 = bytes[4] === 2;
  if (bytes[5] !== 2) throw new Error('ELF little-endian: o Xbox 360 é big-endian');
  const machine = dv.getUint16(18);
  if (machine !== 20 && machine !== 21) throw new Error('ELF não é PowerPC (máquina ' + machine + ')');
  const rd = (o) => is64 ? Number(dv.getBigUint64(o)) : dv.getUint32(o);
  const entry = rd(24);
  const phoff = rd(is64 ? 32 : 28);
  const flags = dv.getUint32(is64 ? 48 : 36);
  const phentsize = dv.getUint16(is64 ? 54 : 42);
  const phnum = dv.getUint16(is64 ? 56 : 44);
  const segs = [];
  for (let i = 0; i < phnum; i++) {
    const o = phoff + i * phentsize;
    const type = dv.getUint32(o);
    if (type !== 1) continue; // PT_LOAD
    let off, vaddr, filesz, memsz, pflags;
    if (is64) {
      pflags = dv.getUint32(o + 4);
      off = Number(dv.getBigUint64(o + 8));
      vaddr = Number(dv.getBigUint64(o + 16));
      filesz = Number(dv.getBigUint64(o + 32));
      memsz = Number(dv.getBigUint64(o + 40));
    } else {
      off = dv.getUint32(o + 4);
      vaddr = dv.getUint32(o + 8);
      filesz = dv.getUint32(o + 16);
      memsz = dv.getUint32(o + 20);
      pflags = dv.getUint32(o + 24);
    }
    segs.push({ off, vaddr, filesz, memsz, flags: pflags });
  }
  return { is64, entry, flags, segs, abi: is64 ? ((flags & 3) === 2 ? 2 : 1) : 0 };
}

// Carrega o ELF na memória e prepara a CPU. Retorna informações do programa.
export function loadELF(bytes, mem, cpu, opts = {}) {
  const elf = parseELF(bytes);
  let top = 0;
  for (const s of elf.segs) {
    if (s.vaddr + s.memsz > 0x100000000) throw new Error('Segmento fora do espaço de 32 bits');
    mem.fill(s.vaddr, s.memsz, 0);
    mem.write(s.vaddr, bytes.subarray(s.off, s.off + s.filesz));
    top = Math.max(top, s.vaddr + s.memsz);
  }
  let entry = elf.entry;
  let toc = 0;
  if (elf.abi === 1) {
    // ELFv1: a entrada aponta para um descritor (endereço do código, TOC)
    const d = entry;
    entry = mem.r32(d + 4);
    toc = mem.r32(d + 12);
  }
  const stackTop = opts.stackTop ?? 0x70000000;
  const stackSize = opts.stackSize ?? 1024 * 1024;
  mem.fill(stackTop - stackSize, stackSize, 0);
  cpu.pc = entry >>> 0;
  cpu.setU32(1, (stackTop - 256) >>> 0);
  cpu.setU32(2, toc);
  cpu.setU32(12, entry);
  return { entry, top, elf, heapStart: (Math.ceil(top / 65536) * 65536) >>> 0 };
}

#!/usr/bin/env python3
"""Empacota um ELF PowerPC de 32 bits em um XEX2 sem criptografia nem assinatura.

Uso: mkxex.py entrada.elf saida.xex [--sem-compressao]
"""
import struct, sys

src, dst = sys.argv[1:3]
raw = '--sem-compressao' in sys.argv
elf = open(src, 'rb').read()
u32 = lambda o: struct.unpack_from('>I', elf, o)[0]
u16 = lambda o: struct.unpack_from('>H', elf, o)[0]
assert elf[:6] == b'\x7fELF\x01\x02', 'esperava um ELF de 32 bits big-endian'

BASE, PAGE = 0x82000000, 0x10000
segs = [struct.unpack_from('>8I', elf, u32(28) + k * u16(42)) for k in range(u16(44))]
segs = [(va, elf[off:off + fs], ms) for t, off, va, _, fs, ms, _, _ in segs if t == 1]
filled = max(va + len(d) for va, d, _ in segs) - BASE
size = (max(va + ms for va, _, ms in segs) - BASE + PAGE - 1) // PAGE * PAGE
image = bytearray(size)
for va, d, _ in segs: image[va - BASE:va - BASE + len(d)] = d

sections = [struct.unpack_from('>10I', elf, u32(32) + k * u16(46)) for k in range(u16(48))]
names = sections[u16(50)][4]
name = lambda s: elf[names + s[0]:elf.index(b'\0', names + s[0])].decode()
imp = next(s for s in sections if name(s) == '.xeximports')
entries = [struct.unpack_from('>3I', elf, imp[4] + k) for k in range(0, imp[5], 12)]

LIBS = ['xboxkrnl.exe', 'xam.xex']
strings = b''.join(n.encode() + b'\0' * (4 - len(n) % 4) for n in LIBS)
libs = b''
for k in range(len(LIBS)):
    recs = [a for lib, slot, thunk in entries if lib == k for a in (slot, thunk)]
    libs += struct.pack('>I20sIIIHH', 40 + 4 * len(recs), b'', 0, 0x20000000, 0x20000000, k, len(recs)) + struct.pack(f'>{len(recs)}I', *recs)
imports = struct.pack('>III', 12 + len(strings) + len(libs), len(strings), len(LIBS)) + strings + libs

payload = bytes(image) if raw else bytes(image[:filled])
fmt = struct.pack('>IHH', 8, 0, 0) if raw else struct.pack('>IHHII', 16, 0, 1, filled, size - filled)
execution = struct.pack('>IIIIBBBBI', 0, 0, 0, 0x42524153, 0, 0, 1, 1, 0)

headers = [(0x000003FF, fmt), (0x00010100, u32(24)), (0x00010201, BASE), (0x000103FF, imports), (0x00020200, 0x40000), (0x00040006, execution)]
at = 24 + 8 * len(headers)
security_at = at
descriptors = b''.join(struct.pack('>I20s', 1 << 4 | 1, b'') for _ in range(size // PAGE))
security = struct.pack('>II256sIII20sI20s16s16sI20sIII', 0x184 + len(descriptors), size, b'', 0, 0x10000000, BASE, b'', len(LIBS), b'', b'', b'', 0, b'', 0xFFFFFFFF, 0xFFFFFFFF, size // PAGE) + descriptors
assert len(security) - len(descriptors) == 0x184
table, blobs = b'', security
for key, v in headers:
    if isinstance(v, bytes):
        table += struct.pack('>II', key, at + len(blobs)); blobs += v + b'\0' * (-len(v) % 4)
    else: table += struct.pack('>II', key, v)
data_at = (at + len(blobs) + 4095) // 4096 * 4096
head = struct.pack('>4sIIIII', b'XEX2', 1, data_at, 0, security_at, len(headers)) + table + blobs
open(dst, 'wb').write(head.ljust(data_at, b'\0') + payload)
print(f'{dst}: {data_at + len(payload)} bytes, imagem de {size // 1024} KB, {len(entries)} importações')

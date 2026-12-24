#!/usr/bin/env python3
"""Compara o interpretador com o QEMU, instrução por instrução.

Gera um programa PowerPC com milhares de casos (instrução + registradores
aleatórios), roda o mesmo binário nos dois e compara o estado final.
Uso: cpu_diff.py <run_elf> [casos por instrução] [semente]
"""
import random, struct, subprocess, sys, tempfile, os, collections

RUN, N = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 12
rnd = random.Random(int(sys.argv[3]) if len(sys.argv) > 3 else 360)

INTS = [0, 1, 2, 31, 32, 63, 64, 0x7F, 0x80, 0xFFFF, 0x7FFF, 0x8000, 0x7FFFFFFF, 0x80000000, 0xFFFFFFFF,
        0x100000000, 0x7FFFFFFFFFFFFFFF, 0x8000000000000000, 0xFFFFFFFFFFFFFFFF, 0xFFFFFFFF80000000]
F32 = [0, 0x80000000, 0x3F800000, 0xBF800000, 0x40490FDB, 0x7F800000, 0xFF800000, 0x7FC00000, 0x7F800001, 0xFFC12345,
       1, 0x80000001, 0x007FFFFF, 0x00800000, 0x7F7FFFFF, 0x4F000000, 0xCF000000, 0x4F800000, 0x3F000000, 0x3FC00000, 0xC0200000]
def i64(): return rnd.choice(INTS) if rnd.random() < .4 else rnd.getrandbits(64)
def f32(): return rnd.choice(F32) if rnd.random() < .4 else (rnd.getrandbits(1) << 31 | rnd.randint(96, 160) << 23 | rnd.getrandbits(23))
def f32d(w):
    e, f, s = w >> 23 & 255, w & 0x7FFFFF, w >> 31
    if e == 255: return s << 63 | 0x7FF << 52 | f << 29
    return struct.unpack('>Q', struct.pack('>d', struct.unpack('>f', struct.pack('>I', w))[0]))[0]
def f64():
    r = rnd.random()
    if r < .35: return f32d(f32())
    if r < .45: return rnd.choice([1, 0x8000000000000001, 0x000FFFFFFFFFFFFF, 0x7FEFFFFFFFFFFFFF, 0x43E0000000000000, 0xC3E0000000000000, 0x41DFFFFFFFC00000, 0x7FF0000000000001])
    return rnd.getrandbits(1) << 63 | rnd.randint(963, 1090) << 52 | rnd.getrandbits(52)
def vec():
    r = rnd.random()
    if r < .4: return b''.join(struct.pack('>I', f32()) for _ in range(4))
    if r < .6: return bytes(rnd.choice([0, 1, 0x7F, 0x80, 0xFF, 0xFE]) for _ in range(16))
    return rnd.randbytes(16)

g = lambda: f'{rnd.randint(3, 10)}'
f = lambda: f'{rnd.randint(1, 6)}'
s16 = lambda: str(rnd.choice([0, 1, -1, 32767, -32768, rnd.randint(-32768, 32767)]))
u16 = lambda: str(rnd.choice([0, 1, 65535, 32768, rnd.randint(0, 65535)]))
u5, u6, cr = (lambda: str(rnd.randint(0, 31))), (lambda: str(rnd.randint(0, 63))), (lambda: str(rnd.choice([0, 1, 5, 7])))

# (operandos, instruções comuns, instruções só de 64 bits, tipo dos operandos de ponto flutuante)
def dot(l): return [x + d for x in l for d in ('', '.')]
def oe(l): return [x + o + d for x in l for o in ('', 'o') for d in ('', '.')]
G = [
 ((g, g, g), oe('add addc adde subf subfc subfe mullw'.split()) + dot('mulhw mulhwu and andc or orc xor eqv nor nand slw srw sraw'.split()),
             oe(['mulld']) + dot('mulhd mulhdu sld srd srad'.split()), 'd'),
 ((g, g), oe('addze addme subfze subfme neg'.split()) + dot('cntlzw extsb extsh'.split()), dot('cntlzd extsw'.split()), 'd'),
 ((g, g, s16), ['addi', 'addis', 'addic', 'addic.', 'subfic', 'mulli'], [], 'd'),
 ((g, g, u16), ['ori', 'oris', 'xori', 'xoris', 'andi.', 'andis.'], [], 'd'),
 ((cr, g, g), ['cmpw', 'cmplw'], ['cmpd', 'cmpld'], 'd'),
 ((cr, g, s16), ['cmpwi'], ['cmpdi'], 'd'), ((cr, g, u16), ['cmplwi'], ['cmpldi'], 'd'),
 ((g, g, u5), dot(['srawi']), [], 'd'), ((g, g, u6), [], dot(['sradi']), 'd'),
 ((g, g, u5, u5, u5), dot(['rlwinm', 'rlwimi']), [], 'd'), ((g, g, g, u5, u5), dot(['rlwnm']), [], 'd'),
 ((g, g, u6, u6), [], dot('rldicl rldicr rldic rldimi'.split()), 'd'), ((g, g, g, u6), [], dot(['rldcl', 'rldcr']), 'd'),
 ((u5, u5, u5), 'crand cror crxor crnand crnor creqv crandc crorc'.split(), [], 'd'),
 ((cr, cr), ['mcrf'], [], 'd'), ((g,), ['mfcr', 'mfxer', 'mtxer'], [], 'd'),
 ((lambda: str(rnd.randint(0, 255)), g), ['mtcrf'], [], 'd'),
 # memória: r29 aponta para 128 bytes aleatórios, r27 é um deslocamento pequeno
 ((g, lambda: f'{rnd.randint(0, 60)}(29)'), 'lbz lhz lha lwz lbzu lhzu lhau lwzu stb sth stw stbu sthu stwu'.split(), [], 'd'),
 ((g, lambda: f'{rnd.randint(0, 28) * 4}(29)'), [], 'ld ldu lwa std stdu'.split(), 'd'),
 ((g, lambda: '29', lambda: '27'), 'lbzx lhzx lhax lwzx lbzux lhzux lhaux lwzux stbx sthx stwx stbux sthux stwux lwbrx lhbrx stwbrx sthbrx'.split(),
             'ldx ldux lwax lwaux stdx stdux'.split(), 'd'),
 ((lambda: str(rnd.randint(3, 6)), lambda: '29', lambda: str(rnd.randint(1, 16))), ['lswi', 'stswi'], [], 'd'),
 ((f, lambda: f'{rnd.randint(0, 60)}(29)'), 'lfs lfd lfsu lfdu stfs stfd stfsu stfdu'.split(), [], 's'),
 ((f, lambda: '29', lambda: '27'), 'lfsx lfdx lfsux lfdux stfsx stfdx stfsux stfdux stfiwx'.split(), [], 's'),
 ((f, f, f), dot('fadd fsub fmul fdiv'.split()), [], 'd'), ((f, f, f), 'fadds fsubs fmuls fdivs'.split(), [], 's'),
 ((f, f, f, f), 'fmadd fmsub fnmadd fnmsub fsel'.split(), [], 'd'), ((f, f, f, f), 'fmadds fmsubs fnmadds fnmsubs'.split(), [], 's'),
 ((f, f), 'fmr fneg fabs fnabs frsp fctiwz fctiw'.split(), 'fctid fctidz fcfid fsqrt'.split(), 'd'), ((f, f), [], ['fsqrts'], 's'),
 ((cr, f, f), ['fcmpu', 'fcmpo'], [], 'd'),
 ((f, f, f), '''vaddubm vadduhm vadduwm vsububm vsubuhm vsubuwm vaddubs vadduhs vadduws vaddsbs vaddshs vaddsws vsububs vsubuhs vsubuws vsubsbs
   vsubshs vsubsws vmaxub vmaxuh vmaxuw vmaxsb vmaxsh vmaxsw vminub vminuh vminuw vminsb vminsh vminsw vavgub vavguh vavguw vavgsb vavgsh vavgsw
   vrlb vrlh vrlw vslb vslh vslw vsrb vsrh vsrw vsrab vsrah vsraw vaddcuw vsubcuw vslo vsro vand vandc vor vxor vnor vmuloub vmulouh
   vmulosb vmulosh vmuleub vmuleuh vmulesb vmulesh vsum4ubs vsum4sbs vsum4shs vsum2sws vsumsws vaddfp vsubfp vmaxfp vminfp vmrghb vmrghh vmrghw
   vmrglb vmrglh vmrglw vpkuhum vpkuwum vpkuhus vpkuwus vpkshus vpkswus vpkshss vpkswss vpkpx'''.split()
   + dot('vcmpequb vcmpequh vcmpequw vcmpgtub vcmpgtuh vcmpgtuw vcmpgtsb vcmpgtsh vcmpgtsw vcmpeqfp vcmpgtfp vcmpgefp vcmpbfp'.split()), [], 's'),
 ((f, f), 'vrfin vrfiz vrfip vrfim vupkhsb vupkhsh vupklsb vupklsh vupkhpx vupklpx'.split(), [], 's'),
 ((f, f, f, f), 'vmhaddshs vmhraddshs vmladduhm vmsumubm vmsummbm vmsumuhm vmsumuhs vmsumshm vmsumshs vsel vperm vmaddfp vnmsubfp'.split(), [], 's'),
 ((f, f, f, lambda: str(rnd.randint(0, 15))), ['vsldoi'], [], 's'),
 ((f, f, u5), 'vcfux vcfsx vctuxs vctsxs'.split(), [], 's'),
 ((f, f, lambda: str(rnd.randint(0, 15))), ['vspltb'], [], 's'), ((f, f, lambda: str(rnd.randint(0, 7))), ['vsplth'], [], 's'), ((f, f, lambda: str(rnd.randint(0, 3))), ['vspltw'], [], 's'),
 ((f, lambda: str(rnd.randint(-16, 15))), ['vspltisb', 'vspltish', 'vspltisw'], [], 's'),
 ((f, lambda: '29', lambda: '27'), 'lvsl lvsr lvx lvxl stvx stvebx stvehx stvewx'.split(), [], 's'),
]

def build(width):
    w = width // 8
    st, ld = ('std', 'ld') if w == 8 else ('stw', 'lwz')
    tests, data, code = [], bytearray(), []
    for ops, both, only64, kind in G:
        for name in both + (only64 if width == 64 else []):
            for _ in range(N):
                a = [o() for o in ops]
                if name in ('lbzu', 'lhzu', 'lhau', 'lwzu') and a[0] == '29': continue
                if name.startswith('mcrf') and a[0] == a[1]: continue
                text = name + ' ' + ','.join(a)
                tests.append((name, text)); code.append(f'bl load\n{text}\nbl save')
                for _ in range(8): data += i64().to_bytes(8, 'big')[-w:]
                data += bytes((8 - len(data) % 8) % 8)
                for _ in range(6): data += (f32d(f32()) if kind == 's' else f64()).to_bytes(8, 'big')
                data += struct.pack('>IIII', rnd.getrandbits(32), rnd.getrandbits(3) << 29, rnd.getrandbits(1) << 16, rnd.randint(0, 60))
                data += bytes((16 - len(data) % 16) % 16)
                for _ in range(6): data += vec()
                data += rnd.randbytes(128)
    gin = 8 * w; fin = gin; misc = fin + 48; vin = (misc + 16 + 15) // 16 * 16; mem = vin + 96; size = mem + 128
    assert len(data) == size * len(tests)
    la = lambda r, s: f'lis {r},{s}@ha\naddi {r},{r},{s}@l\n'
    o = '.machine "any"\n.text\n.globl _start\n_start:\n' + la(31, 'input') + la(30, 'output')
    o += '\n'.join(code) + '\n' + la(26, 'output') + f'subf 5,26,30\nmr 4,26\nli 3,1\nli 0,4\nsc\nli 3,0\nli 0,1\nsc\n'
    # carrega registradores
    o += 'load:\n' + la(29, 'scratch')
    for k in range(8): o += f'{ld} {k+3},{k*w}(31)\n'
    for k in range(6): o += f'lfd {k+1},{fin+k*8}(31)\n'
    o += f'addi 28,31,{misc}\nli 27,0\n'
    o += f'li 26,{misc - misc % 16}\nlwz 25,{misc+8}(31)\nstw 25,140(29)\nli 25,0\nstw 25,136(29)\nstw 25,132(29)\nstw 25,128(29)\nli 25,128\nlvx 7,29,25\nmtvscr 7\n'
    for k in range(6): o += f'li 25,{vin+k*16}\nlvx {k+1},31,25\n'
    for k in range(8): o += f'li 25,{mem+k*16}\nlvx 7,31,25\nli 25,{k*16}\nstvx 7,29,25\n'
    o += f'lwz 27,{misc+12}(31)\nlwz 25,{misc+4}(31)\nmtxer 25\nlwz 25,{misc}(31)\nmtcrf 255,25\naddi 31,31,{size}\nblr\n'
    # salva registradores
    osz = (8 * w + 48 + 3 * 8 + 15) // 16 * 16 + 112 + 128
    ov = (8 * w + 48 + 3 * 8 + 15) // 16 * 16
    o += f'save:\nmfcr 28\nmfxer 26\nstw 28,{8*w+48}(30)\nstw 26,{8*w+52}(30)\n' + la(28, 'scratch') + f'subf 29,28,29\nstw 29,{8*w+56}(30)\nmr 29,28\n'
    for k in range(8): o += f'{st} {k+3},{k*w}(30)\n'
    for k in range(6): o += f'stfd {k+1},{8*w+k*8}(30)\n'
    for k in range(6): o += f'li 25,{ov+k*16}\nstvx {k+1},30,25\n'
    o += f'mfvscr 7\nli 25,{ov+96}\nstvx 7,30,25\n'
    for k in range(8): o += f'li 25,{k*16}\nlvx 7,29,25\nli 25,{ov+112+k*16}\nstvx 7,30,25\n'
    o += f'addi 30,30,{osz}\nblr\n'
    o += '.data\n.balign 16\ninput: .incbin "input.bin"\n.bss\n.balign 128\nscratch: .space 256\n' + f'output: .space {osz*len(tests)}\n'
    return o, bytes(data), tests, osz, ov, w

FPRES = {'fctiw', 'fctiwz'}
def fields(rec, name, text, ov, w):
    out = {}
    for k in range(8): out[f'r{k+3}'] = rec[k*w:(k+1)*w].hex()
    dest = text.split()[1].split(',')[0]
    for k in range(6):
        v = rec[8*w+k*8:8*w+k*8+8]
        if name in FPRES and str(k + 1) == dest: v = v[4:]  # metade alta indefinida
        out[f'f{k+1}'] = v.hex()
    out['cr'] = rec[8*w+48:8*w+52].hex(); out['xer'] = f'{rec[8*w+52] & 0xE0:02x}'; out['r29'] = rec[8*w+56:8*w+60].hex()
    # "." em ponto flutuante copia o FPSCR, cujos bits de exceção não são emulados
    if name.startswith('f') and name.endswith('.'): del out['cr']
    for k in range(6): out[f'v{k+1}'] = rec[ov+k*16:ov+k*16+16].hex()
    out['vscr'] = rec[ov+96+12:ov+112].hex(); out['mem'] = rec[ov+112:ov+240].hex()
    return out

total_bad = 0
for width, qemu in ((64, ['qemu-ppc64', '-cpu', '970fx']), (32, ['qemu-ppc', '-cpu', '7447a'])):
    asm, data, tests, osz, ov, w = build(width)
    with tempfile.TemporaryDirectory() as d:
        open(f'{d}/t.S', 'w').write(asm); open(f'{d}/input.bin', 'wb').write(data)
        tgt = ['--target=powerpc64-unknown-linux-gnu', '-mabi=elfv2'] if width == 64 else ['--target=powerpc-unknown-linux-gnu']
        subprocess.run(['clang', *tgt, '-mcpu=970', '-maltivec', '-nostdlib', '-static', '-fuse-ld=lld', '-Wl,--image-base=0x10000000', '-Wl,--no-rosegment',
                        't.S', '-o', 't'], cwd=d, check=True)
        want = subprocess.run([*qemu, f'{d}/t'], capture_output=True)
        got = subprocess.run([RUN, f'{d}/t'], capture_output=True)
    if want.returncode or len(want.stdout) != osz * len(tests): sys.exit(f'QEMU falhou: {want.returncode} {want.stderr[-300:]} {len(want.stdout)}')
    if got.returncode: print(f'  interpretador falhou: {got.stderr.decode().strip()}'); total_bad += 1; continue
    bad = collections.OrderedDict()
    for k, (name, text) in enumerate(tests):
        a, b = want.stdout[k*osz:(k+1)*osz], got.stdout[k*osz:(k+1)*osz]
        if a == b: continue
        fa, fb = fields(a, name, text, ov, w), fields(b, name, text, ov, w)
        diff = {x: (fa[x], fb[x]) for x in fa if fa[x] != fb[x]}
        if diff: bad.setdefault(name, []).append((text, diff, data[k*len(data)//len(tests):(k+1)*len(data)//len(tests)]))
    names = {n for n, _ in tests}
    print(f'{width} bits: {len(tests)} casos, {len(names)} instruções, {len(bad)} com divergência')
    for name, l in bad.items():
        t, diff, _ = l[0]
        print(f'  {name} ({len(l)}x): {t}  ' + '; '.join(f'{x}: qemu={p} brasa={q}' for x, (p, q) in list(diff.items())[:2]))
    total_bad += len(bad)
sys.exit(1 if total_bad else 0)

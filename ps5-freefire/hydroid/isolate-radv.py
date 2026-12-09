#!/usr/bin/env python3
# isolate-radv.py — RADV's own Mesa made private, so the RADV archive links beside ps5-opengl's
# Mesa in one title (build-title.sh calls it; the published Hydroid repository doesn't have it).
#
# The archive PS5_Vulkan builds (tools/build-radv.sh) holds RADV and the Mesa it was built with:
# NIR, ACO, util, blake3, zlib... ps5-opengl's libraries define the same names (about 4,700 of
# them, ACO's included, as its shader compiler is a Mesa too), and both are linked whole, so the
# link would see each one twice. Here every global the archive defines gets a prefix, in its
# definitions and in its references alike (llvm-objcopy --redefine-syms), except the Vulkan
# ICD entry points (vk_icd*) that the title and ANGLE call. What the archive only references
# (libc, the SDK's platform layer, libc++) keeps its name, and so do weak references to names
# it doesn't define: they stay null, as in a title with RADV alone.
#
#   python3 title/isolate-radv.py <libvulkan_radeon.ps5.a> <out dir>
#
# Writes <out dir>/libvulkan_radeon.ps5.a and <out dir>/renamed.txt (old -> new names).
# GPL-3.0-or-later, like the rest of the Free Fire patch.
import os, shutil, subprocess, sys

PREFIX = '__radv_iso_'
KEEP = ('vk_icd',)  # vk_icdGetInstanceProcAddr & co.: the driver's door


def tool(*names):
    for n in names:
        p = shutil.which(n)
        if p:
            return p
    sys.exit(f'isolate-radv: none of {", ".join(names)} found')


def main():
    if len(sys.argv) != 3:
        sys.exit('usage: isolate-radv.py <libvulkan_radeon.ps5.a> <out dir>')
    src, out = sys.argv[1], sys.argv[2]
    nm = tool('llvm-nm-18', 'llvm-nm')
    objcopy = tool('llvm-objcopy-18', 'llvm-objcopy')
    ranlib = tool('llvm-ranlib-18', 'llvm-ranlib')

    listing = subprocess.run([nm, '--defined-only', '--extern-only', '--format=just-symbols', src],
                             capture_output=True, text=True, check=True).stdout
    defined = sorted({s for s in listing.split() if s and not s.endswith(':')})
    keep = [s for s in defined if s.startswith(KEEP)]
    if 'vk_icdGetInstanceProcAddr' not in keep:
        sys.exit(f'isolate-radv: {src} defines no vk_icdGetInstanceProcAddr (not a RADV archive?)')
    renamed = [s for s in defined if not s.startswith(KEEP)]

    os.makedirs(out, exist_ok=True)
    table = os.path.join(out, 'renamed.txt')
    with open(table, 'w') as f:
        for s in renamed:
            f.write(f'{s} {PREFIX}{s}\n')
    dst = os.path.join(out, 'libvulkan_radeon.ps5.a')
    tmp = dst + '.tmp'
    subprocess.run([objcopy, f'--redefine-syms={table}', src, tmp], check=True)
    subprocess.run([ranlib, tmp], check=True)

    # the check: what's left under its own name is the ICD's door and the archive's references
    left = subprocess.run([nm, '--defined-only', '--extern-only', '--format=just-symbols', tmp],
                          capture_output=True, text=True, check=True).stdout.split()
    stray = sorted({s for s in left if s and not s.endswith(':') and not s.startswith(PREFIX)
                    and not s.startswith(KEEP)})
    if stray:
        os.remove(tmp)
        sys.exit(f'isolate-radv: still public after the renaming: {" ".join(stray[:20])}')
    os.replace(tmp, dst)
    print(f'isolate-radv: {dst}: {len(renamed)} names made private, '
          f'{len(keep)} kept ({", ".join(keep)})')


if __name__ == '__main__':
    main()

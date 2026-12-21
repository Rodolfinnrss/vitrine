# Brasa: emulador experimental de Xbox 360 no navegador

O Brasa é o começo de um emulador de Xbox 360 escrito do zero em JavaScript.
Ele roda numa página web, inclusive no Safari do iPhone, sem instalar nada.

**Estado honesto:** a CPU (PowerPC 64 bits do Xenon) funciona e é testada
contra o qemu. O Brasa também lê discos e executáveis do console. Jogos
comerciais como o GTA V **ainda não ligam**. O Brasa abre o disco e mostra
as informações do jogo, mas para na etapa de descriptografia e, depois dela,
ainda faltam kernel, GPU, áudio e mais.

## Como usar

Abra `index.html` por um servidor web (por exemplo `python3 -m http.server`
dentro desta pasta). Abrir o arquivo direto não funciona, porque módulos
JavaScript não carregam por `file://`.

- **Disco de teste:** liga o minijogo original *Entrega Expressa*, que vem
  numa ISO no formato do console.
- **Abrir ISO ou XEX:** escolha um arquivo do aparelho (no iPhone, pelo app
  Arquivos). O arquivo é lido localmente, em pedaços, e não é enviado para
  lugar nenhum.
- **Controles:** toque no direcional e nos botões, ou use o teclado: setas,
  Z (A), X (B) e Enter (Start).
- **Abas:** etapas do boot, informações do disco e navegador de arquivos,
  registradores e desmontagem da CPU, console e autoteste.

Use apenas cópias de jogos que você comprou.

## O que funciona

| Parte | Estado |
| --- | --- |
| Disco (XDVDFS/GDFX) | ISOs XGD2 e XGD3 do 360, ISOs extraídas e XGD1 do Xbox original; leitura sob demanda |
| Executável XEX2 | cabeçalhos, ID do título, região, importações, recursos; carrega XEX sem criptografia, com compressão básica |
| CPU Xenon | inteiros, ponto flutuante e desvios de 64 bits; AltiVec básico |
| Recompilador | blocos PowerPC viram funções JavaScript (o Safari as compila); registradores em variáveis locais e blocos encadeados |
| Kernel | só o que o disco de teste usa; funções importadas do sistema devolvem 0 |
| Vídeo | uma imagem RGBA simples na memória, mostrada num canvas |

## Por que um jogo comercial não liga

1. **Criptografia:** o código vem cifrado com chaves do console. O Brasa não
   inclui chaves da Microsoft, e o boot para na etapa 3.
2. **Compressão LZX:** ainda não implementada.
3. **Kernel:** os jogos chamam centenas de funções do sistema (arquivos,
   memória, threads, rede).
4. **GPU Xenos:** falta traduzir os comandos e os shaders para WebGL/WebGPU.
5. **VMX128, 3 núcleos com 6 threads e áudio XMA.**
6. **Velocidade:** o recompilador faz de 100 a 250 milhões de instruções por
   segundo, e o console executa bilhões.

Para jogar GTA V no iPhone hoje, o caminho real é o streaming: Xbox Cloud
Gaming no Safari, Remote Play de um console seu, ou Steam Link de um PC.

## Estrutura

```
index.html, css/app.css   interface
js/memory.js              memória esparsa big-endian (páginas de 64 KB)
js/cpu.js                 interpretador PowerPC 64
js/fma.js                 multiplica-soma com arredondamento exato
js/jit.js                 recompilador PowerPC -> JavaScript
js/disasm.js              desmontador
js/disc.js                sistema de arquivos do disco
js/xex.js                 formato XEX2
js/elf.js                 ELF (programas de teste)
js/kernel.js              kernel mínimo (HLE)
js/machine.js             liga tudo e controla as etapas do boot
js/app.js                 interface
js/assets.js              disco de teste e autoteste embutidos (gerado)
demos/src                 Entrega Expressa e o runtime mínimo (C)
tools/                    mkxex (ELF -> XEX2), mkiso (ISO XDVDFS), embed
tests/                    testes contra o qemu
```

## Compilar o disco de teste

Precisa de `clang`, `ld.lld` e, para as saídas de referência do autoteste,
`qemu-ppc64` (pacote `qemu-user`).

```sh
sh demos/build.sh
```

O script compila o jogo para PowerPC 64 big-endian e o liga em 0x82000000,
como um executável do console. Depois empacota o jogo num XEX2 e numa ISO
XDVDFS e gera `js/assets.js`.

## Testes

Todos comparam o Brasa com o qemu, que é a referência:

```sh
node tests/fuzz.mjs 1 4000            # instruções aleatórias, uma a uma (semente, quantidade)
EMU_JIT=1 node tests/fuzz.mjs 2 4000  # o mesmo, pelo recompilador
node tests/progs.mjs                  # 30 programas em C (clang e gcc, -O0 a -Os)
EMU_JIT=1 node tests/progs.mjs        # os mesmos programas no recompilador
node tests/lockstep.mjs prog.elf      # recompilador e interpretador lado a lado, bloco a bloco
node tests/disc.mjs                   # boot do disco de teste de ponta a ponta
```

O fuzz e o `progs.mjs` precisam de `clang`, `ld.lld`, `gcc-powerpc64-linux-gnu`
e `qemu-ppc64`. Os arquivos intermediários ficam em `.build/`.

Resultados atuais: mais de 90 mil casos de fuzz sem divergência (nos dois
motores), 30/30 programas idênticos ao qemu nos dois motores, lockstep sem
divergência e o quadro 100 do jogo idêntico byte a byte ao do qemu.

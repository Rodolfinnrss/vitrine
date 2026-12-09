# Free Fire no PS5 pelo Hydroid (experimental)

Pacote para tentar rodar o Free Fire **nativo** no PS5 desbloqueado, como homebrew, sem
Linux e sem streaming, usando o [Hydroid](https://github.com/ZiZc3/Hydroid).

O Hydroid é o "tradutor de Android para PS5". Ele foi lançado em novembro de 2026 pelo
ZiZc3, é código aberto (GPL-3.0) e roda como um app comum do PS5:

- **Processador:** carrega as bibliotecas ARM64 do próprio jogo e traduz o código para x86-64
  enquanto roda (dynarmic).
- **Sistema:** responde às chamadas que o jogo faz ao Android (biblioteca C, kernel Linux,
  som, controle, rede) e à parte Java (FalsoJNI). Não existe um Android por baixo.
- **Gráficos:** usa a GPU de verdade pelo Mesa/RADV, o driver de Linux portado para o
  homebrew do PS5 ([PS5_Vulkan](https://github.com/mihawk-99/PS5_Vulkan)), e o ANGLE para
  OpenGL ES.

Este pacote acrescenta ao Hydroid o que faltava para jogar como no BlueStacks: **teclado e
mouse USB** no PS5, com WASD no joystick, mira com o mouse, tiro no clique e um editor de teclas
dentro do jogo (veja [Teclado e mouse](#teclado-e-mouse)). Hoje o Hydroid só lê o DualSense.

**Estado:**

- No PS5, o Free Fire passa da logo da Garena e cai segundos depois. O próprio anticheat
  estraga a memória do jogo de propósito (veja
  [Quarto teste](#quarto-teste-o-crash-depois-da-logo-é-do-anticheat-de-propósito)). Como eu não
  contorno o anticheat, o jogo não passa disso no Hydroid.
- O Free Fire **não está** na lista de jogos testados do Hydroid. O motor do Free Fire (Unity
  IL2CPP, 64 bits) é um dos que o Hydroid suporta, mas o jogo é online e depende do login da
  Garena, de muitas chamadas Java próprias e da rede.
- O teclado e o mouse foram testados no PC com teclas e mouse simulados (147 verificações).
  As bibliotecas de teclado e mouse do PS5 não puderam ser testadas: se não funcionarem, o jogo
  continua no DualSense.
- O motor com o teclado e o mouse precisa ser **compilado no seu PC** (veja
  [Compilar](#compilar)): aqui a instalação do SDK do PS5 foi bloqueada.

## O que tem aqui

| Arquivo | Para quê |
|---|---|
| `compilar.sh` | No seu PC: baixa o Hydroid, põe o teclado e o mouse, compila o motor e monta o app |
| `criar_app.py` | Monta o app "Free Fire (Hydroid)" a partir de qualquer app do Hydroid (o compilado aqui ou um pronto) |
| `analisar_log.py` | Lê o `android.log` e diz em que ponto o jogo parou e o que falta responder |
| `hydroid/` | O teclado e o mouse para o Hydroid: código (`src/kbm_*`), patch, `aplicar.sh` e testes (GPL-3.0) |
| `jogo/` | `game.json`, os layouts `touchmap.txt` (DualSense) e `kbmap.txt` (teclado e mouse) e a arte do app (`icon0.png`, `background.png`) |
| `gerar_arte.py` | Gera a arte (original: uma chama, sem logo do jogo) |
| `tests/` | Testes das ferramentas: `python3 -m unittest tests/test_ferramentas.py` |

## Do que você precisa

- **PS5 desbloqueado** num firmware que o Hydroid suporte (as notícias falam em 13.60 ou
  anterior), com carregador de homebrew (`/data/homebrew`) e FTP.
- **O motor do Hydroid:** compilado com o teclado e o mouse (veja [Compilar](#compilar)) ou,
  só com o DualSense, qualquer app da página de
  [Releases](https://github.com/ZiZc3/Hydroid/releases) (por exemplo,
  `PPSA26371 - Geometry Dash Lite.zip`): todos trazem o motor completo.
- **O Free Fire na versão arm64**: `.xapk`, `.apkm` ou `.apks` que inclua `arm64-v8a`. Se a
  loja oferecer as duas versões, pegue a arm64; a de 32 bits não roda. Comece pelo Free Fire
  normal, que é mais leve que o MAX.
- **No PC:** Python 3 com `pip install pillow` (e `pip install etcpak`, opcional, para o fundo
  da tela inicial).

## Instalar

```bash
# com teclado e mouse: compila e monta de uma vez (veja Compilar)
bash compilar.sh FreeFire.xapk

# só com o DualSense, a partir de um app pronto do Hydroid (ex.: a pasta PPSA26371 descompactada)
python3 criar_app.py PPSA26371 --jogo FreeFire.xapk
#    (Free Fire MAX: acrescente --max; o app vira PPSA26391)
```

3. Copie a pasta `dist/PPSA26390` por FTP para `/data/homebrew/` no PS5.
4. Na pasta `/data/homebrew/PPSA26390/game` deve haver **um único** arquivo: o do jogo.
5. Abra "Free Fire (Hydroid)" na tela inicial. Na primeira vez o jogo baixa os dados dele, que
   ocupam alguns GB e ficam na pasta do app.

**Teste mais rápido, sem o script:** um app de um jogo só do Hydroid roda qualquer jogo que
estiver sozinho na pasta `game` dele. Dá para jogar o `.xapk` do Free Fire na pasta `game` do
app que você já tem e abrir. Ele só vai aparecer com o nome e o ícone do outro jogo.

## Controle (DualSense)

Funciona com o motor pronto do Hydroid, sem compilar nada. O layout vem em `jogo/touchmap.txt`
e as posições são aproximadas:

| Botão | Ação |
|---|---|
| Analógico esquerdo | andar |
| Touchpad | é a tela do celular: deslize no lado direito para mirar |
| R2 / L2 | atirar / luneta |
| X / bolinha / L3 | pular / agachar / deitar |
| Quadrado / triângulo | recarregar / pegar |
| L1 / R1 | arma 1 / arma 2 |
| Analógico direito | cursor nos menus (o clique do touchpad toca onde ele está) |

Para ajustar no jogo: segure o clique do touchpad 1 s, leve o cursor até o botão do jogo e
aperte o botão do controle. Segure o clique do touchpad de novo para salvar.

## Teclado e mouse

Ligue um teclado e um mouse USB no PS5 antes de abrir o jogo. O layout que vem no app
(`jogo/kbmap.txt`) segue o do BlueStacks para o Free Fire:

| Tecla | No jogo |
|---|---|
| W A S D | andar (joystick da esquerda); Ctrl esquerdo segurado anda devagar |
| F1 | liga e desliga a **mira**: o mouse vira a câmera e o cursor some |
| Alt esquerdo (segurado) | mostra o cursor durante a mira, para clicar em algo |
| Clique esquerdo | atirar (na mira); fora da mira, toca onde está o cursor (segurado, arrasta) |
| Clique direito | mira da arma (scope) |
| Roda do mouse | rola listas, fora da mira |
| Espaço | pular |
| C / Z | agachar / deitar |
| R | recarregar |
| 1 / 2 | trocar de arma |
| G | granada |
| 4 | kit médico |
| F | pegar item |
| M | mapa |
| Tab | mochila |
| Esc | voltar (o "Back" do Android) |
| **F12** | **editor de teclas** |

**As posições vêm aproximadas.** O HUD do Free Fire muda com a versão e com o layout que você
escolheu nele. Na primeira partida, ajuste com o editor:

1. Aperte **F12**. O jogo para de receber toques e aparecem quadrados coloridos: azul para
   teclas, amarelo para toques curtos, rosa para o mouse, laranja para o joystick e verde para a
   área de mira.
2. **Arraste** cada quadrado com o mouse até o botão certo do jogo.
3. Para pôr uma tecla num botão novo, ponha o cursor em cima do botão e **aperte a tecla**. Com
   o cursor sobre um quadrado, a tecla apertada passa a ser a dele.
4. Uma tecla de andar (W A S D) muda o joystick de lugar e F1 muda o centro da área de mira. A
   roda do mouse sobre o joystick muda o alcance; sobre a área de mira, a sensibilidade.
5. **Delete** apaga o quadrado sob o cursor.
6. **F12** salva e volta ao jogo; **Esc** sai sem salvar.

O layout salvo fica em `kbmap.txt` na pasta do jogo (`/data/homebrew/PPSA26390/data/games/<jogo>/`) e é
lido nas próximas aberturas.

O arquivo também pode ser editado à mão. Cada linha é uma regra, em pontos de 1920x1080:

```text
joystick 300 800 130 keys W A S D walk LCTRL 0.50   # centro, alcance, teclas, andar devagar
look 1180 420 900 520 sens 0.80                     # área de mira: centro, tamanho, sensibilidade
aim F1 / cursor LALT / edit F12 / start cursor      # teclas dos modos, modo ao abrir
key MOUSE_LEFT 1640 700                             # segura o dedo enquanto a tecla está apertada
tap C 1620 975                                      # um toque curto a cada aperto
```

Os nomes de tecla são letras, números, `F1` a `F24`, `SPACE`, `ENTER`, `TAB`, `LCTRL`,
`LSHIFT`, `LALT`, `UP`, `KP0` a `KP9`, `MOUSE_LEFT`, `MOUSE_RIGHT`, `MOUSE_MIDDLE`, `MOUSE_X1`,
`MOUSE_X2`, `WHEEL_UP` e `WHEEL_DOWN`. Qualquer tecla também pode ser escrita pelo código USB
dela (ex.: `0x87`).

Sem `kbmap.txt` (em outros jogos Unity), o mouse continua funcionando como um dedo: cursor,
clique e rolagem. Se as bibliotecas de teclado e mouse derem problema no seu console, um
arquivo vazio `kbm_off.txt` na pasta do app desliga tudo isso.

## Compilar

O motor com teclado e mouse é o Hydroid com o patch da pasta `hydroid/`. No seu PC (Ubuntu
24.04 ou WSL2 no Windows):

1. Instale as dependências do [BUILD.md](https://github.com/ZiZc3/Hydroid/blob/main/BUILD.md)
   do Hydroid: PS5_Vulkan com o payload SDK, o SDK ps5-opengl, o Android NDK r27c, o FFmpeg
   do PS5, dynarmic, astc-encoder e o ANGLE. `bash compilar.sh` diz o que falta antes de começar.
   Veja abaixo como cada uma foi feita no build de 09/12/2026.
2. Rode `bash compilar.sh FreeFire.xapk`. Ele faz o resto:
   - baixa o Hydroid na versão testada (`b43e11d`);
   - aplica o teclado e o mouse e roda os testes;
   - compila o motor (`dist/PPSA00000/eboot.bin`, assinado a partir do `eboot.elf`);
   - monta `dist/PPSA26390`.

Para aplicar só o patch num Hydroid que você já tem: `bash hydroid/aplicar.sh <pasta do Hydroid>`.

### Como o motor de 09/12/2026 foi compilado

Num Ubuntu 24.04, com clang-18, lld-18, llvm-18, `libclang-rt-18-dev` (o `libclang_rt.builtins`
que o link do RADV usa), meson ≥ 1.4 (`pip install meson`), nasm, rsync e, para o RADV,
`libclc-18-dev`, `llvm-spirv-18`, `libllvmspirvlib-18-dev`, `libclang-18-dev` e `python3-mako`:

| Dependência | Como |
|---|---|
| PS5_Vulkan `7f492b4` | `tools/setup-native-dependencies.sh` (payload SDK v0.42, zlib 1.3.2), `make libc`, o `ps5-native-tool` como o `tools/build.sh` dele compila |
| RADV | `PS5_MESA_FORK=<clone do mihawk-99/PS5_Mesa em 1ba9874f> tools/build-radv.sh release` |
| ps5-opengl | a release `v1.0.2` (a 1.0.0 do BUILD.md não está mais publicada; a 1.0.2 diz "não validada no console") |
| FFmpeg | 7.1, configurado para o PS5 com o `title/toolchain/ps5-cc` do Hydroid, só os decodificadores e demuxers que o `mediandk.c` usa, ligado nos stubs do SDK (`--extra-libs`) para o configure achar as funções |
| dynarmic | `suyu-emu/dynarmic` `a2ef15df6d` |
| Boost | 1.86, os cabeçalhos |
| ANGLE | `1bddff36f` (20/11/2026), `gclient sync --nohooks` sem SwiftShader, cherry, dawn, gles1_conform, libpng, VK-GL-CTS, llvm, catapult, perfetto e mesa; `gn gen out/ps5ref` com Vulkan, display `simple`, sem X11/Wayland, `use_custom_libcxx=false`, `enable_rust=false`, `angle_enable_perfetto=false`; só os 22 arquivos gerados no PC, depois `python3 third_party/build-angle-ps5.py` no Hydroid |

O Hydroid publicado não compila assim como está. O `aplicar.sh` acerta quatro pontos:
- o `title/isolate-radv.py`, que o `build-title.sh` chama e o repositório não tem (este é o
  `hydroid/isolate-radv.py`: os nomes do Mesa do RADV ficam privados, senão colidem com os
  4.750 do Mesa do ps5-opengl);
- a declaração do `droid_log` no dynarmic;
- o ANGLE sem o `mock_icd.cpp` do vulkan-tools, que define os mesmos `vk_icd*` do RADV;
- o abseil do ANGLE com `write()` em vez de `syscall()`, que o PS5 não exporta.

Resultado: `eboot.bin` de 70 MB, 477 imports. Todos estão nos módulos do sistema, e nenhum está
na lista do que falta no console. Os 5 imports novos em relação ao release 1.0.0 são `lround`,
`modf`, `pthread_getschedparam`, `pthread_getthreadid_np` e `sysctlbyname`.

## Ler o log e me mandar

Cada abertura grava em `/data/homebrew/PPSA26390/android.log`. Copie o arquivo para o PC e rode:

```bash
python3 analisar_log.py android.log
```

Ele mostra:

- **Jogo:** pacote, versão e motor reconhecido.
- **Estágio:** até onde o jogo chegou, numa escala de 1 a 6: sem jogo → sem arm64 → motor →
  travou → carregando → rodando.
- **Faltas:** os métodos Java sem resposta (`NOT FOUND`) e as funções C chamadas que não existem.
- **Rede:** as conexões, quando o NetSpy está ligado.
- **Desempenho e travamentos:** FPS, o CRASH com o relatório de threads, e as últimas linhas.

Para ver mais detalhes, o Hydroid tem ferramentas de diagnóstico (veja o
[PORTING.md](https://github.com/ZiZc3/Hydroid/blob/main/PORTING.md) dele). Escreva, uma por
linha, `JavaMap` e `NetSpy` num arquivo `tools.txt` na pasta do jogo dentro de
`/data/homebrew/PPSA26390/data/games/`, que aparece depois da primeira abertura.

**Me mande o relatório** (ou o `android.log` inteiro). Com ele eu escrevo o que falta: as
respostas Java em `src/java_layer.c`, as funções C em `src/arm_imports.c` e os ajustes só
para o Free Fire, nas listas por pacote que o Hydroid usa. Isso vira um patch para o Hydroid.

Esses ajustes entram no mesmo patch da pasta `hydroid/` e são compilados como em
[Compilar](#compilar).

### Primeiro teste no PS5 (Hydroid 1.0.0, Free Fire 1.132.1)

O jogo carregou (libmain, libunity, Java, áudio e o contexto OpenGL) e fechou antes do
primeiro quadro: o Unity pediu **OpenGL ES 2**, o motor deu um contexto que diz ser ES 3.0, e
o Unity chamou uma função de ES 3 que ele não tinha carregado (endereço 0). A tentativa é o
ANGLE, que entrega o ES 2 pedido. Na pasta do jogo, em
`/data/homebrew/PPSA26390/data/games/<arquivo do jogo>/`, ponha:

- `settings.txt` com `renderer=3` (ANGLE);
- `touchmap.txt`: o motor 1.0.0 só lê o layout dessa pasta, não da raiz do app.

Para conferir no `android.log`, olhe a linha `game: folder ..., renderer ...` da última
abertura. Se ela ainda disser `renderer auto` e aparecer `touch map: none`, o motor não achou
os dois arquivos: eles estão em outra pasta ou com outro nome. A pasta certa fica ao lado do
`android.log`, em `data/games/`. O nome dela termina em `.xapk`, mas é uma pasta, e dentro dela
fica a pasta `apk` com o jogo extraído. Com o ANGLE ligado, aparece `gl: renderer ANGLE`.

### Segundo teste: o ANGLE pegou, o jogo parou na logo

Com o `settings.txt` na pasta certa, o log mostra `renderer ANGLE` e `touch map from touchmap.txt`,
e o primeiro quadro sai em 6 s (a logo da Garena). Depois a Unity carrega a `libil2cpp.so`, que
precisa da `libanort.so`. Essa biblioteca importa o `operator new` e o resto do runtime de C++ do
`libstdc++.so` do sistema, que o Hydroid 1.0.0 não tem. O `new` devolve NULL, ela escreve no
endereço 0 (`arm: BAD write at 0x1`, `libanort.so+0x120c88`), a `libil2cpp.so` não inicia
(`Could not load symbol il2cpp_init`) e a tela fica na logo.

A correção é o `hydroid/src/cxx_runtime.c`, que já está no patch. Ela precisa do motor
compilado (`compilar.sh`, num PC): não dá para pôr por arquivo de configuração. Só faz o que o
sistema do celular faria. Se o anticheat recusar o ambiente depois disso, o projeto para aí.

O motor com a correção foi compilado em 09/12/2026 (veja Compilar). Quem já tem o app no PS5
troca só o `eboot.bin` e o `imports.txt` (`FreeFire-atualizacao-motor.zip`, com o passo a passo
dentro). Os dois vão juntos porque o motor lê o `imports.txt` ao abrir.

### Terceiro teste: o runtime de C++ funcionou, a `libanort` para num semáforo

Com o motor de 09/12/2026, a `libanort.so` inicia (`4 constructors ok=1`; antes ela falhava no
`operator new`). Quando a Unity carrega a `libil2cpp`, o código de início da `libil2cpp` chama a
`libanort`, e a thread principal da Unity fica parada num `sem_wait` dentro dela
(`libanort.so+0x29e74`).

Eu concluí primeiro que era o anticheat segurando o jogo, e estava errado. O `trace.txt` do
diagnóstico (versão 2) mostrou que a `libanort` cria um objeto com três semáforos e espera no
primeiro sem ter criado thread nenhuma. Quem libera esse semáforo é o estado que a
`libanort` monta na inicialização dela pelo Java, e essa inicialização o motor não fazia.

### A causa: a classe Application do jogo nunca rodava

O `classes.dex` do Free Fire 1.132.1 mostra a ordem num celular:

- o manifesto declara `<application android:name="com.dts.freefireth.FFApplication">`, e a
  `FFApplication` herda de `com.ano.gshell.AnoApplication` (o "game shell" do ACE);
- `AnoApplication.<clinit>` faz `System.loadLibrary("anort")`: a `libanort` carrega e o
  `JNI_OnLoad` dela registra os nativos (`initialize`, `ioctl`, `handleLoad`...);
- `AnoApplication.attachBaseContext` chama `initialize(packageName, getFilesDir().getAbsolutePath(),
  nativeLibraryDir, sourceDir, splitSourceDirs)`; se der diferente de 0, o Java lança
  `"initialize failed."` e ele mesmo captura;
- só depois a Activity abre e o Unity carrega `libmain`, `libunity` e `libil2cpp`.

O Hydroid não roda o Java do jogo, então pulava a classe Application inteira. O motor novo
(`FreeFire-motor-novo.zip`) faz isto antes do Unity:

- lê o `android:name` do `<application>` no manifesto;
- sobe a hierarquia de classes no `classes*.dex` (`game_file.c`: `axml_tag_attr`, `dex_superclass`);
- se encontrar `com.ano.gshell.AnoApplication`, carrega a `libanort`, roda o `JNI_OnLoad` e chama
  o `initialize` registrado com os caminhos do jogo (`unity_host.c`: `ano_application`).

O log mostra tudo nas linhas `ano:`. Se o `initialize` passar de 15 s, o log também ganha um
relatório das threads.

Durante o `initialize`, a `libanort` sobe as classes da Application com `getClass()` e
`getSuperclass()` até chegar em `null`, e a `libanogs` pede a Application por
`ActivityThread.currentActivityThread().getApplication()`. Na primeira versão, o Java do motor
respondia `getSuperclass` com um objeto vazio que nunca era `null`. A `libanort` repetia
a busca por cerca de 150 mil vezes, a tabela de classes enchia e o jogo crashava (SIGBUS).
Agora o motor responde com a hierarquia real:

- as classes do jogo, pelo `classes*.dex`;
- as do Android, por uma tabela (`Application` → `ContextWrapper` → `Context` → `Object`);
- `null` acima de `java.lang.Object`.

O `getApplication()` devolve a mesma Application que o `initialize` recebeu (`java_layer.c`).

Com isso o jogo passou da logo da Garena: o `initialize` responde 0 em cerca de 2 s, o Unity e a
`libil2cpp` carregam e o primeiro quadro aparece em 8 s. Logo depois o jogo some sem relatório
de crash. Nas duas execuções do log, o último passo foi a instalação de handlers para os sinais
6, 11, 4, 5 e 7 em endereços ímpares dentro da página de stubs do motor, onde ficam as funções
do sistema. Endereço ímpar nunca é código ARM64. Para descobrir quem faz isso e como o jogo
termina, o motor agora:

- escreve no `android.log` todo `_exit`, `exit`, `abort` e SIGKILL para si mesmo que o jogo
  chamar, com quem chamou (biblioteca+offset). Antes, `_exit` encerrava o jogo calado;
- trata o SIGKILL para si mesmo (`kill`, `raise`, `pthread_kill`) como num celular: o processo
  acaba. Antes, o motor respondia "não suportado" e o jogo seguia;
- registra cada handler de sinal com quem o instalou e avisa quando o endereço não é código ARM;
- grava o relatório de crash também no `android.log`, e não só no `trace.txt`;
- grava o log do Free Fire linha a linha, para que um fim repentino não perca as últimas linhas.

O log seguinte mostrou o resto. Quem instala esses handlers é a `libanort.so` (em `+0xe2c5c`). Ela
cria numa página de 4 KB um trecho de código para syscalls diretas e instala, para os sinais 6,
11, 4, 5 e 7, o endereço de `nice` da libc somado a `random() & 0x3fff`. É uma armadilha
proposital: se um desses sinais chegar, o processo morre. Não é erro do motor. Logo depois veio
o crash de verdade: um SIGBUS com o `rip` dentro do cache do JIT da própria thread da `libanort`,
e a última função que ela chamou foi `munmap`. Tudo indica que o jogo desmapeou ou estragou a
memória onde o motor guarda o código ARM já traduzido para x86.

Correções:

- o `munmap`, o `mprotect` e o `mmap` com `MAP_FIXED` do jogo não alcançam mais a memória do
  próprio motor (cache do JIT, stubs). Num celular não existe nada ali; o jogo só chega nesses
  endereços pelo que o motor mostra em `/proc/self/maps`. A chamada é recusada e aparece no log
  com quem chamou;
- ponteiros com o byte mais alto marcado (TBI) funcionam como no ARM64 do Android, que ignora
  esse byte nos acessos à memória. No x86, esses endereços dão falta;
- se um sinal chegar a um handler que não é código (a armadilha acima), o processo acaba, como
  num celular, com uma linha no log;
- o relatório de crash mostra onde o código ARM estava e as 16 chamadas mais recentes da thread,
  e a leitura da pilha para no fim dela (antes, passava do fim e derrubava o próprio relatório).

Mais duas mudanças, para o motor agir como um celular e mostrar o que aconteceu:

- `kill`/`tkill`/`tgkill` com SIGKILL para o próprio jogo e `exit_group` direto (`svc`) agora
  encerram o jogo e escrevem a linha `arm: the game ended itself` / `the game exited` no log.
  Antes o motor ignorava o `kill`, e isso esconderia uma recusa do anticheat.
- o `trace.txt` mostra o resultado de cada syscall direta (`rawsys N -> resultado`) e deixa de
  registrar as chamadas repetitivas (trava, memória, texto, hora) depois das primeiras 3000.

### Quarto teste: o crash depois da logo é do anticheat, de propósito

Com o motor de 09/12/2026, o jogo passou da logo da Garena, abriu a conexão com o servidor
(`csoversea.stronghold.freefiremobile.com`) e caiu uns segundos depois, em dois lugares:

- na thread da `libanort`, dentro do `malloc` do console, que achou na lista de blocos livres
  um ponteiro com lixo (`0x638d4a6f…`, um endereço que nem existe no x86);
- na thread da `libanogs`, que leu esse mesmo tipo de lixo de um objeto seu e tentou usá-lo.

O código da `libanort.so` explica os dois. No começo, ela pede 64 blocos de memória (33 de 1 KB
e 31 de 4 KB), libera todos e guarda os endereços antigos. Quando o anticheat decide derrubar o
jogo, ela arma a armadilha dos handlers de sinal (a do terceiro teste) e escreve números
pseudoaleatórios nesses endereços. Àquela altura, esses blocos já pertencem a outros objetos
ou à própria lista de blocos livres do `malloc`, e o jogo cai depois, num lugar que parece não
ter nada a ver. É um crash de propósito, feito para ser difícil de rastrear. Num celular, o
efeito seria o mesmo. Quem chama essa rotina é o script do anticheat (`shell_cache/vm`).

Não há o que consertar no motor: a memória está sendo estragada pelo próprio anticheat. Separar
o heap do jogo do heap do motor só mudaria o lugar do crash. Impedir essa rotina, ou esconder
do anticheat o que o levou a ela, seria contornar o anticheat, e isso eu não faço (veja
Limites e riscos). Com o Hydroid, o Free Fire para aqui.

## Limites e riscos

- **Anticheat:** eu não vou desligar, contornar nem enganar o anticheat do Free Fire. Se ele
  recusar o Hydroid, o projeto para aí.
- **Conta:** a Garena aceita emuladores conhecidos (BlueStacks, MSI App Player), mas o Hydroid
  é um ambiente que ela não conhece. Teste com uma conta que você aceite perder.
- **Console:** jogar online com o PS5 desbloqueado e entrar na PSN são riscos à parte, por
  conta da Sony.
- **Desempenho:** o Free Fire foi feito para celulares fracos, o que ajuda, mas o código ARM é
  traduzido enquanto roda. Os jogos da lista do Hydroid rodam, alguns com engasgos.

## Licença

Os arquivos desta pasta são MIT, como o resto do repositório, menos a pasta `hydroid/`, que é
GPL-3.0-or-later por ser uma modificação do Hydroid (GPL-3.0). O app gerado contém o motor do
Hydroid. A arte em `jogo/` é original. Nenhum arquivo do jogo vem junto: use a sua cópia.

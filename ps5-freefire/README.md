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

**Estado:** o Free Fire **não está** na lista de jogos testados do Hydroid, e eu não testei
nada disto num PS5. O motor do Free Fire (Unity IL2CPP, 64 bits) é um dos que o Hydroid
suporta, mas o Free Fire é online e depende do login da Garena, de muitas chamadas Java
próprias e da rede. Este pacote serve para dar o primeiro passo e descobrir até onde ele chega.

## O que tem aqui

| Arquivo | Para quê |
|---|---|
| `criar_app.py` | Monta o app "Free Fire (Hydroid)" a partir de qualquer app pronto do Hydroid, sem compilar nada |
| `analisar_log.py` | Lê o `android.log` e diz em que ponto o jogo parou e o que falta responder |
| `jogo/` | `game.json` (pacote, título, ID) e a arte do app (`icon0.png`, `background.png`) |
| `gerar_arte.py` | Gera a arte (original: uma chama, sem logo do jogo) |
| `tests/` | Testes das duas ferramentas: `python3 -m unittest tests/test_ferramentas.py` |

## Do que você precisa

- **PS5 desbloqueado** num firmware que o Hydroid suporte (as notícias falam em 13.60 ou
  anterior), com carregador de homebrew (`/data/homebrew`) e FTP.
- **Um app do Hydroid**, baixado da página de
  [Releases](https://github.com/ZiZc3/Hydroid/releases). Qualquer um serve (por exemplo,
  `PPSA26371 - Geometry Dash Lite.zip`): todos trazem o motor completo.
- **O Free Fire na versão arm64**: `.xapk`, `.apkm` ou `.apks` que inclua `arm64-v8a`. Se a
  loja oferecer as duas versões, pegue a arm64; a de 32 bits não roda. Comece pelo Free Fire
  normal, que é mais leve que o MAX.
- **No PC:** Python 3 com `pip install pillow` (e `pip install etcpak`, opcional, para o fundo
  da tela inicial).

## Instalar

```bash
# 1. descompacte o app do Hydroid que você baixou (ex.: aparece a pasta PPSA26371)
# 2. monte o app do Free Fire, já com o jogo dentro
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

O primeiro teste não precisa compilar nada. Para aplicar um patch, alguém precisa compilar o
motor do Hydroid: o [BUILD.md](https://github.com/ZiZc3/Hydroid/blob/main/BUILD.md) dele pede
Ubuntu 24.04 ou WSL2, o PS5_Vulkan, o NDK e o FFmpeg do PS5. Na sessão onde eu trabalho a
instalação do SDK do PS5 foi bloqueada, então essa compilação teria de ser no seu PC, ou o
patch pode ir para o autor do Hydroid.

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

Os arquivos desta pasta são MIT, como o resto do repositório. O app gerado contém o motor
do Hydroid, que é GPL-3.0. A arte em `jogo/` é original. Nenhum arquivo do jogo vem junto:
use a sua cópia.

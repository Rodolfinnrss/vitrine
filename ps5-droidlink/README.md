<p align="center">
  <img src="homebrew/DroidLink/sce_sys/icon0.png" width="112" alt="">
</p>

<h1 align="center">DroidLink</h1>

<p align="center"><b>Android recente na TV, pelo PS5, com mouse e teclado.</b><br>
Homebrew (payload <code>.elf</code>) para PS5 desbloqueado.</p>

![Tela inicial](docs/tela-inicial.png)

## O que é, e o que não é

O DroidLink é um app homebrew para PS5 que mostra um Android em tela cheia e
repassa **mouse USB, teclado USB e o controle DualSense** para ele.

O Android **não roda dentro do PS5**. Ele roda num celular, num tablet ou num
PC (emulador do Android Studio, Waydroid etc.), e o DroidLink conversa com ele
pela rede usando o protocolo VNC. Assim dá para usar o Android 13, 14, 15 ou
16, o que estiver no aparelho.

Por que não emular o Android no próprio PS5? Hoje isso não é viável:

- O Android precisa de um kernel Linux (binder, cgroups, SELinux). O PS5 roda
  um sistema derivado do FreeBSD, e um homebrew é só um processo dentro dele.
- O hypervisor da Sony bloqueia a virtualização por hardware, então não há
  KVM. Emular a CPU inteira em software deixaria o Android levando minutos
  para ligar e rodando a poucos quadros por segundo.
- Não existem drivers abertos da GPU do PS5 para o Android usar.

## Requisitos

- PS5 desbloqueado rodando o [ps5-payload-elfldr][elfldr] e o
  [ps5-payload-websrv][websrv], que traz o *Homebrew Launcher*.
- Mouse e/ou teclado USB ligados ao PS5 (opcional: o controle também serve).
- O Android e o PS5 na mesma rede. Cabo de rede deixa a imagem mais fluida.

## 1. Preparar o Android

Escolha **uma** das opções.

### Celular ou tablet (mais simples)

1. Instale o **droidVNC-NG** (código aberto, no F-Droid e na Google Play).
2. Abra o app e dê as permissões que ele pede: **Acessibilidade** (é o que
   deixa o mouse e o teclado controlarem o Android) e **Captura de tela**.
3. Defina uma senha e toque em **Start**. A porta padrão é 5900.
4. Anote o IP do aparelho (Configurações > Wi-Fi > rede atual).

### PC com emulador do Android Studio (Android 15/16)

1. Crie um aparelho virtual (AVD) com uma imagem recente e ligue-o.
2. Instale o APK do droidVNC-NG no emulador e configure como acima.
3. No PC, encaminhe a porta e exponha na rede local:
   - Linux/macOS: `adb forward tcp:5901 tcp:5900` e depois
     `socat TCP-LISTEN:5900,fork,reuseaddr TCP:127.0.0.1:5901`
   - Windows (PowerShell como administrador): `adb forward tcp:5901 tcp:5900` e
     `netsh interface portproxy add v4tov4 listenport=5900 listenaddress=0.0.0.0 connectport=5901 connectaddress=127.0.0.1`
4. No PS5, use o IP do PC.

### PC Linux com Waydroid (Android 13)

Com o Waydroid já instalado, rode `host/waydroid-vnc.sh 1920x1080`. Ele abre
o Android numa sessão sem monitor (sway) e publica a tela por VNC (wayvnc) na
porta 5900. Esse servidor fica **sem senha**: use só em rede doméstica. O
script é um roteiro e não foi testado durante o desenvolvimento (precisa do
módulo binder no kernel).

> Dica: uma resolução de tela no Android parecida com 1920x1080 (deitada) dá
> a imagem mais nítida, porque o DroidLink só precisa escalar menos.

## 2. Compilar o `.elf`

É preciso o [ps5-payload-sdk][sdk] e os pacotes de SDL2 e zlib do
[pacbrew][pacbrew]:

```bash
# SDK (veja o README do SDK para os pré-requisitos: clang, lld...)
wget https://github.com/ps5-payload-dev/sdk/releases/latest/download/ps5-payload-sdk.zip
sudo unzip -d /opt ps5-payload-sdk.zip
export PS5_PAYLOAD_SDK=/opt/ps5-payload-sdk

# SDL2 e zlib para PS5 (pacotes ps5-payload-sdl2 e ps5-payload-zlib):
git clone https://github.com/ps5-payload-dev/pacbrew-repo
cd pacbrew-repo && ./ci-libs.sh && cd ..   # compila e instala as libs no SDK

make
```

O resultado é a pasta `dist/DroidLink/`:

```
dist/DroidLink/
├── eboot.elf          # o app
├── homebrew.js        # entrada no Homebrew Launcher
└── sce_sys/icon0.png  # ícone
```

## 3. Instalar no PS5

Copie a pasta `dist/DroidLink` para `/data/homebrew/DroidLink` no PS5. Pode
ser por FTP (payload ftpsrv, porta 2121) ou com `make deploy PS5_HOST=<ip-do-ps5>`.

Abra o Homebrew Launcher do websrv (pelo ícone dele no PS5 ou em
`http://<ip-do-ps5>:8080`) e escolha **DroidLink**:

- **Clique**: conecta ao último Android usado.
- **Opções**: *Conectar a outro Android (IP)...*, escolher teclado ABNT2 ou
  US, mouse mais rápido.

Na primeira vez também dá para digitar o IP direto na tela do app, no teclado
USB ou com **Triângulo** (teclado na tela do PS5), no formato
`192.168.0.20:5900 senha`.

O endereço, a senha e o layout ficam salvos em
`/data/droidlink/droidlink.ini`.

## Controles

| Entrada | Ação no Android |
|---|---|
| Mouse | mover, clicar (esquerdo/direito/meio) e rolar |
| Teclado USB | digita (ABNT2 com acentos e ç, ou US) e atalhos como Ctrl+C |
| Analógico esquerdo | move o ponteiro |
| Analógico direito | rola a página |
| X | toque (segure para arrastar) |
| O | voltar |
| Quadrado | Enter |
| Triângulo | teclado na tela do PS5 |
| L1 / R1 | clique direito / Tab |
| Setas | direcionais |
| Options ou Ctrl+Alt+H | ajuda |
| Ctrl+Alt+K | alterna o layout do teclado (ABNT2/US) |
| Create + Options ou Ctrl+Alt+Q | sair |

![Ajuda na tela](docs/ajuda.png)

Telas em pé (celular) aparecem centralizadas com barras pretas; quando o
Android gira, o DroidLink acompanha.

## Como funciona

```
 Android (celular/PC)                         PS5
┌───────────────────┐   VNC (TCP 5900)   ┌──────────────────────────────┐
│ droidVNC-NG,      │ ── imagem ───────▶ │ DroidLink (eboot.elf)        │
│ wayvnc...         │ ◀── mouse/teclado ─│  SDL2: vídeo, teclado,       │
└───────────────────┘                    │  controle; libSceMouse       │
                                         └──────────────────────────────┘
```

- `src/rfb.c`: cliente VNC (RFB 3.3/3.7/3.8, senha VNC, codificações ZRLE,
  Hextile, CopyRect e Raw, mudança de resolução).
- `src/view.c`: escala a imagem para 1920x1080 e só redesenha o que mudou.
- `src/keymap.c`: teclado ABNT2/US resolvido no próprio app, incluindo as
  teclas mortas (`~` + `a` = `ã`), então funciona com qualquer configuração de
  teclado no Android.
- `src/ps5_mouse.c`: mouse USB do PS5 pela `libSceMouse` (o SDL do PS5 não
  trata mouse).
- `src/main.c`: interface, controle e a thread de rede, que reconecta sozinha.

## Testar no PC

O mesmo código compila no Linux com SDL2, o que permite testar sem PS5:

```bash
sudo apt install libsdl2-dev zlib1g-dev
make -f Makefile.linux          # gera ./droidlink
./droidlink 192.168.0.20:5900 -p senha
make -f Makefile.linux test     # testes de DES e do teclado
```

`tests/e2e.sh` sobe servidores VNC de verdade (x11vnc, x0vncserver e Xvnc)
num X virtual e confere pixel a pixel cada codificação, a senha e a rotação de
tela.

## Estado e limitações

- **Testado**: o protocolo, as quatro codificações (imagem idêntica à
  original em x11vnc, x0vncserver e Xvnc), senha, rotação, mouse (botões e
  roda) e teclado de ponta a ponta, no build Linux.
- **Não testado num PS5 real**: o `.elf` não foi compilado nem rodado num
  console durante o desenvolvimento. O caminho de vídeo, teclado e controle
  usa o mesmo port de SDL2 de outros homebrews do websrv (LakeSnes, FFplay).
- **Mouse USB no PS5 é experimental**: a `libSceMouse` não tem cabeçalho
  público para PS5, e a estrutura usada é a do SDK do PS4. Se o mouse não
  funcionar, o controle continua funcionando como ponteiro. O log do websrv
  mostra mensagens começando com `[droidlink]`.
- VNC sem criptografia: use só na rede de casa e defina uma senha. A
  autenticação criptografada (TLS, RSA-AES) não é suportada.
- Sem áudio: o som continua saindo do aparelho Android.

## Licença

Código do DroidLink: MIT. O `.elf` final é linkado com o
[ps5-payload-sdk][sdk] (GPLv3+), SDL2 (zlib) e zlib. Homebrew sem relação com
a Sony ou o Google.

[elfldr]: https://github.com/ps5-payload-dev/elfldr
[websrv]: https://github.com/ps5-payload-dev/websrv
[sdk]: https://github.com/ps5-payload-dev/sdk
[pacbrew]: https://github.com/ps5-payload-dev/pacbrew-repo

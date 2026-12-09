# Teclado e mouse USB para o Hydroid

Modificação do [Hydroid](https://github.com/ZiZc3/Hydroid) (GPL-3.0) que põe o teclado e o mouse
USB do PS5 nos jogos Unity, como os controles de jogo do BlueStacks: WASD no joystick da tela,
mira com o mouse (F1), tiro e botões nas teclas, cursor com clique e rolagem, e um editor de
teclas dentro do jogo (F12). O uso está no [README do pacote](../README.md#teclado-e-mouse).

| Arquivo | O que é |
|---|---|
| `src/kbm_map.c`, `.h` | O mapeador: teclas e mouse viram dedos na tela. Não depende do PS5 |
| `src/kbm_ps5.c`, `.h` | Lê o teclado (`libSceKeyboard`) e o mouse (`libSceMouse`), carregados ao abrir o jogo |
| `src/kbm_unity.inc` | A ligação com o `unity_host.c`: toques, cursor, marcadores do editor, `kbmap.txt` |
| `hydroid-teclado-mouse.patch` | As mudanças nos arquivos do Hydroid (15 linhas em 7 arquivos) |
| `aplicar.sh` | Copia os arquivos novos e aplica o patch num checkout do Hydroid; depois roda os testes |
| `tests/` e `Makefile` | Testes no PC: `make test`, ou `make test HYDROID=<pasta>` para incluir a ligação com a Unity |

O patch muda o Hydroid assim:

- **`unity_host.c`:** mais `KBM_FINGERS` posições de toque e uma chamada por quadro.
- **`mapper.h`, `gl_overlay.inc` e `vulkan_bridge.c`:** desenham os marcadores do editor.
- **`app_main.c`:** expõe `droid_notify` para as mensagens na tela.
- **`build-title.sh` e `make_app.py`:** compilam os arquivos novos e levam o `kbmap.txt` do jogo
  para o app.

Feito sobre o Hydroid `b43e11d` (26/11/2026). Nada disto foi testado num PS5:

- **Mapeador e leitura de estados:** testados no PC com teclado e mouse simulados.
- **Estruturas do teclado e do mouse:** a do teclado é a mesma que o SDL do PS5 usa; a do mouse
  é a do SDK do PS4.

Se uma biblioteca não carregar, o log (`android.log`, linhas `kbm:`) diz qual e o jogo continua
no DualSense. Um `kbm_off.txt` vazio na pasta do app desliga tudo.

Licença: GPL-3.0-or-later (`LICENSE`), como o Hydroid.

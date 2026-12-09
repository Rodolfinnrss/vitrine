# Teclado e mouse USB (e o runtime de C++) para o Hydroid

Modificação do [Hydroid](https://github.com/ZiZc3/Hydroid) (GPL-3.0) que põe o teclado e o mouse
USB do PS5 nos jogos Unity, como os controles de jogo do BlueStacks: WASD no joystick da tela,
mira com o mouse (F1), tiro e botões nas teclas, cursor com clique e rolagem, e um editor de
teclas dentro do jogo (F12). O uso está no [README do pacote](../README.md#teclado-e-mouse).

| Arquivo | O que é |
|---|---|
| `src/kbm_map.c`, `.h` | O mapeador: teclas e mouse viram dedos na tela. Não depende do PS5 |
| `src/kbm_ps5.c`, `.h` | Lê o teclado (`libSceKeyboard`) e o mouse (`libSceMouse`), carregados ao abrir o jogo |
| `src/kbm_unity.inc` | A ligação com o `unity_host.c`: toques, cursor, marcadores do editor, `kbmap.txt` |
| `src/cxx_runtime.c`, `.h` | O runtime de C++ que todo Android traz no `libstdc++.so`: `operator new` e `delete`, as guardas de `static` e `__cxa_pure_virtual` |
| `hydroid-teclado-mouse.patch` | As mudanças nos arquivos do Hydroid (18 arquivos): também a memória do próprio motor (o código traduzido pelo JIT, os stubs) protegida do `munmap`, `mprotect` e `mmap` fixo do jogo, com uma linha no log; o byte alto dos ponteiros ignorado nos acessos à memória, como o ARM64 do Android faz (TBI); um sinal que chega a um handler que não é código encerra o processo, como num celular; o relatório de crash com a posição do ARM e as 16 chamadas mais recentes; o fim que o próprio jogo pede (`_exit`, `exit`, `abort`, `kill`/`raise`/`pthread_kill` com SIGKILL) com uma linha no `android.log` dizendo quem chamou (biblioteca+offset), o relatório de crash também no `android.log`, o log gravado na hora para o Free Fire e todo handler de sinal com quem o instalou (`libc_extra.c`, `bionic_shim.c`, `linux_abi.c`, `arm_cpu.cpp`, `app_main.c`); também a classe Application do jogo antes do Unity, quando ela herda do game shell do ACE (`com.ano.gshell.AnoApplication`, a do Free Fire): `System.loadLibrary("anort")`, o `JNI_OnLoad` e o `initialize(...)` como o Android faz (`unity_host.c`, leitura do manifesto e do `classes.dex` em `game_file.c`); o `Class.getSuperclass` e o `GetSuperclass` do JNI com a hierarquia real (as classes do jogo pelo `classes*.dex`, as do Android pela tabela delas, `null` acima de `java.lang.Object`) e o `ActivityThread.currentActivityThread().getApplication()` devolvendo a mesma Application (`java_layer.c`, `jni_impl.c`); o `kill` com SIGKILL e o `exit_group` diretos encerrando o jogo como num celular, com uma linha no log; também o `pthread_attr_getstacksize` (`linux_abi.c`) e o `trace_libs.txt` (`arm_cpu.cpp`): com o nome de uma biblioteca por linha (ou `anon`, o código fora delas) na pasta do app, as chamadas dela ao sistema vão para o `trace.txt` com o resultado de cada uma, desde o primeiro construtor |
| `isolate-radv.py` | O `title/isolate-radv.py` que o `build-title.sh` chama e o Hydroid publicado não traz: os nomes do Mesa do RADV ficam privados para ele linkar ao lado do Mesa do ps5-opengl |
| `aplicar.sh` | Copia os arquivos novos e aplica o patch num checkout do Hydroid; acerta o que falta para compilar (o `isolate-radv.py`, o `droid_log` no dynarmic, o ANGLE sem o mock ICD e o abseil sem `syscall`); depois roda os testes |
| `tests/` e `Makefile` | Testes no PC: `make test`, ou `make test HYDROID=<pasta>` para incluir a ligação com a Unity e a leitura da classe Application (manifesto e DEX montados no teste) |

O patch muda o Hydroid assim:

- **`unity_host.c`:** mais `KBM_FINGERS` posições de toque e uma chamada por quadro.
- **`mapper.h`, `gl_overlay.inc` e `vulkan_bridge.c`:** desenham os marcadores do editor.
- **`app_main.c`:** expõe `droid_notify` para as mensagens na tela.
- **`arm_imports.c`:** quando nada mais responde por um import, pergunta ao `cxx_runtime.c` antes
  do stub que devolve 0. A `libanort.so` do Free Fire importa o `operator new` do sistema; com
  o stub, o `new` dava NULL, a biblioteca escrevia no endereço 0, a `libil2cpp.so` não iniciava
  e o jogo parava na logo. É só o que o sistema do celular faz: não responde nem esconde nada do
  anticheat.
- **`build-title.sh` e `make_app.py`:** compilam os arquivos novos e levam o `kbmap.txt` do jogo
  para o app.

O `cxx_runtime.c` tem testes no PC: `new` e `delete` no `malloc` do jogo, falta de memória,
guardas com 16 threads disputando o mesmo `static` e `settimeofday` negado como no Android.

Feito sobre o Hydroid `b43e11d` (26/11/2026). Nada disto foi testado num PS5:

- **Mapeador e leitura de estados:** testados no PC com teclado e mouse simulados.
- **Estruturas do teclado e do mouse:** a do teclado é a mesma que o SDL do PS5 usa; a do mouse
  é a do SDK do PS4.

Se uma biblioteca não carregar, o log (`android.log`, linhas `kbm:`) diz qual e o jogo continua
no DualSense. Um `kbm_off.txt` vazio na pasta do app desliga tudo.

Licença: GPL-3.0-or-later (`LICENSE`), como o Hydroid.

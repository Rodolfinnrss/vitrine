<p align="center"><img src="ios/Brasa/Assets.xcassets/AppIcon.appiconset/icon.png" width="96" alt=""></p>
<h1 align="center">Brasa</h1>
<p align="center"><b>Emulador experimental de Xbox 360 para iPhone e iPad.</b></p>

> **Jogos comerciais não funcionam.** O Brasa roda programas `.xex` sem criptografia que desenham a imagem pela CPU, como o jogo de demonstração incluído. Falta emular o chip gráfico 3D (Xenos), o áudio e boa parte do sistema.

## O que já funciona

| Parte | Situação |
|---|---|
| CPU Xenon (PowerPC de 64 bits, ponto flutuante, VMX) | 407 instruções conferidas contra o QEMU |
| VMX128, a extensão exclusiva do console | Maior parte; faltam `vpkd3d128` e `vupkd3d128`. Só conferida com contas feitas à mão |
| Memória | 512 MB, com as janelas de memória física |
| Executáveis XEX2 | Sem compressão ou com compressão básica. Criptografia e LZX não |
| Sistema (`xboxkrnl`, `xam`) | 55 funções: threads, eventos, semáforos, arquivos (só leitura), controle, vídeo |
| Imagem | Quadros prontos, lineares ou em blocos. **Nada de 3D** |
| Áudio, rede, gravação de jogo | Não |

Os números (ordinais) das funções do sistema vêm de documentação da comunidade e ainda não foram conferidos com programas feitos no SDK oficial.

O Brasa interpreta as instruções, sem gerar código (JIT). É mais lento, mas funciona em qualquer iPhone com iOS 17, sem ativar JIT por fora.

## Instalar no iPhone

O app não está na App Store. Há dois caminhos:

**Com um Mac:** abra `ios/Brasa.xcodeproj` no Xcode 16 ou mais novo, escolha sua conta em *Signing & Capabilities*, troque o *Bundle Identifier* por um só seu e aperte Run.

**Sem Mac:** baixe o `Brasa-ipa` na página da última execução de [Actions](../../../actions/workflows/brasa.yml) (é preciso estar logado no GitHub), descompacte e instale o `Brasa.ipa` com [AltStore](https://altstore.io) ou [Sideloadly](https://sideloadly.io), que assinam o app com a sua conta Apple.

Com uma conta Apple gratuita, o app vence em 7 dias e precisa ser reinstalado.

## Usar

- **Faísca**: o jogo de demonstração. Você é uma brasa que esfria; colha as faíscas e fuja da cinza.
- **Autoteste**: confere o núcleo no seu aparelho. No fim, veja o registro.
- **+** importa um `.xex` ou uma pasta. Também dá para copiar pelo app Arquivos, em *No Meu iPhone › Brasa*.
- Controles Bluetooth funcionam. Ao usar um, os da tela somem; toque na tela para trazê-los de volta.

## Desenvolver

```
core/   núcleo em C++20, sem dependências. A API do app é core/include/brasa.h
demo/   programas de demonstração em C e um SDK mínimo (demo/build.sh recompila)
ios/    aplicativo em SwiftUI e Metal
```

Testes do núcleo no Linux (`apt install clang lld cmake ninja-build qemu-user`):

```sh
cmake -S core -B build -G Ninja -DCMAKE_CXX_COMPILER=clang++ && cmake --build build
ctest --test-dir build --output-on-failure
build/run_xex demo/faisca/faisca.xex 10     # roda sem tela por 10 segundos
```

No Mac, `ios/testar-simulador.sh telas` compila, usa o app como uma pessoa usaria (toca nos botões, gira a tela, roda o autoteste) e salva capturas de tela. O GitHub faz tudo isso a cada envio.

## Próximos passos

1. Processador de comandos da GPU e tradução dos shaders do Xenos para Metal
2. Áudio (XMA e o misturador do sistema)
3. Descompressão LZX e mais funções do sistema
4. JIT opcional para ARM64, onde o iOS permitir

## Aviso

Projeto independente, sem ligação com a Microsoft. Não inclui código, chaves nem arquivos do console.

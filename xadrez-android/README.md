# ♞ Xadrez Visão (Android)

App Android que **lê o tabuleiro de xadrez direto da tela do celular** (de qualquer app: chess.com,
lichess, etc.) e mostra **o melhor lance** para a sua cor (brancas ou pretas), com uma seta em cima
do próprio tabuleiro. Análise feita pelo **Stockfish 16** rodando no celular, sem internet.

## Como usar

1. Instale o APK (`XadrezVisao.apk`). O Android vai pedir para permitir "instalar apps desconhecidos".
2. Abra o **Xadrez Visão** e toque em **Permitir sobreposição** (deixa o painel flutuar sobre outros apps).
3. Toque em **Iniciar**. Na janela do Android, escolha **Tela inteira** (não "Um único app").
4. Abra seu app de xadrez. No painel flutuante, toque em **♔ Brancas** ou **♚ Pretas** (a sua cor).
5. Em ~2 segundos aparece a seta verde no tabuleiro e o lance escrito (ex.: `Brancas: Cf3`), com a
   avaliação e mais duas alternativas.

**Primeira vez em cada app/tema de peças:** mostre um tabuleiro na **posição inicial** (uma partida
nova ou o editor de tabuleiro) e toque em qualquer botão. O app aprende sozinho o desenho das peças
daquele app (mensagem "Aprendi as peças deste app ✓"). Depois disso, reconhece qualquer posição numa
única captura. Dá para aprender vários apps/temas (até 8).

Também é possível analisar um **print** da galeria ou compartilhar um print com o app.

### Se o app não achar o tabuleiro ou não ler as peças

- **⬚ Marcar**: o app tira uma captura e mostra ela congelada, com um quadrado e grade 8x8 por cima.
  Arraste o quadrado até o tabuleiro, puxe um canto para ajustar o tamanho e toque em **Confirmar**.
  Como você marca em cima da própria captura, o que você marca é exatamente o que o app enxerga. Se a
  captura aparecer **preta**, o app de xadrez bloqueia capturas de tela (ou foi escolhido compartilhar
  "um app" em vez da tela inteira). **Automático** volta a procurar sozinho.
- **♟ Aprender peças**: com a posição inicial na tela, força o app a aprender o desenho das peças.
- **↗ Enviar captura**: salva o que o app capturou em Pictures/XadrezVisao e abre o compartilhar,
  para mandar a quem for ajudar a resolver.

### Dicas

- O painel pode ser arrastado pela barra "⠿ Xadrez Visão" e sai sozinho de cima do tabuleiro quando
  mostra o resultado. O ✕ fecha o painel e para a captura.
- **▦ Leitura** mostra um mini-tabuleiro com a posição que o app leu (abre sozinho se algo der errado);
  casas com dúvida ficam com borda vermelha.
- **⇅ Girar** refaz a análise com o tabuleiro na orientação oposta (útil se a leitura de quem está
  embaixo errou). Também dá para fixar a orientação nas configurações.
- Roque é deduzido pela posição do rei e das torres; captura *en passant* não é considerada.

## Como funciona

1. **Captura** — um serviço em primeiro plano espelha a tela (`MediaProjection`). Ao tocar no botão,
   o painel some por um instante e o quadro atual é capturado.
2. **Só o tabuleiro** — `BoardDetector` procura na imagem as linhas da grade cuja borda troca de
   sinal a cada casa (clara→escura→clara…), algo que só um tabuleiro tem; textos, relógios e botões
   são ignorados. O candidato é confirmado pelo padrão de cores das 64 casas e refinado com precisão
   subpixel.
3. **Peças** — cada casa vira uma silhueta (o fundo é "inundado" a partir das bordas da casa, então
   funciona em casas claras, escuras e destacadas) + brilho. Cada casa é comparada com os moldes
   aprendidos na posição inicial (vizinho mais próximo, com alinhamento pelo centróide), e regras
   simples corrigem impossibilidades (um rei de cada cor, nada de peão na 1ª/8ª fileira).
4. **Orientação** — por padrão a sua cor fica embaixo (como nos apps de xadrez), a não ser que os
   peões/reis mostrem claramente o contrário.
5. **Lance** — a posição vira FEN e vai para o Stockfish 16 (NNUE), que devolve os melhores lances,
   convertidos para notação em português (R, D, T, B, C).

## Compilar

Requisitos: JDK 17+, Android SDK (plataforma 35) e NDK 27.

```bash
# 1) Stockfish 16: código-fonte de https://github.com/official-stockfish/Stockfish/releases/tag/sf_16
#    (dentro de src/, rode `make net` se a rede nn-5af11540bbfe.nnue não vier junto)
./engine/build_stockfish.sh /caminho/Stockfish-sf_16/src   # gera jniLibs/*/libstockfish*.so e o asset .nnue

# 2) APK
./gradlew assembleRelease     # app/build/outputs/apk/release/app-release.apk
```

O executável do Stockfish vai empacotado como `lib/<abi>/libstockfish.so` porque o Android só deixa
executar binários instalados junto do APK (`nativeLibraryDir`). Em ARMv8.2+ é usada a versão com
instruções *dot product* (`libstockfish_dotprod.so`), mais rápida.

### Testes

```bash
# prints sintéticos de apps de xadrez (3 temas/estilos de peças, retrato e paisagem)
npm pack chessground cm-chessboard && mkdir -p cg cm && tar xzf chessground-*.tgz -C cg && tar xzf cm-chessboard-*.tgz -C cm
node tools/gen_fixtures.cjs cg/package cm/package app/src/test/fixtures

./gradlew testDebugUnitTest                                  # visão + regras
STOCKFISH_BIN=/caminho/stockfish-para-pc ./gradlew testDebugUnitTest   # + ponta a ponta com o motor
```

## Licenças

- Stockfish 16 — GPL v3 (https://stockfishchess.org). Como o APK inclui o Stockfish, a distribuição
  do APK segue a GPL v3.

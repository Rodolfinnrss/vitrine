<p align="center"><img src="ios/Horda/Assets.xcassets/AppIcon.appiconset/icon.png" width="110" alt=""></p>
<h1 align="center">Horda 99</h1>
<p align="center"><b>Um canhão, um portão x99 e onze mil inimigos.</b><br>Jogo para iPhone e iPad. Funciona sem internet, sem anúncios.</p>

| Portão x99 | Placas +1 | Torre |
|---|---|---|
| ![Portão](telas/2-portao.jpg) | ![Placas](telas/3-placas.jpg) | ![Torre](telas/4-torre.jpg) |

## Como jogar

Arraste o dedo para mover o canhão; ele atira sozinho.

- **Portão roxo:** cada soldado que passa vira 99 (ou o número da fase).
- **Placas +1, à esquerda:** encoste para ganhar canhões, até 19. Enquanto isso, você não atira.
- **Torre, à direita:** mande soldados para construir o arqueiro. Continue mandando para subir até o nível 5.
- A horda enfurece com o tempo. Se 150 inimigos passarem da paliçada, ou um gigante, acabou.

As moedas compram melhorias entre as partidas. As fases trazem portões que andam, portões falsos, gigantes e hordas mais rápidas; depois da 7ª elas se repetem mais difíceis.

## Instalar no iPhone

O app não está na App Store e o [`Horda99.ipa`](Horda99.ipa) **não vem assinado**. Instale com [AltStore](https://altstore.io) ou [Sideloadly](https://sideloadly.io), que assinam com a sua conta Apple. Com conta gratuita, ele vence em 7 dias e precisa ser reinstalado. Requer iOS 16.

Com um Mac: rode `npm ci && npm run build` em `jogo/`, abra `ios/Horda.xcodeproj` no Xcode 16 ou mais novo, escolha sua conta em *Signing & Capabilities* e aperte Run.

## Desenvolver

```
jogo/src/niveis.js     fases, dificuldade e preço das melhorias
jogo/src/sim.js        regras, sem nada de gráfico
jogo/src/mundo.js      cenário, canhões, torre · soldados.js, efeitos.js, som.js
jogo/testes/           regras e dificuldade, com jogadores automáticos
ios/                   aplicativo em Swift que carrega o jogo
```

```sh
cd jogo && npm ci
npm test                              # regras e dificuldade
node testes/bots.mjs 1 7              # tabela de equilíbrio por fase
npm run build -- /tmp/horda.html      # joga em qualquer navegador
```

O GitHub testa, compila e joga no simulador a cada envio. Com `[ipa]` na mensagem do commit, ele também atualiza o `Horda99.ipa` e as telas desta pasta.

O jogo é escrito em JavaScript com [three.js](https://threejs.org) (MIT) e roda dentro de uma WKWebView. A fonte é a [Titan One](https://fonts.google.com/specimen/Titan+One) (OFL). Modelos e sons são gerados por código.

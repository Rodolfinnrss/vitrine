# Cine Livre (Android)

App Android com o acervo de filmes do **Internet Archive** (coleção *Feature Films*):
cerca de 29 mil filmes, com capa, título, ano, duração e descrição, para assistir no celular.

- Catálogo completo com rolagem infinita (API de *scrape*, sem o limite de 10 mil da busca comum)
- Busca por título, diretor ou assunto
- Categorias: Terror, Comédia, Noir, Faroeste, Ficção científica, Cinema mudo, Animação e outras
- Ordenar por mais vistos, adicionados recentemente, título ou ano
- **Minha lista** (favoritos) e **Assistidos**, guardados no aparelho
- Player em tela cheia (ExoPlayer) que continua de onde você parou e passa sozinho para a próxima parte
- Se um arquivo falhar, o player tenta sozinho outra versão do mesmo vídeo ou outro servidor
- Legendas do próprio Internet Archive (botão CC); a legenda em português liga sozinha quando existe
- Botão para abrir o vídeo em outro app (VLC, MX Player...) quando quiser

## Instalar

Baixe `dist/CineLivre.apk` no celular e abra o arquivo. O Android pede para permitir
"instalar apps desconhecidos" para o navegador ou gerenciador de arquivos. Requer Android 5.0 ou mais novo.

## Compilar

Precisa de JDK 17+ e do Android SDK (o Gradle baixa o resto).

```bash
ANDROID_HOME=~/android-sdk ./build.sh      # gera dist/CineLivre.apk
```

Na primeira vez o script cria uma chave de assinatura em `~/.android/cinelivre.jks`.
Guarde essa chave: só APKs assinados com ela instalam por cima de uma versão anterior.

## Como funciona

- `assets/web/`: a interface (HTML, CSS e JS), exibida num WebView. Os arquivos são servidos em
  `https://appassets.androidplatform.net/` para que as chamadas ao archive.org funcionem com CORS normal.
- `MainActivity.java`: o WebView e a ponte `window.Android` (requisições HTTP pelo Android, abrir o player e links).
- `PlayerActivity.java`: player com ExoPlayer (Media3) em paisagem, com retomada de posição e legendas.

Para cada filme, o app lê os metadados do item e monta, para cada vídeo, uma lista de endereços em ordem
de preferência: o melhor MP4 (H.264), o mesmo arquivo direto no servidor do item, e outras versões
(MP4 menor, MKV). Itens com várias partes viram uma lista.

Quando algo falha, a tela mostra o motivo e um "Detalhe técnico" (por exemplo `ERROR_CODE_IO_NETWORK_CONNECTION_FAILED`).

## Sobre o conteúdo

Os filmes são hospedados pelo Internet Archive e, em sua maioria, estão em domínio público.
O acervo é enviado por usuários; o Internet Archive retira itens quando recebe pedido do dono dos direitos.

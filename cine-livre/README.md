# Cine Livre (Android)

App Android com o acervo de filmes do **Internet Archive** (coleção *Feature Films*):
cerca de 29 mil filmes, com capa, título, ano, duração e descrição, para assistir no celular.

- Catálogo completo com rolagem infinita (API de *scrape*, sem o limite de 10 mil da busca comum)
- Busca por título, diretor ou assunto
- Categorias: Terror, Comédia, Noir, Faroeste, Ficção científica, Cinema mudo, Animação e outras
- Ordenar por mais vistos, adicionados recentemente, título ou ano
- **Minha lista** (favoritos) e **Assistidos**, guardados no aparelho
- Player em tela cheia que continua de onde você parou e passa sozinho para a próxima parte
- Botão para abrir o vídeo em outro app (VLC, MX Player...) quando quiser

## Instalar

Baixe `dist/CineLivre.apk` no celular e abra o arquivo. O Android pede para permitir
"instalar apps desconhecidos" para o navegador ou gerenciador de arquivos. Requer Android 5.0 ou mais novo.

## Compilar

Não usa Gradle: o `build.sh` chama direto as ferramentas do Android SDK.

```bash
sdkmanager "platforms;android-34" "build-tools;36.1.0"
ANDROID_HOME=~/android-sdk ./build.sh      # gera dist/CineLivre.apk
```

Na primeira vez o script cria uma chave de assinatura em `~/.android/cinelivre.jks`.
Guarde essa chave: só APKs assinados com ela instalam por cima de uma versão anterior.

## Como funciona

- `assets/web/`: a interface (HTML, CSS e JS), exibida num WebView. Os arquivos são servidos em
  `https://appassets.androidplatform.net/` para que as chamadas ao archive.org funcionem com CORS normal.
- `MainActivity.java`: o WebView e a ponte `window.Android` (abrir o player e links).
- `PlayerActivity.java`: player nativo (`VideoView`) em paisagem, com retomada de posição.

Para cada filme, o app lê os metadados do item e escolhe o melhor arquivo MP4 (H.264) de cada vídeo.
Itens com várias partes viram uma lista.

## Sobre o conteúdo

Os filmes são hospedados pelo Internet Archive e, em sua maioria, estão em domínio público.
O acervo é enviado por usuários; o Internet Archive retira itens quando recebe pedido do dono dos direitos.

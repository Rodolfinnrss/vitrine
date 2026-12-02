# Trailers

Site estático de trailers e filmes completos. Os dados (título, sinopse, pôsteres, trailers do YouTube) vêm da **API do TMDB**, e o filme é reproduzido via **iframe** do player da [Embed Movies](https://embedmovies.org/#playground).

## Como usar

1. Crie uma chave da API v3 do TMDB em <https://www.themoviedb.org/settings/api>.
2. Abra `index.html` no navegador. Na primeira visita, o site pede a chave e a guarda só no seu navegador.
   - Ou cole a chave em `config.js` (`TMDB_API_KEY`). Não faça commit dela.

Sem chave, o site continua mostrando o filme em destaque pelo player.

## Como o player é montado

Conforme a documentação da Embed Movies, o filme é um iframe com a URL:

```
https://myembed.biz/filme/{id}
```

`{id}` aceita o ID do TMDB (ex.: `550`) ou do IMDB (ex.: `tt0137523`). Séries usam `/serie/{id}/{temporada}/{episódio}`, que não está implementado aqui.

Em `config.js`:

- `FEATURED_TMDB_ID`: filme em destaque na página inicial (padrão `550`, o exemplo da documentação).
- `EMBED_BASE_URL`: base do player (padrão `https://myembed.biz`).

## Rotas

| Rota | Tela |
|---|---|
| `#/` | Início: destaque, em alta e populares |
| `#/busca/<termo>` | Resultados da busca |
| `#/filme/<id>` | Detalhes com o trailer |
| `#/filme/<id>/assistir` | Detalhes com o filme completo (iframe) |

## Arquivos

- `index.html`: estrutura da página
- `styles.css`: estilo (tema escuro)
- `app.js`: chamadas ao TMDB, renderização e rotas
- `config.js`: configuração

Sem build. Basta servir a pasta com qualquer servidor estático.

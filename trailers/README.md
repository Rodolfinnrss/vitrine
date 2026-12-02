# Trailers

Site estático no estilo Netflix: destaque rotativo, fileiras por categoria, franquias (Vingadores etc.), gêneros e a lista completa de filmes do TMDB. Os filmes são reproduzidos via **iframe** do player da [Embed Movies](https://embedmovies.org/#playground), e os trailers vêm do YouTube.

## Como usar

1. Crie uma chave da API v3 do TMDB em <https://www.themoviedb.org/settings/api>.
2. Abra `index.html` no navegador. Na primeira visita, o site pede a chave e a guarda só no navegador.
   - Ou cole a chave em `config.js` (`TMDB_API_KEY`). Não faça commit dela.

## Telas

- **Início:** destaque rotativo com os filmes em alta, depois fileiras: Em alta, Populares, Mais bem avaliados, franquias (Vingadores, Star Wars, Harry Potter, Velozes e Furiosos, Missão: Impossível, John Wick, Jurassic Park, Toy Story, Matrix, O Senhor dos Anéis), Nos cinemas, Em breve e gêneros.
- **Explorar:** todos os filmes do TMDB em ordem de popularidade, com filtro por lista ou gênero e "Carregar mais" (a API limita a 500 páginas por lista).
- **Coleção:** todos os filmes de uma franquia, do mais antigo para o mais novo.
- **Filme:** aba "Trailer" (YouTube) e aba "Assistir filme" (iframe da Embed Movies).
- **Busca:** pelo campo no cabeçalho.

## Como o player é montado

Conforme a documentação da Embed Movies, o filme é um iframe com a URL:

```
https://myembed.biz/filme/{id}
```

`{id}` aceita o ID do TMDB (ex.: `550`) ou do IMDB (ex.: `tt0137523`). Séries usam `/serie/{id}/{temporada}/{episódio}`, que não está implementado aqui.

Em `config.js`, `EMBED_BASE_URL` define a base do player (padrão `https://myembed.biz`).

## Rotas

| Rota | Tela |
|---|---|
| `#/` | Início |
| `#/explorar/<lista>` | Explorar (`all`, `trending`, `popular`, `top_rated`, `now_playing`, `upcoming`, `genre-<id>`) |
| `#/colecao/<id>` | Coleção (franquia) |
| `#/filme/<id>` | Detalhes com trailer |
| `#/filme/<id>/assistir` | Detalhes com o filme completo (iframe) |
| `#/busca/<termo>` | Resultados da busca |

## Arquivos

- `index.html`: estrutura da página
- `styles.css`: estilo
- `app.js`: chamadas ao TMDB, renderização e rotas
- `config.js`: configuração

Sem build. Basta servir a pasta com qualquer servidor estático.

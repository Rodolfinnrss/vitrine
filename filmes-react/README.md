# Filmes (React + TypeScript)

Projeto React + TypeScript com Vite que consome a API do TMDB, com busca, listas paginadas, detalhes do filme, trailer do YouTube e o filme completo pelo player da Embed Movies (iframe). Baseado no tutorial "Como consumir uma API de FILMES com REACT e TypeScript (TMDB API)".

## Como rodar

1. Crie uma chave da API v3 do TMDB em <https://www.themoviedb.org/settings/api>.
2. Instale e rode:

```bash
npm install
cp .env.example .env     # e cole sua chave em VITE_TMDB_API_KEY
npm run dev
```

Sem a chave no `.env`, o site pede a chave na primeira visita e a guarda só no navegador.

## Scripts

- `npm run dev`: servidor de desenvolvimento
- `npm run build`: checagem de tipos e build de produção em `dist/`
- `npm run preview`: serve o build
- `npm run lint`: oxlint

## Rotas

| Rota | Tela |
|---|---|
| `/` | Destaque (tendências da semana) e populares |
| `/populares` | Lista de populares, com "Carregar mais" |
| `/em-breve` | Próximos lançamentos, com "Carregar mais" |
| `/busca?q=termo` | Resultados da busca |
| `/filme/:id` | Detalhes com trailer do YouTube e filmes parecidos |
| `/filme/:id/assistir` | Detalhes com o filme completo (iframe da Embed Movies) |

## Estrutura

- `src/api/tmdb.ts`: cliente da API do TMDB, escolha do trailer e URLs de imagem e de player
- `src/hooks/useTmdb.ts`: busca de dados com cancelamento ao trocar de tela
- `src/components/`: cabeçalho, cartões, grade, chave da API e estados
- `src/pages/`: início, listas, busca e detalhes do filme
- `src/types.ts`: tipos dos dados do TMDB

## Embed Movies

O filme completo é um iframe com a URL `https://myembed.biz/filme/{id}`, onde `{id}` é o ID do TMDB (ex.: `550`) ou do IMDB. Veja a documentação em <https://embedmovies.org/#playground>. O conteúdo é de terceiros, e a responsabilidade pelo acesso é de quem assiste.

Dados e pôsteres: TMDB. Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.

// Configuração do site de trailers.
//
// TMDB_API_KEY: sua chave da API v3 do TMDB (https://www.themoviedb.org/settings/api).
//   Se deixar vazio, o site pede a chave na primeira visita e a guarda só no seu navegador.
// EMBED_BASE_URL: base do player da Embed Movies (https://embedmovies.org/#playground).
//   O filme é reproduzido em: {EMBED_BASE_URL}/filme/{id}  (id do TMDB ou IMDB).

window.TRAILERS_CONFIG = {
  TMDB_API_KEY: "",
  LANGUAGE: "pt-BR",
  REGION: "BR",
  EMBED_BASE_URL: "https://myembed.biz",
};

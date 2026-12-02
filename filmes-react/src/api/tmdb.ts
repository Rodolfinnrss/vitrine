import type { Movie, Paged, Video } from "../types";

const API_BASE = "https://api.themoviedb.org/3";
const IMG_BASE = "https://image.tmdb.org/t/p";
const LANGUAGE = "pt-BR";
const STORAGE_KEY = "tmdb_api_key";
const EMBED_BASE = "https://myembed.biz";

// Chave vem de .env (VITE_TMDB_API_KEY) ou do que o usuário colou na tela inicial.
export function getApiKey(): string {
  const fromEnv = (import.meta.env.VITE_TMDB_API_KEY ?? "").trim();
  if (fromEnv) return fromEnv;
  try {
    return (localStorage.getItem(STORAGE_KEY) ?? "").trim();
  } catch {
    return "";
  }
}

export function saveApiKey(key: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, key.trim());
  } catch {
    /* sem armazenamento: a chave vale só até recarregar */
  }
}

export function clearApiKey(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignora */
  }
}

export class TmdbError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function tmdb<T>(path: string, params: Record<string, string> = {}, signal?: AbortSignal): Promise<T> {
  const key = getApiKey();
  if (!key) throw new TmdbError(401, "Chave do TMDB não informada.");

  const url = new URL(`${API_BASE}${path}`);
  url.searchParams.set("api_key", key);
  url.searchParams.set("language", LANGUAGE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url, { signal });
  if (!res.ok) throw new TmdbError(res.status, `Erro ${res.status} ao falar com o TMDB.`);
  return (await res.json()) as T;
}

export const getTrending = (signal?: AbortSignal) =>
  tmdb<Paged<Movie>>("/trending/movie/week", {}, signal);

export const getMovieList = (list: "popular" | "top_rated" | "upcoming" | "now_playing", page = 1, signal?: AbortSignal) =>
  tmdb<Paged<Movie>>(`/movie/${list}`, { page: String(page), region: "BR" }, signal);

export const getSimilarMovies = (id: number, signal?: AbortSignal) =>
  tmdb<Paged<Movie>>(`/movie/${id}/similar`, {}, signal);

export const searchMovies = (query: string, signal?: AbortSignal) =>
  tmdb<Paged<Movie>>("/search/movie", { query, include_adult: "false" }, signal);

export const getMovie = (id: string, signal?: AbortSignal) =>
  tmdb<Movie>(`/movie/${id}`, { append_to_response: "videos,credits", include_video_language: "pt,en,null" }, signal);

// Trailer oficial do YouTube: Trailer > Teaser; oficial e em português primeiro.
export function pickTrailer(videos: Video[] = []): Video | undefined {
  const score = (v: Video) => (v.type === "Trailer" ? 20 : 10) + (v.official ? 5 : 0) + (v.iso_639_1 === "pt" ? 3 : 0);
  return videos
    .filter((v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser"))
    .sort((a, b) => score(b) - score(a))[0];
}

export const youtubeEmbedUrl = (key: string) =>
  `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?rel=0`;

// Filme completo pelo player da Embed Movies (ID do TMDB ou IMDB).
export const movieEmbedUrl = (id: number | string) => `${EMBED_BASE}/filme/${encodeURIComponent(String(id))}`;

export const posterUrl = (path: string | null, size: "w342" | "w500" = "w342") =>
  path ? `${IMG_BASE}/${size}${path}` : null;

export const backdropUrl = (path: string | null) => (path ? `${IMG_BASE}/w1280${path}` : null);

export interface Movie {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  vote_average: number;
  runtime?: number;
  tagline?: string;
  genres?: { id: number; name: string }[];
  credits?: { cast: { id: number; name: string; character: string }[] };
  videos?: { results: Video[] };
}

export interface Video {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
  iso_639_1: string;
  published_at: string;
}

export interface Paged<T> {
  page: number;
  total_pages: number;
  results: T[];
}

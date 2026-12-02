import { useEffect, useState } from "react";
import { getMovieList } from "../api/tmdb";
import { useTmdb } from "../hooks/useTmdb";
import { MovieGrid } from "../components/MovieGrid";
import { Loading, ErrorMessage } from "../components/Status";
import type { Movie } from "../types";

interface Props {
  title: string;
  list: "popular" | "top_rated" | "upcoming" | "now_playing";
}

// Lista paginada com "Carregar mais" (a API do TMDB limita a 500 páginas).
export function ListPage({ title, list }: Props) {
  const [page, setPage] = useState(1);
  const [movies, setMovies] = useState<Movie[]>([]);
  const current = useTmdb((s) => getMovieList(list, page, s), [list, page]);

  // Quando uma página chega, substitui (página 1) ou acrescenta (demais).
  useEffect(() => {
    // Só usa os dados quando correspondem à página atual (evita duplicar a anterior).
    if (!current.data || current.data.page !== page) return;
    const incoming = current.data.results;
    setMovies((prev) => (page === 1 ? incoming : [...prev, ...incoming]));
  }, [current.data, page]);

  const totalPages = Math.min(current.data?.total_pages ?? 1, 500);

  return (
    <section className="section section-page">
      <h1 className="page-title">{title}</h1>
      {movies.length > 0 && <MovieGrid movies={movies} />}
      {current.loading && <Loading />}
      {current.error && <ErrorMessage message={current.error} />}
      {!current.loading && !current.error && page < totalPages && (
        <div className="more">
          <button className="btn btn-ghost" onClick={() => setPage((p) => p + 1)}>Carregar mais</button>
        </div>
      )}
    </section>
  );
}

import { useSearchParams } from "react-router-dom";
import { searchMovies } from "../api/tmdb";
import { useTmdb } from "../hooks/useTmdb";
import { MovieGrid } from "../components/MovieGrid";
import { Loading, ErrorMessage } from "../components/Status";

export function Search() {
  const [params] = useSearchParams();
  const q = params.get("q")?.trim() ?? "";
  const result = useTmdb((s) => (q ? searchMovies(q, s) : Promise.resolve({ page: 1, total_pages: 0, results: [] })), [q]);

  return (
    <section className="section section-page">
      <h1 className="page-title">{q ? `Resultados para “${q}”` : "Busca"}</h1>
      {result.loading && q && <Loading />}
      {result.error && <ErrorMessage message={result.error} />}
      {result.data && (result.data.results.length ? <MovieGrid movies={result.data.results} /> : <p className="state">Nenhum filme encontrado.</p>)}
    </section>
  );
}

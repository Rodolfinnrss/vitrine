import { getTrending, getMovieList, backdropUrl } from "../api/tmdb";
import { useTmdb } from "../hooks/useTmdb";
import { MovieGrid } from "../components/MovieGrid";
import { Loading, ErrorMessage } from "../components/Status";
import { Link } from "react-router-dom";
import type { Movie } from "../types";

export function Home() {
  const trending = useTmdb((s) => getTrending(s), []);
  const popular = useTmdb((s) => getMovieList("popular", 1, s), []);

  const hero: Movie | undefined = trending.data?.results.find((m) => m.backdrop_path && m.overview);

  return (
    <>
      {trending.loading && <Loading />}
      {trending.error && <ErrorMessage message={trending.error} />}

      {hero && (
        <section className="hero" style={{ backgroundImage: `url('${backdropUrl(hero.backdrop_path)}')` }}>
          <div className="hero-content">
            <p className="eyebrow">Em alta esta semana</p>
            <h1>{hero.title}</h1>
            <p className="overview">{hero.overview}</p>
            <div className="hero-actions">
              <Link className="btn btn-light" to={`/filme/${hero.id}`}>▶ Ver trailer</Link>
              <Link className="btn btn-ghost" to={`/filme/${hero.id}/assistir`}>Assistir filme</Link>
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <h2 className="section-title">Populares</h2>
        {popular.loading && <Loading />}
        {popular.error && <ErrorMessage message={popular.error} />}
        {popular.data && <MovieGrid movies={popular.data.results} />}
      </section>
    </>
  );
}

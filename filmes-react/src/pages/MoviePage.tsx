import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getMovie, getSimilarMovies, pickTrailer, youtubeEmbedUrl, movieEmbedUrl, posterUrl } from "../api/tmdb";
import { useTmdb } from "../hooks/useTmdb";
import { Loading, ErrorMessage } from "../components/Status";
import { MovieGrid } from "../components/MovieGrid";

type Tab = "trailer" | "assistir";

export function MoviePage({ forceTab }: { forceTab?: Tab }) {
  const { id = "" } = useParams();
  const [tab, setTab] = useState<Tab>(forceTab ?? "trailer");
  const movie = useTmdb((s) => getMovie(id, s), [id]);

  if (movie.loading) return <Loading />;
  if (movie.error) return <ErrorMessage message={movie.error} />;
  if (!movie.data) return null;

  const m = movie.data;
  const trailer = pickTrailer(m.videos?.results);
  const poster = posterUrl(m.poster_path, "w500");
  const cast = (m.credits?.cast ?? []).slice(0, 6).map((c) => c.name).join(", ");
  const runtime = m.runtime ? `${Math.floor(m.runtime / 60)}h ${m.runtime % 60}min` : "";

  return (
    <article className="detail">
      <Link to="/" className="back">← Início</Link>
      <div className="detail-grid">
        <div className="detail-poster">{poster && <img src={poster} alt={`Pôster de ${m.title}`} />}</div>
        <div className="detail-info">
          <h1>{m.title}</h1>
          {m.tagline && <p className="tagline">{m.tagline}</p>}
          <p className="meta">{[m.release_date?.slice(0, 4), runtime, m.vote_average ? `★ ${m.vote_average.toFixed(1)}` : ""].filter(Boolean).join(" · ")}</p>
          {m.genres && m.genres.length > 0 && <p className="genres">{m.genres.map((g) => g.name).join(", ")}</p>}
          <p className="overview">{m.overview || "Sinopse indisponível."}</p>
          {cast && <p className="cast"><strong>Elenco:</strong> {cast}</p>}

          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "trailer"} className="tab" onClick={() => setTab("trailer")}>Trailer</button>
            <button role="tab" aria-selected={tab === "assistir"} className="tab" onClick={() => setTab("assistir")}>Assistir filme</button>
          </div>

          {tab === "trailer" ? (
            trailer ? (
              <div className="player">
                <iframe
                  src={youtubeEmbedUrl(trailer.key)}
                  title={trailer.name}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="player player-empty"><p>Nenhum trailer disponível para este filme.</p></div>
            )
          ) : (
            <>
              <div className="player">
                <iframe
                  src={movieEmbedUrl(m.id)}
                  title="Assistir filme"
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
              <p className="player-foot">
                Não abre? <a href={movieEmbedUrl(m.id)} target="_blank" rel="noopener noreferrer">Abrir o player em nova aba</a>.
              </p>
            </>
          )}
        </div>
      </div>
      <SimilarMovies id={m.id} />
    </article>
  );
}

// Filmes parecidos (endpoint "similar" do TMDB).
function SimilarMovies({ id }: { id: number }) {
  const similar = useTmdb((s) => getSimilarMovies(id, s), [id]);
  const others = similar.data?.results.filter((x) => x.poster_path).slice(0, 12) ?? [];
  if (!others.length) return null;
  return (
    <section className="section">
      <h2 className="section-title">Filmes parecidos</h2>
      <MovieGrid movies={others} />
    </section>
  );
}

import { Link } from "react-router-dom";
import type { Movie } from "../types";
import { posterUrl } from "../api/tmdb";

export function MovieCard({ movie }: { movie: Movie }) {
  const poster = posterUrl(movie.poster_path);
  const year = movie.release_date?.slice(0, 4);
  return (
    <Link to={`/filme/${movie.id}`} className="card" aria-label={movie.title}>
      <div className="card-poster">
        {poster ? <img src={poster} alt="" loading="lazy" /> : <span className="card-noimg">{movie.title}</span>}
      </div>
      <div className="card-title">{movie.title}</div>
      <div className="card-meta">
        {[year, movie.vote_average ? `★ ${movie.vote_average.toFixed(1)}` : ""].filter(Boolean).join(" · ")}
      </div>
    </Link>
  );
}

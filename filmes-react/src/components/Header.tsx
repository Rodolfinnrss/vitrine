import { useState, type FormEvent } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

export function Header() {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q) navigate(`/busca?q=${encodeURIComponent(q)}`);
  }

  return (
    <header className="header">
      <Link to="/" className="logo">Filmes</Link>
      <nav className="nav" aria-label="Principal">
        <NavLink to="/" end>Início</NavLink>
        <NavLink to="/populares">Populares</NavLink>
        <NavLink to="/em-breve">Em breve</NavLink>
      </nav>
      <form className="search" onSubmit={submit} role="search">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar filme…"
          aria-label="Buscar filme"
        />
      </form>
    </header>
  );
}

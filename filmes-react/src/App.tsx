import { useState } from "react";
import { Route, Routes } from "react-router-dom";
import { getApiKey } from "./api/tmdb";
import { Header } from "./components/Header";
import { ApiKeyGate } from "./components/ApiKeyGate";
import { Home } from "./pages/Home";
import { ListPage } from "./pages/ListPage";
import { Search } from "./pages/Search";
import { MoviePage } from "./pages/MoviePage";

export default function App() {
  const [hasKey, setHasKey] = useState(() => Boolean(getApiKey()));

  return (
    <>
      <Header />
      <main className="app">
        {!hasKey ? (
          <ApiKeyGate onSaved={() => setHasKey(true)} />
        ) : (
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/populares" element={<ListPage key="popular" title="Populares" list="popular" />} />
            <Route path="/em-breve" element={<ListPage key="upcoming" title="Em breve" list="upcoming" />} />
            <Route path="/busca" element={<Search />} />
            <Route path="/filme/:id" element={<MoviePage />} />
            <Route path="/filme/:id/assistir" element={<MoviePage forceTab="assistir" />} />
            <Route path="*" element={<p className="state">Página não encontrada.</p>} />
          </Routes>
        )}
      </main>
      <footer className="footer">
        Dados e pôsteres: <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">TMDB</a>. Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.
      </footer>
    </>
  );
}

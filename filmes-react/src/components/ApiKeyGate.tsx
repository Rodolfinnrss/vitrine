import { useState, type FormEvent } from "react";
import { saveApiKey } from "../api/tmdb";

// Tela que pede a chave do TMDB quando ela não está no .env nem salva no navegador.
export function ApiKeyGate({ onSaved }: { onSaved: () => void }) {
  const [value, setValue] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    saveApiKey(value);
    onSaved();
  }

  return (
    <section className="key-card">
      <h2>Conecte sua chave do TMDB</h2>
      <p>
        Cole sua chave da API v3 do TMDB. Ela fica salva só neste navegador. Você também pode defini-la no
        arquivo <code>.env</code> como <code>VITE_TMDB_API_KEY</code>.
      </p>
      <form className="key-form" onSubmit={submit}>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Sua chave v3 do TMDB"
          autoComplete="off"
          spellCheck={false}
          aria-label="Chave da API do TMDB"
        />
        <button className="btn btn-primary" type="submit">Salvar chave</button>
      </form>
      <p className="key-help">
        Crie a sua em <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer">themoviedb.org/settings/api</a>.
      </p>
    </section>
  );
}

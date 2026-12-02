(() => {
  "use strict";

  const cfg = window.TRAILERS_CONFIG || {};
  const LANGUAGE = cfg.LANGUAGE || "pt-BR";
  const REGION = cfg.REGION || "BR";
  const FEATURED_ID = String(cfg.FEATURED_TMDB_ID || 550);
  const EMBED_BASE = (cfg.EMBED_BASE_URL || "https://myembed.biz").replace(/\/+$/, "");
  const KEY_STORAGE = "trailers_tmdb_api_key";

  const app = document.getElementById("app");
  const header = document.getElementById("header");
  const searchForm = document.getElementById("searchForm");
  const searchInput = document.getElementById("searchInput");

  // Cada render recebe um número; respostas antigas (de navegação anterior) são descartadas.
  let renderToken = 0;
  const cache = new Map();
  let sessionKey = "";

  // ---------- utilidades ----------

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const isValidId = (id) => /^\d+$|^tt\d+$/.test(String(id || ""));

  const img = (path, size) => (path ? `https://image.tmdb.org/t/p/${size}${path}` : "");

  const embedUrl = (id) => `${EMBED_BASE}/filme/${encodeURIComponent(id)}`;

  function getKey() {
    const fromConfig = (cfg.TMDB_API_KEY || "").trim();
    if (fromConfig) return fromConfig;
    try {
      return (localStorage.getItem(KEY_STORAGE) || "").trim();
    } catch {
      return "";
    }
  }

  function saveKey(key) {
    try {
      localStorage.setItem(KEY_STORAGE, key);
    } catch {
      /* navegador sem armazenamento: a chave vale só para esta visita */
      sessionKey = key;
    }
  }

  function currentKey() {
    return getKey() || sessionKey;
  }

  async function tmdb(path, params = {}) {
    const key = currentKey();
    if (!key) throw new Error("NO_KEY");

    const url = new URL(`https://api.themoviedb.org/3${path}`);
    url.searchParams.set("api_key", key);
    url.searchParams.set("language", LANGUAGE);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

    const cacheKey = url.toString().replace(key, "KEY");
    if (cache.has(cacheKey)) return cache.get(cacheKey);

    const res = await fetch(url);
    if (res.status === 401) throw new Error("BAD_KEY");
    if (!res.ok) throw new Error(`TMDB ${res.status}`);
    const data = await res.json();
    cache.set(cacheKey, data);
    return data;
  }

  // Escolhe o melhor vídeo do YouTube: trailer oficial em português > em inglês > teaser.
  function pickTrailer(videos = []) {
    const candidates = videos.filter((v) => v.site === "YouTube" && v.key && (v.type === "Trailer" || v.type === "Teaser"));
    const score = (v) =>
      (v.type === "Trailer" ? 20 : 10) +
      (v.official ? 5 : 0) +
      (v.iso_639_1 === LANGUAGE.slice(0, 2) ? 3 : 0);
    candidates.sort((a, b) => score(b) - score(a) || String(b.published_at).localeCompare(String(a.published_at)));
    return candidates[0] || null;
  }

  // ---------- componentes ----------

  function keyCard(message = "") {
    return `
      <section class="key-card" aria-labelledby="keyTitle">
        <h2 id="keyTitle">Conecte sua chave do TMDB</h2>
        <p>Os trailers, pôsteres e buscas vêm da API do TMDB. Cole sua chave da API v3 (fica salva só neste navegador).
          Sem ela, você ainda pode assistir ao filme em destaque pelo player.</p>
        ${message ? `<p class="key-error">${esc(message)}</p>` : ""}
        <form id="keyForm" class="key-form">
          <input id="keyInput" type="text" placeholder="Sua chave v3 do TMDB" autocomplete="off" spellcheck="false" aria-label="Chave da API do TMDB" required>
          <button class="btn btn-primary" type="submit">Salvar chave</button>
        </form>
        <p class="key-help">Crie a sua em <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">themoviedb.org/settings/api</a>.</p>
      </section>`;
  }

  function bindKeyForm() {
    const form = document.getElementById("keyForm");
    if (!form) return;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const value = document.getElementById("keyInput").value.trim();
      if (!value) return;
      saveKey(value);
      cache.clear();
      route();
    });
  }

  function movieCard(m) {
    const year = (m.release_date || "").slice(0, 4);
    const rating = m.vote_average ? `★ ${m.vote_average.toFixed(1)}` : "";
    const poster = img(m.poster_path, "w342");
    return `
      <a class="card" href="#/filme/${esc(m.id)}">
        <div class="card-poster">
          ${poster ? `<img src="${esc(poster)}" alt="" loading="lazy">` : `<span class="card-noimg">${esc(m.title)}</span>`}
        </div>
        <div class="card-title">${esc(m.title)}</div>
        <div class="card-meta">${esc([year, rating].filter(Boolean).join(" · "))}</div>
      </a>`;
  }

  function grid(movies) {
    if (!movies?.length) return `<p class="state">Nenhum filme encontrado.</p>`;
    return `<div class="grid">${movies.map(movieCard).join("")}</div>`;
  }

  function playerHtml(tab, { trailer, movieId }) {
    if (tab === "assistir") {
      const url = embedUrl(movieId);
      return `
        <div class="player">
          <iframe src="${esc(url)}" title="Assistir filme" allowfullscreen
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerpolicy="no-referrer-when-downgrade"></iframe>
        </div>
        <p class="player-foot">Não abre? <a href="${esc(url)}" target="_blank" rel="noopener">Abrir o player em nova aba</a>.</p>`;
    }
    if (!trailer) {
      return `<div class="player player-empty"><p>Nenhum trailer disponível para este filme.</p></div>`;
    }
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(trailer.key)}?rel=0`;
    return `
      <div class="player">
        <iframe src="${esc(src)}" title="${esc(trailer.name || "Trailer")}" allowfullscreen
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe>
      </div>`;
  }

  // ---------- páginas ----------

  async function renderHome(token) {
    if (!currentKey()) {
      app.innerHTML = `
        ${keyCard()}
        <section class="section">
          <h2 class="section-title">Filme em destaque</h2>
          ${playerHtml("assistir", { movieId: FEATURED_ID })}
        </section>`;
      bindKeyForm();
      return;
    }

    app.innerHTML = `<div class="state">Carregando…</div>`;
    const [featured, trending, popular] = await Promise.all([
      tmdb(`/movie/${FEATURED_ID}`),
      tmdb("/trending/movie/week"),
      tmdb("/movie/popular", { region: REGION }),
    ]);
    if (token !== renderToken) return;

    const backdrop = img(featured.backdrop_path, "original");
    const year = (featured.release_date || "").slice(0, 4);
    app.innerHTML = `
      <section class="hero" style="${backdrop ? `--backdrop:url('${esc(backdrop)}')` : ""}">
        <div class="hero-content">
          <p class="eyebrow">Em destaque</p>
          <h1>${esc(featured.title)}</h1>
          <p class="meta">${esc([year, featured.vote_average ? `★ ${featured.vote_average.toFixed(1)}` : ""].filter(Boolean).join(" · "))}</p>
          <p class="overview">${esc(featured.overview)}</p>
          <div class="hero-actions">
            <a class="btn btn-primary btn-lg" href="#/filme/${esc(FEATURED_ID)}">▶ Ver trailer</a>
            <a class="btn btn-ghost btn-lg" href="#/filme/${esc(FEATURED_ID)}/assistir">Assistir filme</a>
          </div>
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">Em alta esta semana</h2>
        ${grid(trending.results)}
      </section>

      <section class="section">
        <h2 class="section-title">Populares</h2>
        ${grid(popular.results)}
      </section>`;
  }

  async function renderSearch(query, token) {
    if (!currentKey()) {
      app.innerHTML = keyCard("Informe a chave do TMDB para buscar filmes.");
      bindKeyForm();
      return;
    }
    app.innerHTML = `<div class="state">Buscando “${esc(query)}”…</div>`;
    const data = await tmdb("/search/movie", { query, include_adult: "false" });
    if (token !== renderToken) return;
    app.innerHTML = `
      <section class="section">
        <h2 class="section-title">Resultados para “${esc(query)}”</h2>
        ${grid(data.results)}
      </section>`;
  }

  async function renderMovie(id, tab, token) {
    const back = `<a class="back" href="#/">← Início</a>`;

    // Sem chave: ainda dá para assistir pelo player, usando só o ID.
    if (!currentKey()) {
      app.innerHTML = `
        ${back}
        ${keyCard("Sem a chave do TMDB, mostramos só o player deste filme.")}
        <section class="detail-simple">
          <div class="tabs" role="tablist">${tabsHtml(id, tab)}</div>
          ${playerHtml(tab, { movieId: id })}
        </section>`;
      bindKeyForm();
      return;
    }

    app.innerHTML = `${back}<div class="state">Carregando…</div>`;
    const [data, similar] = await Promise.all([
      tmdb(`/movie/${id}`, {
        append_to_response: "videos,credits",
        include_video_language: `${LANGUAGE.slice(0, 2)},en,null`,
      }),
      tmdb(`/movie/${id}/similar`),
    ]);
    if (token !== renderToken) return;

    const trailer = pickTrailer(data.videos?.results);
    const poster = img(data.poster_path, "w500");
    const backdrop = img(data.backdrop_path, "original");
    const year = (data.release_date || "").slice(0, 4);
    const runtime = data.runtime ? `${Math.floor(data.runtime / 60)}h ${data.runtime % 60}min` : "";
    const genres = (data.genres || []).map((g) => g.name).join(", ");
    const rating = data.vote_average ? `★ ${data.vote_average.toFixed(1)}` : "";
    const cast = (data.credits?.cast || []).slice(0, 6).map((c) => c.name).join(", ");

    app.innerHTML = `
      ${back}
      <section class="detail" style="${backdrop ? `--backdrop:url('${esc(backdrop)}')` : ""}">
        <div class="detail-grid">
          <div class="detail-poster">
            ${poster ? `<img src="${esc(poster)}" alt="Pôster de ${esc(data.title)}">` : ""}
          </div>
          <div class="detail-info">
            <h1>${esc(data.title)}</h1>
            ${data.tagline ? `<p class="tagline">${esc(data.tagline)}</p>` : ""}
            <p class="meta">${esc([year, runtime, rating].filter(Boolean).join(" · "))}</p>
            ${genres ? `<p class="genres">${esc(genres)}</p>` : ""}
            <p class="overview">${esc(data.overview || "Sinopse indisponível.")}</p>
            ${cast ? `<p class="cast"><strong>Elenco:</strong> ${esc(cast)}</p>` : ""}

            <div class="tabs" role="tablist">${tabsHtml(id, tab)}</div>
            ${playerHtml(tab, { trailer, movieId: id })}
          </div>
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">Mais filmes</h2>
        ${grid(similar.results?.slice(0, 12))}
      </section>`;
  }

  function tabsHtml(id, tab) {
    return `
      <a class="tab" role="tab" aria-selected="${tab !== "assistir"}" href="#/filme/${esc(id)}">Trailer</a>
      <a class="tab" role="tab" aria-selected="${tab === "assistir"}" href="#/filme/${esc(id)}/assistir">Assistir filme</a>`;
  }

  // ---------- catálogo de trailers ----------

  const TRAILER_CATEGORIES = {
    popular: "Populares",
    top_rated: "Mais bem avaliados",
    upcoming: "Em breve",
    now_playing: "Nos cinemas",
  };

  async function renderTrailers(category, token) {
    if (!currentKey()) {
      app.innerHTML = keyCard("Informe a chave do TMDB para ver o catálogo de trailers.");
      bindKeyForm();
      return;
    }
    if (!TRAILER_CATEGORIES[category]) category = "popular";

    const tabs = Object.entries(TRAILER_CATEGORIES)
      .map(([k, label]) => `<a class="tab" role="tab" aria-selected="${k === category}" href="#/trailers/${k}">${esc(label)}</a>`)
      .join("");

    app.innerHTML = `
      <section class="section">
        <h1 class="section-title">Trailers</h1>
        <div class="tabs cat-tabs" role="tablist">${tabs}</div>
        <div id="feed"></div>
        <div class="more"><button class="btn btn-ghost" id="loadMore" type="button">Carregar mais</button></div>
      </section>`;

    const feed = document.getElementById("feed");
    const btn = document.getElementById("loadMore");
    let page = 0;
    let totalPages = 1;
    let busy = false;

    const loadPage = async () => {
      if (busy || page >= totalPages) return;
      busy = true;
      btn.disabled = true;
      btn.textContent = "Carregando…";
      try {
        const data = await tmdb(`/movie/${category}`, { page: page + 1, region: REGION });
        if (token !== renderToken) return;
        page = data.page;
        totalPages = Math.min(data.total_pages || 1, 500); // a API do TMDB limita a 500 páginas
        if (!feed.querySelector(".grid")) feed.innerHTML = `<div class="grid"></div>`;
        feed.querySelector(".grid").insertAdjacentHTML("beforeend", (data.results || []).map(movieCard).join(""));
        if (!data.results?.length && page === 1) feed.innerHTML = `<p class="state">Nenhum filme nesta lista.</p>`;
      } catch (err) {
        if (token !== renderToken) return;
        btn.textContent = "Tentar de novo";
        btn.disabled = false;
        busy = false;
        throw err;
      }
      busy = false;
      btn.disabled = false;
      btn.textContent = "Carregar mais";
      btn.hidden = page >= totalPages;
    };

    btn.addEventListener("click", () => loadPage().catch(() => {}));
    await loadPage();
  }

  // ---------- roteamento ----------

  function route() {
    const token = ++renderToken;
    const hash = decodeURIComponent(location.hash.replace(/^#\/?/, ""));
    window.scrollTo(0, 0);

    const fail = (err) => {
      if (token !== renderToken) return;
      if (err.message === "BAD_KEY") {
        try { localStorage.removeItem(KEY_STORAGE); } catch { /* ignora */ }
        sessionKey = "";
        app.innerHTML = keyCard("Chave inválida. Confira e cole de novo.");
        bindKeyForm();
        return;
      }
      app.innerHTML = `<p class="state state-error">Não foi possível carregar agora (${esc(err.message)}). Tente de novo em instantes.</p>`;
    };

    let job;
    const movie = hash.match(/^filme\/([^/]+)(?:\/(assistir))?$/);
    const search = hash.match(/^busca\/(.*)$/);
    const trailers = hash.match(/^trailers(?:\/([a-z_]+))?$/);

    if (movie && isValidId(movie[1])) {
      job = renderMovie(movie[1], movie[2] === "assistir" ? "assistir" : "trailer", token);
    } else if (trailers) {
      job = renderTrailers(trailers[1] || "popular", token);
    } else if (search && search[1].trim()) {
      job = renderSearch(search[1].trim(), token);
    } else {
      job = renderHome(token);
    }
    job.catch(fail);
  }

  searchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = searchInput.value.trim();
    if (q) location.hash = `#/busca/${encodeURIComponent(q)}`;
  });

  let lastY = 0;
  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    header.classList.toggle("scrolled", y > 8);
    header.classList.toggle("hidden", y > lastY && y > 200);
    lastY = y;
  }, { passive: true });

  window.addEventListener("hashchange", route);
  route();
})();

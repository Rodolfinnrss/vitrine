(() => {
  "use strict";

  const cfg = window.TRAILERS_CONFIG || {};
  const LANGUAGE = cfg.LANGUAGE || "pt-BR";
  const REGION = cfg.REGION || "BR";
  const EMBED_BASE = (cfg.EMBED_BASE_URL || "https://myembed.biz").replace(/\/+$/, "");
  const KEY_STORAGE = "trailers_tmdb_api_key";
  const HERO_INTERVAL_MS = 8000;

  const app = document.getElementById("app");
  const header = document.getElementById("header");
  const searchForm = document.getElementById("searchForm");
  const searchInput = document.getElementById("searchInput");

  let renderToken = 0; // respostas de navegações antigas são descartadas
  let heroTimer = null;
  let sessionKey = "";
  const cache = new Map();

  // ---------- utilidades ----------

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const isValidId = (id) => /^\d+$|^tt\d+$/.test(String(id || ""));

  // Só aceita caminhos de imagem simples vindos do TMDB (evita injeção em url()).
  const img = (path, size) => (path && /^\/[\w.\-\/]+$/.test(path) ? `https://image.tmdb.org/t/p/${size}${path}` : "");

  const embedUrl = (id) => `${EMBED_BASE}/filme/${encodeURIComponent(id)}`;

  const yearOf = (m) => (m.release_date || "").slice(0, 4);
  const ratingOf = (m) => (m.vote_average ? `★ ${m.vote_average.toFixed(1)}` : "");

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
      sessionKey = key; // sem armazenamento: vale só nesta visita
    }
  }

  const currentKey = () => getKey() || sessionKey;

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

  // Trailer oficial do YouTube: Trailer > Teaser, oficial e em português primeiro.
  function pickTrailer(videos = []) {
    const candidates = videos.filter((v) => v.site === "YouTube" && v.key && (v.type === "Trailer" || v.type === "Teaser"));
    const score = (v) => (v.type === "Trailer" ? 20 : 10) + (v.official ? 5 : 0) + (v.iso_639_1 === LANGUAGE.slice(0, 2) ? 3 : 0);
    candidates.sort((a, b) => score(b) - score(a) || String(b.published_at).localeCompare(String(a.published_at)));
    return candidates[0] || null;
  }

  // ---------- catálogo fixo ----------

  // Gêneros do TMDB (IDs oficiais).
  const GENRES = [
    { id: 28, label: "Ação" },
    { id: 12, label: "Aventura" },
    { id: 35, label: "Comédia" },
    { id: 18, label: "Drama" },
    { id: 27, label: "Terror" },
    { id: 878, label: "Ficção científica" },
    { id: 16, label: "Animação" },
    { id: 10749, label: "Romance" },
    { id: 53, label: "Suspense" },
    { id: 99, label: "Documentário" },
  ];

  // Franquias: o ID de cada coleção é descoberto pela busca do TMDB.
  const FRANCHISES = [
    { q: "Avengers", label: "Vingadores" },
    { q: "Star Wars", label: "Star Wars" },
    { q: "Harry Potter", label: "Harry Potter" },
    { q: "Fast & Furious", label: "Velozes e Furiosos" },
    { q: "Mission: Impossible", label: "Missão: Impossível" },
    { q: "John Wick", label: "John Wick" },
    { q: "Jurassic Park", label: "Jurassic Park" },
    { q: "Toy Story", label: "Toy Story" },
    { q: "The Matrix", label: "Matrix" },
    { q: "The Lord of the Rings", label: "O Senhor dos Anéis" },
  ];

  const EXPLORE_CHIPS = [
    { key: "all", label: "Todos os filmes" },
    { key: "trending", label: "Em alta" },
    { key: "popular", label: "Populares" },
    { key: "top_rated", label: "Mais bem avaliados" },
    { key: "now_playing", label: "Nos cinemas" },
    { key: "upcoming", label: "Em breve" },
    ...GENRES.map((g) => ({ key: `genre-${g.id}`, label: g.label })),
  ];

  // Caminho do TMDB + parâmetros para cada lista explorável.
  function sourceFor(key) {
    const fixed = {
      trending: "/trending/movie/week",
      popular: "/movie/popular",
      top_rated: "/movie/top_rated",
      now_playing: "/movie/now_playing",
      upcoming: "/movie/upcoming",
    };
    if (fixed[key]) return { path: fixed[key], params: { region: REGION } };
    const genre = key.match(/^genre-(\d+)$/);
    if (genre) {
      return { path: "/discover/movie", params: { with_genres: genre[1], sort_by: "popularity.desc", include_adult: "false", region: REGION } };
    }
    // "all": todo o catálogo do TMDB, do mais popular para o menos popular.
    return { path: "/discover/movie", params: { sort_by: "popularity.desc", include_adult: "false", region: REGION } };
  }

  // ---------- componentes ----------

  function keyCard(message = "") {
    return `
      <section class="key-card" aria-labelledby="keyTitle">
        <h2 id="keyTitle">Conecte sua chave do TMDB</h2>
        <p>Os filmes, pôsteres e buscas vêm da API do TMDB. Cole sua chave da API v3; ela fica salva só neste aparelho ou navegador.</p>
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

  // Pôster no estilo fileira (Netflix).
  function tileHtml(m) {
    const title = esc(m.title || m.name || "");
    const poster = img(m.poster_path, "w342");
    return `
      <a class="tile" href="#/filme/${esc(m.id)}" title="${title}" aria-label="${title}">
        ${poster ? `<img src="${esc(poster)}" alt="" loading="lazy">` : `<span class="tile-noimg">${title}</span>`}
      </a>`;
  }

  // Cartão com título e ano, para as grades de exploração e busca.
  function gridCard(m) {
    const poster = img(m.poster_path, "w342");
    return `
      <a class="card" href="#/filme/${esc(m.id)}">
        <div class="card-poster">
          ${poster ? `<img src="${esc(poster)}" alt="" loading="lazy">` : `<span class="card-noimg">${esc(m.title)}</span>`}
        </div>
        <div class="card-title">${esc(m.title)}</div>
        <div class="card-meta">${esc([yearOf(m), ratingOf(m)].filter(Boolean).join(" · "))}</div>
      </a>`;
  }

  function rowHtml(row) {
    return `
      <section class="row">
        <div class="row-head">
          <h2>${esc(row.title)}</h2>
          ${row.more ? `<a class="row-more" href="${esc(row.more)}">Ver tudo ›</a>` : ""}
        </div>
        <div class="track">${row.items.map(tileHtml).join("")}</div>
      </section>`;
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

  // ---------- destaque rotativo (hero) ----------

  function stopHero() {
    if (heroTimer) clearInterval(heroTimer);
    heroTimer = null;
  }

  function renderHero(items, token) {
    const slot = document.getElementById("hero-slot");
    if (!slot || token !== renderToken || !items.length) return;

    slot.innerHTML = `
      <section class="hero" id="hero">
        <div class="hero-content"></div>
        <div class="hero-dots" role="tablist" aria-label="Destaques">
          ${items.map((_, i) => `<button type="button" role="tab" data-i="${i}" aria-label="Destaque ${i + 1}"></button>`).join("")}
        </div>
      </section>`;

    const hero = document.getElementById("hero");
    let idx = 0;

    const show = (i) => {
      idx = i;
      const m = items[i];
      const bg = img(m.backdrop_path, "w1280");
      hero.style.setProperty("--backdrop", bg ? `url('${bg}')` : "none");
      hero.querySelector(".hero-content").innerHTML = `
        <p class="eyebrow">Em alta agora</p>
        <h1>${esc(m.title)}</h1>
        <p class="meta">${esc([yearOf(m), ratingOf(m)].filter(Boolean).join(" · "))}</p>
        <p class="overview">${esc(m.overview)}</p>
        <div class="hero-actions">
          <a class="btn btn-light btn-lg" href="#/filme/${esc(m.id)}">▶ Trailer</a>
          <a class="btn btn-ghost btn-lg" href="#/filme/${esc(m.id)}/assistir">Assistir filme</a>
        </div>`;
      hero.querySelectorAll(".hero-dots button").forEach((d, n) => d.setAttribute("aria-selected", String(n === i)));
    };

    const restart = () => {
      stopHero();
      if (items.length > 1) heroTimer = setInterval(() => show((idx + 1) % items.length), HERO_INTERVAL_MS);
    };

    hero.querySelector(".hero-dots").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-i]");
      if (!b) return;
      show(+b.dataset.i);
      restart();
    });

    show(0);
    restart();
  }

  // ---------- fileiras da home ----------

  // Cada fileira é uma função assíncrona que devolve {title, more, items}, ou null.
  function movieRow(title, more, path, params = {}) {
    return async () => {
      const data = await tmdb(path, params);
      return { title, more, items: (data.results || []).filter((m) => m.poster_path) };
    };
  }

  function rowSpecs(trending) {
    const top = [
      { title: "Em alta esta semana", more: "#/explorar/trending", load: async () => ({ title: "Em alta esta semana", more: "#/explorar/trending", items: (trending.results || []).filter((m) => m.poster_path) }) },
      { title: "Populares", more: "#/explorar/popular", load: movieRow("Populares", "#/explorar/popular", "/movie/popular", { region: REGION }) },
      { title: "Mais bem avaliados", more: "#/explorar/top_rated", load: movieRow("Mais bem avaliados", "#/explorar/top_rated", "/movie/top_rated", { region: REGION }) },
    ];

    const franchises = FRANCHISES.map((f) => ({
      title: f.label,
      load: async () => {
        const found = await tmdb("/search/collection", { query: f.q });
        const c = found.results?.find((r) => /collection/i.test(r.name || "")) || found.results?.[0];
        if (!c) return null;
        const col = await tmdb(`/collection/${c.id}`);
        const parts = [...(col.parts || [])]
          .filter((m) => m.poster_path)
          .sort((a, b) => String(a.release_date).localeCompare(String(b.release_date)));
        return { title: f.label, more: `#/colecao/${c.id}`, items: parts };
      },
    }));

    const tail = [
      { title: "Nos cinemas", more: "#/explorar/now_playing", load: movieRow("Nos cinemas", "#/explorar/now_playing", "/movie/now_playing", { region: REGION }) },
      { title: "Em breve", more: "#/explorar/upcoming", load: movieRow("Em breve", "#/explorar/upcoming", "/movie/upcoming", { region: REGION }) },
    ];

    const genres = GENRES.map((g) => ({
      title: g.label,
      load: movieRow(g.label, `#/explorar/genre-${g.id}`, "/discover/movie", {
        with_genres: g.id, sort_by: "popularity.desc", include_adult: "false", region: REGION,
      }),
    }));

    // Fileiras principais, depois franquias, depois o resto.
    return [...top, ...franchises, ...tail, ...genres];
  }

  // ---------- páginas ----------

  async function renderHome(token) {
    if (!currentKey()) {
      app.innerHTML = keyCard();
      bindKeyForm();
      return;
    }

    app.innerHTML = `<div id="hero-slot"><div class="hero hero-loading"></div></div><div id="rows"></div>`;

    const trending = await tmdb("/trending/movie/week");
    if (token !== renderToken) return;

    const heroItems = (trending.results || []).filter((m) => m.backdrop_path && m.overview).slice(0, 5);
    renderHero(heroItems, token);

    const specs = rowSpecs(trending);
    const rowsEl = document.getElementById("rows");
    rowsEl.innerHTML = specs.map((s, i) => `
      <section class="row row-loading" id="row-${i}">
        <div class="row-head"><h2>${esc(s.title)}</h2></div>
        <div class="track"></div>
      </section>`).join("");

    // Cada fileira aparece assim que seus dados chegam, sem esperar as outras.
    specs.forEach((spec, i) => {
      spec.load()
        .then((row) => {
          if (token !== renderToken) return;
          const el = document.getElementById(`row-${i}`);
          if (!el) return;
          if (!row || !row.items.length) el.remove();
          else el.outerHTML = rowHtml({ ...row, items: row.items.slice(0, 20) });
        })
        .catch(() => {
          if (token !== renderToken) return;
          document.getElementById(`row-${i}`)?.remove();
        });
    });
  }

  async function renderExplore(key, token) {
    if (!currentKey()) {
      app.innerHTML = keyCard("Informe a chave do TMDB para explorar os filmes.");
      bindKeyForm();
      return;
    }
    const current = EXPLORE_CHIPS.find((c) => c.key === key) || EXPLORE_CHIPS[0];
    const chips = EXPLORE_CHIPS.map((c) =>
      `<a class="chip" role="tab" aria-selected="${c.key === current.key}" href="#/explorar/${esc(c.key)}">${esc(c.label)}</a>`
    ).join("");

    app.innerHTML = `
      <section class="explore">
        <h1 class="page-title">${esc(current.label)}</h1>
        <div class="chips" role="tablist">${chips}</div>
        <div id="feed"></div>
        <div class="more"><button class="btn btn-ghost" id="loadMore" type="button">Carregar mais</button></div>
      </section>`;

    const feed = document.getElementById("feed");
    const btn = document.getElementById("loadMore");
    const src = sourceFor(current.key);
    let page = 0;
    let totalPages = 1;
    let busy = false;

    const loadPage = async () => {
      if (busy || page >= totalPages) return;
      busy = true;
      btn.disabled = true;
      btn.textContent = "Carregando…";
      try {
        const data = await tmdb(src.path, { ...src.params, page: page + 1 });
        if (token !== renderToken) return;
        page = data.page || page + 1;
        totalPages = Math.min(data.total_pages || 1, 500); // limite da API do TMDB
        if (!feed.querySelector(".grid")) feed.innerHTML = `<div class="grid"></div>`;
        const results = data.results || [];
        if (!results.length && page === 1) feed.innerHTML = `<p class="state">Nenhum filme nesta lista.</p>`;
        feed.querySelector(".grid")?.insertAdjacentHTML("beforeend", results.map(gridCard).join(""));
      } catch (err) {
        if (token !== renderToken) return;
        busy = false;
        btn.disabled = false;
        btn.textContent = "Tentar de novo";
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

  async function renderCollection(id, token) {
    const back = `<a class="back" href="#/">← Início</a>`;
    if (!currentKey()) {
      app.innerHTML = `${back}${keyCard("Informe a chave do TMDB para ver esta coleção.")}`;
      bindKeyForm();
      return;
    }
    app.innerHTML = `${back}<div class="state">Carregando…</div>`;
    const col = await tmdb(`/collection/${id}`);
    if (token !== renderToken) return;
    const parts = [...(col.parts || [])].sort((a, b) => String(a.release_date).localeCompare(String(b.release_date)));
    app.innerHTML = `
      ${back}
      <section class="explore">
        <h1 class="page-title">${esc(col.name)}</h1>
        ${col.overview ? `<p class="overview page-overview">${esc(col.overview)}</p>` : ""}
        <div class="grid">${parts.map(gridCard).join("")}</div>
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
    const backdrop = img(data.backdrop_path, "w1280");
    const runtime = data.runtime ? `${Math.floor(data.runtime / 60)}h ${data.runtime % 60}min` : "";
    const genres = (data.genres || []).map((g) => g.name).join(", ");
    const cast = (data.credits?.cast || []).slice(0, 6).map((c) => c.name).join(", ");
    const similarItems = (similar.results || []).filter((m) => m.poster_path).slice(0, 20);

    app.innerHTML = `
      ${back}
      <section class="detail" style="${backdrop ? `--backdrop:url('${backdrop}')` : ""}">
        <div class="detail-grid">
          <div class="detail-poster">
            ${poster ? `<img src="${esc(poster)}" alt="Pôster de ${esc(data.title)}">` : ""}
          </div>
          <div class="detail-info">
            <h1>${esc(data.title)}</h1>
            ${data.tagline ? `<p class="tagline">${esc(data.tagline)}</p>` : ""}
            <p class="meta">${esc([yearOf(data), runtime, ratingOf(data)].filter(Boolean).join(" · "))}</p>
            ${genres ? `<p class="genres">${esc(genres)}</p>` : ""}
            <p class="overview">${esc(data.overview || "Sinopse indisponível.")}</p>
            ${cast ? `<p class="cast"><strong>Elenco:</strong> ${esc(cast)}</p>` : ""}

            <div class="tabs" role="tablist">${tabsHtml(id, tab)}</div>
            ${playerHtml(tab, { trailer, movieId: id })}
          </div>
        </div>
      </section>

      ${similarItems.length ? `
      <section class="row row-plain">
        <div class="row-head"><h2>Mais filmes</h2></div>
        <div class="track">${similarItems.map(tileHtml).join("")}</div>
      </section>` : ""}`;
  }

  function tabsHtml(id, tab) {
    return `
      <a class="tab" role="tab" aria-selected="${tab !== "assistir"}" href="#/filme/${esc(id)}">Trailer</a>
      <a class="tab" role="tab" aria-selected="${tab === "assistir"}" href="#/filme/${esc(id)}/assistir">Assistir filme</a>`;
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
    const results = data.results || [];
    app.innerHTML = `
      <section class="explore">
        <h1 class="page-title">Resultados para “${esc(query)}”</h1>
        ${results.length ? `<div class="grid">${results.map(gridCard).join("")}</div>` : `<p class="state">Nenhum filme encontrado.</p>`}
      </section>`;
  }

  // ---------- roteamento ----------

  function route() {
    const token = ++renderToken;
    stopHero();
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
    const collection = hash.match(/^colecao\/(\d+)$/);
    const explore = hash.match(/^(?:explorar|trailers)(?:\/([\w-]+))?$/);
    const search = hash.match(/^busca\/(.*)$/);

    if (movie && isValidId(movie[1])) {
      job = renderMovie(movie[1], movie[2] === "assistir" ? "assistir" : "trailer", token);
    } else if (collection) {
      job = renderCollection(collection[1], token);
    } else if (explore) {
      job = renderExplore(explore[1] || "all", token);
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

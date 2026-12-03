const DEMO_VIDEO = 'demo.mp4';

function poster(title, hue, w = 440, h = 620) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="hsl(${hue},70%,45%)"/><stop offset="1" stop-color="hsl(${hue},70%,12%)"/>` +
    `</linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>` +
    `<text x="50%" y="${Math.round(h * 0.86)}" font-family="Arial" font-size="${Math.round(w / 11)}" ` +
    `font-weight="bold" fill="#fff" text-anchor="middle">${title}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function channelLogo(label, hue) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">` +
    `<rect width="160" height="160" rx="24" fill="hsl(${hue},70%,40%)"/>` +
    `<text x="80" y="108" font-family="Arial" font-size="80" font-weight="bold" fill="#fff" text-anchor="middle">${label}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const GENRES =['Ação', 'Comédia', 'Drama', 'Ficção', 'Suspense', 'Aventura'];
let nextId = 1;

function makeItems(prefix, count, hueBase) {
  const items = [];
  for (let i = 1; i <= count; i++) {
    const name = `${prefix} ${i}`;
    items.push({
      id: nextId++,
      name,
      coverUrl: poster(name, (hueBase + i * 23) % 360),
      year: 2015 + (i % 11),
      genre: GENRES[i % GENRES.length],
      score: (6 + (i % 4) + 0.5).toFixed(1),
      duration: `${85 + i * 4} min`,
      description: `Conteúdo de demonstração "${name}". No app real, esta descrição vem do servidor do UniqueTV.`,
    });
  }
  return items;
}

const HOME = {
  rows: [
    { name: 'Em alta', items: makeItems('Filme', 12, 0) },
    { name: 'Séries', items: makeItems('Série', 12, 200) },
    { name: 'Lançamentos', items: makeItems('Lançamento', 12, 120) },
    { name: 'Documentários', items: makeItems('Documentário', 12, 40) },
  ],
};

const ALL_ITEMS = HOME.rows.reduce((acc, row) => acc.concat(row.items), []);

function makeChannels(group, count, hue) {
  const channels = [];
  for (let i = 1; i <= count; i++) {
    const name = `${group} ${i}`;
    channels.push({ id: nextId++, name, logo: channelLogo(String(i), (hue + i * 15) % 360) });
  }
  return channels;
}

const LIVE = [
  { name: 'Esportes', channels: makeChannels('Esporte', 8, 10) },
  { name: 'Notícias', channels: makeChannels('Notícias', 8, 210) },
  { name: 'Filmes', channels: makeChannels('Cine', 8, 280) },
  { name: 'Infantil', channels: makeChannels('Kids', 8, 60) },
];

const routes = {
  'api/portalCore/getHome': () => HOME,
  'api/portalCore/v6/getLiveData': () => LIVE,
  'api/portalCore/v4/startPlayLive': () => ({ url: DEMO_VIDEO }),
  'api/portalCore/v10/startPlayVOD': () => ({ url: DEMO_VIDEO }),
  'api/portalCore/v4/getItemData': (p) => ALL_ITEMS.filter(i => String(i.id) === p.itemId)[0] || null,
  'api/portalCore/v3/searchByName': (p) => {
    const q = (p.keyword || '').toLowerCase();
    return { list: ALL_ITEMS.filter(i => i.name.toLowerCase().indexOf(q) !== -1).slice(0, 20) };
  },
  'api/portalCore/getPerson': () => ({ account: 'demo', nickname: 'Visitante', email: 'demo@exemplo.com', inviteCode: 'DEMO2026' }),
  'api/portalCore/v9/getAuthInfo': () => ({ packageName: 'Plano Demonstração', expireTime: Date.now() + 30 * 86400000 }),
  'api/portalCore/getFavorite': () => ({ list: ALL_ITEMS.slice(0, 5) }),
  'api/portalCore/device-management/getDevice': () => [
    { deviceName: 'Samsung Smart TV', lastLoginTime: Date.now() },
    { deviceName: 'Celular Android', lastLoginTime: Date.now() - 86400000 },
  ],
  'api/portalCore/package/getPackageCustomization': () => [
    { name: 'Mensal', price: 'R$ 29,90', duration: 'por mês' },
    { name: 'Trimestral', price: 'R$ 79,90', duration: 'a cada 3 meses', recommend: true },
    { name: 'Anual', price: 'R$ 249,90', duration: 'por ano' },
  ],
  'api/portalCore/apkQueryCoupon': () => [],
};

function parseQuery(qs) {
  const params = {};
  if (!qs) return params;
  qs.split('&').forEach(pair => {
    const [k, v = ''] = pair.split('=');
    params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  });
  return params;
}

export function mockResponse(endpoint, body) {
  const [path, qs] = endpoint.split('?');
  const handler = routes[path];
  const data = handler ? handler(parseQuery(qs), body) : {};
  return new Promise(resolve => setTimeout(() => resolve({ code: 0, data }), 250));
}

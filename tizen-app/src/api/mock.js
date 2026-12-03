import { findStream } from './iptv';

// Fallback sample videos (Google public test bucket – different for each item)
var SAMPLES = [
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/SubaruOutbackOnStreetAndDirt.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WhatCarCanYouGetForAGrand.mp4',
];

function sampleFor(seed) {
  var n = typeof seed === 'string'
    ? seed.split('').reduce(function(a, c) { return a + c.charCodeAt(0); }, 0)
    : (seed || 0);
  return SAMPLES[Math.abs(n) % SAMPLES.length];
}

var DEMO_VIDEO = SAMPLES[0];

function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
}

function poster(title, hue, w, h) {
  w = w || 220; h = h || 310;
  var short = title.length > 22 ? title.slice(0, 20) + '…' : title;
  var svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="hsl(' + hue + ',55%,30%)"/>' +
    '<stop offset="60%" stop-color="hsl(' + hue + ',55%,14%)"/>' +
    '<stop offset="100%" stop-color="hsl(' + hue + ',55%,6%)"/>' +
    '</linearGradient></defs>' +
    '<rect width="100%" height="100%" fill="url(#g)"/>' +
    '<rect y="' + (h - 72) + '" width="100%" height="72" fill="rgba(0,0,0,0.6)"/>' +
    '<text x="' + Math.round(w/2) + '" y="' + (h - 22) + '" font-family="Arial,sans-serif" font-size="' + (w > 180 ? 15 : 13) + '" font-weight="700" fill="#fff" text-anchor="middle">' + esc(short) + '</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function logo(abbr, hue) {
  var fs = abbr.length <= 2 ? 52 : abbr.length <= 4 ? 36 : 26;
  var svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">' +
    '<rect width="120" height="120" rx="18" fill="hsl(' + hue + ',60%,32%)"/>' +
    '<rect width="120" height="120" rx="18" fill="url(#lg)"/>' +
    '<defs><linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="rgba(255,255,255,0.12)"/>' +
    '<stop offset="100%" stop-color="rgba(0,0,0,0.2)"/>' +
    '</linearGradient></defs>' +
    '<text x="60" y="' + (60 + fs * 0.38) + '" font-family="Arial,sans-serif" font-size="' + fs + '" font-weight="900" fill="#fff" text-anchor="middle">' + esc(abbr) + '</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// --- VOD ---
var MOVIES = [
  {t:'Tropa de Elite',       y:2007, g:'Ação',       s:'8.0', d:'118 min', h:10 },
  {t:'Cidade de Deus',       y:2002, g:'Drama',      s:'8.6', d:'130 min', h:25 },
  {t:'Central do Brasil',    y:1998, g:'Drama',      s:'8.0', d:'106 min', h:200},
  {t:'Auto da Compadecida',  y:2000, g:'Comédia',    s:'8.3', d:'104 min', h:40 },
  {t:'Se Eu Fosse Você',     y:2006, g:'Comédia',    s:'6.5', d:'95 min',  h:55 },
  {t:'Minha Mãe é uma Peça', y:2013, g:'Comédia',    s:'7.0', d:'102 min', h:65 },
  {t:'Carandiru',            y:2003, g:'Drama',      s:'7.4', d:'148 min', h:180},
  {t:'Tropa de Elite 2',     y:2010, g:'Ação',       s:'7.8', d:'115 min', h:15 },
  {t:'Lisbela e o Prisioneiro',y:2003,g:'Comédia',   s:'7.0', d:'104 min', h:80 },
  {t:'O Cheiro do Ralo',     y:2007, g:'Drama',      s:'7.2', d:'100 min', h:150},
  {t:'Oppenheimer',          y:2023, g:'Ficção',     s:'8.9', d:'180 min', h:220},
  {t:'Barbie',               y:2023, g:'Comédia',    s:'7.0', d:'114 min', h:330},
  {t:'Avatar: Caminho da Água',y:2022,g:'Ficção',    s:'7.6', d:'192 min', h:185},
  {t:'Top Gun: Maverick',    y:2022, g:'Ação',       s:'8.3', d:'130 min', h:200},
  {t:'John Wick 4',          y:2023, g:'Ação',       s:'7.9', d:'169 min', h:240},
  {t:'Spider-Man: Across...',y:2023, g:'Aventura',   s:'8.6', d:'140 min', h:260},
  {t:'Guardians Vol.3',      y:2023, g:'Aventura',   s:'8.0', d:'150 min', h:290},
  {t:'Mission Impossible 7', y:2023, g:'Ação',       s:'7.7', d:'163 min', h:350},
  {t:'Poor Things',          y:2023, g:'Drama',      s:'8.1', d:'141 min', h:165},
  {t:'Wonka',                y:2023, g:'Fantasia',   s:'7.1', d:'116 min', h:45 },
];

var SERIES = [
  {t:'Pantanal (2022)',      y:2022, g:'Drama',      s:'8.1', d:'65 eps',  h:120},
  {t:'Renascer (2024)',      y:2024, g:'Drama',      s:'7.8', d:'170 eps', h:90 },
  {t:'Travessia',            y:2022, g:'Drama',      s:'6.5', d:'107 eps', h:180},
  {t:'Terra e Paixão',       y:2023, g:'Drama',      s:'7.2', d:'175 eps', h:30 },
  {t:'Breaking Bad',         y:2013, g:'Drama',      s:'9.5', d:'62 eps',  h:220},
  {t:'Game of Thrones',      y:2019, g:'Fantasia',   s:'9.2', d:'73 eps',  h:350},
  {t:'House of the Dragon',  y:2024, g:'Fantasia',   s:'8.5', d:'18 eps',  h:15 },
  {t:'The Last of Us',       y:2023, g:'Drama',      s:'8.8', d:'9 eps',   h:80 },
  {t:'Stranger Things',      y:2022, g:'Ficção',     s:'8.7', d:'34 eps',  h:250},
  {t:'La Casa de Papel',     y:2021, g:'Thriller',   s:'8.2', d:'41 eps',  h:10 },
  {t:'Squid Game',           y:2021, g:'Thriller',   s:'8.0', d:'9 eps',   h:350},
  {t:'Dark',                 y:2020, g:'Ficção',     s:'8.8', d:'26 eps',  h:230},
  {t:'Better Call Saul',     y:2022, g:'Drama',      s:'9.0', d:'63 eps',  h:210},
  {t:'The Bear',             y:2023, g:'Drama',      s:'8.7', d:'18 eps',  h:50 },
  {t:'Ozark',                y:2022, g:'Thriller',   s:'8.5', d:'44 eps',  h:185},
  {t:'The Mandalorian',      y:2023, g:'Ficção',     s:'8.8', d:'24 eps',  h:25 },
  {t:'Loki S2',              y:2023, g:'Ficção',     s:'8.1', d:'12 eps',  h:120},
  {t:'Andor',                y:2023, g:'Ficção',     s:'8.4', d:'24 eps',  h:200},
  {t:'The Crown S6',         y:2023, g:'Drama',      s:'8.7', d:'60 eps',  h:290},
  {t:'Succession S4',        y:2023, g:'Drama',      s:'9.4', d:'10 eps',  h:50 },
];

var LANCAMENTOS = [
  {t:'Oppenheimer',          y:2023, g:'Ficção',     s:'8.9', d:'180 min', h:220},
  {t:'Barbie',               y:2023, g:'Comédia',    s:'7.0', d:'114 min', h:330},
  {t:'Poor Things',          y:2023, g:'Drama',      s:'8.1', d:'141 min', h:165},
  {t:'Ferrari',              y:2023, g:'Biografia',  s:'6.9', d:'130 min', h:350},
  {t:'Napoleon',             y:2023, g:'História',   s:'6.7', d:'158 min', h:180},
  {t:'Saltburn',             y:2023, g:'Thriller',   s:'7.4', d:'131 min', h:240},
  {t:'Society of the Snow',  y:2024, g:'Sobrevivência',s:'7.9',d:'144 min',h:200},
  {t:'Argylle',              y:2024, g:'Ação',       s:'5.9', d:'139 min', h:310},
  {t:'Bob Marley: One Love', y:2024, g:'Biografia',  s:'6.5', d:'107 min', h:120},
  {t:'Duna: Parte 2',        y:2024, g:'Ficção',     s:'8.6', d:'166 min', h:195},
  {t:'Kung Fu Panda 4',      y:2024, g:'Animação',   s:'6.4', d:'94 min',  h:60 },
  {t:'Godzilla x Kong',      y:2024, g:'Ação',       s:'6.4', d:'115 min', h:100},
];

var DOCS = [
  {t:'Planet Earth III',     y:2023, g:'Natureza',   s:'9.0', d:'8 eps',   h:120},
  {t:'Beckham',              y:2023, g:'Esportes',   s:'7.8', d:'4 eps',   h:15 },
  {t:'Still: Michael J Fox', y:2023, g:'Biografia',  s:'8.1', d:'95 min',  h:220},
  {t:'Wild Isles',           y:2023, g:'Natureza',   s:'9.1', d:'5 eps',   h:155},
  {t:'The Deepest Breath',   y:2023, g:'Esportes',   s:'7.8', d:'95 min',  h:185},
  {t:'Take Care of Maya',    y:2023, g:'Justiça',    s:'7.4', d:'107 min', h:290},
  {t:'You Are What You Eat', y:2024, g:'Saúde',      s:'7.0', d:'4 eps',   h:80 },
  {t:'African Cats',         y:2011, g:'Natureza',   s:'7.0', d:'89 min',  h:45 },
  {t:'Unknown: Pyramid',     y:2023, g:'História',   s:'6.8', d:'82 min',  h:40 },
  {t:'Apple Cider Vinegar',  y:2024, g:'Saúde',      s:'7.2', d:'6 eps',   h:65 },
  {t:'David Beckham',        y:2023, g:'Esportes',   s:'7.6', d:'4 eps',   h:200},
  {t:'Formula 1: Drive to Survive', y:2024, g:'Esportes', s:'8.4', d:'10 eps', h:350},
];

var nextId = 1;

function makeItems(arr) {
  return arr.map(function(item) {
    return {
      id: nextId++,
      name: item.t,
      coverUrl: poster(item.t, item.h),
      year: item.y,
      genre: item.g,
      score: item.s,
      duration: item.d,
      description: 'Um dos títulos mais aclamados em ' + item.g + ' (' + item.y + '). No app real, esta descrição e as imagens vêm do servidor UniqueTV.',
    };
  });
}

var HOME_ROWS = [
  { name: 'Em Alta',        items: makeItems(MOVIES) },
  { name: 'Séries',         items: makeItems(SERIES) },
  { name: 'Lançamentos',    items: makeItems(LANCAMENTOS) },
  { name: 'Documentários',  items: makeItems(DOCS) },
];

var ALL_ITEMS = HOME_ROWS.reduce(function(acc, row) { return acc.concat(row.items); }, []);

// --- Live TV ---
var H = 3600000;
var N = Date.now();

function prog(name, startH, durH) {
  return { title: name, start: N + startH * H, end: N + (startH + durH) * H };
}

function ch(num, name, abbr, hue, programs) {
  return {
    id: nextId++,
    chNum: num,
    name: name,
    logo: logo(abbr, hue),
    hue: hue,
    currentProgram: programs[0].title,
    nextProgram: (programs[1] || programs[0]).title,
    programs: programs,
  };
}

var LIVE_GROUPS = [
  {
    name: 'Esportes',
    channels: [
      ch(1,  'SporTV HD',       'STV',   118, [prog('Campeonato Brasileiro',  -0.5, 2), prog('Premier League',      1.5, 2), prog('Champions League', 3.5, 2)]),
      ch(2,  'SporTV 2 HD',     'STV2',  128, [prog('Fórmula 1 ao Vivo',      0,   2.5),prog('Basquete NBA',       2.5, 2), prog('Copa Davis',       4.5, 2)]),
      ch(3,  'SporTV 3 HD',     'STV3',  110, [prog('Tênis ao Vivo',           0,   2.5),prog('Masters 1000',       2.5, 2), prog('Ciclismo',         4.5, 2)]),
      ch(4,  'ESPN',            'ESPN',  160, [prog('NFL Highlights',          -1,  1.5),prog('NBA ao Vivo',        0.5, 2.5),prog('SportsCenter',    3,   1  )]),
      ch(5,  'ESPN 2',          'ESPN2', 165, [prog('La Liga ao Vivo',          0,  2  ),prog('Serie A Italiana',   2,   2  ),prog('Bundesliga',      4,   2  )]),
      ch(6,  'ESPN 3',          'ESPN3', 155, [prog('Copa do Brasil',           0,  2  ),prog('Libertadores',       2,   2.5),prog('Recopa',          4.5, 2  )]),
      ch(7,  'ESPN 4',          'ESPN4', 170, [prog('NFL Sunday',              -1,  3  ),prog('College Football',   2,   3  ),prog('NBA Playoffs',    5,   2  )]),
      ch(8,  'Fox Sports',      'FOX',   200, [prog('La Liga ao Vivo',          0,  2  ),prog('Premier League',     2,   2  ),prog('Fox Sports News', 4,   1  )]),
      ch(9,  'BandSports',      'BAND',  240, [prog('Vôlei ao Vivo',            0,  2  ),prog('Futsal Copa do BR',  2,   2  ),prog('Lutas UFC',       4,   2  )]),
      ch(10, 'Premiere FC',     'PREM',  280, [prog('Flamengo × Palmeiras',     0,  2  ),prog('Corinthians × SP',   2,   2  ),prog('Santos × Grêmio', 4,   2  )]),
    ],
  },
  {
    name: 'Notícias',
    channels: [
      ch(11, 'GloboNews',       'GN',    210, [prog('Jornal GloboNews',   0,  1  ),prog('Em Pauta',          1,  1  ),prog('Estúdio i',          2,  1  )]),
      ch(12, 'CNN Brasil',      'CNN',   220, [prog('CNN Novo Dia',       0,  2  ),prog('Expresso CNN',      2,  1  ),prog('CNN 360°',           3,  2  )]),
      ch(13, 'Band News TV',    'BN',    230, [prog('Band News 1ª Ed.',   0,  1  ),prog('Programa Livre',    1,  1  ),prog('Estúdio News',       2,  1  )]),
      ch(14, 'Jovem Pan News',  'JP',    250, [prog('Jornal da Manhã',    0,  2  ),prog('Morning Show',      2,  2  ),prog('Jovem Pan News',     4,  2  )]),
      ch(15, 'TV Cultura',      'CULT',  175, [prog('Jornal da Cultura',  0,  1  ),prog('Roda Viva',         1,  1  ),prog('Metrópolis',         2,  1  )]),
      ch(16, 'SBT News',        'SBTN',  350, [prog('SBT News',          0,  1  ),prog('Primeiro Impacto',  1,  1  ),prog('Fala Brasil',        2,  1  )]),
      ch(17, 'Record News',     'RN',    15,  [prog('Cidade Alerta',     -1,  2  ),prog('JR 24 Horas',       1,  1  ),prog('Domingo Espetacular',2,  2  )]),
    ],
  },
  {
    name: 'Entretenimento',
    channels: [
      ch(18, 'Telecine Premium','TPC',   310, [prog('Especial Nolan',         0,  2  ),prog('Filme: Oppenheimer',  2,  3  ),prog('Docs & Prêmios',  5,  2  )]),
      ch(19, 'Telecine Action', 'TA',    350, [prog('Filme: John Wick 4',      0,  2.8),prog('Ação & Aventura',    2.8,2  ),prog('Filme: Top Gun',  4.8,2  )]),
      ch(20, 'Telecine Touch',  'TT',    280, [prog('Romance em Paris',         0,  2  ),prog('Comédia Romântica',  2,  2  ),prog('Filme de Drama',  4,  2  )]),
      ch(21, 'Universal',       'UNI',   200, [prog('Law & Order',              0,  1  ),prog('CSI: Miami',         1,  1  ),prog('NCIS',            2,  1  )]),
      ch(22, 'Sony Channel',    'SONY',  220, [prog('The Good Doctor',          0,  1  ),prog('Grey\'s Anatomy',   1,  1  ),prog('Station 19',      2,  1  )]),
      ch(23, 'Warner Channel',  'WB',    240, [prog('Friends',                 -0.5,0.5),prog('The Big Bang Theory',0.5,0.5),prog('Seinfeld',        1,  0.5)]),
      ch(24, 'TNT',             'TNT',   260, [prog('Filme: Avatar 2',          0,  3.2),prog('TNT Sports',         3.2,2  ),prog('Interstellar',   5.2,2.7)]),
      ch(25, 'Comedy Central',  'CC',    280, [prog('South Park',              0,  0.5),prog('The Office',          0.5,0.5),prog('Rick and Morty',  1,  0.5)]),
      ch(26, 'AMC',             'AMC',   300, [prog('Better Call Saul',         0,  1  ),prog('The Walking Dead',   1,  1  ),prog('Fear The Walking',2,  1  )]),
      ch(27, 'Paramount+',      'PAR',   15,  [prog('1883 (Yellowstone)',        0,  1  ),prog('Tulsa King',         1,  1  ),prog('Star Trek Picard',2,  1  )]),
    ],
  },
  {
    name: 'Infantil',
    channels: [
      ch(28, 'Disney Channel',  'DIS',   60,  [prog('Bluey',               0,  0.5),prog('Miraculous',         0.5,0.5),prog('Gravity Falls',   1,  0.5)]),
      ch(29, 'Disney Junior',   'DJ',    70,  [prog('Mickey Mouse',         0,  0.5),prog('Doc McStuffins',     0.5,0.5),prog('Sofia a Princesa', 1,  0.5)]),
      ch(30, 'Disney XD',       'XD',    80,  [prog('Star Wars Rebels',     0,  0.5),prog('Big Hero 6',         0.5,0.5),prog('Phineas e Ferb',   1,  0.5)]),
      ch(31, 'Cartoon Network', 'CN',    30,  [prog('Ben 10',               0,  0.5),prog('Steven Universe',    0.5,0.5),prog('Teen Titans Go',   1,  0.5)]),
      ch(32, 'Nickelodeon',     'NICK',  45,  [prog('SpongeBob',            0,  0.5),prog('Fairly OddParents',  0.5,0.5),prog('Loud House',       1,  0.5)]),
      ch(33, 'Nick Jr.',        'NJR',   55,  [prog('Peppa Pig',            0,  0.5),prog('Paw Patrol',         0.5,0.5),prog('Blaze',            1,  0.5)]),
      ch(34, 'Discovery Kids',  'DKD',   100, [prog('Miraculous',           0,  0.5),prog('Cocoricó',           0.5,0.5),prog('Super Wings',      1,  0.5)]),
      ch(35, 'TV Rá-Tim-Bum',   'RTB',   90,  [prog('Cocoricó',             0,  0.5),prog('Castelo Rá-Tim-Bum', 0.5,1  ),prog('Glub Glub',        1.5,0.5)]),
    ],
  },
  {
    name: 'TV Aberta',
    channels: [
      ch(36, 'Globo HD',        'GBO',   350, [prog('Jornal Nacional',      0,  1  ),prog('Novela das 9',       1,  1  ),prog('Domingão c/ Huck', 2,  2  )]),
      ch(37, 'Record HD',       'REC',   10,  [prog('Jornal da Record',      0,  1  ),prog('Cidade Alerta',      1,  2  ),prog('Novela Record',    3,  1  )]),
      ch(38, 'SBT HD',          'SBT',   40,  [prog('Programa do Ratinho',   0,  2  ),prog('Novela SBT',         2,  1  ),prog('The Noite',        3,  1.5)]),
      ch(39, 'Band HD',         'BAND',  220, [prog('Jornal da Band',         0,  1  ),prog('Brasil Urgente',     1,  1  ),prog('Pânico na Band',   2,  1.5)]),
      ch(40, 'RedeTV!',         'RTV',   280, [prog('Balanço Geral',          0,  2  ),prog('A Tarde É Sua',      2,  2  ),prog('The Noite',        4,  1.5)]),
      ch(41, 'TV Cultura HD',   'CULT',  175, [prog('Faixa Nobre Cultura',   0,  1  ),prog('Roda Viva',          1,  1  ),prog('Metrópolis',       2,  1  )]),
    ],
  },
];

// Fast lookup: channelId → channel object
var CH_BY_ID = {};
LIVE_GROUPS.forEach(function(g) {
  (g.channels || []).forEach(function(c) { CH_BY_ID[c.id] = c; });
});

var routes = {
  'api/portalCore/v8/login': function(p, body) {
    var user = (body && body.account) || 'demo';
    return {
      token: 'demo-token-' + Date.now(),
      tokenExpireTime: Date.now() + 30 * 86400000,
      userInfo: { account: user, nickname: user, headPic: '' },
    };
  },
  'api/portalCore/v14/getSlbInfo': function() {
    return { agreement: 'https', ip: 'demo.local', slbCode: 'demo' };
  },
  'api/portalCore/getHome': function() { return { rows: HOME_ROWS }; },
  'api/portalCore/v6/getLiveData': function() { return LIVE_GROUPS; },
  'api/portalCore/v4/startPlayLive': function(p, body) {
    var cid = body && body.channelId;
    var ch = cid && CH_BY_ID[cid];
    if (ch) {
      var live = findStream(ch.name);
      if (live) return { url: live };
    }
    // fallback: different video per channel so it doesn't look identical
    return { url: sampleFor(cid) };
  },
  'api/portalCore/v10/startPlayVOD': function(p, body) {
    var iid = (body && body.itemId) || (p && p.itemId) || '';
    return { url: sampleFor(iid) };
  },
  'api/portalCore/v4/getItemData': function(p) {
    return ALL_ITEMS.filter(function(i) { return String(i.id) === String(p.itemId); })[0] || null;
  },
  'api/portalCore/v3/searchByName': function(p) {
    var q = (p.keyword || '').toLowerCase();
    return { list: ALL_ITEMS.filter(function(i) { return i.name.toLowerCase().indexOf(q) !== -1; }).slice(0, 24) };
  },
  'api/portalCore/getPerson': function() {
    return { account: 'demo', nickname: 'Visitante', email: 'demo@exemplo.com', inviteCode: 'DEMO2026' };
  },
  'api/portalCore/v9/getAuthInfo': function() {
    return { packageName: 'Plano Demonstração', expireTime: Date.now() + 30 * 86400000 };
  },
  'api/portalCore/getFavorite': function() { return { list: ALL_ITEMS.slice(0, 8) }; },
  'api/portalCore/device-management/getDevice': function() {
    return [
      { deviceName: 'Samsung Smart TV', lastLoginTime: Date.now() },
      { deviceName: 'Celular Android', lastLoginTime: Date.now() - 86400000 },
    ];
  },
  'api/portalCore/package/getPackageCustomization': function() {
    return [
      { name: 'Mensal',     price: 'R$ 29,90',  duration: 'por mês' },
      { name: 'Trimestral', price: 'R$ 79,90',  duration: 'a cada 3 meses', recommend: true },
      { name: 'Anual',      price: 'R$ 249,90', duration: 'por ano' },
    ];
  },
  'api/portalCore/apkQueryCoupon': function() { return []; },
};

function parseQuery(qs) {
  var params = {};
  if (!qs) return params;
  qs.split('&').forEach(function(pair) {
    var parts = pair.split('=');
    var k = parts[0];
    var v = parts.slice(1).join('=');
    params[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  });
  return params;
}

export function mockResponse(endpoint, body) {
  var idx = endpoint.indexOf('?');
  var path = idx === -1 ? endpoint : endpoint.slice(0, idx);
  var qs = idx === -1 ? '' : endpoint.slice(idx + 1);
  var handler = routes[path];
  var data = handler ? handler(parseQuery(qs), body) : {};
  return new Promise(function(resolve) {
    setTimeout(function() { resolve({ code: 0, data: data }); }, 180);
  });
}

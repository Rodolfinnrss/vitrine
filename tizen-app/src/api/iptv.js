// Fetches the iptv-org Brazil playlist and builds a channel-name → stream-URL cache.
// Falls back gracefully when unavailable.

var PLAYLIST = 'https://iptv-org.github.io/iptv/countries/br.m3u';
var _streams = null;

function parseM3U(text) {
  var out = {};
  var lines = text.split('\n');
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i].trim();
    if (l.indexOf('#EXTINF') !== 0) continue;
    var m = l.match(/,(.+)$/);
    if (!m) continue;
    var name = m[1].trim();
    for (var j = i + 1; j < lines.length; j++) {
      var url = lines[j].trim();
      if (!url || url[0] === '#') continue;
      // Only direct streams (skip YouTube / Twitch)
      if (url.indexOf('http') === 0 &&
          url.indexOf('youtube') === -1 &&
          url.indexOf('youtu.be') === -1 &&
          url.indexOf('twitch.tv') === -1) {
        out[name.toLowerCase()] = url;
      }
      break;
    }
  }
  return out;
}

export function loadStreams() {
  if (_streams !== null) return Promise.resolve(_streams);
  return fetch(PLAYLIST)
    .then(function(r) {
      if (!r.ok) throw new Error('playlist ' + r.status);
      return r.text();
    })
    .then(function(text) {
      _streams = parseM3U(text);
      return _streams;
    })
    .catch(function() {
      _streams = {};
      return {};
    });
}

export function findStream(name) {
  if (!_streams || !name) return null;
  var key = name.toLowerCase()
    .replace(/\s*hd\s*$/i, '')
    .replace(/\s*4k\s*$/i, '')
    .trim();

  if (_streams[key]) return _streams[key];

  // Try alternate forms: "tv globo" → "globo", "cnn brasil" → "cnn"
  for (var k in _streams) {
    if (k === key) continue;
    if (k.indexOf(key) !== -1 || key.indexOf(k) !== -1) {
      return _streams[k];
    }
  }
  return null;
}

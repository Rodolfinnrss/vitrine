var FIREBASE_DB = 'https://unitv-kh3.firebaseio.com';
var TIMEOUT_MS = 8000;

function fetchWithTimeout(url) {
  return new Promise(function(resolve, reject) {
    var done = false;
    var timer = setTimeout(function() {
      if (!done) { done = true; reject(new Error('timeout')); }
    }, TIMEOUT_MS);
    fetch(url)
      .then(function(r) {
        clearTimeout(timer);
        if (!done) { done = true; resolve(r); }
      })
      .catch(function(e) {
        clearTimeout(timer);
        if (!done) { done = true; reject(e); }
      });
  });
}

export function fetchGslbConfig() {
  var keys = ['gslb_main', 'gslb_backup'];
  var i = 0;
  function next() {
    if (i >= keys.length) return Promise.resolve(null);
    var key = keys[i++];
    return fetchWithTimeout(FIREBASE_DB + '/' + key + '.json')
      .then(function(res) {
        if (!res.ok) return next();
        return res.json().then(function(data) {
          if (data && data.ip) {
            return { agreement: data.agreement || 'https', ip: data.ip };
          }
          return next();
        });
      })
      .catch(function() { return next(); });
  }
  return next();
}

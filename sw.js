// Keeps the trip page on this phone so it reopens at once (2026-12-07).
// Only the page itself (index.html) is handled: it is answered from this phone's copy straight away.
// Once the page is up it sends {type:'check'}; this worker then fetches a fresh copy, saves it, and answers
// 'page-updated' if it differs, so the page can reload into it. (A notice sent while the page is still loading
// can be lost, so the page asks instead of being told.)
// Pictures (a/*.bin) are kept by the page in IndexedDB, not here. Everything else goes to the network as usual.
var CACHE = 'trip-page-v2';
function scopeReq() { return new Request(self.registration.scope); }
function refresh() {   // -> true when the saved copy changed
  return caches.open(CACHE).then(function (cache) {
    return cache.match(scopeReq()).then(function (hit) {
      return fetch(self.registration.scope, { cache: 'no-cache' }).then(function (res) {
        if (!res.ok || res.redirected) return false;
        return Promise.all([res.clone().text(), hit ? hit.text() : null]).then(function (t) {
          return cache.put(scopeReq(), res).then(function () { return t[1] !== null && t[1] !== t[0]; });
        });
      });
    });
  });
}
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (e) {
  if (!e.data || e.data.type !== 'check' || !e.source) return;
  e.waitUntil(refresh().then(function (changed) {
    if (changed) e.source.postMessage({ type: 'page-updated' });
  }).catch(function () {}));
});
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;
  var u = new URL(r.url), scope = new URL(self.registration.scope);
  if (u.origin !== scope.origin) return;
  if (u.pathname !== scope.pathname && u.pathname !== scope.pathname + 'index.html') return;
  e.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(scopeReq()).then(function (hit) {
      if (hit) return hit;
      return fetch(scope.href, { cache: 'no-cache' }).then(function (res) {
        if (res.ok && !res.redirected) cache.put(scopeReq(), res.clone());
        return res;
      });
    });
  }).catch(function () { return fetch(r); }));
});

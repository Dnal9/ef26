/* ============================================================
   WINTER CUP — sw.js : service worker (application installable)
   Stratégie « réseau d'abord » : on sert toujours la version en
   ligne, et la copie en cache seulement hors connexion.
   Firebase et les polices (autres domaines) ne sont pas touchés.
   ============================================================ */
var CACHE = "wintercup-v3";
var CORE = [
  "./", "index.html", "classement.html", "matchs.html", "eliminatoires.html", "statistiques.html",
  "equipes.html", "reglement.html", "face-a-face.html", "palmares.html", "pronos.html",
  "css/tokens.css", "css/base.css", "css/components.css", "css/theme.css",
  "js/utils.js", "js/icons.js", "js/config.js", "js/store.js", "js/logic.js", "js/components.js",
  "assets/logo-wintercup.svg", "assets/favicon.svg", "manifest.webmanifest"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE).catch(function () {}); }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match("index.html"); });
    })
  );
});

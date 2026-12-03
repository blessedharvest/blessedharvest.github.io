// Service worker do App Colheita Abençoada: abre rápido e funciona sem internet.
const CACHE = "colheita-1.0.0";
const ARQS = ["./", "index.html", "estilo.css?v=1.0.0", "conteudo.js?v=1.0.0", "app.js?v=1.0.0", "manifest.webmanifest",
  "img/jesus.jpg", "img/jesus-faixa.jpg", "img/logo.png", "icone-192.png", "biblia/indice.json"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("colheita-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // a página abre do cache mesmo com ?c=CÓDIGO no endereço
  const chave = e.request.mode === "navigate" ? "./" : e.request;
  e.respondWith(caches.match(chave).then((r) => r || fetch(e.request).then((resp) => {
    if (resp.ok) { const cp = resp.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); }
    return resp;
  }).catch(() => caches.match("./"))));
});

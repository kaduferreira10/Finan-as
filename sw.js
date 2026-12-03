// Salduu+ — service worker
// Sempre tenta buscar a versão mais nova na internet; usa a cópia guardada só se estiver sem conexão.
// Os dados (Supabase) nunca passam por aqui.
const CACHE = "salduu-v5";
const ARQUIVOS = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./css/app.css",
  "./js/base.js", "./js/importar.js", "./js/cartoes.js", "./js/lancamentos.js", "./js/relatorios.js", "./js/formulario.js", "./js/contas.js", "./js/inicio.js", "./js/temas.js", "./js/planos.js", "./js/diagnostico.js", "./js/retrospectiva.js", "./js/demo.js", "./js/sessao.js"];

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).catch(() => {}));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r).then(res => {
      if (res.ok) { const copia = res.clone(); caches.open(CACHE).then(c => c.put(r, copia)); }
      return res;
    }).catch(() => caches.match(r).then(m => m || caches.match("./index.html")))
  );
});

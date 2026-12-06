// Salduu+ — service worker
// Sempre tenta buscar a versão mais nova na internet; usa a cópia guardada só se estiver sem conexão.
// Os dados (Supabase) nunca passam por aqui.
const CACHE = "salduu-v11";
const ARQUIVOS = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./badge-96.png", "./css/app.css",
  "./js/vendor/supabase-js-2.118.0.js", "./js/base.js", "./js/importar.js", "./js/cartoes.js", "./js/lancamentos.js", "./js/relatorios.js", "./js/formulario.js", "./js/contas.js", "./js/inicio.js", "./js/temas.js", "./js/planos.js", "./js/diagnostico.js", "./js/retrospectiva.js", "./js/demo.js", "./js/notificacoes.js", "./js/duplicados.js", "./js/sessao.js"];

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

// aviso de contas (enviado pela função "notificacoes" do Supabase)
// Os ícones vão embutidos (lidos do cache do app): com o celular em repouso, o Android às vezes não deixa
// baixar a imagem e mostra um sino genérico no lugar do S+.
async function iconeEmbutido(arquivo){
  const url = new URL(arquivo, self.registration.scope).href;
  try {
    let r = await caches.match(url);
    if (!r) { r = await fetch(url); if (r.ok) { const c = await caches.open(CACHE); c.put(url, r.clone()); } }
    if (!r || !r.ok) return url;
    const b = new Uint8Array(await r.arrayBuffer()); let s = "";
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
    return "data:image/png;base64," + btoa(s);
  } catch (_) { return url; }
}
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = {corpo: e.data && e.data.text()}; }
  e.waitUntil(Promise.all([iconeEmbutido("icon-192.png"), iconeEmbutido("badge-96.png")]).then(([icon, badge]) =>
    self.registration.showNotification(d.titulo || "Salduu+", {
      body: d.corpo || "", icon, badge, tag: d.tag || "salduu", renotify: true, data: {url: d.url || "./"}
    })));
});
// tocar no aviso abre o app (ou traz para frente) na aba Contas
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const alvo = new URL(e.notification.data && e.notification.data.url || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type: "window", includeUncontrolled: true}).then(lista => {
    for (const c of lista) if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.navigate(alvo).then(w => (w || c).focus());
    return self.clients.openWindow(alvo);
  }));
});

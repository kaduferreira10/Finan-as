// ===== TEMAS =====
const ACCENTS = [
  {k:"padrao", n:"Padrão", c:"linear-gradient(135deg,#1c1b19 50%,#f1efe9 50%)"},
  {k:"saldo", n:"Salduu+", c:"linear-gradient(135deg,#1E7A4C 50%,#D7F36B 50%)"},
  {k:"verde", n:"Verde", c:"#1E7A4C"},
  {k:"limao", n:"Limão", c:"#D7F36B"},
  {k:"menta", n:"Menta", c:"#7FD3A0"},
  {k:"mostarda", n:"Mostarda", c:"#F2C14E"},
  {k:"coral", n:"Coral", c:"#F08A7E"},
  {k:"azul", n:"Azul", c:"#2563eb"},
  {k:"agua", n:"Verde-água", c:"#0f766e"},
  {k:"roxo", n:"Roxo", c:"#7c3aed"},
  {k:"rosa", n:"Rosa", c:"#db2777"},
  {k:"laranja", n:"Laranja", c:"#ea580c"},
  {k:"vinho", n:"Vinho", c:"#9f1239"}
];
const FUNDOS = [
  {k:"padrao", n:"Areia", c:"#f6f5f2"},
  {k:"branco", n:"Branco", c:"#ffffff"},
  {k:"nevoa", n:"Névoa", c:"#dfe6ee"},
  {k:"salvia", n:"Sálvia", c:"#dcebdf"},
  {k:"lavanda", n:"Lavanda", c:"#e6e1f6"},
  {k:"rosa", n:"Rosé", c:"#f4dfe5"},
  {k:"creme", n:"Creme", c:"#f6ecd2"}
];
const GRAFICOS = [
  {k:"padrao", n:"Padrão", a:"#1f8a5b", b:"#c4452f"},
  {k:"suave", n:"Suave", a:"#4f8a6e", b:"#b8665a"},
  {k:"vibrante", n:"Vibrante", a:"#00a35c", b:"#e5312b"},
  {k:"daltonico", n:"Daltônico", a:"#0072b2", b:"#d55e00"}
];
const TEMA_PADRAO = {mode:"auto", accent:"padrao", fundo:"padrao", grafico:"padrao"};
function temaValido(t){
  const o = Object.assign({}, TEMA_PADRAO);
  if(t && ["auto","light","dark"].includes(t.mode)) o.mode = t.mode;
  if(t && ACCENTS.some(a=>a.k===t.accent)) o.accent = t.accent;
  if(t && FUNDOS.some(a=>a.k===t.fundo)) o.fundo = t.fundo;
  if(t && GRAFICOS.some(a=>a.k===t.grafico)) o.grafico = t.grafico;
  return o;
}
function getTema(){ try{ return temaValido(JSON.parse(localStorage.getItem("tema")||"{}")); }catch(e){ return temaValido({}); } }
function mesmoTema(a, b){ return ["mode","accent","fundo","grafico"].every(k=>a[k]===b[k]); }
function applyTema(t){
  t = temaValido(t);
  const r = document.documentElement;
  [["mode","auto"],["accent","padrao"],["fundo","padrao"],["grafico","padrao"]].forEach(([k,def])=>{
    if(t[k]===def) delete r.dataset[k]; else r.dataset[k] = t[k];
  });
  try{ localStorage.setItem("tema", JSON.stringify(t)); }catch(e){}
  document.querySelectorAll("#tMode button").forEach(b=>b.classList.toggle("on", b.dataset.m===t.mode));
  document.querySelectorAll("#tAccent button").forEach(b=>b.classList.toggle("on", b.dataset.a===t.accent));
  document.querySelectorAll("#tFundo button").forEach(b=>b.classList.toggle("on", b.dataset.f===t.fundo));
  document.querySelectorAll("#tGrafico button").forEach(b=>b.classList.toggle("on", b.dataset.g===t.grafico));
  const bg = getComputedStyle(r).getPropertyValue("--bg").trim();
  if(bg) document.querySelectorAll('meta[name="theme-color"]').forEach(m=>m.setAttribute("content", bg));
}
// guarda o tema na conta (aparece igual no celular e no computador)
let temaTimer = null;
function salvarTemaNaConta(t){
  clearTimeout(temaTimer);
  temaTimer = setTimeout(async ()=>{
    if(!sb || !me) return;
    const {data, error} = await sb.auth.updateUser({data:{tema:temaValido(t)}});
    if(!error && data && data.user) me = data.user;
  }, 800);
}
function mudarTema(parcial){ const t = {...getTema(), ...parcial}; applyTema(t); salvarTemaNaConta(t); }
// ao entrar: usa o tema da conta; se a conta ainda não tem, guarda o deste aparelho
function sincronizarTema(){
  if(!me) return;
  const daConta = me.user_metadata && me.user_metadata.tema;
  const local = getTema();
  if(daConta && typeof daConta === "object"){ const t = temaValido(daConta); if(!mesmoTema(t, local)) applyTema(t); }
  else if(!mesmoTema(local, TEMA_PADRAO)) salvarTemaNaConta(local);
}
$("tAccent").innerHTML = ACCENTS.map(a=>`<button type="button" data-a="${a.k}"><i style="background:${a.c}"></i>${a.n}</button>`).join("");
$("tFundo").innerHTML = FUNDOS.map(a=>`<button type="button" data-f="${a.k}"><i class="duo" style="background:${a.c}"></i>${a.n}</button>`).join("");
$("tGrafico").innerHTML = GRAFICOS.map(a=>`<button type="button" data-g="${a.k}"><i class="duo" style="background:linear-gradient(135deg,${a.a} 50%,${a.b} 50%)"></i>${a.n}</button>`).join("");
$("themeBtn").onclick = ()=>{ applyTema(getTema()); $("tOverlay").classList.add("open"); };
$("tMode").addEventListener("click", e=>{ const b=e.target.closest("button"); if(b) mudarTema({mode:b.dataset.m}); });
$("tAccent").addEventListener("click", e=>{ const b=e.target.closest("button"); if(b) mudarTema({accent:b.dataset.a}); });
$("tFundo").addEventListener("click", e=>{ const b=e.target.closest("button"); if(b) mudarTema({fundo:b.dataset.f}); });
$("tGrafico").addEventListener("click", e=>{ const b=e.target.closest("button"); if(b) mudarTema({grafico:b.dataset.g}); });
applyTema(getTema());   // acerta a cor da barra do celular com o fundo escolhido
try{ matchMedia("(prefers-color-scheme: dark)").addEventListener("change", ()=>applyTema(getTema())); }catch(e){}
$("tDone").onclick = ()=>$("tOverlay").classList.remove("open");
$("tOverlay").addEventListener("click", e=>{ if(e.target.id==="tOverlay") $("tOverlay").classList.remove("open"); });
document.addEventListener("keydown", e=>{ if(e.key==="Escape") $("tOverlay").classList.remove("open"); });

// ===== APP NO CELULAR (instalação) =====
document.title = APP_NOME;
document.querySelectorAll(".appName").forEach(el=>el.textContent = APP_NOME);
let installEvt = null;
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
if(!isStandalone() && isIOS) $("installBtn").style.display = "";
window.addEventListener("beforeinstallprompt", e=>{ e.preventDefault(); installEvt = e; if(!isStandalone()) $("installBtn").style.display = ""; });
window.addEventListener("appinstalled", ()=>{ installEvt = null; $("installBtn").style.display = "none"; toast("App instalado"); });
$("installBtn").onclick = async ()=>{
  if(installEvt){ installEvt.prompt(); const r = await installEvt.userChoice; installEvt = null; if(r.outcome==="accepted") $("installBtn").style.display = "none"; }
  else if(isIOS) $("iOverlay").classList.add("open");
  else toast("Use o menu do navegador → “Instalar app”");
};
$("iDone").onclick = ()=>$("iOverlay").classList.remove("open");
$("iOverlay").addEventListener("click", e=>{ if(e.target.id==="iOverlay") $("iOverlay").classList.remove("open"); });
if("serviceWorker" in navigator && (location.protocol==="https:"||location.hostname==="localhost")) window.addEventListener("load", ()=>navigator.serviceWorker.register("sw.js").catch(()=>{}));

// Jesus é o caminho, a verdade e a vida.

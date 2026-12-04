// ----- notificações de contas a vencer (Web Push) -----
// A pessoa escolhe a hora e a antecedência; o servidor (função "notificacoes" no Supabase) manda um aviso por dia.
const FUNC_NOTIF = SUPABASE_URL + "/functions/v1/notificacoes";
let notifPrefs = null;   // {ativo, hora, antecedencia}
const suportaPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const ehIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalado = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
function chaveBytes(b64){ const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4)); return Uint8Array.from(s, c => c.charCodeAt(0)); }
const mesmaChave = (a, b) => a && b && a.byteLength === b.byteLength && new Uint8Array(a).every((x, i) => x === b[i]);

async function loadNotifPrefs(){
  const {data, error} = await sb.from("notif_prefs").select("ativo,hora,antecedencia").maybeSingle();
  if(!error){ notifPrefs = data || null; if(!notifPrefs) convidarNotif(); }
  renderWelcome();
}
// convite (uma vez por aparelho) para quem ainda não configurou os avisos; espera as outras telas fecharem
const chaveConvite = () => "notif-convite-" + (me && me.id);
let conviteTimer = null;
function convidarNotif(){
  if(modoDemo || !me || conviteTimer) return;
  try{ if(localStorage.getItem(chaveConvite())) return; }catch(_){ return; }
  if("Notification" in window && Notification.permission === "denied") return;
  let tentativas = 0;
  conviteTimer = setInterval(() => {
    if(++tentativas > 180 || !me || modoDemo || notifPrefs){ clearInterval(conviteTimer); conviteTimer = null; return; }
    if(tentativas < 2 || document.querySelector(".screen.open, .overlay.open")) return;   // espera o nome, a retrospectiva etc.
    clearInterval(conviteTimer); conviteTimer = null;
    const d = new Date(); d.setDate(d.getDate() + 1);
    $("nvExData").textContent = String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
    $("nvOverlay").classList.add("open");
  }, 1000);
}
function fecharConvite(){ try{ localStorage.setItem(chaveConvite(), "1"); }catch(_){} $("nvOverlay").classList.remove("open"); }
async function inscricaoAtual(){
  if(!suportaPush()) return null;
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 4000))]);
  return reg ? {reg, sub: await reg.pushManager.getSubscription()} : null;
}
// pede permissão, inscreve este aparelho e guarda no banco
async function ativarAparelho(){
  if(!suportaPush()) throw new Error(ehIOS() && !instalado() ? "ios" : "sem-suporte");
  const perm = await Notification.requestPermission();
  if(perm !== "granted") throw new Error(perm === "denied" ? "bloqueado" : "sem-permissao");
  const atual = await inscricaoAtual(); if(!atual) throw new Error("sem-sw");
  const r = await fetch(FUNC_NOTIF + "?acao=chave", {headers:{apikey:SUPABASE_KEY}});
  const {publica} = await r.json(); if(!publica) throw new Error("sem-chave");
  const chave = chaveBytes(publica);
  let sub = atual.sub;
  if(sub && !mesmaChave(sub.options && sub.options.applicationServerKey, chave)){ await sub.unsubscribe(); sub = null; }
  if(!sub) sub = await atual.reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:chave});
  const j = sub.toJSON();
  const {error} = await sb.from("push_inscricoes").upsert({user_id:me.id, endpoint:j.endpoint, p256dh:j.keys.p256dh, auth:j.keys.auth, aparelho:navigator.userAgent.slice(0, 200)}, {onConflict:"user_id,endpoint"});
  if(error) throw error;
}
async function estadoAparelho(){
  if(!suportaPush()) return ehIOS() && !instalado() ? "ios" : "sem-suporte";
  if(Notification.permission === "denied") return "bloqueado";
  const atual = await inscricaoAtual();
  return atual && atual.sub && Notification.permission === "granted" ? "ativo" : "inativo";
}
const TEXTO_ESTADO = {
  ativo: "✓ Este aparelho recebe os avisos.",
  inativo: "Este aparelho ainda não recebe avisos. Ao salvar com os avisos ligados, o celular vai pedir sua permissão.",
  bloqueado: "⚠️ As notificações estão bloqueadas para o Salduu+ neste aparelho. Libere nas configurações do navegador (Notificações) e tente de novo.",
  ios: "📱 No iPhone, os avisos só funcionam com o app instalado: no Safari, toque em Compartilhar → “Adicionar à Tela de Início” e abra o Salduu+ por lá.",
  "sem-suporte": "Este navegador não recebe notificações. Use o Chrome (Android) ou o app instalado na tela inicial."
};
async function abrirNotificacoes(){
  if(modoDemo){ toast("Na demonstração os avisos ficam desligados."); return; }
  const p = notifPrefs || {ativo:true, hora:9, antecedencia:1};
  $("ntAtivo").checked = notifPrefs ? p.ativo : true;
  $("ntHora").value = String(p.hora); $("ntAnt").value = String(p.antecedencia);
  $("ntErr").textContent = ""; $("ntMsg").textContent = "";
  $("ntOverlay").classList.add("open");
  ntCampos();
  $("ntEstado").textContent = "Verificando este aparelho…";
  const e = await estadoAparelho(); $("ntEstado").textContent = TEXTO_ESTADO[e]; $("ntEstado").dataset.estado = e;
  $("ntTeste").style.display = e === "ativo" && notifPrefs && notifPrefs.ativo ? "" : "none";
}
function ntCampos(){ $("ntCampos").style.opacity = $("ntAtivo").checked ? "" : ".45"; }
function fecharNotificacoes(){ $("ntOverlay").classList.remove("open"); }
async function salvarNotificacoes(e){
  e.preventDefault();
  const ativo = $("ntAtivo").checked, hora = +$("ntHora").value, antecedencia = +$("ntAnt").value;
  $("ntErr").textContent = ""; $("ntMsg").textContent = ""; $("ntSalvar").disabled = true;
  try{
    if(ativo){
      try{ await ativarAparelho(); }
      catch(err){
        const k = err.message;
        if(k === "ios" || k === "sem-suporte" || k === "bloqueado"){ $("ntErr").textContent = TEXTO_ESTADO[k]; return; }
        if(k === "sem-permissao"){ $("ntErr").textContent = "Você não permitiu as notificações. Toque em Salvar de novo e escolha “Permitir”."; return; }
        throw err;
      }
    }
    let fuso = "America/Sao_Paulo"; try{ fuso = Intl.DateTimeFormat().resolvedOptions().timeZone || fuso; }catch(_){}
    const {error} = await sb.from("notif_prefs").upsert({user_id:me.id, ativo, hora, antecedencia, fuso, atualizado_em:new Date().toISOString()}, {onConflict:"user_id"});
    if(error) throw error;
    notifPrefs = {ativo, hora, antecedencia};
    renderWelcome();
    const st = await estadoAparelho(); $("ntEstado").textContent = TEXTO_ESTADO[st];
    $("ntTeste").style.display = ativo && st === "ativo" ? "" : "none";
    $("ntMsg").textContent = ativo ? `✓ Salvo. Você vai receber o aviso às ${String(hora).padStart(2, "0")}h, ${antecedencia === 0 ? "no dia do vencimento" : antecedencia === 1 ? "1 dia antes e no dia" : "a partir de 3 dias antes"}.` : "✓ Avisos desligados.";
  }catch(err){ $("ntErr").textContent = "Não foi possível salvar. Verifique a internet e tente de novo."; }
  finally{ $("ntSalvar").disabled = false; }
}
async function enviarTeste(){
  $("ntErr").textContent = ""; $("ntMsg").textContent = "Enviando…"; $("ntTeste").disabled = true;
  try{
    const {data} = await sb.auth.getSession();
    const r = await fetch(FUNC_NOTIF, {method:"POST", headers:{"Content-Type":"application/json", apikey:SUPABASE_KEY, Authorization:"Bearer " + (data.session && data.session.access_token)}, body:JSON.stringify({acao:"teste"})});
    const j = await r.json();
    if(!r.ok) throw new Error(j.erro || r.status);
    $("ntMsg").textContent = j.enviados ? `✓ Aviso de teste enviado para ${j.enviados} ${j.enviados > 1 ? "aparelhos" : "aparelho"}. Deve aparecer em alguns segundos.`
      : "Nenhum aparelho recebeu. Desligue e ligue os avisos e salve de novo.";
  }catch(err){ $("ntMsg").textContent = ""; $("ntErr").textContent = "Não foi possível enviar o teste agora."; }
  finally{ $("ntTeste").disabled = false; }
}
// ao sair da conta: este aparelho deixa de receber os avisos dela
async function esquecerAparelho(){
  try{ const a = await inscricaoAtual(); if(a && a.sub) await sb.from("push_inscricoes").delete().eq("endpoint", a.sub.endpoint); }catch(_){}
}
$("ntHora").innerHTML = Array.from({length:24}, (_, h) => `<option value="${h}">${String(h).padStart(2, "0")}:00</option>`).join("");
$("notifBtn").onclick = abrirNotificacoes;
$("ntForm").addEventListener("submit", salvarNotificacoes);
$("ntAtivo").addEventListener("change", ntCampos);
$("ntCancel").onclick = fecharNotificacoes;
$("ntTeste").onclick = enviarTeste;
$("nvDepois").onclick = fecharConvite;
$("nvLigar").onclick = () => { fecharConvite(); abrirNotificacoes(); };
$("ntOverlay").addEventListener("click", e => { if(e.target.id === "ntOverlay") fecharNotificacoes(); });

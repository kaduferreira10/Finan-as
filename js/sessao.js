// ----- storage -----
render(); renderMgr();
function norm(r){
  return {id:r.id, tipo:r.tipo, valor:Number(r.valor), data:r.data, descricao:r.descricao||"", categoria:r.categoria,
    necessidade:r.necessidade, obs:r.obs||"", criadoEm:Date.parse(r.criado_em)||0,
    recorrenteId:r.recorrente_id||null, recorrenteMes:r.recorrente_mes||null,
    cartaoId:r.cartao_id||null, parcela:r.parcela||null, parcelas:r.parcelas||null, grupo:r.grupo||null, comprovante:r.comprovante||null};
}
let sessaoAtual = 0;   // muda a cada login/logout; carregamentos de uma sessão antiga são descartados
async function loadAll(){
  const minha = sessaoAtual;
  showNotice("Carregando seus lançamentos…");
  const all = []; const page = 1000;
  for(let from=0;;from+=page){
    const {data, error} = await sb.from("lancamentos").select("*").order("data").range(from, from+page-1);
    if(minha !== sessaoAtual) return;
    if(error){ showNotice("Não foi possível carregar os dados. Verifique a internet e recarregue a página."); return; }
    all.push(...data); if(data.length<page) break;
  }
  items = all.map(norm); loaded = true; showNotice(""); render();
  const contasProntas = loadContas();
  loadRecs(contasProntas);   // os fixos esperam as contas (para não lançar de novo o que já foi pago por lá)
  loadCartoes();
  loadCats();
  loadOrcs();
  loadPlanos();
  loadNotifPrefs();
  executarAtalho();
  setTimeout(retroAutomatica, 1500);
}
// atalhos do ícone do app (manifest.json → shortcuts): ?acao=lancar | contas | importar
let atalhoFeito = false;
function executarAtalho(){
  if(atalhoFeito) return; atalhoFeito = true;
  const acao = new URLSearchParams(location.search).get("acao");
  if(!acao) return;
  try{ history.replaceState(null, "", location.pathname + location.hash); }catch(e){}
  if(acao==="lancar") openForm();
  else if(acao==="contas") showView("con");
  else if(acao==="importar") abrirImport();
}
let lastUser = undefined;
function showLogin(on){ $("login").classList.toggle("open", on); }
function showScreen(id){ ["login","signup","pwd","gate","nome"].forEach(s=>$(s).classList.toggle("open", s===id)); }
let acesso = {ativo:true, testeAte:null};
async function hasAccess(){
  acesso = {ativo:true, testeAte:null};
  let {data, error} = await sb.from("assinantes").select("ativo,teste_ate").eq("user_id", me.id).maybeSingle();
  if(error && /teste_ate/.test(error.message||"")) ({data, error} = await sb.from("assinantes").select("ativo").eq("user_id", me.id).maybeSingle());
  if(error) return true; // tabela ainda não criada ou falha de rede: o banco continua protegendo os dados
  if(!data) return false;
  acesso = {ativo:!!data.ativo, testeAte: data.teste_ate ? new Date(data.teste_ate) : null};
  return acesso.ativo || (!!acesso.testeAte && acesso.testeAte > new Date());
}
function diasRestantes(ate){ return Math.max(0, Math.ceil((ate - new Date())/86400000)); }
function renderTrial(){
  const bar = $("trialBar");
  if(!me || acesso.ativo || !acesso.testeAte){ bar.style.display = "none"; return; }
  const n = diasRestantes(acesso.testeAte);
  $("trialTxt").textContent = n<=1 ? "Seu teste grátis termina hoje" : `Teste grátis: faltam ${n} dias`;
  bar.classList.toggle("fim", n<=2);
  bar.style.display = "";
}
function textoGate(){
  const fimTeste = !acesso.ativo && acesso.testeAte;
  $("gateTitle").textContent = fimTeste ? "Seu teste grátis terminou" : "Assinatura inativa";
  $("gateText").textContent = fimTeste
    ? "Esperamos que tenha gostado! Assine para continuar usando. Tudo o que você lançou está guardado e volta a aparecer assim que a assinatura for ativada."
    : "Sua assinatura não está ativa no momento. Seus lançamentos continuam guardados e voltam a aparecer assim que ela for reativada.";
  $("gateBuy").textContent = fimTeste ? "Assinar agora" : "Assinar novamente";
}
function nomeDe(u){
  const m = (u && u.user_metadata) || {};
  return {nome: String(m.nome||"").trim(), sobrenome: String(m.sobrenome||"").trim()};
}
function limpaNome(s){ return String(s||"").replace(/\s+/g," ").trim(); }
function saudacao(d){
  const h = (d||new Date()).getHours();
  return h>=5 && h<12 ? "Bom dia" : h>=12 && h<18 ? "Boa tarde" : "Boa noite";
}
function renderHello(){
  const n = me ? nomeDe(me).nome : "";
  $("helloTxt").textContent = n ? `${saudacao()}, ${n}` : `${saudacao()}!`;
  $("hello").style.display = me ? "" : "none";
}
setInterval(renderHello, 60000);
document.addEventListener("visibilitychange", ()=>{ if(document.hidden) return; renderHello();
  if(me && loaded && !modoDemo && recs.length){ gerarFixos(); render(); } });
let nomeEditando = false;
function abrirNome(editar){
  nomeEditando = !!editar;
  const n = nomeDe(me);
  $("nNome").value = n.nome; $("nSobre").value = n.sobrenome; $("nErr").textContent = "";
  $("nomeTitle").textContent = editar ? "Alterar meu nome" : "Como podemos te chamar?";
  $("nomeText").textContent = editar ? "Esse é o nome que aparece na saudação do topo." : "Informe seu nome para personalizarmos o sistema para você.";
  $("nCancel").style.display = editar ? "" : "none";
  showScreen("nome"); setTimeout(()=>focarSeLivre("nNome"),50);
}
async function onSession(session){
  me = session ? session.user : null;
  sessaoAtual++; notifPrefs = null;
  loaded = false; contas = []; prevs = {}; orcs = {}; recs = []; cartoes = []; fatPagas = new Set(); contasLoaded = false; contasOk = true; planos = []; planosLoaded = false; planosOk = true;
  if(!me){ items=[]; custom={saida:[],entrada:[]}; render(); renderMgr(); renderHello(); acesso = {ativo:true, testeAte:null}; renderTrial(); showScreen("login"); return; }
  $("who").textContent = me.email;
  if(needPassword){
    const rec = AUTH_TYPE==="recovery" || !AUTH_TYPE;
    $("pwdTitle").textContent = rec ? "Defina uma nova senha" : "Crie sua senha";
    $("pwdText").textContent = rec ? "Escolha uma nova senha para entrar no sistema." : "Bem-vindo! Escolha a senha que você vai usar para entrar no sistema.";
    const semNome = !nomeDe(me).nome;
    $("pNomeBox").style.display = semNome ? "" : "none";
    $("pNome").required = $("pSobre").required = semNome;
    showScreen("pwd"); setTimeout(()=>$(semNome ? "pNome" : "pNew").focus(),50); return;
  }
  if(!(await hasAccess())){ items=[]; render(); textoGate(); showScreen("gate"); return; }
  renderTrial();
  showScreen(null);
  renderHello();
  sincronizarTema();
  if(!nomeDe(me).nome) abrirNome(false);
  await loadAll();
}
$("loginForm").addEventListener("submit", async e=>{
  e.preventDefault();
  $("lErr").textContent=""; $("lBtn").disabled=true;
  const {error} = await sb.auth.signInWithPassword({email:$("lEmail").value.trim(), password:$("lPass").value});
  $("lBtn").disabled=false;
  if(error) $("lErr").textContent = /invalid/i.test(error.message) ? "E-mail ou senha incorretos." : "Não foi possível entrar. Tente de novo.";
});
async function doLogout(){
  if(modoDemo){ sairDemo(); return; }
  await esquecerAparelho();
  const btn = $("logout"); btn.disabled = true;
  try{ await sb.auth.signOut({scope:"local"}); }catch(e){}
  try{ Object.keys(localStorage).filter(k=>k.startsWith("sb-")).forEach(k=>localStorage.removeItem(k)); }catch(e){}
  lastUser = null; btn.disabled = false; needPassword = false;
  $("lPass").value = "";
  onSession(null);
}
$("logout").onclick = doLogout;
$("demoBtn").onclick = entrarDemo;
$("demoSair").onclick = sairDemo;
$("gateOut").onclick = doLogout;

$("forgot").onclick = async ()=>{
  $("lErr").textContent = ""; $("lMsg").textContent = "";
  const email = $("lEmail").value.trim();
  if(!email){ $("lErr").textContent = "Digite seu e-mail acima e toque de novo em “Esqueci minha senha”."; $("lEmail").focus(); return; }
  if(!sb) return;
  $("forgot").disabled = true;
  const {error} = await sb.auth.resetPasswordForEmail(email, {redirectTo: location.origin + location.pathname});
  $("forgot").disabled = false;
  if(error && /rate|seconds/i.test(error.message)) $("lErr").textContent = "Aguarde um minuto antes de pedir outro link.";
  else if(error && (error.status>=500 || /sending|smtp|mail/i.test(error.message||""))) $("lErr").textContent = "Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos ou fale com o suporte.";
  // mesma mensagem para qualquer e-mail (por segurança, não revela quais e-mails têm conta)
  else $("lMsg").textContent = `Pronto! Enviamos para ${email} um link para você criar uma nova senha. Confira sua caixa de entrada e o spam. Não chegou em alguns minutos? Confira se o e-mail está certo e tente de novo.`;
};

$("pwdForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const a = $("pNew").value, b = $("pNew2").value;
  const pedeNome = $("pNomeBox").style.display !== "none";
  const nome = limpaNome($("pNome").value), sobrenome = limpaNome($("pSobre").value);
  $("pErr").textContent = "";
  if(pedeNome && (!nome || !sobrenome)){ $("pErr").textContent = "Preencha seu nome e sobrenome."; return; }
  if(a.length < 6){ $("pErr").textContent = "A senha precisa ter pelo menos 6 caracteres."; return; }
  if(a !== b){ $("pErr").textContent = "As duas senhas não são iguais."; return; }
  $("pBtn").disabled = true;
  const {data:upd, error} = await sb.auth.updateUser(pedeNome ? {password:a, data:{nome, sobrenome}} : {password:a});
  $("pBtn").disabled = false;
  if(error){
    $("pErr").textContent = /different/i.test(error.message) ? "A nova senha precisa ser diferente da anterior." : "Não foi possível salvar a senha. Tente de novo.";
    return;
  }
  needPassword = false; $("pNew").value = ""; $("pNew2").value = "";
  try{ history.replaceState(null, "", location.pathname + location.search); }catch(e){}
  toast("Senha salva");
  const {data} = await sb.auth.getSession();
  if(data.session && upd && upd.user) data.session.user = upd.user;
  onSession(data.session);
});

$("helloEdit").onclick = ()=>abrirNome(true);
function menuAberto(on){
  $("menu").hidden = !on; $("menuBtn").setAttribute("aria-expanded", on ? "true" : "false");
  if(on){ const f = $("menu").querySelector("button:not([style*='none']),a[href]"); if(f) f.focus(); }
}
$("menuBtn").addEventListener("click", e=>{ e.stopPropagation(); menuAberto($("menu").hidden); });
$("menu").addEventListener("click", e=>{ if(e.target.closest("button,a")) menuAberto(false); });
document.addEventListener("click", e=>{ if(!$("menu").hidden && !e.target.closest(".menuwrap")) menuAberto(false); });
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && !$("menu").hidden){ menuAberto(false); $("menuBtn").focus(); } });
$("helloTxt").onclick = ()=>abrirNome(true);
$("nCancel").onclick = ()=>showScreen(null);
$("nomeForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const nome = limpaNome($("nNome").value), sobrenome = limpaNome($("nSobre").value);
  $("nErr").textContent = "";
  if(!nome || !sobrenome){ $("nErr").textContent = "Preencha seu nome e sobrenome."; return; }
  $("nBtn").disabled = true;
  const {data, error} = await sb.auth.updateUser({data:{nome, sobrenome}});
  $("nBtn").disabled = false;
  if(error){ $("nErr").textContent = "Não foi possível salvar. Verifique a internet e tente de novo."; return; }
  if(data && data.user) me = data.user;
  renderHello(); showScreen(null);
  toast(nomeEditando ? "Nome atualizado" : `Prazer, ${nome}!`);
});

// olhinho para ver a senha digitada
(function(){
  const OLHO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const RISCADO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.1-5.9M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2M14.1 14.2a3 3 0 1 1-4.2-4.3"/><path d="M2 2l20 20"/></svg>';
  document.querySelectorAll('input[type="password"]').forEach(inp=>{
    const wrap = document.createElement("div"); wrap.className = "pwwrap";
    inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
    const b = document.createElement("button"); b.type = "button"; b.className = "pweye";
    const marcar = vis=>{ b.innerHTML = vis ? RISCADO : OLHO; b.setAttribute("aria-label", vis ? "Ocultar senha" : "Mostrar senha"); b.setAttribute("aria-pressed", vis ? "true" : "false"); b.title = vis ? "Ocultar senha" : "Mostrar senha"; };
    marcar(false);
    b.addEventListener("mousedown", e=>e.preventDefault()); // não tira o foco do campo
    b.addEventListener("click", ()=>{
      const vis = inp.type === "password";
      const ini = inp.selectionStart, fim = inp.selectionEnd;
      inp.type = vis ? "text" : "password"; marcar(vis);
      if(document.activeElement === inp){ try{ inp.setSelectionRange(ini, fim); }catch(e){} }
    });
    wrap.appendChild(b);
    // ao enviar o formulário, volta a esconder (o navegador salva a senha do jeito certo)
    if(inp.form) inp.form.addEventListener("submit", ()=>{ if(inp.type==="text"){ inp.type = "password"; marcar(false); } });
  });
})();

$("welcomeOk").onclick = ()=>{ try{ localStorage.setItem(welcomeKey(), "1"); }catch(e){} $("welcome").style.display = "none"; };
$("passosList").addEventListener("click", e=>{
  const pu = e.target.closest("[data-pular]"); if(pu){ marcarPasso(pu.dataset.pular, true); return; }
  const dp = e.target.closest("[data-despular]"); if(dp){ marcarPasso(dp.dataset.despular, false); return; }
  const b = e.target.closest("[data-passo]"); if(!b) return; const p = PASSOS.find(x=>x.k===b.dataset.passo); if(p) p.ir(); });

// links de assinatura e suporte
if(LINK_ASSINATURA){ $("gateBuy").href = LINK_ASSINATURA; $("trialBuy").href = LINK_ASSINATURA; }
else { $("gateBuy").style.display = "none"; $("trialBuy").style.display = "none"; }
document.querySelectorAll(".diasTeste").forEach(el=>el.textContent = DIAS_TESTE);
if(TESTE_GRATIS) $("toSignup").style.display = "";
$("toSignupBtn").onclick = ()=>{ $("sErr").textContent = ""; $("sMsg").textContent = ""; $("sEmail").value = $("lEmail").value.trim(); showScreen("signup"); setTimeout(()=>focarSeLivre("sNome"),50); };
$("toLogin").onclick = ()=>{ $("lEmail").value = $("sEmail").value.trim() || $("lEmail").value; showScreen("login"); };
$("signupForm").addEventListener("submit", async e=>{
  e.preventDefault();
  if(!sb) return;
  const nome = limpaNome($("sNome").value), sobrenome = limpaNome($("sSobre").value), email = $("sEmail").value.trim(), senha = $("sPass").value;
  $("sErr").textContent = ""; $("sMsg").textContent = "";
  if(!nome || !sobrenome){ $("sErr").textContent = "Preencha seu nome e sobrenome."; return; }
  if(senha.length < 6){ $("sErr").textContent = "A senha precisa ter pelo menos 6 caracteres."; return; }
  $("sBtn").disabled = true;
  const {data, error} = await sb.auth.signUp({email, password:senha, options:{data:{nome, sobrenome}, emailRedirectTo: location.origin + location.pathname}});
  $("sBtn").disabled = false;
  if(error){
    const m = error.message || "";
    $("sErr").textContent = /already|registered|exists/i.test(m) ? "Esse e-mail já tem conta. Toque em “Já tenho conta · Entrar”."
      : /not allowed|disabled/i.test(m) ? "O cadastro está fechado no momento. Fale com o suporte."
      : /rate|seconds|too many/i.test(m) ? "Muitas tentativas. Aguarde um minuto e tente de novo."
      : /password/i.test(m) ? "Escolha uma senha mais forte (misture letras e números)."
      : "Não foi possível criar a conta. Confira o e-mail e tente de novo.";
    return;
  }
  // Supabase não avisa quando o e-mail já existe (por segurança): nesse caso não volta nenhuma identidade
  if(data && data.user && Array.isArray(data.user.identities) && !data.user.identities.length){
    $("sErr").textContent = "Esse e-mail já tem conta. Toque em “Já tenho conta · Entrar”."; return;
  }
  if(data && data.session) return; // confirmação de e-mail desligada: já entra direto
  $("sPass").value = "";
  $("sMsg").textContent = `Quase lá! Enviamos um link para ${email}. Abra o e-mail e toque no link para começar seu teste. Confira também o spam.`;
});
[["gateHelp"],["helpLink"],["welcomeHelpLink"]].forEach(([id])=>{ if(HELP_URL) $(id).href = HELP_URL; });
document.querySelectorAll(".lnkTermos").forEach(a=>{ a.href = TERMOS_URL; });
document.querySelectorAll(".lnkPriv").forEach(a=>{ a.href = PRIVACIDADE_URL; });
if(!HELP_URL){ $("gateHelp").style.display = "none"; $("helpLink").style.display = "none"; $("welcomeHelp").style.display = "none"; }

(async ()=>{
  if(!window.supabase || SUPABASE_URL.startsWith("COLE")){
    showLogin(true); $("lErr").textContent = "Sistema ainda não configurado."; $("lBtn").disabled = true; return;
  }
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  if(AUTH_ERR){ $("lErr").textContent = "Esse link expirou ou já foi usado. Digite seu e-mail e toque em “Esqueci minha senha” para receber outro."; try{ history.replaceState(null, "", location.pathname + location.search); }catch(e){} }
  sb.auth.onAuthStateChange((ev, session)=>{
    if(ev === "PASSWORD_RECOVERY") needPassword = true;
    const id = session ? session.user.id : null;
    if(id === lastUser && ev !== "PASSWORD_RECOVERY") return; lastUser = id;
    setTimeout(()=>onSession(session), 0);
  });
})();

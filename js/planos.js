// ----- planos (metas e sonhos) -----
let planos = [];          // {id, titulo, tipo, onde, alvo, guardado, modo, mensal, dataAlvo}
let planosOk = true, planosLoaded = false, pEditing = null, pModo = "mensal", pTipo = "meta";
const TIPOS = [
  {k:"meta",n:"Meta",e:"🎯"},{k:"viagem",n:"Viagem",e:"✈️"},{k:"reserva",n:"Reserva",e:"💰"},{k:"compra",n:"Compra",e:"🛍️"},
  {k:"casa",n:"Casa",e:"🏠"},{k:"veiculo",n:"Veículo",e:"🚗"},{k:"estudo",n:"Estudo",e:"🎓"},{k:"outro",n:"Outro",e:"⭐"}
];
const tipoInfo = k => TIPOS.find(t=>t.k===k) || TIPOS[0];
function normPlano(r){
  return {id:r.id, titulo:r.titulo||"", tipo:r.tipo||"meta", onde:r.onde||"", alvo:Number(r.valor_alvo)||0,
    guardado:Number(r.guardado)||0, modo:r.modo==="prazo"?"prazo":"mensal", mensal:r.mensal!=null?Number(r.mensal):null,
    dataAlvo:r.data_alvo||null, criadoEm:Date.parse(r.criado_em)||0,
    concluidoEm:r.concluido_em||null, lancamentoId:r.lancamento_id||null};
}
const feito = p => !!p.concluidoEm;
function tempoTxt(n){
  const a = Math.floor(n/12), m = n%12;
  const pa = a ? `${a} ${plural(a,"ano","anos")}` : "", pm = m ? `${m} ${plural(m,"mês","meses")}` : "";
  return [pa,pm].filter(Boolean).join(" e ") || "0 meses";
}
const mesCurto = d => MESES[d.getMonth()]+"/"+d.getFullYear();
// calcula o plano: quanto falta, em quanto tempo e quanto guardar por mês
function calcPlano(pl){
  const falta = Math.max(0, Math.round((pl.alvo - pl.guardado)*100)/100);
  const pct = pl.alvo>0 ? Math.min(100, pl.guardado/pl.alvo*100) : 0;
  const now = new Date(); now.setDate(1);
  const r = {falta, pct, done: pl.alvo>0 && falta<=0, meses:null, mensal:null, fim:null, vencido:false};
  if(r.done) return r;
  if(pl.modo==="prazo"){
    if(!pl.dataAlvo) return r;
    const [y,m] = pl.dataAlvo.split("-").map(Number);
    const diff = (y-now.getFullYear())*12 + (m-1-now.getMonth());
    r.fim = new Date(y, m-1, 1);
    if(diff<0){ r.vencido = true; r.meses = 0; r.mensal = falta; return r; }
    r.meses = Math.max(1, diff);
    r.mensal = Math.ceil(falta / r.meses * 100)/100;
  } else {
    if(!(pl.mensal>0)) return r;
    r.mensal = pl.mensal;
    r.meses = Math.ceil(falta / pl.mensal - 1e-9);
    r.fim = new Date(now.getFullYear(), now.getMonth()+r.meses, 1);
  }
  return r;
}
function planoFrase(pl, c){
  if(c.done) return `🎉 Você já juntou o valor todo!`;
  if(pl.modo==="prazo"){
    if(!c.fim) return `Informe quando quer realizar para eu calcular.`;
    if(c.vencido) return `⚠️ O prazo (${mesCurto(c.fim)}) já passou. Ainda faltam <b>${brl(c.falta)}</b>. Edite o plano e escolha uma nova data.`;
    return `Para chegar lá em <b>${mesCurto(c.fim)}</b>, guarde <b>${brl(c.mensal)} por mês</b> durante ${tempoTxt(c.meses)}.`;
  }
  if(!c.mensal) return `Informe quanto consegue guardar por mês para eu calcular.`;
  return `Guardando <b>${brl(c.mensal)} por mês</b>, você chega lá em <b>${tempoTxt(c.meses)}</b> · por volta de <b>${mesCurto(c.fim)}</b>.`;
}
// quanto sobra no mês atual depois das contas (usa o salário previsto da aba Contas)
function sobraMesAtual(){
  const d = new Date(); const mk = d.getFullYear()+"-"+pad(d.getMonth()+1);
  const {renda} = rendaDoMes(mk, true);   // empréstimo não é dinheiro para guardar todo mês
  if(!renda) return null;
  return renda - contasDoMes(mk).reduce((s,c)=>s+c.valor,0) - outrasSaidasDoMes(mk);
}
function planoHTML(pl){
  const c = calcPlano(pl), t = tipoInfo(pl.tipo);
  return `<div class="plano ${c.done?"done":""}" data-pid="${pl.id}">
    <div class="h"><div class="ico">${t.e}</div>
      <div style="min-width:0"><div class="t">${esc(pl.titulo)}</div><div class="o">${esc([t.n, pl.onde].filter(Boolean).join(" · "))}</div></div>
      <div class="pct ${c.done?"pos":""}">${Math.floor(c.pct)}%</div></div>
    <div class="ptrack"><div style="width:${c.pct}%"></div></div>
    <div class="nums"><span>Guardado <b>${brl(pl.guardado)}</b></span><span>de <b>${brl(pl.alvo)}</b></span></div>
    <div class="plan">${planoFrase(pl, c)}</div>
    ${c.done ? `<button type="button" class="concluir" data-concluir="${pl.id}">✓ Plano concluído</button>` : ""}
  </div>`;
}
function realizadoHTML(pl){
  const t = tipoInfo(pl.tipo), l = pl.lancamentoId ? items.find(i=>i.id===pl.lancamentoId) : null;
  const quando = new Date(pl.concluidoEm).toLocaleDateString("pt-BR");
  return `<div class="plano feito" data-pid="${pl.id}">
    <div class="h"><div class="ico">${t.e}</div>
      <div style="min-width:0"><div class="t">${esc(pl.titulo)}</div><div class="o">${esc([t.n, pl.onde].filter(Boolean).join(" · "))}</div></div>
      <div class="pct pos">✓</div></div>
    <div class="ok"><span>Realizado em <b>${quando}</b></span><span>${l ? `Gasto lançado <b>${brl(l.valor)}</b>` : `Meta <b>${brl(pl.alvo)}</b>`}</span></div>
    <div class="acoes">${acoesRealizado(pl.id)}</div>
  </div>`;
}
const acoesRealizado = id => `<button type="button" data-desfazer="${id}">Desfazer</button><button type="button" class="del" data-del="${id}">Excluir</button>`;
function renderPlanos(){
  if(!$("v-pla")) return;
  $("pSetup").style.display = planosOk ? "none" : "block";
  const ativos = planos.filter(p=>!feito(p)), feitos = planos.filter(feito).sort((a,b)=>String(b.concluidoEm).localeCompare(String(a.concluidoEm)));
  const guard = ativos.reduce((s,p)=>s+Math.min(p.guardado, p.alvo||p.guardado),0);
  const falta = ativos.reduce((s,p)=>s+calcPlano(p).falta,0);
  const porMes = ativos.reduce((s,p)=>s+(calcPlano(p).mensal||0),0);
  $("pGuardTot").textContent = brl(guard);
  $("pGuardSub").textContent = ativos.length ? `${ativos.length} ${plural(ativos.length,"plano","planos")} em andamento` : "";
  $("pFaltaTot").textContent = brl(falta);
  $("pFaltaSub").textContent = feitos.length ? `${feitos.length} ${plural(feitos.length,"realizado","realizados")} 🎉` : "";
  $("pMesTot").textContent = brl(porMes);
  $("pMesSub").textContent = ativos.length ? "Somando todos os planos" : "";

  const fit = $("pFit"), sobra = sobraMesAtual();
  if(porMes>0 && sobra!=null){
    fit.style.display = "block";
    fit.innerHTML = sobra >= porMes
      ? `✅ <b>Cabe no seu mês.</b> Depois das contas e gastos deste mês sobram ${brl(sobra)}. Guardando ${brl(porMes)} para os planos, ainda ficam ${brl(sobra-porMes)} livres.`
      : `⚠️ <b>Os planos passam do que sobra.</b> Depois das contas e gastos deste mês sobram ${brl(Math.max(0,sobra))}, mas os planos pedem ${brl(porMes)} por mês. Faltam ${brl(porMes-Math.max(0,sobra))}: aumente o prazo, guarde menos por mês ou corte gastos não necessários.`;
  } else if(porMes>0){
    fit.style.display = "block";
    fit.innerHTML = `Quer saber se isso cabe no seu mês? Informe o <b>salário previsto</b> na aba Contas.`;
  } else fit.style.display = "none";

  ativos.sort((a,b)=>(calcPlano(b).pct-calcPlano(a).pct) || a.criadoEm-b.criadoEm);
  $("pList").innerHTML = ativos.length ? ativos.map(planoHTML).join("")
    : `<div class="empty">${!planosLoaded && me ? "Carregando…" : "Nenhum plano ainda. Toque em “+ Plano” e diga o que você quer realizar: uma viagem, uma reserva, uma compra…"}</div>`;
  $("pDoneBox").style.display = feitos.length ? "" : "none";
  $("pDoneList").innerHTML = feitos.map(realizadoHTML).join("");
  renderWelcome();
}

function setPTipo(k){ pTipo = k; document.querySelectorAll("#pTipos button").forEach(b=>b.classList.toggle("on", b.dataset.k===k)); }
function setPModo(m){
  pModo = m;
  document.querySelectorAll("#pModo button").forEach(b=>b.classList.toggle("on", b.dataset.p===m));
  $("pMensalField").style.display = m==="mensal" ? "" : "none";
  $("pPrazoField").style.display = m==="prazo" ? "" : "none";
  pPreview();
}
function pFormPlano(){
  const v = id => { const x = parseValor($(id).value); return isFinite(x) ? x : 0; };
  const d = $("pData").value;
  return {alvo:v("pAlvo"), guardado:v("pGuard"), modo:pModo, mensal:v("pMensal")||null, dataAlvo: d ? d+"-01" : null};
}
function pPreview(){
  const pl = pFormPlano(), box = $("pCalc");
  if(!(pl.alvo>0)){ box.innerHTML = `<span class="small">Preencha quanto custa e eu calculo o resto.</span>`; return; }
  const c = calcPlano(pl);
  if(c.done){ box.innerHTML = `🎉 Você já tem o valor todo guardado!`; return; }
  if(pl.modo==="prazo"){
    if(!c.fim){ box.innerHTML = `<span class="small">Faltam ${brl(c.falta)}. Escolha o mês em que quer realizar.</span>`; return; }
    if(c.vencido){ box.innerHTML = `<span class="small">Esse mês já passou. Escolha um mês daqui para frente.</span>`; return; }
    box.innerHTML = `Você precisa guardar<span class="big">${brl(c.mensal)} por mês</span><span class="small">Faltam ${brl(c.falta)} · ${tempoTxt(c.meses)} até ${mesCurto(c.fim)}</span>`;
  } else {
    if(!c.mensal){ box.innerHTML = `<span class="small">Faltam ${brl(c.falta)}. Diga quanto consegue guardar por mês.</span>`; return; }
    box.innerHTML = `Você chega lá em<span class="big">${tempoTxt(c.meses)}</span><span class="small">Por volta de ${mesCurto(c.fim)} · faltam ${brl(c.falta)}</span>`;
  }
}
const vBR = n => n ? n.toFixed(2).replace(".",",") : "";
function openPlano(pl){
  if(!planosOk){ toast("Ative os planos no Supabase primeiro"); return; }
  pEditing = pl || null;
  $("pTitle").textContent = pl ? "Plano" : "Novo plano";
  $("pErr").textContent = ""; $("pConfirm").classList.remove("open");
  $("pTit").value = pl ? pl.titulo : "";
  $("pOnde").value = pl ? pl.onde : "";
  $("pAlvo").value = pl ? vBR(pl.alvo) : "";
  $("pGuard").value = pl ? vBR(pl.guardado) : "";
  $("pMensal").value = pl && pl.mensal ? vBR(pl.mensal) : "";
  $("pData").value = pl && pl.dataAlvo ? pl.dataAlvo.slice(0,7) : "";
  $("pGVal").value = "";
  setPTipo(pl ? pl.tipo : "meta");
  setPModo(pl ? pl.modo : "mensal");
  $("pGBox").style.display = pl ? "" : "none";
  $("pDelBtn").style.display = pl ? "" : "none";
  $("pConcluirBtn").style.display = pl ? "" : "none";
  $("pOverlay").classList.add("open");
  if(!pl) setTimeout(()=>focarSeLivre("pTit"),50);
}
function closePlano(){ $("pOverlay").classList.remove("open"); pEditing = null; }
async function savePlano(e){
  e.preventDefault();
  const f = pFormPlano(), titulo = $("pTit").value.trim();
  $("pErr").textContent = "";
  if(!titulo){ $("pErr").textContent = "Diga o que você quer realizar."; return; }
  if(!(f.alvo>0)){ $("pErr").textContent = "Informe quanto custa (um valor maior que zero)."; return; }
  if(f.modo==="mensal" && !(f.mensal>0) && f.guardado<f.alvo){ $("pErr").textContent = "Informe quanto consegue guardar por mês."; return; }
  if(f.modo==="prazo" && !f.dataAlvo && f.guardado<f.alvo){ $("pErr").textContent = "Escolha quando quer realizar."; return; }
  const body = {titulo, tipo:pTipo, onde:$("pOnde").value.trim()||null, valor_alvo:f.alvo, guardado:f.guardado,
    modo:f.modo, mensal: f.modo==="mensal" ? f.mensal : null, data_alvo: f.modo==="prazo" ? f.dataAlvo : null};
  $("pSave").disabled = true;
  try{
    const q = pEditing ? sb.from("planos").update(body).eq("id", pEditing.id) : sb.from("planos").insert(body);
    const {data, error} = await q.select().single();
    if(error) throw error;
    const row = normPlano(data);
    if(pEditing) planos = planos.map(p=>p.id===row.id?row:p); else planos.push(row);
    closePlano(); renderPlanos(); renderInicio(); toast("Plano salvo");
  }catch(err){ $("pErr").textContent = "Não foi possível salvar. Verifique a internet e tente de novo."; }
  finally{ $("pSave").disabled = false; }
}
async function guardarPlano(sinal){
  if(!pEditing) return;
  const v = parseValor($("pGVal").value);
  $("pErr").textContent = "";
  if(!(v>0)){ $("pErr").textContent = "Informe o valor que você guardou ou tirou."; return; }
  const novo = Math.max(0, Math.round((pEditing.guardado + sinal*v)*100)/100);
  $("pGAdd").disabled = $("pGSub").disabled = true;
  try{
    const {data, error} = await sb.from("planos").update({guardado:novo}).eq("id", pEditing.id).select().single();
    if(error) throw error;
    const row = normPlano(data);
    planos = planos.map(p=>p.id===row.id?row:p);
    const done = calcPlano(row).done && !calcPlano(pEditing).done;
    closePlano(); renderPlanos();
    toast(done ? "🎉 Você juntou o valor todo! Quando realizar, toque em “Plano concluído”." : sinal>0 ? `+ ${brl(v)} guardado` : `${brl(v)} retirado`);
  }catch(err){ $("pErr").textContent = "Não foi possível salvar. Tente de novo."; }
  finally{ $("pGAdd").disabled = $("pGSub").disabled = false; }
}
async function delPlano(){
  if(!pEditing) return;
  const id = pEditing.id;
  try{
    const {error} = await sb.from("planos").delete().eq("id", id);
    if(error) throw error;
    planos = planos.filter(p=>p.id!==id);
    closePlano(); renderPlanos(); renderInicio(); toast("Plano excluído");
  }catch(err){ $("pErr").textContent = "Não foi possível excluir. Tente de novo."; }
}
async function loadPlanos(){
  const {data, error} = await sb.from("planos").select("*").order("criado_em");
  if(error){ planosOk = !/relation|does not exist|schema cache|not find/i.test(error.message||""); planosLoaded = true; renderPlanos(); return; }
  planos = data.map(normPlano); planosOk = true; planosLoaded = true; renderPlanos(); renderInicio();
}

$("pTipos").innerHTML = TIPOS.map(t=>`<button type="button" data-k="${t.k}"><b>${t.e}</b>${t.n}</button>`).join("");
$("pTipos").addEventListener("click", e=>{ const b=e.target.closest("button"); if(b) setPTipo(b.dataset.k); });
document.querySelectorAll("#pModo button").forEach(b=>b.onclick=()=>setPModo(b.dataset.p));
["pAlvo","pGuard","pMensal","pData"].forEach(id=>$(id).addEventListener("input", pPreview));
$("pForm").addEventListener("submit", savePlano);
$("pCancel").onclick = closePlano;
$("pOverlay").addEventListener("click", e=>{ if(e.target.id==="pOverlay") closePlano(); });
$("pDelBtn").onclick = ()=>$("pConfirm").classList.add("open");
$("pConfNo").onclick = ()=>$("pConfirm").classList.remove("open");
$("pConfYes").onclick = delPlano;
$("pGAdd").onclick = ()=>guardarPlano(1);
$("pGSub").onclick = ()=>guardarPlano(-1);
$("pList").addEventListener("click", e=>{
  const bc = e.target.closest("[data-concluir]");
  if(bc){ const pl = planos.find(p=>p.id===bc.dataset.concluir); if(pl) abrirConcluir(pl); return; }
  const it = e.target.closest(".plano"); if(!it) return;
  const pl = planos.find(p=>p.id===it.dataset.pid); if(pl) openPlano(pl);
});
// realizados: só excluir (com confirmação no próprio card)
$("pDoneList").addEventListener("click", async e=>{
  const card = e.target.closest(".plano.feito"); if(!card) return;
  const acoes = card.querySelector(".acoes"), id = card.dataset.pid, pl = planos.find(p=>p.id===id);
  if(e.target.closest("[data-del]")){
    acoes.innerHTML = `<span>Excluir da lista?${pl && pl.lancamentoId ? " O gasto nas saídas continua." : ""}</span><button type="button" data-nao>Manter</button><button type="button" class="sim" data-sim>Excluir</button>`;
  } else if(e.target.closest("[data-desfazer]")){
    const l = pl && pl.lancamentoId ? items.find(i=>i.id===pl.lancamentoId) : null;
    acoes.innerHTML = `<span>Voltar para Meus planos?${l ? ` A saída de ${brl(l.valor)} também será apagada.` : ""}</span><button type="button" data-nao>Cancelar</button><button type="button" class="sim2" data-simdesf>Desfazer</button>`;
  } else if(e.target.closest("[data-simdesf]")){
    acoes.querySelectorAll("button").forEach(b=>b.disabled = true);
    try{
      if(pl && pl.lancamentoId){
        const {error} = await sb.from("lancamentos").delete().eq("id", pl.lancamentoId);
        if(error) throw error;
        items = items.filter(i=>i.id!==pl.lancamentoId);
      }
      const {data:u, error:e2} = await sb.from("planos").update({concluido_em:null, lancamento_id:null}).eq("id", id).select().single();
      if(e2 || !u) throw e2 || new Error("plano");
      planos = planos.map(p=>p.id===id ? normPlano(u) : p);
      render(); renderPlanos(); toast("Plano voltou para Meus planos");
    }catch(err){ toast("Não foi possível desfazer. Tente de novo."); render(); renderPlanos(); }
  } else if(e.target.closest("[data-nao]")){
    acoes.innerHTML = acoesRealizado(id);
  } else if(e.target.closest("[data-sim]")){
    acoes.querySelectorAll("button").forEach(b=>b.disabled = true);
    try{
      const {error} = await sb.from("planos").delete().eq("id", id);
      if(error) throw error;
      planos = planos.filter(p=>p.id!==id); renderPlanos(); renderInicio(); toast("Plano excluído");
    }catch(err){ toast("Não foi possível excluir. Tente de novo."); acoes.innerHTML = acoesRealizado(id); }
  }
});

let kPlano = null, kNeed = "muito";
const CAT_POR_TIPO = {viagem:"Lazer", casa:"Moradia", veiculo:"Transporte", estudo:"Educação", compra:"Compras", reserva:"Investimentos"};
function setKNeed(n){
  kNeed = n;
  document.querySelectorAll("#kNeedBtns button").forEach(b=>{
    const on = b.dataset.n===n; b.classList.toggle("on",on);
    b.style.borderColor = on?NEED[b.dataset.n].color:""; b.style.color = on?NEED[b.dataset.n].color:"";
  });
}
function kLancarMudou(){
  const on = $("kLancar").checked;
  $("kCampos").style.display = on ? "" : "none";
  $("kHint").innerHTML = on ? "O valor entra nas <b>saídas</b> e o plano vai para a lista de <b>Realizados</b>." : "O plano vai para a lista de <b>Realizados</b>, sem lançar nada nas saídas.";
}
function abrirConcluir(pl){
  kPlano = pl;
  $("kSub").textContent = pl.titulo;
  $("kErr").textContent = "";
  $("kValor").value = vBR(pl.alvo || pl.guardado);
  $("kData").value = todayISO();
  const list = catsFor("saida").slice(), sug = CAT_POR_TIPO[pl.tipo];
  $("kCat").innerHTML = list.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");
  $("kCat").value = sug && list.includes(sug) ? sug : (list.includes("Outros") ? "Outros" : list[0]);
  setKNeed("muito");
  $("kLancar").checked = pl.tipo !== "reserva";   // reserva não é gasto: por padrão não lança
  kLancarMudou();
  closePlano();
  $("kOverlay").classList.add("open");
}
function fecharConcluir(){ $("kOverlay").classList.remove("open"); kPlano = null; }
async function concluirPlano(e){
  e.preventDefault();
  if(!kPlano) return;
  const pl = kPlano, lancar = $("kLancar").checked;
  const valor = parseValor($("kValor").value), data = $("kData").value;
  $("kErr").textContent = "";
  if(lancar && !(valor>0)){ $("kErr").textContent = "Informe quanto gastou (um valor maior que zero)."; return; }
  if(lancar && !data){ $("kErr").textContent = "Escolha a data."; return; }
  $("kOk").disabled = true;
  let novoLanc = null;
  try{
    if(lancar){
      const lanc = {tipo:"saida", valor, data, descricao: pl.titulo, categoria: $("kCat").value, necessidade: kNeed, obs: "Plano concluído"};
      const {data:l, error} = await sb.from("lancamentos").insert(lanc).select().single();
      if(error) throw error;
      novoLanc = l;
    }
    const {data:u, error:e2} = await sb.from("planos").update({concluido_em: new Date().toISOString(), lancamento_id: novoLanc ? novoLanc.id : null}).eq("id", pl.id).select().single();
    if(e2 || !u){ if(novoLanc) await sb.from("lancamentos").delete().eq("id", novoLanc.id); throw e2 || new Error("plano"); }
    if(novoLanc) items.push(norm(novoLanc));
    planos = planos.map(p=>p.id===pl.id ? normPlano(u) : p);
    fecharConcluir(); render(); renderPlanos();
    toast(novoLanc ? `🎉 Parabéns! ${brl(valor)} lançado nas saídas` : "🎉 Parabéns! Plano realizado");
  }catch(err){ $("kErr").textContent = "Não foi possível concluir. Verifique a internet e tente de novo."; }
  finally{ $("kOk").disabled = false; }
}
$("pConcluirBtn").onclick = ()=>{ if(pEditing) abrirConcluir(pEditing); };
$("kLancar").addEventListener("change", kLancarMudou);
$("kNeedBtns").addEventListener("click", e=>{ const b = e.target.closest("button"); if(b) setKNeed(b.dataset.n); });
$("kForm").addEventListener("submit", concluirPlano);
$("kCancel").onclick = fecharConcluir;
$("kOverlay").addEventListener("click", e=>{ if(e.target.id==="kOverlay") fecharConcluir(); });
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && $("kOverlay").classList.contains("open")) fecharConcluir(); });

// ----- lançamentos fixos -----
let recs = [], abrirComoFixo = false, fxEditing = null;
function normRec(r){ return {id:r.id, tipo:r.tipo, valor:Number(r.valor), descricao:r.descricao||"", categoria:r.categoria, necessidade:r.necessidade,
  dia:+r.dia, inicio:r.inicio, ativo:r.ativo!==false, pulados:Array.isArray(r.pulados)?r.pulados:[]}; }
function atualizarRepHint(){
  if(editing) return;
  const on = $("repetir").checked, d = $("data").value;
  $("repHint").style.display = on ? "" : "none";
  if(on) $("repHint").textContent = `Vai entrar sozinho todo dia ${d ? +d.slice(8,10) : "—"}, a partir deste mês. Você pode pausar ou excluir em Menu → Lançamentos fixos.`;
}
const diaNoMes = (mk, dia) => { const [y,m] = mk.split("-").map(Number); return Math.min(dia, new Date(y, m, 0).getDate()); };
function addMesMk(mk, n){ const [y,m] = mk.split("-").map(Number); const d = new Date(y, m-1+n, 1); return monthKey(d); }
async function loadRecs(esperar){
  const {data, error} = await sb.from("recorrentes").select("*").order("criado_em");
  if(error) return;
  recs = data.map(normRec);
  try{ await esperar; }catch(_){}
  await gerarFixos();
  renderFixos();
}
// cria os lançamentos fixos que faltam (até 12 meses para trás, só até hoje); o banco impede duplicados
let gerando = false;
async function gerarFixos(){
  if(gerando) return; gerando = true;
  try{
    const hoje = new Date(), mkHoje = monthKey(hoje), limite = addMesMk(mkHoje, -11);
    const novos = [], cobertos = [];
    recs.filter(r=>r.ativo).forEach(r=>{
      for(let mk = r.inicio < limite ? limite : r.inicio; mk <= mkHoje; mk = addMesMk(mk, 1)){
        const dia = diaNoMes(mk, r.dia);
        if(mk===mkHoje && hoje.getDate() < dia) break;
        if(r.pulados.includes(mk)) continue;
        if(items.some(i=>i.recorrenteId===r.id && i.recorrenteMes===mk)) continue;
        if(r.tipo==="saida" && contaPagaNoMes(r, mk)){ cobertos.push([r, mk]); continue; }   // já pago pela aba Contas
        novos.push({tipo:r.tipo, valor:r.valor, data:`${mk}-${pad(dia)}`, descricao:r.descricao||null, categoria:r.categoria,
          necessidade:r.tipo==="saida" ? (r.necessidade||"muito") : null, recorrente_id:r.id, recorrente_mes:mk});
      }
    });
    for(const [r, mk] of cobertos) await pularMesFixo(r.id, mk);
    if(cobertos.length) toast(`🔁 ${cobertos[0][0].descricao || cobertos[0][0].categoria} não entrou de novo: já foi pago pela aba Contas`);
    if(!novos.length) return;
    let criados = 0;
    for(const n of novos){
      const {data, error} = await sb.from("lancamentos").insert(n).select().single();
      if(!error && data){ items.push(norm(data)); criados++; }
    }
    if(criados){ render(); toast(`🔁 ${criados} ${plural(criados,"lançamento fixo entrou","lançamentos fixos entraram")} automaticamente`); }
  } finally { gerando = false; }
}
async function pularMesFixo(recId, mk){
  const r = recs.find(x=>x.id===recId); if(!r || r.pulados.includes(mk)) return;
  const pul = r.pulados.concat(mk);
  const {error} = await sb.from("recorrentes").update({pulados:pul}).eq("id", recId);
  if(!error) r.pulados = pul;
}
// situação do fixo no mês atual: já lançado, ainda vai entrar, pulado ou pausado
function situacaoFixo(r){
  const mk = monthKey(new Date()), l = items.find(i=>i.recorrenteId===r.id && i.recorrenteMes===mk);
  if(l) return {k:"lancado", txt:`✓ Lançado em ${dm(l.data)}`, item:l};
  if(!r.ativo) return {k:"pausado", txt:"Pausado"};
  if(r.pulados.includes(mk)) return {k:"pulado", txt:"Excluído deste mês"};
  if(r.inicio > mk) return {k:"futuro", txt:`Começa em ${nomeMesCurto(r.inicio)}`};
  return {k:"aguarda", txt:`Entra sozinho dia ${diaNoMes(mk, r.dia)}`};
}
async function lancarFixoAgora(r){
  const mk = monthKey(new Date()), hoje = todayISO();
  $("fxAgora").disabled = true;
  try{
    if(r.pulados.includes(mk)){ const pul = r.pulados.filter(m=>m!==mk); const {error} = await sb.from("recorrentes").update({pulados:pul}).eq("id", r.id); if(error) throw error; r.pulados = pul; }
    const {data, error} = await sb.from("lancamentos").insert({tipo:r.tipo, valor:r.valor, data:hoje, descricao:r.descricao||null, categoria:r.categoria,
      necessidade:r.tipo==="saida" ? (r.necessidade||"muito") : null, recorrente_id:r.id, recorrente_mes:mk}).select().single();
    if(error) throw error;
    items.push(norm(data));
    fecharFixo(); render(); renderFixos(); toast(`${r.descricao || r.categoria} lançado hoje · ${brl(r.valor)}`);
  }catch(err){ $("fxErr").textContent = /duplicate|unique/i.test(err.message||"") ? "Este fixo já foi lançado neste mês." : "Não foi possível lançar. Tente de novo."; }
  finally{ const b = $("fxAgora"); if(b) b.disabled = false; }
}
function renderFixos(){
  const box = $("fxList"); if(!box) return;
  const ativos = recs.filter(r=>r.ativo);
  const ent = ativos.filter(r=>r.tipo==="entrada").reduce((s,r)=>s+r.valor,0), sai = ativos.filter(r=>r.tipo==="saida").reduce((s,r)=>s+r.valor,0);
  $("fxResumo").innerHTML = recs.length ? `<div><div class="l">Entradas fixas por mês</div><div class="v pos">${brl(ent)}</div></div><div><div class="l">Saídas fixas por mês</div><div class="v neg">${brl(sai)}</div></div>` : "";
  const ord = recs.slice().sort((a,b)=>(b.ativo-a.ativo) || a.dia-b.dia);
  box.innerHTML = ord.length ? ord.map(r=>{ const out = r.tipo==="saida";
    return `<div class="item${r.ativo?"":" pausado"}" data-rec="${r.id}">
      <div class="ico day ${out?"out":"in"}">${pad(r.dia)}</div>
      <div class="main"><div class="d">${esc(r.descricao || r.categoria)}</div>
        <div class="m"><span>todo dia ${r.dia}</span><span>·</span><span>${esc(r.categoria)}</span>${(()=>{ const s = situacaoFixo(r);
          return s.k==="lancado" ? `<span class="tag lancado">✓ lançado</span>` : s.k==="pausado" ? `<span class="tag">Pausado</span>` : s.k==="pulado" ? `<span class="tag">excluído deste mês</span>` : ""; })()}</div></div>
      <div class="amt ${out?"neg":"pos"}">${out?"−":"+"} ${brl(r.valor)}</div></div>`; }).join("")
    : `<div class="empty">Nenhum lançamento fixo ainda. Toque em “+ Fixo” para criar o primeiro (por exemplo, o seu salário).</div>`;
  renderWelcome();
}
function abrirFixo(r){
  fxEditing = r;
  $("fxTitle").textContent = (r.tipo==="saida" ? "Saída fixa" : "Entrada fixa");
  $("fxValor").value = vBR(r.valor); $("fxDia").value = r.dia; $("fxDesc").value = r.descricao;
  const list = catsFor(r.tipo).slice(); if(!list.includes(r.categoria)) list.push(r.categoria);
  $("fxCat").innerHTML = list.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join(""); $("fxCat").value = r.categoria;
  $("fxAtivo").checked = r.ativo; $("fxErr").textContent = ""; $("fxConfirm").classList.remove("open");
  const s = situacaoFixo(r), podeLancar = s.k==="aguarda" || s.k==="pulado";
  $("fxMes").innerHTML = `<span><b>${nomeMesCurto(monthKey(new Date())).replace(/^./, c=>c.toUpperCase())}:</b> ${s.txt}</span>` + (podeLancar ? `<button type="button" id="fxAgora">${r.tipo==="saida" ? "Paguei, lançar agora" : "Recebi, lançar agora"}</button>` : "");
  if(podeLancar) $("fxAgora").onclick = ()=>lancarFixoAgora(r);
  $("fxOverlay").classList.add("open");
}
function fecharFixo(){ $("fxOverlay").classList.remove("open"); fxEditing = null; }
async function salvarFixo(e){
  e.preventDefault(); if(!fxEditing) return;
  const valor = parseValor($("fxValor").value), dia = parseInt($("fxDia").value, 10);
  if(!(valor>0)){ $("fxErr").textContent = "Informe um valor maior que zero."; return; }
  if(!(dia>=1 && dia<=31)){ $("fxErr").textContent = "O dia precisa ser de 1 a 31."; return; }
  const body = {valor, dia, descricao:$("fxDesc").value.trim()||null, categoria:$("fxCat").value, ativo:$("fxAtivo").checked};
  // reativar: começa a partir deste mês (não cria os meses em que ficou pausado)
  if(body.ativo && !fxEditing.ativo) body.inicio = monthKey(new Date());
  $("fxSave").disabled = true;
  try{
    const {data, error} = await sb.from("recorrentes").update(body).eq("id", fxEditing.id).select().single();
    if(error) throw error;
    recs = recs.map(r=>r.id===data.id ? normRec(data) : r);
    fecharFixo(); renderFixos(); toast(body.ativo ? "Lançamento fixo salvo" : "Lançamento fixo pausado");
    gerarFixos();
  }catch(err){ $("fxErr").textContent = "Não foi possível salvar. Tente de novo."; }
  finally{ $("fxSave").disabled = false; }
}
async function excluirFixo(){
  if(!fxEditing) return;
  const id = fxEditing.id;
  try{
    const {error} = await sb.from("recorrentes").delete().eq("id", id);
    if(error) throw error;
    recs = recs.filter(r=>r.id!==id);
    items.forEach(i=>{ if(i.recorrenteId===id) i.recorrenteId = null; });
    fecharFixo(); renderFixos(); render(); toast("Lançamento fixo excluído");
  }catch(err){ $("fxErr").textContent = "Não foi possível excluir. Tente de novo."; }
}
function itemHTML(i, comAno){
  const out = i.tipo==="saida";
  const [y,mo,d0] = (i.data||"").split("-"), d = comAno ? `${d0}/${mo}/${String(y).slice(2)}` : d0;
  const nd = NEED[i.necessidade] || NEED.muito;
  const need = (out ? `<span class="tag" style="color:${nd.color}">${nd.label}</span>` : "") + (i.recorrenteId ? `<span class="tag fixo">🔁 Fixo</span>` : "")
    + (i.comprovante ? `<span class="tag comp" title="Tem comprovante">📎</span>` : "")
    + (i.cartaoId && cartaoDe(i.cartaoId) ? `<span class="tag cartao">💳 ${esc(cartaoDe(i.cartaoId).nome)}${i.parcelas>1 ? ` ${i.parcela}/${i.parcelas}` : ""}</span>` : "");
  return `<div class="item" data-id="${esc(i.id)}">
      <div class="ico ${out?"out":"in"}">${out?"−":"+"}</div>
      <div class="main"><div class="d">${esc(i.descricao || i.categoria)}</div>
        <div class="m"><span>${comAno ? d : `${d}/${mo}`}</span><span>·</span><span>${esc(i.categoria)}</span>${need}</div></div>
      <div class="amt ${out?"neg":"pos"}">${out?"−":"+"} ${brl(i.valor)}</div></div>`;
}
function render(){
  $("monthLabel").textContent = mesAno(cur);
  const mk = monthKey(cur);
  const m = items.filter(i => (i.data||"").startsWith(mk));
  const ins = m.filter(ehGanho), outs = m.filter(i=>i.tipo==="saida");
  const tIn = ins.reduce((s,i)=>s+i.valor,0), tOut = outs.reduce((s,i)=>s+i.valor,0);
  const emp = m.filter(ehEmprestimo).reduce((s,i)=>s+i.valor,0);
  const sal = ins.filter(i=>i.categoria==="Salário").reduce((s,i)=>s+i.valor,0);
  const saldo = tIn - tOut;
  $("totIn").textContent = brl(tIn);
  $("totOut").textContent = brl(tOut);
  $("saldo").textContent = brl(saldo);
  $("saldo").className = "val " + (saldo>=0?"pos":"neg");
  $("inSub").textContent = `Salário ${brl(sal)} · Extras ${brl(tIn-sal)}` + (emp ? ` · + ${brl(emp)} de empréstimo (não conta como ganho)` : "");
  $("outSub").textContent = `${outs.length} lançamento${outs.length===1?"":"s"}`;
  $("saldoSub").textContent = (tIn>0 ? `Você gastou ${Math.round(tOut/tIn*100)}% do que ganhou` : "")
    + (emp ? `${tIn>0 ? " · " : ""}com o empréstimo, em conta: ${brl(saldo+emp)}` : "");

  // necessidade
  const byNeed = {muito:0,pouco:0,nao:0};
  outs.forEach(i => byNeed[i.necessidade||"muito"] += i.valor);
  $("needBar").innerHTML = tOut ? Object.keys(NEED).map(k=>`<div style="width:${byNeed[k]/tOut*100}%;background:${NEED[k].color}"></div>`).join("") : "";
  $("needLegend").innerHTML = Object.keys(NEED).map(k=>`
    <div class="row"><span class="dot" style="background:${NEED[k].color}"></span>${NEED[k].label}
    <span class="v">${brl(byNeed[k])}</span><span class="p">${tOut?Math.round(byNeed[k]/tOut*100):0}%</span></div>`).join("");

  // categoria
  const byCat = {};
  outs.forEach(i => byCat[i.categoria] = (byCat[i.categoria]||0)+i.valor);
  Object.keys(orcs).forEach(c=>{ if(!(c in byCat)) byCat[c] = 0; });   // categoria com orçamento aparece mesmo sem gasto
  const cats = Object.entries(byCat).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
  const max = Math.max(1, ...cats.map(([,v])=>v));
  const est = situacaoOrc(byCat), temOrc = Object.keys(orcs).length>0;
  $("catList").innerHTML = cats.length ? cats.map(([c,v])=>{
    const lim = orcs[c];
    if(!lim) return `<div class="r${filtroCat===c?" sel":""}" data-cat="${esc(c)}" role="button" tabindex="0" aria-label="Ver lançamentos de ${esc(c)}"><div class="top"><span>${esc(c)}</span><b>${brl(v)}</b></div>
      <div class="track${temOrc?" neutro":""}"><div style="width:${v/max*100}%"></div></div></div>`;
    const r = v/lim, cls = r>1 ? "passou" : r>=ORC_PERTO ? "perto" : "";
    const st = r>1 ? `Passou ${brl(v-lim)} do limite` : `${Math.round(r*100)}% do limite · restam ${brl(lim-v)}`;
    return `<div class="r${filtroCat===c?" sel":""}" data-cat="${esc(c)}" role="button" tabindex="0" aria-label="Ver lançamentos de ${esc(c)}"><div class="top"><span>${esc(c)}</span><b>${brl(v)} <small>de ${brl(lim)}</small></b></div>
      <div class="track orc ${cls}"><div style="width:${Math.min(100, r*100)}%"></div></div><div class="st ${cls}">${st}</div></div>`;
  }).join("") : `<div class="empty">Nenhuma saída neste mês.</div>`;
  const ores = $("orcRes");
  if(est.passou.length || est.perto.length){
    ores.style.display = "";
    ores.innerHTML = est.passou.length
      ? `⚠️ <b>${est.passou.length} ${plural(est.passou.length,"categoria passou","categorias passaram")} do orçamento:</b> ${est.passou.map(x=>esc(x.c)).join(", ")}.`
      : `🟡 Perto do limite: ${est.perto.map(x=>`${esc(x.c)} (${Math.round(x.r*100)}%)`).join(", ")}.`;
  } else ores.style.display = "none";

  // lista
  let l = m.slice();
  const termo = semAcento(busca.trim());
  $("buscaEsc").style.display = termo ? "" : "none";
  if(termo && buscaEscopo==="tudo"){
    const bate = i => semAcento((i.descricao||"") + " " + (i.categoria||"")).includes(termo);
    l = items.filter(bate);
    const soma = t => l.filter(i=>i.tipo===t).reduce((s,i)=>s+i.valor,0), qtd = t => l.filter(i=>i.tipo===t).length;
    const sT = soma("saida"), eT = soma("entrada");
    const meses = new Set(l.filter(i=>i.tipo==="saida").map(i=>i.data.slice(0,7))).size;
    const datas = l.map(i=>i.data).sort(), desde = datas.length ? new Date(datas[0]+"T12:00").toLocaleDateString("pt-BR",{month:"short",year:"numeric"}).replace(". de "," de ") : "";
    const box = $("buscaRes"); box.style.display = "";
    box.innerHTML = !l.length ? `<div class="bs">Nada encontrado para “<b>${esc(busca.trim())}</b>” em nenhum mês.</div>`
      : `<div class="bt">${sT || !eT ? "Gasto" : "Recebido"} com “${esc(busca.trim())}” em todos os meses</div><div class="bv ${sT || !eT ? "neg" : "pos"}">${brl(sT || eT)}</div>
        <div class="bs">${sT || !eT ? `${qtd("saida")} ${plural(qtd("saida"),"saída","saídas")}${meses>1 ? ` em ${meses} meses · média de <b>${brl(sT/meses)}</b> por mês` : ""}${eT ? ` · entradas <b>${brl(eT)}</b>` : ""}` : `${qtd("entrada")} ${plural(qtd("entrada"),"entrada","entradas")}`}</div>
        <div class="bs">Desde ${desde}</div>`;
  } else if(termo){
    const bate = i => semAcento((i.descricao||"") + " " + (i.categoria||"")).includes(termo);
    l = l.filter(bate);
    const ano = cur.getFullYear(), noMes = l, noAno = items.filter(i=>(i.data||"").startsWith(ano+"-") && bate(i));
    const soma = (arr,t)=>arr.filter(i=>i.tipo===t).reduce((s,i)=>s+i.valor,0), qtd = (arr,t)=>arr.filter(i=>i.tipo===t).length;
    const sM = soma(noMes,"saida"), eM = soma(noMes,"entrada"), sA = soma(noAno,"saida"), eA = soma(noAno,"entrada");
    const mesesComGasto = new Set(noAno.filter(i=>i.tipo==="saida").map(i=>i.data.slice(0,7))).size;
    const box = $("buscaRes"); box.style.display = "";
    const nomeMes = cur.toLocaleDateString("pt-BR",{month:"long"});
    if(!noMes.length && !noAno.length){ box.innerHTML = `<div class="bs">Nada encontrado para “<b>${esc(busca.trim())}</b>” em ${ano}.</div>`; }
    else {
      const principal = sM || !eM ? {t:`Gasto com “${esc(busca.trim())}” em ${nomeMes}`, v:brl(sM), n:`${qtd(noMes,"saida")} ${plural(qtd(noMes,"saida"),"saída","saídas")}`}
                                  : {t:`Recebido com “${esc(busca.trim())}” em ${nomeMes}`, v:brl(eM), n:`${qtd(noMes,"entrada")} ${plural(qtd(noMes,"entrada"),"entrada","entradas")}`};
      box.innerHTML = `<div class="bt">${principal.t}</div><div class="bv ${sM || !eM ? "neg" : "pos"}">${principal.v}</div>
        <div class="bs">${principal.n}${sM && eM ? ` · entradas <b>${brl(eM)}</b>` : ""}</div>
        <div class="bs">Em ${ano}: ${sA ? `<b>${brl(sA)}</b> em ${qtd(noAno,"saida")} ${plural(qtd(noAno,"saida"),"saída","saídas")}${mesesComGasto>1 ? ` · média de <b>${brl(sA/mesesComGasto)}</b> por mês com gasto` : ""}${eA ? ` · entradas <b>${brl(eA)}</b>` : ""}` : `<b>${brl(eA)}</b> em ${qtd(noAno,"entrada")} ${plural(qtd(noAno,"entrada"),"entrada","entradas")}`}</div>`;
    }
  } else $("buscaRes").style.display = "none";
  if(filtroCat && !(termo && buscaEscopo==="tudo")){
    l = l.filter(i=>i.categoria===filtroCat);
    const tot = l.reduce((t,i)=>t+(i.tipo==="saida"?i.valor:0),0);
    $("catFiltro").style.display = "";
    $("catFiltro").innerHTML = `<span>Mostrando só <b>${esc(filtroCat)}</b> · ${l.length} ${plural(l.length,"lançamento","lançamentos")}${tot ? ` · ${brl(tot)}` : ""}</span><button type="button" id="catFiltroX">Ver todos</button>`;
  } else $("catFiltro").style.display = "none";
  if(filter==="entrada"||filter==="saida") l = l.filter(i=>i.tipo===filter);
  if(filter==="nao"||filter==="pouco") l = l.filter(i=>i.tipo==="saida" && i.necessidade===filter);
  l.sort((a,b)=> (b.data||"").localeCompare(a.data||"") || (b.criadoEm||0)-(a.criadoEm||0));
  const total = l.length;
  if(!showAll && total > LIST_LIMIT) l = l.slice(0, LIST_LIMIT);
  const more = $("listMore");
  if(total > LIST_LIMIT){
    more.style.display = "";
    more.textContent = showAll ? "Recolher lista" : "Ver todos";
  } else more.style.display = "none";
  const comAno = termo && buscaEscopo==="tudo";
  $("list").innerHTML = l.length ? l.map(i=>itemHTML(i, comAno)).join("") : `<div class="empty">${termo ? (buscaEscopo==="tudo" ? "Nenhum lançamento com esse nome." : "Nenhum lançamento com esse nome neste mês.") : "Nenhum lançamento por aqui ainda. Toque em “+ Lançamento” para começar."}</div>`;
  renderWelcome();
  renderReport();
  renderContas();
  renderAlert();
  renderDiag();
  renderPlanos();
  renderInicio();
}

function welcomeKey(){ return me ? "passos-"+me.id : null; }
// primeiros passos: cada um se marca sozinho quando a pessoa usa a função
const PASSOS = [
  {k:"ganho", t:"Lance seu salário ou um ganho", d:"Toque em + Lançamento e escolha Entrada.", feito:()=>items.some(ehGanho), ir:()=>{ openForm(); setTipo("entrada"); }},
  {k:"gasto", t:"Lance um gasto e diga se foi necessário", d:"Muito, pouco ou não necessário: é o que mostra onde cortar.", feito:()=>items.some(i=>i.tipo==="saida"), ir:()=>openForm()},
  {k:"fixo", t:"Marque o que se repete todo mês", d:"Salário, aluguel, assinaturas entram sozinhos.", feito:()=>recs.length>0, ir:()=>showView("fix")},
  {k:"orc", t:"Defina um orçamento", d:"Ex.: Mercado até R$ 800 por mês.", feito:()=>Object.keys(orcs).length>0, ir:()=>showView("orc")},
  {k:"cartao", t:"Cadastre seu cartão de crédito", d:"Acompanhe a fatura e as compras parceladas.", feito:()=>cartoes.length>0, ir:()=>{ showView("con"); abrirCartao(null); }},
  {k:"plano", t:"Crie um plano", d:"Uma viagem, uma reserva, uma compra…", feito:()=>planos.length>0, ir:()=>{ showView("pla"); openPlano(); }},
  {k:"avisos", t:"Ative os avisos de contas a vencer", d:"Escolha o horário e receba um aviso no celular.", feito:()=>!!(notifPrefs && notifPrefs.ativo), ir:()=>abrirNotificacoes()},
  {k:"extrato", t:"Importe o extrato do banco", d:"Opcional: traz vários lançamentos de uma vez.", feito:()=>items.some(i=>i.obs==="Importado do extrato"), ir:()=>abrirImport()}
];
const passosPulados = () => (me && me.user_metadata && Array.isArray(me.user_metadata.passos_pulados)) ? me.user_metadata.passos_pulados : [];
async function marcarPasso(k, pular){
  const lista = passosPulados().filter(x=>x!==k).concat(pular ? [k] : []);
  me.user_metadata = Object.assign({}, me.user_metadata, {passos_pulados:lista});
  renderWelcome();
  const {data, error} = await sb.auth.updateUser({data:{passos_pulados:lista}});
  if(!error && data && data.user) me = data.user;
}
function renderWelcome(){
  let dismissed = false;
  try{ dismissed = !!(welcomeKey() && localStorage.getItem(welcomeKey())); }catch(e){}
  if(!me || !loaded || dismissed){ $("welcome").style.display = "none"; return; }
  const pulados = passosPulados();
  const feitos = PASSOS.filter(p=>p.feito()).length, resolvidos = PASSOS.filter(p=>p.feito() || pulados.includes(p.k)).length;
  const mostrar = resolvidos < PASSOS.length;
  $("welcome").style.display = mostrar ? "" : "none";
  if(!mostrar) return;
  $("welcomeTit").textContent = items.length ? "Aproveite tudo o que o Salduu+ faz" : "Boas-vindas! Primeiros passos";
  $("passosCont").textContent = `${feitos} de ${PASSOS.length}` + (resolvidos > feitos ? ` · ${resolvidos-feitos} ${plural(resolvidos-feitos,"pulado","pulados")}` : "");
  $("passosBar").style.width = (resolvidos/PASSOS.length*100) + "%";
  $("passosList").innerHTML = PASSOS.map(p=>{ const ok = p.feito(), pul = !ok && pulados.includes(p.k);
    return `<div class="passo${ok?" ok":""}${pul?" pul":""}"><span class="ck" aria-hidden="true">${pul ? "–" : "✓"}</span><span class="tx"><b>${p.t}</b><small>${pul ? "Pulado" : p.d}</small></span>
      <span class="pacoes">${pul ? `<button type="button" class="pl" data-despular="${p.k}">Desfazer</button>`
        : `<button type="button" class="pl" data-pular="${p.k}" aria-label="Pular: ${p.t}">Pular</button><button type="button" data-passo="${p.k}" aria-label="${p.t}">Fazer</button>`}</span></div>`; }).join("");
}

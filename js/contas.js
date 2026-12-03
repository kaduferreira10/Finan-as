// ===== CONTAS A PAGAR =====
let contas = [];          // {id, descricao, para, valor, vencimento, categoria, necessidade, parcela, parcelas, grupo, paga, pagaEm, lancamentoId}
let prevs = {};           // salário previsto: {"2026-12": 3000, padrao: 3000}
let contasOk = true, contasLoaded = false;
let cmes = new Date(); cmes.setDate(1);
let cOutrosAll = false;
let cFilter = "all", cEditing = null, cRep = "uma", cNeed = "muito", curView = "ini";

function normConta(r){
  return {id:r.id, descricao:r.descricao||"", para:r.para||"", valor:Number(r.valor), vencimento:r.vencimento,
    categoria:r.categoria||"Dívidas / Parcelas", necessidade:r.necessidade||"muito",
    parcela:r.parcela, parcelas:r.parcelas, grupo:r.grupo||null, paga:!!r.paga, pagaEm:r.paga_em||null, lancamentoId:r.lancamento_id||null};
}
function addMonthsISO(iso, n){
  const [y,m,d] = iso.split("-").map(Number);
  const t = new Date(y, m-1+n, 1);
  const last = new Date(t.getFullYear(), t.getMonth()+1, 0).getDate();
  return t.getFullYear()+"-"+pad(t.getMonth()+1)+"-"+pad(Math.min(d,last));
}
function daysUntil(iso){
  const [y,m,d] = iso.split("-").map(Number);
  const t = new Date(); t.setHours(0,0,0,0);
  return Math.round((new Date(y,m-1,d) - t)/86400000);
}
function newId(){
  try{ return crypto.randomUUID(); }catch(e){}
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==="x"?r:(r&3|8)).toString(16);});
}
function rendaPrev(mk){ return prevs[mk] ?? prevs.padrao ?? null; }
// dinheiro do mês = tudo o que já entrou + a parte do salário previsto que ainda não entrou
function rendaDoMes(mk, semEmprestimo){
  const prev = rendaPrev(mk), ent = items.filter(i=>i.tipo==="entrada" && (i.data||"").startsWith(mk) && !(semEmprestimo && ehEmprestimo(i)));
  const entrou = ent.reduce((s,i)=>s+i.valor,0), sal = ent.filter(i=>i.categoria==="Salário").reduce((s,i)=>s+i.valor,0);
  const aReceber = prev!=null ? Math.max(0, Math.round((prev - sal)*100)/100) : 0;
  return {renda: entrou + aReceber, entrou, prev, aReceber};
}
function parcelaTxt(c){ return c.parcelas ? `${c.parcela}/${c.parcelas}` : (c.grupo ? "Todo mês" : ""); }
function contaLancDesc(c){
  let s = c.descricao + (c.parcelas ? ` (${c.parcela}/${c.parcelas})` : "") + (c.para ? ` — ${c.para}` : "");
  return s.slice(0,120);
}
const dm = iso => iso ? iso.slice(8,10)+"/"+iso.slice(5,7) : "";
const plural = (n,a,b) => n===1 ? a : b;

// contas que entram na conta de um mês. No mês atual, as atrasadas de meses
// anteriores que ainda não foram pagas também aparecem (e contam no "falta pagar").
function contasDoMes(mk){
  const hoje = monthKey(new Date());
  return contas.filter(c=>{
    const v = c.vencimento||"";
    if(v.startsWith(mk)) return true;
    return mk===hoje && v.slice(0,7) < mk && (!c.paga || (c.pagaEm||"").startsWith(mk));
  });
}
const doMesAnterior = (c, mk) => !(c.vencimento||"").startsWith(mk);
// saídas lançadas no mês que NÃO vieram do pagamento de uma conta
// (as que vieram de conta já estão somadas em "Contas do mês" e não podem contar duas vezes)
function outrasSaidasDoMes(mk){
  const ligadas = new Set(contas.map(c=>c.lancamentoId).filter(Boolean));
  return items.filter(i=>i.tipo==="saida" && (i.data||"").startsWith(mk) && !ligadas.has(i.id))
              .reduce((s,i)=>s+i.valor,0);
}

function renderContas(){
  $("cLabel").textContent = mesAno(cmes);
  $("cSetup").style.display = contasOk ? "none" : "block";
  const mk = monthKey(cmes);
  const m = contasDoMes(mk);
  const antigas = m.filter(c=>doMesAnterior(c, mk) && !c.paga);
  const total = m.reduce((s,c)=>s+c.valor,0);
  const pago = m.filter(c=>c.paga).reduce((s,c)=>s+c.valor,0);
  const falta = total - pago;
  const pend = m.filter(c=>!c.paga).length;
  const {renda, entrou, prev:rp, aReceber} = rendaDoMes(mk);

  $("cRenda").textContent = rp!=null ? brl(rp) : (entrou ? brl(entrou) : "Definir");
  $("cRendaSub").textContent = rp!=null ? (entrou ? `Já entrou ${brl(entrou)}` : "Toque para alterar")
                                        : (entrou ? "Entradas lançadas · alterar" : "Toque para informar");
  $("cTotal").textContent = brl(total);
  $("cTotalSub").textContent = m.length ? `${m.length} ${plural(m.length,"conta","contas")} · falta ${brl(falta)}` +
    (antigas.length ? ` · ${antigas.length} ${plural(antigas.length,"atrasada","atrasadas")} de meses anteriores` : "") : "Nenhuma conta";
  const outras = outrasSaidasDoMes(mk);
  const sobra = renda - total - outras;
  $("cSobra").textContent = renda ? brl(sobra) : "—";
  $("cSobra").className = "val " + (!renda ? "" : sobra>=0 ? "pos" : "neg");
  $("cSobraSub").textContent = !renda ? "Informe o salário previsto"
    : (sobra>=0 ? `${Math.round((total+outras)/renda*100)}% do dinheiro do mês já tem destino` : "Contas e gastos passam do dinheiro do mês")
      + (aReceber>0 ? ` · conta com ${brl(aReceber)} de salário ainda a receber` : "")
      + (outras ? ` · inclui ${brl(outras)} de outras saídas` : "");

  const base = Math.max(renda, total+outras) || 1;
  const parts = [
    {k:"Já pago", v:pago, c:"var(--n3)"},
    {k:"Falta pagar", v:falta, c:"var(--out)"},
    {k:"Outras saídas lançadas", v:outras, c:"var(--n2, #b0b0b0)"},
    {k:"Livre depois das contas e gastos", v:Math.max(0,sobra), c:"var(--in)"}
  ];
  $("cBar").innerHTML = (renda||total||outras) ? parts.map(p=>`<div style="width:${p.v/base*100}%;background:${p.c}"></div>`).join("") : "";
  $("cLegend").innerHTML = parts.map(p=>`<div class="row"><span class="dot" style="background:${p.c}"></span>${p.k}
    <span class="v">${brl(p.v)}</span><span class="p">${renda?Math.round(p.v/renda*100):0}%</span></div>`).join("");

  let l = m.slice();
  if(cFilter==="pend") l = l.filter(c=>!c.paga);
  if(cFilter==="paga") l = l.filter(c=>c.paga);
  l.sort((a,b)=> (a.paga-b.paga) || a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao));
  const emptyMsg = !contasLoaded && me ? "Carregando…" :
    cFilter==="pend" && m.length ? "Tudo pago neste mês 🎉" :
    cFilter==="paga" && m.length ? "Nenhuma conta paga ainda neste mês." :
    "Nenhuma conta neste mês. Toque em “+ Conta” para adicionar o que você precisa pagar.";
  $("cList").innerHTML = l.length ? l.map(c=>{
    let st = "";
    if(c.paga) st = `<span class="tag" style="color:var(--in)">${doMesAnterior(c, mk) ? "Paga · era de " + new Date(c.vencimento+"T12:00").toLocaleDateString("pt-BR",{month:"long"}) : "Paga"}</span>`;
    else {
      const n = daysUntil(c.vencimento);
      if(n<0) st = `<span class="tag" style="color:var(--out)">${doMesAnterior(c, mk) ? "Atrasada · de " + new Date(c.vencimento+"T12:00").toLocaleDateString("pt-BR",{month:"long"}) : "Atrasada"}</span>`;
      else if(n===0) st = `<span class="tag" style="color:var(--n2)">Vence hoje</span>`;
      else if(n<=7) st = `<span class="tag" style="color:var(--n2)">Vence em ${n} ${plural(n,"dia","dias")}</span>`;
    }
    const meta = [dm(c.vencimento), c.para, parcelaTxt(c)].filter(Boolean).map(esc).join("</span><span>·</span><span>");
    return `<div class="item ${c.paga?"paid":""}" data-cid="${c.id}">
      <div class="ico day ${c.paga?"in":"out"}">${c.paga?"✓":c.vencimento.slice(8,10)}</div>
      <div class="main"><div class="d">${esc(c.descricao)}</div>
        <div class="m"><span>${meta}</span>${st}</div></div>
      <div class="amt">${brl(c.valor)}</div></div>`;
  }).join("") : `<div class="empty">${emptyMsg}</div>`;

  // resumo das contas a pagar que não estão nesta tela (para nada ficar "escondido")
  const naTela = new Set(m.map(c=>c.id));
  const outros = {};
  contas.filter(c=>!c.paga && !naTela.has(c.id)).forEach(c=>{
    const k = c.vencimento.slice(0,7);
    (outros[k] = outros[k] || {n:0, v:0, late:0});
    outros[k].n++; outros[k].v += c.valor; if(daysUntil(c.vencimento)<0) outros[k].late++;
  });
  const ksAll = Object.keys(outros).sort();
  const passados = ksAll.filter(k=>k<mk), futuros = ksAll.filter(k=>k>mk);
  const ks = cOutrosAll ? ksAll : passados.concat(futuros.slice(0,3));
  const escondidos = ksAll.length - ks.length;
  $("cOutrosBox").style.display = ksAll.length ? "" : "none";
  $("cOutros").innerHTML = ks.map(k=>{
    const [y,mo] = k.split("-").map(Number), o = outros[k];
    return `<div class="item" data-mk="${k}">
      <div class="ico day ${o.late?"out":""}">${pad(mo)}</div>
      <div class="main"><div class="d">${mesAno(new Date(y, mo-1, 1))}</div>
        <div class="m"><span>${o.n} ${plural(o.n,"conta a pagar","contas a pagar")}</span>${o.late?`<span class="tag" style="color:var(--out)">${o.late} ${plural(o.late,"atrasada","atrasadas")}</span>`:""}</div></div>
      <div class="amt">${brl(o.v)} ›</div></div>`;
  }).join("") + (escondidos ? `<button type="button" class="more" id="cOutrosMais">Ver mais ${escondidos} ${plural(escondidos,"mês","meses")}</button>`
    : (cOutrosAll && futuros.length>3 ? `<button type="button" class="more" id="cOutrosMais">Mostrar menos</button>` : ""));
}

function renderAlert(){
  const box = $("cAlert");
  const soon = contas.filter(c=>!c.paga && daysUntil(c.vencimento)<=7).sort((a,b)=>a.vencimento.localeCompare(b.vencimento));
  if(!soon.length){ box.style.display = "none"; return; }
  const late = soon.filter(c=>daysUntil(c.vencimento)<0).length;
  const sum = soon.reduce((s,c)=>s+c.valor,0);
  box.style.display = "block";
  const hojeMk = monthKey(new Date());
  box.dataset.mk = soon[0].vencimento.slice(0,7) < hojeMk ? hojeMk : soon[0].vencimento.slice(0,7);
  box.innerHTML = `⚠️ <b>${soon.length} ${plural(soon.length,"conta","contas")} para pagar</b> nos próximos 7 dias · ${brl(sum)}` +
    (late ? `<br><span class="neg">${late} ${plural(late,"está atrasada","estão atrasadas")}</span>` : "") +
    `<span class="go">Ver contas</span>`;
}

// ----- cartões de crédito -----
let cartoes = [], fatPagas = new Set(), crEditing = null, ftCard = null, ftMesMk = null;
function normCartao(r){ return {id:r.id, nome:r.nome, fechamento:+r.fechamento, vencimento:+r.vencimento, limite:r.limite!=null?Number(r.limite):null}; }
const cartaoDe = id => cartoes.find(c=>c.id===id);
// mês (AAAA-MM) do vencimento da fatura em que a compra cai
function faturaMes(cd, dataISO){
  const [y,m,d] = dataISO.split("-").map(Number);
  const F = Math.min(cd.fechamento, new Date(y, m, 0).getDate());
  let fm = d <= F ? m-1 : m;                 // mês do fechamento (0-11)
  if(cd.vencimento <= cd.fechamento) fm += 1; // vence no mês seguinte ao fechamento
  return monthKey(new Date(y, fm, 1));
}
const vencDe = (cd, mk) => `${mk}-${pad(diaNoMes(mk, cd.vencimento))}`;
function fechDe(cd, mk){ const fmk = cd.vencimento <= cd.fechamento ? addMesMk(mk, -1) : mk; return `${fmk}-${pad(diaNoMes(fmk, cd.fechamento))}`; }
const comprasFatura = (cd, mk) => items.filter(i=>i.cartaoId===cd.id && i.tipo==="saida" && faturaMes(cd, i.data)===mk);
const totalFatura = (cd, mk) => comprasFatura(cd, mk).reduce((s,i)=>s+i.valor,0);
const faturaPaga = (cd, mk) => fatPagas.has(cd.id+"|"+mk);
function statusFatura(cd, mk){
  if(faturaPaga(cd, mk)) return {k:"paga", n:"Paga"};
  const hoje = todayISO();
  if(vencDe(cd, mk) < hoje) return {k:"atrasada", n:"Atrasada"};
  if(fechDe(cd, mk) < hoje) return {k:"fechada", n:"Fechada"};
  return {k:"aberta", n:"Aberta"};
}
// faturas ainda não pagas que vencem em até 7 dias (ou já venceram), para o aviso de contas
function faturasAVencer(){
  const out = [], mkHoje = monthKey(new Date());
  cartoes.forEach(cd=>[-1,0,1].forEach(k=>{ const mk = addMesMk(mkHoje, k), t = totalFatura(cd, mk);
    if(t>0 && !faturaPaga(cd, mk) && daysUntil(vencDe(cd, mk)) <= 7) out.push({cd, mk, total:t, venc:vencDe(cd, mk)}); }));
  return out;
}
async function loadCartoes(){
  const [{data:c, error:e1}, {data:f, error:e2}] = await Promise.all([sb.from("cartoes").select("*").order("criado_em"), sb.from("faturas_pagas").select("cartao_id,mes")]);
  if(e1) return;
  cartoes = c.map(normCartao); fatPagas = new Set((f||[]).map(r=>r.cartao_id+"|"+r.mes));
  renderCartoes(); render();
}
function renderCartoes(){
  const box = $("cardList"); if(!box) return;
  if(!cartoes.length){ box.innerHTML = `<div class="empty">Nenhum cartão cadastrado. Toque em “+ Cartão” para acompanhar suas faturas e compras parceladas.</div>`; return; }
  const hoje = todayISO();
  box.innerHTML = cartoes.map(cd=>{
    const mk = faturaMes(cd, hoje), t = totalFatura(cd, mk), st = statusFatura(cd, mk);
    // limite usado = tudo o que ainda não foi pago (inclui parcelas futuras)
    const usado = items.filter(i=>i.cartaoId===cd.id && i.tipo==="saida" && !faturaPaga(cd, faturaMes(cd, i.data))).reduce((s,i)=>s+i.valor,0);
    const nomeMes = new Date(mk+"-15T12:00").toLocaleDateString("pt-BR",{month:"long"});
    return `<button type="button" class="crd" data-cartao="${cd.id}">
      <div class="top"><span class="nm">💳 ${esc(cd.nome)}</span><span class="vl">${brl(t)}</span></div>
      <div class="ln"><span>Fatura de ${nomeMes} · fecha ${dm(fechDe(cd, mk))} · vence ${dm(vencDe(cd, mk))}</span><span class="pill ${st.k}">${st.n}</span></div>
      ${cd.limite ? `<div class="mt"><i style="width:${Math.min(100, usado/cd.limite*100)}%"></i></div><div class="ln"><span>Limite usado ${brl(usado)} de ${brl(cd.limite)}</span><span>disponível ${brl(Math.max(0, cd.limite-usado))}</span></div>` : ""}
    </button>`;
  }).join("");
}
function abrirCartao(cd){
  crEditing = cd || null;
  $("crTitle").textContent = cd ? "Editar cartão" : "Novo cartão";
  $("crNome").value = cd ? cd.nome : ""; $("crFech").value = cd ? cd.fechamento : ""; $("crVenc").value = cd ? cd.vencimento : "";
  $("crLim").value = cd && cd.limite ? vBR(cd.limite) : ""; $("crErr").textContent = "";
  $("crDel").style.display = cd ? "" : "none"; $("crConfirm").classList.remove("open");
  $("ftOverlay").classList.remove("open");
  $("crOverlay").classList.add("open"); if(!cd) setTimeout(()=>focarSeLivre("crNome"),50);
}
function fecharCartao(){ $("crOverlay").classList.remove("open"); crEditing = null; }
async function salvarCartao(e){
  e.preventDefault();
  const nome = $("crNome").value.trim(), fech = parseInt($("crFech").value,10), venc = parseInt($("crVenc").value,10);
  const limTxt = $("crLim").value.trim(), lim = limTxt ? parseValor(limTxt) : null;
  if(!nome){ $("crErr").textContent = "Dê um nome ao cartão."; return; }
  if(!(fech>=1&&fech<=31) || !(venc>=1&&venc<=31)){ $("crErr").textContent = "Os dias de fechamento e vencimento precisam ser de 1 a 31."; return; }
  if(limTxt && !(lim>0)){ $("crErr").textContent = "O limite precisa ser maior que zero (ou deixe em branco)."; return; }
  const body = {nome, fechamento:fech, vencimento:venc, limite:lim};
  $("crSave").disabled = true;
  try{
    const q = crEditing ? sb.from("cartoes").update(body).eq("id", crEditing.id) : sb.from("cartoes").insert(body);
    const {data, error} = await q.select().single();
    if(error) throw error;
    const row = normCartao(data);
    cartoes = crEditing ? cartoes.map(c=>c.id===row.id?row:c) : cartoes.concat(row);
    fecharCartao(); renderCartoes(); render(); toast("Cartão salvo");
  }catch(err){ $("crErr").textContent = "Não foi possível salvar. Tente de novo."; }
  finally{ $("crSave").disabled = false; }
}
async function excluirCartao(){
  if(!crEditing) return; const id = crEditing.id;
  try{
    const {error} = await sb.from("cartoes").delete().eq("id", id);
    if(error) throw error;
    cartoes = cartoes.filter(c=>c.id!==id); items.forEach(i=>{ if(i.cartaoId===id) i.cartaoId = null; });
    fecharCartao(); renderCartoes(); render(); toast("Cartão excluído");
  }catch(err){ $("crErr").textContent = "Não foi possível excluir. Tente de novo."; }
}
function abrirFatura(cd, mk){
  ftCard = cd; ftMesMk = mk || faturaMes(cd, todayISO());
  renderFatura(); $("ftOverlay").classList.add("open");
}
function renderFatura(){
  const cd = ftCard, mk = ftMesMk; if(!cd) return;
  const compras = comprasFatura(cd, mk).sort((a,b)=>b.data.localeCompare(a.data)), t = compras.reduce((s,i)=>s+i.valor,0), st = statusFatura(cd, mk);
  $("ftTitle").textContent = "💳 " + cd.nome;
  $("ftMes").textContent = "Fatura de " + new Date(mk+"-15T12:00").toLocaleDateString("pt-BR",{month:"long", year:"numeric"});
  $("ftTotal").textContent = brl(t);
  $("ftSub").innerHTML = `Fecha ${dm(fechDe(cd, mk))} · vence ${dm(vencDe(cd, mk))} · <span class="pill ${st.k}">${st.n}</span>`;
  $("ftList").innerHTML = compras.length ? compras.map(i=>itemHTML(i, true)).join("") : `<div class="empty">Nenhuma compra nesta fatura.</div>`;
  const paga = faturaPaga(cd, mk);
  $("ftPagar").textContent = paga ? "Desmarcar pagamento" : "Marcar como paga";
  $("ftPagar").className = paga ? "btn ghost" : "btn pay";
  $("ftPagar").style.display = t>0 || paga ? "" : "none";
}
async function alternarFaturaPaga(){
  const cd = ftCard, mk = ftMesMk, key = cd.id+"|"+mk, paga = fatPagas.has(key);
  $("ftPagar").disabled = true;
  try{
    const {error} = paga ? await sb.from("faturas_pagas").delete().eq("cartao_id", cd.id).eq("mes", mk)
                         : await sb.from("faturas_pagas").insert({cartao_id:cd.id, mes:mk});
    if(error) throw error;
    if(paga) fatPagas.delete(key); else fatPagas.add(key);
    renderFatura(); renderCartoes(); render(); toast(paga ? "Pagamento desmarcado" : "Fatura marcada como paga ✓");
  }catch(err){ toast("Não foi possível salvar. Tente de novo."); }
  finally{ $("ftPagar").disabled = false; }
}
// formulário de lançamento: forma de pagamento e parcelas
function preencherPagamento(item){
  $("pgForma").innerHTML = `<option value="">À vista (dinheiro, Pix, débito)</option>` + cartoes.map(c=>`<option value="${c.id}">💳 ${esc(c.nome)}</option>`).join("");
  $("pgForma").value = item && item.cartaoId && cartaoDe(item.cartaoId) ? item.cartaoId : "";
  $("parcN").innerHTML = Array.from({length:24}, (_,k)=>`<option value="${k+1}">${k===0?"À vista no cartão (1x)":`${k+1}x`}</option>`).join("");
  $("parcN").value = "1";
  atualizarPagamento();
}
function atualizarPagamento(){
  const saida = formTipo==="saida", cd = cartaoDe($("pgForma").value);
  $("pgField").style.display = saida && cartoes.length ? "" : "none";
  $("parcField").style.display = saida && cd && !editing ? "" : "none";
  const n = +$("parcN").value || 1, v = parseValor($("valor").value), d = $("data").value;
  if(cd && d){
    const mk = faturaMes(cd, d), nome = new Date(mk+"-15T12:00").toLocaleDateString("pt-BR",{month:"long"});
    $("parcHint").textContent = (n>1 && v>0 ? `${n}x de ${brl(Math.floor(v/n*100)/100)}. ` : "") + `Primeira parcela na fatura de ${nome} (vence ${dm(vencDe(cd, mk))}).`;
  } else $("parcHint").textContent = "";
  if(!editing){ const parc = cd && n>1; $("repetir").disabled = parc; if(parc) $("repetir").checked = false; atualizarRepHint(); }
}

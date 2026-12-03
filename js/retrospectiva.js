// ----- retrospectiva do mês -----
// Na primeira vez que a pessoa abre o app num mês novo, mostra como foi o mês anterior. Também abre por Relatórios.
let rtMk = null;
function resumoMes(mk){
  const m = items.filter(i=>(i.data||"").startsWith(mk));
  const ganhos = m.filter(ehGanho), saidas = m.filter(i=>i.tipo==="saida");
  const g = ganhos.reduce((s,i)=>s+i.valor,0), s = saidas.reduce((t,i)=>t+i.valor,0);
  const porCat = {}; saidas.forEach(i=>porCat[i.categoria]=(porCat[i.categoria]||0)+i.valor);
  const nao = saidas.filter(i=>i.necessidade==="nao").reduce((t,i)=>t+i.valor,0);
  const emp = m.filter(ehEmprestimo).reduce((t,i)=>t+i.valor,0);
  return {mk, n:m.length, ganhos:g, gastos:s, saldo:g-s, porCat, nao, emp, qtdSaidas:saidas.length};
}
const nomeMesLongo = mk => new Date(mk+"-15T12:00").toLocaleDateString("pt-BR",{month:"long", year:"numeric"});
const nomeMesCurto = mk => new Date(mk+"-15T12:00").toLocaleDateString("pt-BR",{month:"long"});
function variacao(atual, antes){ return antes>0 ? Math.round((atual-antes)/antes*100) : null; }
function renderRetro(){
  const mk = rtMk, r = resumoMes(mk), ant = resumoMes(addMesMk(mk, -1));
  $("rtMes").textContent = nomeMesLongo(mk);
  $("rtNext").disabled = mk >= monthKey(new Date());
  $("rtTitulo").textContent = `Como foi ${nomeMesCurto(mk)}`;
  if(!r.n){ $("rtCorpo").innerHTML = `<div class="empty">Nenhum lançamento em ${nomeMesCurto(mk)}.</div>`; return; }
  const top = Object.entries(r.porCat).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const vG = variacao(r.gastos, ant.gastos), vN = variacao(r.nao, ant.nao);
  const est = Object.entries(orcs).filter(([c,lim])=>(r.porCat[c]||0) > lim);
  const realizados = planos.filter(p=>p.concluidoEm && String(p.concluidoEm).slice(0,7)===mk);
  const sobrou = r.saldo >= 0;
  // uma frase de destaque, do mais animador ao mais importante
  let dica;
  if(sobrou && ant.n && r.saldo > ant.saldo) dica = `🎉 Sobrou ${brl(r.saldo - Math.max(0, ant.saldo))} a mais do que em ${nomeMesCurto(ant.mk)}. Que tal levar parte disso para um plano ou para a reserva?`;
  else if(vN!==null && vN <= -10) dica = `👏 Você gastou ${Math.abs(vN)}% menos com o que não era necessário do que em ${nomeMesCurto(ant.mk)}.`;
  else if(!sobrou) dica = `⚠️ Os gastos passaram do que você ganhou${r.emp ? " (o empréstimo cobriu a diferença)" : ""}. Comece revendo ${top.length ? `<b>${esc(top[0][0])}</b>, onde mais saiu dinheiro,` : "os maiores gastos"} e o que foi marcado como não necessário.`;
  else if(r.nao > 0) dica = `💡 ${brl(r.nao)} foram para gastos não necessários. Cortar metade disso já daria ${brl(r.nao/2)} a mais por mês.`;
  else dica = `✅ Mês equilibrado: você gastou ${r.ganhos ? Math.round(r.gastos/r.ganhos*100) + "%" : "tudo"} do que ganhou.`;
  $("rtCorpo").innerHTML = `
    <div class="rthero"><div class="l">${sobrou ? "Sobrou" : "Faltou"}</div><div class="v ${sobrou ? "pos" : "neg"}">${brl(Math.abs(r.saldo))}</div>
      <div class="s">Ganhou ${brl(r.ganhos)} · gastou ${brl(r.gastos)}${r.ganhos ? ` (${Math.round(r.gastos/r.ganhos*100)}%)` : ""}</div></div>
    <div class="rtgrid">
      <div><div class="l">Gastos x ${nomeMesCurto(ant.mk)}</div><div class="v ${vG===null ? "" : vG>0 ? "neg" : "pos"}">${vG===null ? "—" : `${vG>0?"▲":"▼"} ${Math.abs(vG)}%`}</div><div class="s">${ant.n ? `antes ${brl(ant.gastos)}` : "sem dados do mês anterior"}</div></div>
      <div><div class="l">Não necessário</div><div class="v">${brl(r.nao)}</div><div class="s">${r.gastos ? Math.round(r.nao/r.gastos*100) + "% dos gastos" : ""}${vN!==null && r.nao ? ` · ${vN>0?"▲":"▼"} ${Math.abs(vN)}%` : ""}</div></div>
    </div>
    ${top.length ? `<div class="rtsec">Onde mais gastou</div><div class="rtlist">${top.map(([c,v])=>`<div class="ln"><span>${esc(c)}</span><b>${brl(v)}</b></div>`).join("")}</div>` : ""}
    ${est.length ? `<div class="rtsec">Orçamentos estourados</div><div class="rtlist">${est.map(([c,lim])=>`<div class="ln"><span>${esc(c)}</span><b class="neg">${brl(r.porCat[c])} de ${brl(lim)}</b></div>`).join("")}</div>` : ""}
    ${realizados.length ? `<div class="rtsec">Planos realizados 🎉</div><div class="rtlist">${realizados.map(p=>`<div class="ln"><span>${esc(p.titulo)}</span><b>✓</b></div>`).join("")}</div>` : ""}
    ${r.emp ? `<div class="rtlist" style="margin-top:10px;color:var(--muted)">💳 + ${brl(r.emp)} de empréstimo recebido (fora dos ganhos).</div>` : ""}
    <div class="rtdica">${dica}</div>`;
}
function abrirRetro(mk){
  rtMk = mk || addMesMk(monthKey(new Date()), -1);
  renderRetro(); $("rtOverlay").classList.add("open");
}
function fecharRetro(){
  $("rtOverlay").classList.remove("open");
  try{ if(me) localStorage.setItem(`retro-${me.id}-${addMesMk(monthKey(new Date()), -1)}`, "1"); }catch(e){}
}
// abre sozinha uma vez por mês, se o mês anterior teve lançamentos e nada mais estiver aberto
function retroAutomatica(){
  if(!me) return;
  const mk = addMesMk(monthKey(new Date()), -1), chave = `retro-${me.id}-${mk}`;
  try{ if(localStorage.getItem(chave)) return; }catch(e){ return; }
  if(!items.some(i=>(i.data||"").startsWith(mk))) return;
  if(document.querySelector(".overlay.open, .screen.open")) return;
  abrirRetro(mk);
}
$("retroBtn").onclick = ()=>abrirRetro(addMesMk(monthKey(new Date()), -1));
$("rtPrev").onclick = ()=>{ rtMk = addMesMk(rtMk, -1); renderRetro(); };
$("rtNext").onclick = ()=>{ rtMk = addMesMk(rtMk, 1); renderRetro(); };
$("rtOk").onclick = fecharRetro;
$("rtOverlay").addEventListener("click", e=>{ if(e.target.id==="rtOverlay") fecharRetro(); });
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && $("rtOverlay").classList.contains("open")) fecharRetro(); });

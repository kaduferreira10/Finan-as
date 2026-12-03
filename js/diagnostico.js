// ===== DIAGNÓSTICO FINANCEIRO =====
// Tudo é calculado com os dados que já existem (lançamentos, contas e planos). Não usa tabela nova.
const NIVEL = {otimo:{n:"Ótimo",c:"var(--in)",s:100}, bom:{n:"Bom",c:"var(--in)",s:75}, aten:{n:"Atenção",c:"var(--n2)",s:45}, crit:{n:"Cuidado",c:"var(--out)",s:10}};
const pc = x => Math.round(x).toLocaleString("pt-BR") + "%";
function mkOff(n){ const d = new Date(); return monthKey(new Date(d.getFullYear(), d.getMonth()+n, 1)); }
function somaMes(mk, tipo, ateDia, filtro){
  return items.filter(i=>i.tipo===tipo && !ehEmprestimo(i) && (i.data||"").startsWith(mk) && (!ateDia || +i.data.slice(8,10)<=ateDia) && (!filtro || filtro(i)))
    .reduce((s,i)=>s+i.valor,0);
}
function porCategoria(lista){ const o = {}; lista.forEach(i=>o[i.categoria]=(o[i.categoria]||0)+i.valor); return o; }
const mesCurtoD = mk => { const [y,m] = mk.split("-").map(Number); return new Date(y,m-1,1).toLocaleDateString("pt-BR",{month:"short",year:"numeric"}).replace(". de "," ").replace(" de "," "); };

function diagnostico(){
  if(!items.length) return null;
  const hoje = new Date(), mk = monthKey(hoje), dia = hoje.getDate();
  const ant = [mkOff(-1),mkOff(-2),mkOff(-3)].filter(k=>items.some(i=>(i.data||"").startsWith(k)));
  const per = ant.length ? ant : [mk];
  const perTxt = ant.length ? (ant.length===1 ? "no mês passado" : `na média dos últimos ${ant.length} meses`) : "neste mês, até agora";
  const E = per.reduce((s,k)=>s+somaMes(k,"entrada"),0);
  const S = per.reduce((s,k)=>s+somaMes(k,"saida"),0);
  const mediaS = S/per.length;
  const rp = rendaPrev(mk);
  const renda = rp ?? (somaMes(mk,"entrada") || E/per.length);
  const ind = [];

  // 1. Quanto sobra do que entra
  if(E>0){
    const t = (E-S)/E;
    const nv = t>=.2?"otimo": t>=.1?"bom": t>=0?"aten":"crit";
    ind.push({peso:25, nv, t:"Quanto do que entra fica com você", v: t>=0 ? pc(t*100) : "−"+brl(S-E),
      msg: t>=0 ? `Sobraram ${pc(t*100)} do que você ganhou ${perTxt}.` : `Você gastou ${brl(S-E)} a mais do que ganhou ${perTxt}.`,
      dica: {otimo:"Ótimo ritmo. Leve essa sobra para a reserva ou para um plano.", bom:"Bom. Para chegar a 20%, corte um pouco do que é não necessário.",
             aten:"Está sobrando pouco. Comece cortando os gastos marcados como não necessários.", crit:"Os gastos passaram do que entra. Corte primeiro o não necessário e evite novas parcelas."}[nv]});
  }

  // 2. Gasto não necessário
  const perB = ant.concat([mk]);
  const sB = items.filter(i=>i.tipo==="saida" && perB.some(k=>(i.data||"").startsWith(k)));
  const totB = sB.reduce((s,i)=>s+i.valor,0);
  if(totB>0){
    const nao = sB.filter(i=>i.necessidade==="nao");
    const naoT = nao.reduce((s,i)=>s+i.valor,0), t = naoT/totB;
    const nv = t<=.1?"otimo": t<=.15?"bom": t<=.25?"aten":"crit";
    const cats = Object.entries(porCategoria(nao)).sort((a,b)=>b[1]-a[1]);
    const porMes = naoT/perB.length;
    ind.push({peso:20, nv, t:"Gasto não necessário", v:pc(t*100),
      msg: naoT ? `${pc(t*100)} de tudo o que você gastou foi com coisas não necessárias. No ritmo atual, isso dá ${brl(porMes*12)} por ano.` : "Nenhum gasto marcado como não necessário. 👏",
      dica: cats.length ? `Onde mais vai: ${esc(cats[0][0])} (${brl(cats[0][1])}).` + (nv==="aten"||nv==="crit" ? " Reduzir pela metade já faz diferença." : "") : ""});
  }

  // 3. Quanto as contas do mês levam do salário
  const cm = contasDoMes(mk), totC = cm.reduce((s,c)=>s+c.valor,0);
  if(renda>0 && cm.length){
    const t = totC/renda;
    const nv = t<=.3?"otimo": t<=.5?"bom": t<=.7?"aten":"crit";
    ind.push({peso:15, nv, t:"Contas do mês x salário", v:pc(t*100),
      msg:`As contas deste mês levam ${brl(totC)} dos ${brl(renda)} que você recebe.`,
      dica: {otimo:"Sobra espaço para o dia a dia e para guardar.", bom:"Está ok, mas não vale assumir contas novas agora.",
             aten:"Sobra pouco para o resto do mês. Veja se dá para renegociar ou cortar alguma conta.", crit:"As contas consomem quase todo o salário. Priorize as essenciais e renegocie o resto."}[nv]});
  }

  // 4. Contas atrasadas
  if(contas.length){
    const atr = contas.filter(c=>!c.paga && daysUntil(c.vencimento)<0), v = atr.reduce((s,c)=>s+c.valor,0);
    ind.push({peso:15, nv: atr.length?"crit":"otimo", t:"Contas atrasadas", v: atr.length ? `${atr.length}` : "Nenhuma",
      msg: atr.length ? `${atr.length} ${plural(atr.length,"conta atrasada","contas atrasadas")}, somando ${brl(v)}.` : "Tudo em dia. 👏",
      dica: atr.length ? "Atraso costuma gerar juros e multa. Pague essas primeiro, começando pelas de juros mais altos, como cartão e cheque especial." : ""});
  }

  // 5. Parcelas que ainda faltam
  if(contas.length){
    const parc = contas.filter(c=>c.parcelas && !c.paga && c.vencimento.slice(0,7)>=mk);
    const resto = parc.reduce((s,c)=>s+c.valor,0);
    const noMes = parc.filter(c=>c.vencimento.startsWith(mk)).reduce((s,c)=>s+c.valor,0);
    const fim = parc.reduce((m,c)=>c.vencimento>m?c.vencimento:m,"");
    const t = renda>0 ? noMes/renda : 0;
    const nv = !parc.length?"otimo": t<=.15?"bom": t<=.3?"aten":"crit";
    ind.push({peso:10, nv, t:"Compras parceladas", v: parc.length ? brl(resto) : "Nenhuma",
      msg: parc.length ? `Ainda faltam ${brl(resto)} em parcelas, até ${mesCurtoD(fim.slice(0,7))}.` + (renda>0 ? ` Neste mês elas levam ${pc(t*100)} do salário.` : "") : "Nenhuma parcela pendente.",
      dica: parc.length && nv!=="bom" ? "Evite parcelar coisas novas até essas terminarem." : ""});
  }

  // 6. Reserva de emergência
  if(mediaS>0){
    const res = planos.filter(p=>p.tipo==="reserva").reduce((s,p)=>s+p.guardado,0);
    const m = res/mediaS;
    const nv = m>=6?"otimo": m>=3?"bom": m>=1?"aten":"crit";
    ind.push({peso:10, nv, t:"Reserva de emergência", v: res ? `${m.toLocaleString("pt-BR",{maximumFractionDigits:1})} ${m>=0.95&&m<1.05?"mês":"meses"}` : "Sem reserva",
      msg: res ? `Sua reserva de ${brl(res)} cobre ${m.toLocaleString("pt-BR",{maximumFractionDigits:1})} ${plural(Math.round(m),"mês","meses")} dos seus gastos.` : "Você ainda não tem uma reserva registrada.",
      dica: nv==="otimo" ? "Reserva completa. Agora a sobra pode ir para outros planos." : `O ideal é ter de 3 a 6 meses de gastos guardados (${brl(mediaS*3)} a ${brl(mediaS*6)}).` + (res ? " Continue guardando até chegar lá." : " Crie um plano do tipo Reserva na aba Planos.")});
  }

  // 7. Ritmo de gastos deste mês
  if(ant.length && dia>=3){
    const ate = somaMes(mk,"saida",dia);
    const media = ant.reduce((s,k)=>s+somaMes(k,"saida",dia),0)/ant.length;
    if(media>0){
      const t = ate/media - 1;
      const nv = t<=.1?"otimo": t<=.2?"bom": t<=.4?"aten":"crit";
      const agora = porCategoria(items.filter(i=>i.tipo==="saida" && (i.data||"").startsWith(mk) && +i.data.slice(8,10)<=dia));
      const antes = {}; ant.forEach(k=>Object.entries(porCategoria(items.filter(i=>i.tipo==="saida" && (i.data||"").startsWith(k) && +i.data.slice(8,10)<=dia))).forEach(([c,v])=>antes[c]=(antes[c]||0)+v/ant.length));
      const sub = Object.keys(agora).map(c=>[c, agora[c]-(antes[c]||0)]).sort((a,b)=>b[1]-a[1])[0];
      ind.push({peso:5, nv, t:"Gastos deste mês x o normal", v: (t>=0?"+":"−")+pc(Math.abs(t*100)),
        msg: t>=0 ? `Até o dia ${dia}, você gastou ${brl(ate)}, ${pc(t*100)} a mais do que costuma gastar até essa data.` : `Até o dia ${dia}, você gastou ${brl(ate)}, ${pc(-t*100)} a menos do que costuma. 👏`,
        dica: t>.1 && sub && sub[1]>0 ? `O que mais subiu: ${esc(sub[0])} (+${brl(sub[1])}).` : ""});
    }
  }

  if(!ind.length) return null;
  const pesoT = ind.reduce((s,i)=>s+i.peso,0);
  const score = Math.round(ind.reduce((s,i)=>s+NIVEL[i.nv].s*i.peso,0)/pesoT);
  const st = score>=75 ? {n:"Saudável", c:"var(--in)"} : score>=50 ? {n:"Merece atenção", c:"var(--n2)"} : {n:"Precisa de cuidado", c:"var(--out)"};
  const alertas = ind.filter(i=>i.nv==="aten"||i.nv==="crit").sort((a,b)=>(NIVEL[a.nv].s-NIVEL[b.nv].s)||(b.peso-a.peso));
  const bons = ind.filter(i=>i.nv==="otimo"||i.nv==="bom").sort((a,b)=>b.peso-a.peso);
  return {score, st, ind, alertas, bons};
}

function ringSVG(score, cor){
  const r = 42, c = 2*Math.PI*r, f = Math.max(0,Math.min(100,score))/100*c;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--line)" stroke-width="10"/>
    <circle cx="50" cy="50" r="${r}" fill="none" stroke="${cor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${f} ${c}"/></svg><b>${score}</b>`;
}
function renderDiag(){
  const d = diagnostico(), card = $("dCard");
  if(!d){ card.style.display = "none"; return; }
  card.style.display = "block";
  $("dRing").innerHTML = ringSVG(d.score, d.st.c);
  $("dStatus").textContent = d.st.n; $("dStatus").style.color = d.st.c;
  $("dSub").textContent = d.alertas.length ? `${d.alertas.length} ${plural(d.alertas.length,"ponto merece","pontos merecem")} atenção` : "Nenhum alerta no momento";
  $("dTop").innerHTML = d.alertas.slice(0,2).map(a=>`<div class="dline"><i style="background:${NIVEL[a.nv].c}"></i><span>${a.msg}</span></div>`).join("");
  if($("dOverlay").classList.contains("open")) renderDiagFull(d);
}
function renderDiagFull(d){
  d = d || diagnostico(); if(!d) return;
  $("dRingBig").innerHTML = ringSVG(d.score, d.st.c);
  $("dStatusBig").textContent = d.st.n; $("dStatusBig").style.color = d.st.c;
  $("dSubBig").textContent = `Nota de 0 a 100, a partir de ${d.ind.length} pontos da sua vida financeira`;
  const it = i => `<div class="ditem"><div class="h"><i style="background:${NIVEL[i.nv].c}"></i><span>${i.t}</span><span class="v" style="color:${NIVEL[i.nv].c}">${i.v}</span></div>
    <p>${i.msg}</p>${i.dica?`<p class="dica">${i.dica}</p>`:""}</div>`;
  $("dList").innerHTML =
    (d.alertas.length ? `<div class="dsec">Merece atenção</div>` + d.alertas.map(it).join("") : `<div class="dsec">Nenhum alerta 🎉</div>`) +
    (d.bons.length ? `<div class="dsec">Indo bem</div>` + d.bons.map(it).join("") : "");
}
$("dCard").onclick = ()=>{ renderDiagFull(); $("dOverlay").classList.add("open"); };
$("dClose").onclick = ()=>$("dOverlay").classList.remove("open");
$("dOverlay").addEventListener("click", e=>{ if(e.target.id==="dOverlay") $("dOverlay").classList.remove("open"); });
document.addEventListener("keydown", e=>{ if(e.key==="Escape") $("dOverlay").classList.remove("open"); });

function showNotice(msg){ const n=$("notice"); n.textContent=msg; n.style.display = msg?"block":"none"; }

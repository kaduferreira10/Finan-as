// ----- gráficos da aba Início -----
const SVGNS = "http://www.w3.org/2000/svg";
const brlCurto = v => { const a = Math.abs(v), s = v<0 ? "−" : "";
  return a>=1e6 ? `${s}${(a/1e6).toLocaleString("pt-BR",{maximumFractionDigits:1})} mi` : a>=1000 ? `${s}${(a/1000).toLocaleString("pt-BR",{maximumFractionDigits:1})} mil` : `${s}${Math.round(a)}`; };
function niceMax(v){ if(v<=0) return 100; const e = Math.pow(10, Math.floor(Math.log10(v))), f = v/e; return ([1,1.5,2,2.5,3,4,5,6,8,10].find(n=>f<=n)||10)*e; }
function miniRing(score, cor){
  const r = 40, c = 2*Math.PI*r, f = Math.max(0,Math.min(100,score))/100*c;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" fill="none" stroke="var(--line)" stroke-width="14"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="${cor}" stroke-width="14" stroke-linecap="round" stroke-dasharray="${f} ${c}"/></svg>`;
}
// tooltip único: o valor em destaque, o nome em segundo plano (texto inserido com textContent)
function mostrarTip(x, y, titulo, linhas){
  const t = $("chTip"); t.replaceChildren();
  const h = document.createElement("div"); h.className = "tt"; h.textContent = titulo; t.appendChild(h);
  linhas.forEach(([cor, nome, valor])=>{
    const r = document.createElement("div"); r.className = "tr";
    const i = document.createElement("i"); i.style.background = cor; if(!cor) i.style.visibility = "hidden";
    const n = document.createElement("span"); n.textContent = nome;
    const b = document.createElement("b"); b.textContent = valor;
    r.append(i, n, b); t.appendChild(r);
  });
  t.classList.add("on");
  const w = t.offsetWidth, hgt = t.offsetHeight, vw = document.documentElement.clientWidth;
  t.style.left = Math.max(8, Math.min(vw - w - 8, x - w/2)) + "px";
  t.style.top = Math.max(8, y - hgt - 14) + "px";
}
function esconderTip(){ $("chTip").classList.remove("on"); }
window.addEventListener("scroll", esconderTip, {passive:true});

// saldo acumulado dia a dia no mês (uma série, sem legenda: o título do cartão já diz o que é)
function desenharSpark(hoje){
  const box = $("iniSpark"), W = box.clientWidth || 320, H = 84, padT = 8, padB = 18;
  const y0 = hoje.getFullYear(), m0 = hoje.getMonth(), dias = new Date(y0, m0+1, 0).getDate(), ate = hoje.getDate();
  const mk = monthKey(hoje), delta = new Array(dias+1).fill(0);
  items.forEach(i=>{ if((i.data||"").startsWith(mk)){ const d = +i.data.slice(8,10); if(d>=1 && d<=dias) if(!ehEmprestimo(i)) delta[d] += i.tipo==="entrada" ? i.valor : -i.valor; } });
  const pts = []; let acc = 0; for(let d=1; d<=ate; d++){ acc += delta[d]; pts.push([d, acc]); }
  const vals = pts.map(p=>p[1]), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), span = (hi-lo) || 1;
  const X = d => 4 + (d-1)/(Math.max(1,dias-1))*(W-8), Y = v => padT + (hi - v)/span*(H-padT-padB);
  const cor = acc>=0 ? "var(--in)" : "var(--out)";
  const linha = pts.map((p,k)=>`${k?"L":"M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
  const area = pts.length ? `${linha}L${X(pts[pts.length-1][0]).toFixed(1)},${Y(0).toFixed(1)}L${X(1).toFixed(1)},${Y(0).toFixed(1)}Z` : "";
  const ult = pts[pts.length-1];
  box.setAttribute("aria-label", `Saldo acumulado em ${mesAno(hoje)}: ${brl(acc)} até o dia ${ate}.`);
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" aria-hidden="true">
    <line class="grid" x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}"/>
    <path d="${area}" fill="${cor}" opacity=".1"/>
    <path d="${linha}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <line class="xhair" id="spX" y1="${padT}" y2="${H-padB}"/>
    ${ult ? `<circle cx="${X(ult[0]).toFixed(1)}" cy="${Y(ult[1]).toFixed(1)}" r="4.5" fill="${cor}" stroke="var(--card)" stroke-width="2"/>` : ""}
    <circle id="spD" r="4.5" fill="${cor}" stroke="var(--card)" stroke-width="2" style="display:none"/>
    <text class="ax" x="4" y="${H-3}">1</text>
    ${ate>3 && ate<dias-3 ? `<text class="ax" x="${X(ate).toFixed(1)}" y="${H-3}" text-anchor="middle">hoje</text>` : ""}
    <text class="ax" x="${W-4}" y="${H-3}" text-anchor="end">${dias}</text></svg>`;
  const svg = box.firstChild, xh = svg.querySelector("#spX"), dot = svg.querySelector("#spD");
  const mover = e=>{
    if(!pts.length) return;
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left)/r.width*W;
    const d = Math.max(1, Math.min(ate, Math.round((px-4)/(W-8)*(dias-1)+1))), v = pts[d-1][1];
    xh.setAttribute("x1", X(d)); xh.setAttribute("x2", X(d)); xh.style.opacity = 1;
    dot.setAttribute("cx", X(d)); dot.setAttribute("cy", Y(v)); dot.style.display = "";
    mostrarTip(r.left + X(d)/W*r.width, r.top + Y(v)/H*r.height, `${d} de ${hoje.toLocaleDateString("pt-BR",{month:"long"})}`, [[cor, "Saldo acumulado", brl(v)]]);
  };
  svg.addEventListener("pointermove", mover);
  svg.addEventListener("pointerleave", ()=>{ xh.style.opacity = 0; dot.style.display = "none"; esconderTip(); });
}

// entradas x saídas dos últimos 6 meses (2 séries: legenda acima, posição fixa, tooltip por mês)
function desenharHist(hoje){
  const meses = []; for(let k=5; k>=0; k--){ const d = new Date(hoje.getFullYear(), hoje.getMonth()-k, 1); meses.push({d, mk:monthKey(d), e:0, s:0}); }
  const idx = Object.fromEntries(meses.map((m,k)=>[m.mk,k]));
  items.forEach(i=>{ const k = idx[(i.data||"").slice(0,7)]; if(k!=null){ if(ehGanho(i)) meses[k].e += i.valor; else if(i.tipo==="saida") meses[k].s += i.valor; } });
  desenharColunas($("iniHistChart"), meses, {destaque:5});
  // resumo mês a mês (mais recente primeiro)
  $("iniMeses").innerHTML = meses.slice().reverse().map((m,k)=>{
    const sob = m.e - m.s, nome = MESES_LONG[m.d.getMonth()], atual = k===0;
    if(!m.e && !m.s) return `<button type="button" class="im vazio" data-mk="${m.mk}"><span class="n">${nome}</span><span class="b"><span>sem lançamentos</span></span><span class="v">—</span></button>`;
    const g = m.e>0 ? Math.min(100, m.s/m.e*100) : 100;
    return `<button type="button" class="im" data-mk="${m.mk}" aria-label="Abrir ${nome}: entrou ${brl(m.e)}, saiu ${brl(m.s)}">
      <span class="n">${nome}${atual?"<small>até hoje</small>":""}</span>
      <span class="b"><span class="mt"><i style="width:${g}%"></i></span><span>${m.e>0 ? `gastou ${Math.round(m.s/m.e*100)}% da renda` : "sem entradas"}</span></span>
      <span class="v ${sob>=0?"pos":"neg"}">${sob>=0?"+":"−"} ${brl(Math.abs(sob))}<small>${sob>=0?"sobrou":"faltou"}</small></span></button>`;
  }).join("");
}
// colunas de entradas x saídas por mês (2 séries: legenda fora, posição fixa, tooltip por mês, toque abre o mês)
function desenharColunas(box, meses, op){
  op = op || {};
  const W = box.clientWidth || 320, H = op.H || 150, padL = 40, padB = 20, padT = 6, n = meses.length;
  const top = niceMax(Math.max(...meses.map(m=>Math.max(m.e,m.s)))), plotH = H - padT - padB;
  const Y = v => padT + (1 - v/top)*plotH, gw = (W - padL)/n, bw = Math.min(16, Math.max(4, (gw*0.66 - 2)/2));
  const col = (x, v, cor) => { if(v<=0) return ""; const y = Y(v), h = H - padB - y, r = Math.min(4, h, bw/2);
    return `<path d="M${x},${H-padB}V${y+r}Q${x},${y} ${x+r},${y}H${x+bw-r}Q${x+bw},${y} ${x+bw},${y+r}V${H-padB}Z" fill="${cor}"/>`; };
  const ticks = [0, top/2, top];
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" aria-hidden="true">
    ${ticks.map(t=>`<line class="grid" x1="${padL}" x2="${W}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/><text class="ax" x="${padL-8}" y="${(Y(t)+3).toFixed(1)}" text-anchor="end">${t ? brlCurto(t) : "0"}</text>`).join("")}
    ${meses.map((m,k)=>{ const cx = padL + gw*k + gw/2, x1 = cx - bw - 1, x2 = cx + 1;
      return `<g class="g" data-k="${k}" tabindex="0" role="button" aria-label="${MESES_LONG[m.d.getMonth()]}: entradas ${brl(m.e)}, saídas ${brl(m.s)}">
        <rect class="hit" x="${(padL+gw*k).toFixed(1)}" y="${padT}" width="${gw.toFixed(1)}" height="${H-padT}" rx="6"/>
        <g class="bars">${col(x1, m.e, "var(--in)")}${col(x2, m.s, "var(--out)")}</g>
        <text class="ax" x="${cx.toFixed(1)}" y="${H-5}" text-anchor="middle" ${k===op.destaque?'style="fill:var(--ink);font-weight:600"':""}>${MESES[m.d.getMonth()]}</text></g>`; }).join("")}
  </svg>`;
  const svg = box.firstChild;
  const ativar = g=>{
    const m = meses[+g.dataset.k], r = g.querySelector(".hit").getBoundingClientRect(), sob = m.e - m.s;
    svg.querySelectorAll(".g").forEach(x=>x.classList.toggle("on", x===g)); box.classList.add("hov");
    mostrarTip(r.left + r.width/2, r.top + Math.min(Y(Math.max(m.e,m.s))/H*r.height, r.height*.6), mesAno(m.d),
      [["var(--in)","Entradas",brl(m.e)],["var(--out)","Saídas",brl(m.s)],["", sob>=0 ? "Sobrou" : "Faltou", brl(Math.abs(sob))]]);
  };
  const limpar = ()=>{ box.classList.remove("hov"); svg.querySelectorAll(".g").forEach(x=>x.classList.remove("on")); esconderTip(); };
  svg.querySelectorAll(".g").forEach(g=>{
    g.addEventListener("pointerenter", ()=>ativar(g));
    g.addEventListener("focus", ()=>ativar(g));
    g.addEventListener("blur", limpar);
    const abrir = ()=>{ const m = meses[+g.dataset.k]; limpar(); cur = new Date(m.d); showAll = false; render(); showView("mes"); };
    g.addEventListener("click", abrir);
    g.addEventListener("keydown", e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); abrir(); } });
  });
  svg.addEventListener("pointerleave", limpar);
}
let iniResize = null;
window.addEventListener("resize", ()=>{ clearTimeout(iniResize); iniResize = setTimeout(()=>{ if(curView==="ini" && items.length) renderInicio(); if(curView==="rel") renderReport(); }, 150); });

// ----- aba Início (visão rápida) -----
function renderInicio(){
  const hoje = new Date(), mk = monthKey(hoje);
  const nomeMes = hoje.toLocaleDateString("pt-BR",{month:"long"});
  $("iniMes").textContent = mesAno(hoje);
  const tem = items.length > 0;
  $("iniSaldo").style.display = tem ? "" : "none";
  document.querySelector("#v-ini .tiles").style.display = tem ? "" : "none";
  $("iniHist").style.display = tem ? "" : "none";
  if(!tem) return;
  const set = (id, v, sub, cor)=>{ $(id+"V").textContent = v; $(id+"V").style.color = cor || ""; $(id+"S").innerHTML = sub; };
  // saldo
  const m = items.filter(i=>(i.data||"").startsWith(mk));
  const tIn = m.filter(ehGanho).reduce((s,i)=>s+i.valor,0);
  const empMes = m.filter(ehEmprestimo).reduce((s,i)=>s+i.valor,0);
  const outs = m.filter(i=>i.tipo==="saida");
  const tOut = outs.reduce((s,i)=>s+i.valor,0);
  const saldo = tIn - tOut;
  $("iniEmp").style.display = empMes ? "" : "none";
  if(empMes) $("iniEmp").innerHTML = `💳 + ${brl(empMes)} de empréstimo recebido, que não conta como ganho.${saldo<0 ? " Ele está cobrindo a diferença." : ""} Em conta: <b>${brl(saldo+empMes)}</b>`;
  $("iniSaldoLbl").textContent = saldo>=0 ? `Sobrou em ${nomeMes}` : `Faltou em ${nomeMes}`;
  $("iniSaldoVal").textContent = brl(Math.abs(saldo));
  $("iniSaldoVal").className = "big " + (saldo>=0 ? "pos" : "neg");
  $("iniIn").textContent = brl(tIn); $("iniOut").textContent = brl(tOut);
  desenharSpark(hoje);
  desenharHist(hoje);
  // orçamento estourado ou perto
  const porCatMes = {}; outs.forEach(i=>porCatMes[i.categoria]=(porCatMes[i.categoria]||0)+i.valor);
  const eo = situacaoOrc(porCatMes), io = $("iniOrc");
  if(eo.passou.length){ io.style.display = ""; io.innerHTML = `⚠️ <b>${eo.passou.map(x=>esc(x.c)).join(", ")}</b> ${eo.passou.length>1?"passaram":"passou"} do orçamento do mês` + (eo.passou.length===1 ? ` (${brl(eo.passou[0].v)} de ${brl(eo.passou[0].lim)})` : "") + `.`; }
  else if(eo.perto.length){ io.style.display = ""; io.innerHTML = `🟡 <b>${eo.perto.map(x=>esc(x.c)).join(", ")}</b> ${eo.perto.length>1?"estão":"está"} perto do limite do orçamento.`; }
  else if(Object.keys(orcs).length){
    const lim = Object.values(orcs).reduce((t,v)=>t+v,0), usado = Object.keys(orcs).reduce((t,c)=>t+(porCatMes[c]||0),0);
    io.style.display = ""; io.innerHTML = `🎯 <b>Orçamento do mês:</b> ${brl(usado)} de ${brl(lim)} · tudo dentro do limite ✓`;
  }
  else if(!dicaOrcFechada()){ io.style.display = ""; io.innerHTML = `<button type="button" class="orcx" id="orcX" aria-label="Não mostrar esta dica">×</button>🎯 <b>Defina quanto quer gastar por categoria.</b> Ex.: Mercado até R$ 800 por mês. O Salduu+ avisa quando chegar perto. <span class="orcir">Criar orçamento →</span>`; }
  else io.style.display = "none";
  // contas
  if(!contasLoaded) set("tCon", "…", "");
  else if((!contasOk || !contas.length) && !faturasAVencer().length) set("tCon", "Nenhuma", "Toque para cadastrar");
  else {
    const soon = contas.filter(c=>!c.paga && daysUntil(c.vencimento)<=7).concat(faturasAVencer().map(f=>({valor:f.total, vencimento:f.venc})));
    const late = soon.filter(c=>daysUntil(c.vencimento)<0).length;
    if(!soon.length) set("tCon", "Em dia ✓", "Nada vence em 7 dias", "var(--in)");
    else set("tCon", brl(soon.reduce((s,c)=>s+c.valor,0)),
      `${soon.length} ${plural(soon.length,"conta","contas")} em 7 dias` + (late ? ` · <span class="neg">${late} ${plural(late,"atrasada","atrasadas")}</span>` : ""), "var(--out)");
  }
  // saúde
  const d = diagnostico();
  if(d){ set("tSau", String(d.score), esc(d.st.n), d.st.c); $("tSauR").innerHTML = miniRing(d.score, d.st.c); }
  else { set("tSau", "—", "Lance seus gastos"); $("tSauR").innerHTML = ""; }
  // planos
  const ativos = (planosLoaded && planosOk ? planos : []).filter(p=>!feito(p));
  if(!planosLoaded) set("tPla", "…", "");
  else if(!ativos.length){ set("tPla", "Nenhum", "Toque para criar"); }
  else {
    const pl = ativos.slice().sort((a,b)=>calcPlano(b).pct-calcPlano(a).pct)[0];
    $("tPlaM").firstChild.style.width = Math.min(100, calcPlano(pl).pct) + "%";
    set("tPla", Math.floor(calcPlano(pl).pct) + "%", esc(pl.titulo) + (ativos.length>1 ? ` · +${ativos.length-1} ${plural(ativos.length-1,"plano","planos")}` : ""), "var(--in)");
  }
  // maior gasto
  const porCat = {}; outs.forEach(i=>porCat[i.categoria]=(porCat[i.categoria]||0)+i.valor);
  const top = Object.entries(porCat).sort((a,b)=>b[1]-a[1])[0];
  $("tPlaM").style.display = (planosLoaded && ativos.length) ? "" : "none";
  $("tGasM").style.display = top ? "" : "none";
  if(top) $("tGasM").firstChild.style.width = (top[1]/tOut*100) + "%";
  if(top) set("tGas", top[0], `${brl(top[1])} · ${Math.round(top[1]/tOut*100)}% das saídas`); else set("tGas", "—", "Nenhum gasto ainda");
}

function contaCats(selected){
  const list = catsFor("saida").slice();
  if(selected && !list.includes(selected)) list.push(selected);
  $("cCat").innerHTML = list.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("");
  $("cCat").value = selected && list.includes(selected) ? selected : (list.includes("Dívidas / Parcelas") ? "Dívidas / Parcelas" : list[0]);
}
function setRep(r){
  cRep = r;
  document.querySelectorAll("#cRep button").forEach(b=>b.classList.toggle("on", b.dataset.r===r));
  $("cParcField").style.display = r==="parc" ? "" : "none";
  $("cValorLbl").textContent = r==="parc" ? "Valor da parcela (R$)" : "Valor (R$)";
  $("cVencLbl").textContent = r==="uma" ? "Vencimento" : r==="parc" ? "Vence (parcela atual)" : "Primeiro vencimento";
  $("cRepHint").textContent = r==="parc" ? "Cria a parcela atual e as que faltam, uma por mês. Ex.: parcela 3 de 10 cria da 3ª até a 10ª."
    : r==="fixa" ? "Para contas que se repetem (aluguel, internet, assinatura). Cria os próximos 12 meses." : "";
}
function setCNeed(n){
  cNeed = n;
  document.querySelectorAll("#cNeedBtns button").forEach(b=>{
    const on = b.dataset.n===n; b.classList.toggle("on",on);
    b.style.borderColor = on?NEED[b.dataset.n].color:""; b.style.color = on?NEED[b.dataset.n].color:"";
  });
}
function openConta(c){
  if(!contasOk){ toast("Ative as contas no Supabase primeiro"); return; }
  cEditing = c || null;
  $("cTitle").textContent = c ? "Conta" + (parcelaTxt(c) ? " · " + parcelaTxt(c) : "") : "Nova conta a pagar";
  $("cErr").textContent = ""; $("cConfirm").classList.remove("open");
  $("cDesc").value = c ? c.descricao : "";
  $("cPara").value = c ? c.para : "";
  $("cValor").value = c ? c.valor.toFixed(2).replace(".",",") : "";
  const mk = monthKey(cmes), t = todayISO();
  $("cVenc").value = c ? c.vencimento : (t.startsWith(mk) ? t : mk+"-10");
  contaCats(c ? c.categoria : null);
  setCNeed(c ? c.necessidade : "muito");
  $("cRepField").style.display = c ? "none" : "";
  setRep("uma"); $("cAtual").value = "1"; $("cTotalP").value = "";
  if(c) $("cParcField").style.display = "none";
  $("cAllBox").style.display = c && c.grupo && !c.paga ? "" : "none"; $("cAll").checked = false;
  $("cPayBox").style.display = c ? "" : "none";
  if(c){
    $("cPayOpen").style.display = c.paga ? "none" : "";
    $("cPayDone").style.display = c.paga ? "" : "none";
    $("cPagoEm").value = t;
    $("cPaidTxt").textContent = !c.paga ? "" : c.lancamentoId ? `Paga em ${dm(c.pagaEm)} e lançada nas saídas.` : `Paga em ${dm(c.pagaEm)} (o gasto já estava lançado).`;
  }
  $("cDelBtn").style.display = c ? "" : "none";
  $("cOverlay").classList.add("open");
  if(!c) setTimeout(()=>focarSeLivre("cDesc"),50);
}
function closeConta(){ $("cOverlay").classList.remove("open"); cEditing = null; }

function readConta(){
  const valor = parseValor($("cValor").value);
  const descricao = $("cDesc").value.trim().replace(/\s+/g," ");
  if(!descricao){ $("cErr").textContent = "Diga o que é essa conta."; return null; }
  if(!(valor>0)){ $("cErr").textContent = "Informe um valor maior que zero."; return null; }
  if(!$("cVenc").value){ $("cErr").textContent = "Informe o vencimento."; return null; }
  return {descricao, para:$("cPara").value.trim(), valor, vencimento:$("cVenc").value, categoria:$("cCat").value, necessidade:cNeed};
}
function upsertLocal(rows){
  rows.map(normConta).forEach(r=>{ const i = contas.findIndex(c=>c.id===r.id); if(i>=0) contas[i]=r; else contas.push(r); });
}
function goMonth(iso){ const d = new Date(iso+"T12:00"); cmes = new Date(d.getFullYear(), d.getMonth(), 1); }

async function saveConta(e){
  e.preventDefault();
  $("cErr").textContent = "";
  const body = readConta(); if(!body) return;
  const fx = !cEditing ? fixoParecido(body) : null;
  if(fx){
    const r = await perguntar("Isso já é um lançamento fixo",
      `<b>${nomeGasto(fx)}</b> (${brl(fx.valor)}, todo dia ${fx.dia}) já entra sozinho todo mês como lançamento fixo. Se cadastrar também como conta a pagar, o gasto vai contar duas vezes quando você marcar a conta como paga.`,
      [{k:"pausar", t:"Cadastrar e pausar o fixo", primario:true}, {k:"ambos", t:"Cadastrar mesmo assim"}, {k:null, t:"Cancelar"}]);
    if(!r) return;
    if(r === "pausar"){
      const {error} = await sb.from("recorrentes").update({ativo:false}).eq("id", fx.id);
      if(!error){ fx.ativo = false; renderFixos(); }
    }
  }
  $("cSave").disabled = true;
  try{
    if(cEditing){
      const old = cEditing;
      const {data, error} = await sb.from("contas").update(body).eq("id", old.id).select();
      if(error) throw error;
      upsertLocal(data);
      // conta já paga: a saída lançada no pagamento acompanha a mudança
      const ligado = old.paga && old.lancamentoId ? items.find(i=>i.id===old.lancamentoId) : null;
      if(ligado){
        const novo = {valor:body.valor, categoria:body.categoria, necessidade:body.necessidade, descricao:contaLancDesc({...old, ...body})};
        const r2 = await sb.from("lancamentos").update(novo).eq("id", ligado.id).select().single();
        if(!r2.error && r2.data){ const row = norm(r2.data); items = items.map(i=>i.id===row.id ? row : i); }
      }
      if(old.grupo && $("cAll").checked){
        const {descricao, para, valor, categoria, necessidade} = body;
        const r = await sb.from("contas").update({descricao, para, valor, categoria, necessidade})
          .eq("grupo", old.grupo).eq("paga", false).gt("vencimento", old.vencimento).select();
        if(r.error) throw r.error;
        upsertLocal(r.data);
      }
      goMonth(body.vencimento); closeConta(); render(); toast("Conta salva");
    } else {
      let n = 1, atual = null, total = null;
      if(cRep==="parc"){
        atual = parseInt($("cAtual").value,10); total = parseInt($("cTotalP").value,10);
        if(!(total>=1 && total<=120)){ $("cErr").textContent = "Informe o total de parcelas (de 1 a 120)."; return; }
        if(!(atual>=1 && atual<=total)){ $("cErr").textContent = "A parcela atual precisa estar entre 1 e o total."; return; }
        n = total - atual + 1;
      } else if(cRep==="fixa") n = 12;
      const grupo = n>1 || cRep==="fixa" ? newId() : null;
      const rows = [];
      for(let k=0;k<n;k++) rows.push({...body, user_id: me.id, vencimento: addMonthsISO(body.vencimento,k),
        parcela: cRep==="parc" ? atual+k : null, parcelas: cRep==="parc" ? total : null, grupo});
      const {data, error} = await sb.from("contas").insert(rows).select();
      if(error) throw error;
      upsertLocal(data);
      goMonth(body.vencimento); closeConta(); render();
      toast(n>1 ? `${n} contas criadas, uma por mês` : "Conta salva");
    }
  }catch(err){ $("cErr").textContent = "Não foi possível salvar. Verifique a internet e tente de novo."; }
  finally{ $("cSave").disabled = false; }
}

async function pagarConta(){
  const c = cEditing; if(!c) return;
  $("cErr").textContent = "";
  const body = readConta(); if(!body) return;
  const quando = $("cPagoEm").value || todayISO();
  if($("cPayBtn").disabled) return;
  const dup = gastoJaLancado({...c, ...body}, quando.slice(0,7));
  let soMarcar = false;
  if(dup){
    const r = await perguntar("Esse gasto já foi lançado?",
      `Em ${dm(dup.data)} já entrou <b>${nomeGasto(dup)}</b> de <b>${brl(dup.valor)}</b>${dup.recorrenteId ? " (lançamento fixo)" : ""}. Se for o mesmo pagamento, marque só como paga para não contar duas vezes.`
      + (dup.recorrenteId ? `<br><br>Dica: como essa conta já está em Contas a pagar, você pode excluir o fixo em Menu → Lançamentos fixos.` : ""),
      [{k:"so", t:"Só marcar como paga", primario:true}, {k:"lancar", t:"É outro gasto, lançar também"}, {k:null, t:"Cancelar"}]);
    if(!r) return;
    soMarcar = r === "so";
  }
  $("cPayBtn").disabled = true;
  if(soMarcar){
    try{
      const {data:u, error} = await sb.from("contas").update({...body, paga:true, paga_em:quando, lancamento_id:null}).eq("id", c.id).select();
      if(error || !u || !u.length) throw error || new Error("conta");
      upsertLocal(u); closeConta(); render(); toast("Conta paga (o gasto já estava lançado)");
    }catch(err){ $("cErr").textContent = "Não foi possível marcar como paga. Tente de novo."; }
    finally{ $("cPayBtn").disabled = false; }
    return;
  }
  try{
    const lanc = {tipo:"saida", valor:body.valor, data:quando, descricao:contaLancDesc({...c, ...body}),
      categoria:body.categoria, necessidade:body.necessidade, obs:"Pago pela aba Contas"};
    const {data:l, error} = await sb.from("lancamentos").insert(lanc).select().single();
    if(error) throw error;
    const {data:u, error:e2} = await sb.from("contas").update({...body, paga:true, paga_em:quando, lancamento_id:l.id}).eq("id", c.id).select();
    if(e2 || !u || !u.length){ await sb.from("lancamentos").delete().eq("id", l.id); throw e2 || new Error("conta"); }
    items.push(norm(l)); upsertLocal(u);
    closeConta(); render(); toast("Conta paga e lançada nas saídas");
  }catch(err){ $("cErr").textContent = "Não foi possível marcar como paga. Tente de novo."; }
  finally{ $("cPayBtn").disabled = false; }
}

async function despagarConta(){
  const c = cEditing; if(!c) return;
  $("cUnpayBtn").disabled = true;
  try{
    if(c.lancamentoId){
      const {error} = await sb.from("lancamentos").delete().eq("id", c.lancamentoId);
      if(error) throw error;
      items = items.filter(i=>i.id!==c.lancamentoId);
    }
    const {data, error} = await sb.from("contas").update({paga:false, paga_em:null, lancamento_id:null}).eq("id", c.id).select();
    if(error) throw error;
    upsertLocal(data); closeConta(); render(); toast("Pagamento desmarcado");
  }catch(err){ $("cErr").textContent = "Não foi possível desmarcar. Tente de novo."; }
  finally{ $("cUnpayBtn").disabled = false; }
}

function proximasDoGrupo(c){ return c.grupo ? contas.filter(x=>x.grupo===c.grupo && x.id!==c.id && x.vencimento>=c.vencimento) : []; }
function askDelConta(){
  const c = cEditing; if(!c) return;
  const prox = proximasDoGrupo(c);
  const pagas = [c].concat(prox).filter(x=>x.paga && x.lancamentoId);
  $("cConfTxt").textContent = "Excluir esta conta?" +
    (prox.length ? ` Ela tem mais ${prox.length} ${plural(prox.length,"parcela depois dela","parcelas depois dela")}.` : "");
  $("cDelLancBox").style.display = pagas.length ? "" : "none";
  $("cDelLanc").checked = true;
  $("cDelLancTxt").textContent = pagas.length===1 && pagas[0]===c
    ? `Apagar também a saída de ${brl(c.valor)} lançada quando ela foi paga`
    : "Apagar também as saídas lançadas quando essas contas foram pagas";
  $("cConfAll").style.display = prox.length ? "" : "none";
  $("cConfAll").textContent = `Excluir esta e as próximas ${prox.length}`;
  $("cConfirm").classList.add("open");
}
async function delConta(all){
  const c = cEditing; if(!c) return;
  const alvo = [c].concat(all ? proximasDoGrupo(c) : []);
  const ids = alvo.map(x=>x.id);
  const lancIds = $("cDelLanc").checked ? alvo.filter(x=>x.paga && x.lancamentoId).map(x=>x.lancamentoId) : [];
  $("cConfOne").disabled = $("cConfAll").disabled = true;
  try{
    // primeiro as saídas do pagamento, depois as contas
    if(lancIds.length){
      const r = await sb.from("lancamentos").delete().in("id", lancIds);
      if(r.error) throw r.error;
      items = items.filter(i=>!lancIds.includes(i.id));
    }
    const {error} = await sb.from("contas").delete().in("id", ids);
    if(error) throw error;
    contas = contas.filter(x=>!ids.includes(x.id));
    closeConta(); render();
    toast((ids.length>1 ? `${ids.length} contas excluídas` : "Conta excluída") +
      (lancIds.length ? ` e ${lancIds.length} ${plural(lancIds.length,"saída removida","saídas removidas")}` : ""));
  }catch(err){ $("cErr").textContent = "Não foi possível excluir. Tente de novo."; render(); }
  finally{ $("cConfOne").disabled = $("cConfAll").disabled = false; }
}

// se o usuário apagar na aba Mês a saída que veio de uma conta paga, a conta volta a ficar "a pagar"
async function unlinkLanc(lancId){
  const ligadas = contas.filter(c=>c.lancamentoId===lancId);
  for(const c of ligadas){
    const {data, error} = await sb.from("contas").update({paga:false, paga_em:null, lancamento_id:null}).eq("id", c.id).select();
    if(!error) upsertLocal(data);
  }
  if(ligadas.length){ render(); toast("A conta ligada a esse lançamento voltou para “a pagar”"); }
}

function openRenda(){
  if(!contasOk){ toast("Ative as contas no Supabase primeiro"); return; }
  const mk = monthKey(cmes);
  $("rTitle").textContent = "Salário previsto · " + mesAno(cmes).toLowerCase();
  const v = rendaPrev(mk);
  $("rValor").value = v!=null ? v.toFixed(2).replace(".",",") : "";
  $("rPadrao").checked = prevs.padrao==null || (v!=null && prevs.padrao===v);
  $("rErr").textContent = "";
  $("rOverlay").classList.add("open");
  setTimeout(()=>focarSeLivre("rValor"),50);
}
async function saveRenda(e){
  e.preventDefault();
  const mk = monthKey(cmes), raw = $("rValor").value.trim();
  $("rErr").textContent = ""; $("rSave").disabled = true;
  try{
    if(!raw){
      const del = [mk].concat($("rPadrao").checked ? ["padrao"] : []);
      const {error} = await sb.from("previsoes").delete().in("mes", del);
      if(error) throw error;
      del.forEach(k=>delete prevs[k]);
    } else {
      const v = parseValor(raw);
      if(!(v>=0)){ $("rErr").textContent = "Informe um valor válido."; return; }
      const rows = [{user_id:me.id, mes:mk, valor:v}];
      if($("rPadrao").checked) rows.push({user_id:me.id, mes:"padrao", valor:v});
      const {error} = await sb.from("previsoes").upsert(rows, {onConflict:"user_id,mes"});
      if(error) throw error;
      rows.forEach(r=>prevs[r.mes]=v);
    }
    $("rOverlay").classList.remove("open"); render(); toast("Salário previsto salvo");
  }catch(err){ $("rErr").textContent = "Não foi possível salvar. Tente de novo."; }
  finally{ $("rSave").disabled = false; }
}

async function loadContas(){
  const all = []; const page = 1000;
  for(let from=0;;from+=page){
    const {data, error} = await sb.from("contas").select("*").order("vencimento").range(from, from+page-1);
    if(error){ contasOk = !/relation|does not exist|schema cache|not find/i.test(error.message||""); contasLoaded = true; render(); return; }
    all.push(...data); if(data.length<page) break;
  }
  contas = all.map(normConta); contasOk = true;
  const p = await sb.from("previsoes").select("mes,valor");
  if(!p.error){ prevs = {}; p.data.forEach(r=>prevs[r.mes]=Number(r.valor)); }
  contasLoaded = true; render();
}

$("cprev").onclick = ()=>{ cmes = new Date(cmes.getFullYear(), cmes.getMonth()-1, 1); renderContas(); };
$("cnext").onclick = ()=>{ cmes = new Date(cmes.getFullYear(), cmes.getMonth()+1, 1); renderContas(); };
$("cFilters").addEventListener("click", e=>{
  const b = e.target.closest(".chip"); if(!b) return;
  cFilter = b.dataset.f;
  document.querySelectorAll("#cFilters .chip").forEach(c=>c.classList.toggle("on", c===b));
  renderContas();
});
$("cList").addEventListener("click", e=>{
  const it = e.target.closest(".item"); if(!it) return;
  const c = contas.find(x=>x.id===it.dataset.cid); if(c) openConta(c);
});
$("cRendaCard").onclick = openRenda;
$("cOutros").addEventListener("click", e=>{
  if(e.target.closest("#cOutrosMais")){ cOutrosAll = !cOutrosAll; renderContas(); return; }
  const it = e.target.closest(".item"); if(!it) return;
  const [y,m] = it.dataset.mk.split("-").map(Number);
  cmes = new Date(y, m-1, 1); renderContas(); window.scrollTo({top:0, behavior:"smooth"});
});
$("cAlert").onclick = ()=>{ const mk = $("cAlert").dataset.mk; if(mk){ const [y,m]=mk.split("-").map(Number); cmes = new Date(y, m-1, 1); } cFilter="pend";
  document.querySelectorAll("#cFilters .chip").forEach(c=>c.classList.toggle("on", c.dataset.f==="pend")); renderContas(); showView("con"); };
document.querySelectorAll("#cRep button").forEach(b=>b.onclick=()=>setRep(b.dataset.r));
document.querySelectorAll("#cNeedBtns button").forEach(b=>b.onclick=()=>setCNeed(b.dataset.n));
$("cForm").addEventListener("submit", saveConta);
$("cCancel").onclick = closeConta;
$("cOverlay").addEventListener("click", e=>{ if(e.target.id==="cOverlay") closeConta(); });
$("cPayBtn").onclick = pagarConta;
$("cUnpayBtn").onclick = despagarConta;
$("cDelBtn").onclick = askDelConta;
$("cConfNo").onclick = ()=>$("cConfirm").classList.remove("open");
$("cConfOne").onclick = ()=>delConta(false);
$("cConfAll").onclick = ()=>delConta(true);
$("rForm").addEventListener("submit", saveRenda);
$("rCancel").onclick = ()=>$("rOverlay").classList.remove("open");
$("rOverlay").addEventListener("click", e=>{ if(e.target.id==="rOverlay") $("rOverlay").classList.remove("open"); });
document.addEventListener("keydown", e=>{ if(e.key==="Escape"){ closeConta(); $("rOverlay").classList.remove("open"); } });

// dica de orçamento no Início (some se a pessoa fechar no ×)
function dicaOrcFechada(){ try{ return !!localStorage.getItem("orc-dica-" + (me && me.id)); }catch(_){ return false; } }

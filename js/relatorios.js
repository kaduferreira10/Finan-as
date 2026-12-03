// ----- relatórios -----
let year = new Date().getFullYear();
const MESES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const MESES_LONG = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];

function summarize(list){
  const r = {entradas:0,salario:0,extras:0,saidas:0,muito:0,pouco:0,nao:0,emprestimos:0,n:list.length};
  list.forEach(i=>{
    if(ehEmprestimo(i)) r.emprestimos += i.valor;
    else if(i.tipo==="entrada"){ r.entradas+=i.valor; if(i.categoria==="Salário") r.salario+=i.valor; else r.extras+=i.valor; }
    else { r.saidas+=i.valor; r[i.necessidade||"muito"]+=i.valor; }
  });
  r.saldo = r.entradas - r.saidas;
  return r;
}
function monthly(y){
  return MESES.map((_,m)=>{
    const mk = y+"-"+pad(m+1);
    return summarize(items.filter(i=>(i.data||"").startsWith(mk)));
  });
}
function renderReport(){
  $("yearLabel").textContent = year;
  const ms = monthly(year);
  const pct = (a,b)=> b>0 ? Math.round(a/b*100)+"%" : "—";
  const yi = items.filter(i=>(i.data||"").startsWith(year+"-"));
  const t = summarize(yi);
  $("yIn").textContent = brl(t.entradas); $("yOut").textContent = brl(t.saidas);
  $("ySaldo").textContent = brl(t.saldo); $("ySaldo").className = "val "+(t.saldo>=0?"pos":"neg");
  $("yInSub").textContent = `Salário ${brl(t.salario)} · Extras ${brl(t.extras)}` + (t.emprestimos ? ` · fora ${brl(t.emprestimos)} de empréstimos` : "");
  $("yOutSub").textContent = `Não necessário: ${brl(t.nao)}`;
  const active = ms.filter(m=>m.n>0).length;
  $("ySaldoSub").textContent = active ? `Média de saídas: ${brl(t.saidas/active)}/mês` : "";

  const hoje = new Date(), mesAtual = hoje.getFullYear()===year ? hoje.getMonth() : -1;
  desenharColunas($("yChart"), ms.map((m,k)=>({d:new Date(year,k,1), e:m.entradas, s:m.saidas})), {H:160, destaque:mesAtual});

  // destaques do ano
  const ativos = ms.map((m,k)=>({...m,k})).filter(m=>m.n>0);
  if(ativos.length){
    const melhor = ativos.reduce((a,b)=>b.saldo>a.saldo?b:a), maiorGasto = ativos.reduce((a,b)=>b.saidas>a.saidas?b:a);
    const positivos = ativos.filter(m=>m.saldo>=0).length;
    $("yDest").style.display = "";
    $("yDest").innerHTML = `
      <div><div class="l">Melhor mês</div><div class="v pos">${MESES_LONG[melhor.k]}</div><div class="s">sobrou<br>${brl(melhor.saldo)}</div></div>
      <div><div class="l">Maior gasto</div><div class="v neg">${MESES_LONG[maiorGasto.k]}</div><div class="s">${brl(maiorGasto.saidas)}</div></div>
      <div><div class="l">Meses no azul</div><div class="v">${positivos} de ${ativos.length}</div><div class="s">${positivos===ativos.length ? "todos positivos" : `${ativos.length-positivos} no vermelho`}</div></div>`;
  } else { $("yDest").style.display = "none"; $("yDest").innerHTML = ""; }

  // um card por mês (do mais recente para o mais antigo)
  const ordem = ms.map((m,k)=>({...m,k})).reverse().filter(m=>!(year===hoje.getFullYear() && m.k>hoje.getMonth() && !m.n));
  const blocos = []; ordem.forEach(m=>{ const u = blocos[blocos.length-1];
    if(!m.n && u && u.vazio) u.ate = m; else blocos.push(m.n ? m : {vazio:true, de:m, ate:m}); });
  $("yMeses").innerHTML = blocos.map(m=>{
    if(m.vazio){ const nome = m.de===m.ate ? MESES_LONG[m.de.k] : `${MESES_LONG[m.ate.k]} a ${MESES_LONG[m.de.k]}`;
      return `<button type="button" class="ym vazio" data-m="${m.ate.k}"><div class="top"><span class="nm">${nome}</span><span>sem lançamentos</span></div></button>`; }
    const g = m.entradas>0 ? Math.min(100, m.saidas/m.entradas*100) : 100;
    const anterior = ms[m.k-1];
    const varia = anterior && anterior.saidas>0 ? Math.round((m.saidas-anterior.saidas)/anterior.saidas*100) : null;
    return `<button type="button" class="ym${m.k===mesAtual?" atual":""}" data-m="${m.k}" aria-label="Abrir ${MESES_LONG[m.k]}">
      <div class="top"><span class="nm">${MESES_LONG[m.k]}${m.k===mesAtual?"<small>mês atual</small>":""}</span><span class="sd ${m.saldo>=0?"pos":"neg"}">${m.saldo>=0?"+":"−"} ${brl(Math.abs(m.saldo))}</span></div>
      <div class="mt" title="Gastou ${pct(m.saidas,m.entradas)} do que entrou"><i style="width:${g}%"></i></div>
      <div class="ln"><span>Entrou <b>${brl(m.entradas)}</b></span><span>Saiu <b>${brl(m.saidas)}</b>${varia!==null && Math.abs(varia)>=1 ? ` <span class="${varia>0?"neg":"pos"}">${varia>0?"▲":"▼"} ${Math.abs(varia)}%</span>` : ""}</span></div>
      <div class="ln"><span>Gastou <b>${pct(m.saidas,m.entradas)}</b> do que entrou</span>${m.nao>0?`<span>Não nec. <b>${brl(m.nao)}</b></span>`:""}</div>
    </button>`;
  }).join("");

  const row = (label,m,cls,attr)=>`<tr class="${cls}" ${attr||""}><td>${label}</td>
    <td class="pos">${brl(m.entradas)}</td><td>${brl(m.salario)}</td><td>${brl(m.extras)}</td>
    <td class="neg">${brl(m.saidas)}</td><td>${brl(m.muito)}</td><td>${brl(m.pouco)}</td><td>${brl(m.nao)}</td>
    <td class="${m.saldo>=0?"pos":"neg"}">${brl(m.saldo)}</td><td>${pct(m.saidas,m.entradas)}</td></tr>`;
  $("tbl").innerHTML = `<thead><tr><th>Mês</th><th>Entradas</th><th>Salário</th><th>Extras</th><th>Saídas</th><th>Muito nec.</th><th>Pouco nec.</th><th>Não nec.</th><th>Saldo</th><th>% gasto</th></tr></thead><tbody>`+
    ms.map((m,idx)=>row(MESES_LONG[idx].toLowerCase(), m, (m.n?"clk":"zero")+" clk", `data-m="${idx}"`)).join("") +
    row("Total", t, "total") + `</tbody>`;

  const byCat = {};
  yi.filter(i=>i.tipo==="saida").forEach(i=>byCat[i.categoria]=(byCat[i.categoria]||0)+i.valor);
  const cats = Object.entries(byCat).sort((a,b)=>b[1]-a[1]);
  const cmax = cats.length?cats[0][1]:1;
  $("yCatList").innerHTML = cats.length ? cats.map(([c,v])=>`
    <div class="r"><div class="top"><span>${esc(c)}</span><b>${brl(v)} <span style="color:var(--muted);font-weight:400">· ${pct(v,t.saidas)}</span></b></div>
    <div class="track"><div style="width:${v/cmax*100}%"></div></div></div>`).join("")
    : `<div class="empty">Nenhuma saída neste ano.</div>`;
}

// ----- exportação -----
const NEED_LABEL = {muito:"Muito necessário",pouco:"Pouco necessário",nao:"Não necessário"};
// ano = número (ex.: 2026) para exportar só aquele ano, ou null para todo o histórico
function buildWorkbook(ano){
  if(!ano) return montarPlanilha(items, contas);
  const k = String(ano);
  return montarPlanilha(items.filter(i=>(i.data||"").startsWith(k)), contas.filter(c=>(c.vencimento||"").startsWith(k)));
}
function montarPlanilha(items, contas){   // estes parâmetros substituem os dados gerais só aqui dentro
  const wb = XLSX.utils.book_new();
  const sorted = items.slice().sort((a,b)=>(a.data||"").localeCompare(b.data||""));
  const toDate = s => { const [y,m,d]=s.split("-").map(Number); return (Date.UTC(y,m-1,d)-Date.UTC(1899,11,30))/86400000; };

  // Lançamentos
  const lanc = [["Data","Mês","Tipo","Categoria","Descrição","Necessidade","Valor (R$)","Valor com sinal (R$)","Observação"]];
  sorted.forEach(i=>{
    const out = i.tipo==="saida";
    lanc.push([toDate(i.data), i.data.slice(0,7), out?"Saída":"Entrada", i.categoria, i.descricao||"",
      out?NEED_LABEL[i.necessidade||"muito"]:"", i.valor, out?-i.valor:i.valor, i.obs||""]);
  });
  const ws1 = XLSX.utils.aoa_to_sheet(lanc, {cellDates:true});
  ws1["!cols"]=[{wch:11},{wch:9},{wch:9},{wch:28},{wch:34},{wch:18},{wch:13},{wch:16},{wch:30}];
  for(let r=1;r<lanc.length;r++){
    const a = XLSX.utils.encode_cell({r,c:0}); if(ws1[a]) ws1[a].z="dd/mm/yyyy";
    [6,7].forEach(c=>{ const k=XLSX.utils.encode_cell({r,c}); if(ws1[k]) ws1[k].z='"R$" #,##0.00;-"R$" #,##0.00'; });
  }
  ws1["!autofilter"]={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:Math.max(0,lanc.length-1),c:8}})};
  XLSX.utils.book_append_sheet(wb, ws1, "Lançamentos");

  // Resumo mensal (todos os meses com dados)
  const months = [...new Set(sorted.map(i=>i.data.slice(0,7)))].sort();
  const res = [["Mês","Entradas","Salário","Ganhos extras","Saídas","Muito necessário","Pouco necessário","Não necessário","Saldo","% gasto da renda"]];
  months.forEach(mk=>{
    const s = summarize(items.filter(i=>i.data.startsWith(mk)));
    const [y,m] = mk.split("-");
    res.push([`${MESES_LONG[+m-1]}/${y}`, s.entradas, s.salario, s.extras, s.saidas, s.muito, s.pouco, s.nao, s.saldo, s.entradas>0?s.saidas/s.entradas:null]);
  });
  const n = months.length;
  if(n){
    const tot = ["Total"];
    for(let c=1;c<=8;c++){ const col=XLSX.utils.encode_col(c); tot.push({f:`SUM(${col}2:${col}${n+1})`}); }
    tot.push({f:`IF(B${n+2}>0,E${n+2}/B${n+2},"")`});
    res.push(tot);
  }
  const ws2 = XLSX.utils.aoa_to_sheet(res);
  ws2["!cols"]=[{wch:16},...Array(8).fill({wch:15}),{wch:16}];
  for(let r=1;r<res.length;r++){
    for(let c=1;c<=8;c++){ const k=XLSX.utils.encode_cell({r,c}); if(ws2[k]) ws2[k].z='"R$" #,##0.00;-"R$" #,##0.00'; }
    const k=XLSX.utils.encode_cell({r,c:9}); if(ws2[k]) ws2[k].z="0%";
  }
  XLSX.utils.book_append_sheet(wb, ws2, "Resumo mensal");

  // Saídas por categoria × mês
  const cats = [...new Set(sorted.filter(i=>i.tipo==="saida").map(i=>i.categoria))].sort();
  const cat = [["Categoria", ...months.map(mk=>{const [y,m]=mk.split("-");return `${MESES[+m-1]}/${y}`;}), "Total"]];
  cats.forEach(c=>{
    const r=[c];
    months.forEach(mk=>r.push(items.filter(i=>i.tipo==="saida"&&i.categoria===c&&i.data.startsWith(mk)).reduce((s,i)=>s+i.valor,0)));
    r.push({f:`SUM(B${cat.length+1}:${XLSX.utils.encode_col(n)}${cat.length+1})`});
    cat.push(r);
  });
  const ws3 = XLSX.utils.aoa_to_sheet(cat);
  ws3["!cols"]=[{wch:28},...Array(n+1).fill({wch:13})];
  for(let r=1;r<cat.length;r++) for(let c=1;c<=n+1;c++){ const k=XLSX.utils.encode_cell({r,c}); if(ws3[k]) ws3[k].z='"R$" #,##0.00'; }
  XLSX.utils.book_append_sheet(wb, ws3, "Saídas por categoria");

  // Contas a pagar
  if(contas.length){
    const ct = [["Vencimento","Descrição","Para quem","Categoria","Parcela","Valor (R$)","Situação","Pago em"]];
    contas.slice().sort((a,b)=>a.vencimento.localeCompare(b.vencimento)).forEach(c=>{
      ct.push([toDate(c.vencimento), c.descricao, c.para||"", c.categoria, parcelaTxt(c), c.valor,
        c.paga ? "Paga" : (daysUntil(c.vencimento)<0 ? "Atrasada" : "A pagar"), c.pagaEm ? toDate(c.pagaEm) : ""]);
    });
    const ws4 = XLSX.utils.aoa_to_sheet(ct);
    ws4["!cols"]=[{wch:11},{wch:30},{wch:18},{wch:24},{wch:9},{wch:13},{wch:10},{wch:11}];
    for(let r=1;r<ct.length;r++){
      [0,7].forEach(c=>{ const k=XLSX.utils.encode_cell({r,c}); if(ws4[k] && ws4[k].t==="n") ws4[k].z="dd/mm/yyyy"; });
      const k=XLSX.utils.encode_cell({r,c:5}); if(ws4[k]) ws4[k].z='"R$" #,##0.00';
    }
    ws4["!autofilter"]={ref:XLSX.utils.encode_range({s:{r:0,c:0},e:{r:ct.length-1,c:7}})};
    XLSX.utils.book_append_sheet(wb, ws4, "Contas a pagar");
  }

  // Planos
  if(planos.length){
    const pt = [["Plano","Tipo","Onde","Custa (R$)","Guardado (R$)","Falta (R$)","Como","Guardar por mês (R$)","Previsão"]];
    planos.forEach(pl=>{
      const c = calcPlano(pl);
      pt.push([pl.titulo, tipoInfo(pl.tipo).n, pl.onde||"", pl.alvo, pl.guardado, c.falta,
        pl.modo==="prazo" ? "Até uma data" : "Guardando por mês", c.mensal||0, feito(pl) ? "Realizado em " + new Date(pl.concluidoEm).toLocaleDateString("pt-BR") : c.done ? "Valor juntado" : (c.fim ? mesAno(c.fim) : "")]);
    });
    const ws5 = XLSX.utils.aoa_to_sheet(pt);
    ws5["!cols"]=[{wch:28},{wch:10},{wch:20},{wch:13},{wch:13},{wch:13},{wch:18},{wch:18},{wch:18}];
    for(let r=1;r<pt.length;r++) [3,4,5,7].forEach(c=>{ const k=XLSX.utils.encode_cell({r,c}); if(ws5[k]) ws5[k].z='"R$" #,##0.00'; });
    XLSX.utils.book_append_sheet(wb, ws5, "Planos");
  }

  return XLSX.write(wb, {bookType:"xlsx", type:"array"});
}
// a biblioteca da planilha é grande, então só é baixada quando a pessoa toca em "Exportar"
let xlsxPromise = null;
function carregarXLSX(){
  if(window.XLSX) return Promise.resolve();
  if(!xlsxPromise) xlsxPromise = new Promise((ok, falha)=>{
    const sc = document.createElement("script");
    sc.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
    sc.onload = ()=> window.XLSX ? ok() : falha(new Error("xlsx"));
    sc.onerror = ()=>{ xlsxPromise = null; sc.remove(); falha(new Error("xlsx")); };
    document.head.appendChild(sc);
  });
  return xlsxPromise;
}
function exportXlsx(){
  if(!items.length){ toast("Ainda não há lançamentos para exportar"); return; }
  const nAno = items.filter(i=>(i.data||"").startsWith(String(year))).length;
  const anos = new Set(items.map(i=>(i.data||"").slice(0,4))).size;
  $("eAnoTxt").textContent = `Só ${year}`;
  $("eAnoSub").textContent = `${nAno} ${plural(nAno,"lançamento","lançamentos")}`;
  $("eAno").disabled = !nAno;
  $("eTudoSub").textContent = `${items.length} ${plural(items.length,"lançamento","lançamentos")} · ${anos} ${plural(anos,"ano","anos")}`;
  $("eOverlay").classList.add("open");
}
async function exportarPlanilha(ano){
  $("eOverlay").classList.remove("open");
  const btn = $("exportBtn"); btn.disabled = true;
  try{
    if(!window.XLSX){ toast("Preparando a planilha…"); await carregarXLSX(); }
    const data = buildWorkbook(ano);
    const blob = new Blob([data], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${APP_NOME.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")}${ano ? "-ano-"+ano : "-completo-"+todayISO()}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 5000);
    toast("Planilha exportada");
  }catch(err){ toast("Não foi possível exportar agora"); }
  finally{ btn.disabled = false; }
}

function esc(s){ return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

// toast(msg) ou toast(msg, {rotulo, fn}) — com ação, fica 6 s e o botão pode ser tocado
function toast(msg, acao){
  const t = $("toast"); t.replaceChildren(document.createTextNode(msg));
  t.classList.toggle("acao", !!acao);
  if(acao){ const b = document.createElement("button"); b.type = "button"; b.textContent = acao.rotulo;
    b.onclick = ()=>{ t.classList.remove("show"); clearTimeout(t._t); acao.fn(); }; t.appendChild(b); }
  t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(()=>t.classList.remove("show"), acao ? 6000 : 2200);
}

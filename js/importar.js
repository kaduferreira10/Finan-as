// ----- importar extrato (OFX / CSV) -----
let imLinhas = [];
function lerTexto(buf){
  let t = new TextDecoder("utf-8").decode(buf);
  if(t.includes("\uFFFD")) t = new TextDecoder("windows-1252").decode(buf);   // bancos costumam exportar em Latin-1
  return t;
}
function numBR(s){
  s = String(s||"").trim().replace(/[R$\s]/g,"");
  if(!s) return NaN;
  let neg = /^\(.*\)$/.test(s) || /-$/.test(s); s = s.replace(/[()]/g,"").replace(/-$/,"");
  if(/,\d{1,2}$/.test(s)) s = s.replace(/\./g,"").replace(",",".");      // 1.234,56
  else if(/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g,"");        // 1.234 (milhar, sem centavos)
  else s = s.replace(/,/g,"");                                            // 1,234.56
  const n = parseFloat(s); return neg ? -Math.abs(n) : n;
}
function dataISO(s){
  s = String(s||"").trim();
  let m = s.match(/^(\d{4})-?(\d{2})-?(\d{2})/); if(m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if(m){ const y = m[3].length===2 ? "20"+m[3] : m[3]; return `${y}-${pad(+m[2])}-${pad(+m[1])}`; }
  return null;
}
function parseOFX(t){
  const out = [], blocos = t.split(/<STMTTRN>/i).slice(1);
  const tag = (b, n) => { const m = b.match(new RegExp("<"+n+">([^<\\r\\n]*)","i")); return m ? m[1].trim() : ""; };
  blocos.forEach(b=>{ const bruto = tag(b,"TRNAMT"), valor = /^[-+]?\d+\.\d+$/.test(bruto) ? parseFloat(bruto) : numBR(bruto), data = dataISO(tag(b,"DTPOSTED"));
    const desc = tag(b,"MEMO") || tag(b,"NAME") || "Lançamento importado";
    if(data && isFinite(valor) && valor!==0) out.push({data, valor, desc}); });
  return out;
}
function parseCSV(t){
  const linhas = t.replace(/^\uFEFF/,"").split(/\r?\n/).filter(l=>l.trim());
  if(linhas.length < 2) return [];
  const sep = [";", "\t", ","].map(c=>[c, (linhas[0].match(new RegExp(c==="\t"?"\t":"\\"+c,"g"))||[]).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const quebra = l => { const r = []; let cur = "", q = false;
    for(const ch of l){ if(ch==='"'){ q = !q; continue; } if(ch===sep && !q){ r.push(cur); cur = ""; } else cur += ch; } r.push(cur); return r.map(x=>x.trim()); };
  const cab = quebra(linhas[0]).map(h=>semAcento(h));
  const acha = re => cab.findIndex(h=>re.test(h));
  const iD = acha(/^(data|date|dt)/), iDesc = acha(/(descri|historico|lancamento|title|estabelecimento|memo|detalhe|identific)/);
  const iV = acha(/^(valor|amount|value|quantia)/), iDeb = acha(/(debito|saida)/), iCred = acha(/(credito|entrada)/);
  if(iD<0 || (iV<0 && iDeb<0 && iCred<0)) throw new Error("colunas");
  const nubankCartao = cab.includes("title") && cab.includes("amount");   // fatura do Nubank: valor positivo = compra
  const out = [];
  linhas.slice(1).forEach(l=>{ const c = quebra(l), data = dataISO(c[iD]); if(!data) return;
    let v = iV>=0 ? numBR(c[iV]) : (numBR(c[iCred])||0) - Math.abs(numBR(c[iDeb])||0);
    if(nubankCartao) v = -v;
    const desc = (iDesc>=0 ? c[iDesc] : "") || "Lançamento importado";
    if(isFinite(v) && v!==0) out.push({data, valor:v, desc}); });
  return out;
}
const PALAVRAS = [
  [/(supermerc|mercado|atacad|assai|carrefour|extra |pao de acucar|hortifrut|sacolao)/, "Mercado"],
  [/(ifood|restaurant|lanchon|padaria|burger|pizza|mcdonald|bk |subway|cafe|rappi|delivery)/, "Alimentação"],
  [/(uber|99app|99 |posto|combust|shell|ipiranga|petrobras|estaciona|pedagio|metro|onibus|bilhete)/, "Transporte"],
  [/(farmac|drogar|droga|raia|pague menos|hospital|clinica|unimed|amil|laborat|dentist)/, "Saúde"],
  [/(netflix|spotify|prime video|amazon prime|disney|youtube|hbo|max |deezer|apple\.com|google one|icloud|assinatura)/, "Assinaturas"],
  [/(energia|enel|cemig|copel|light |sabesp|saneamento|agua|internet|vivo|claro|tim |oi |net |telefon|gas )/, "Contas (luz, água, internet)"],
  [/(aluguel|condomin|iptu|imobili)/, "Moradia"],
  [/(escola|faculdade|curso|udemy|alura|livraria|material escolar)/, "Educação"],
  [/(cinema|ingresso|show|teatro|bar |cervej|viagem|hotel|airbnb|booking)/, "Lazer"],
  [/(iof|tarifa|juros|anuidade|imposto|multa|darf|das |taxa)/, "Impostos e taxas"],
  [/(shopee|mercado livre|mercadolivre|magalu|americanas|shein|aliexpress|amazon|loja)/, "Compras"],
  [/(emprestimo|financiamento|parcela|acordo)/, "Dívidas / Parcelas"],
  [/(aplicacao|investimento|cdb|tesouro|corretora)/, "Investimentos"]
];
const PALAVRAS_ENT = [[/(salario|folha|vencimento|pro labore|prolabore)/, "Salário"], [/(rendimento|juros sobre|dividend)/, "Rendimentos"], [/(estorno|reembolso|devolucao|cashback)/, "Reembolso"]];
function sugerirCategoria(desc, tipo){
  const d = semAcento(desc), lista = catsFor(tipo);
  // aprende com o que a pessoa já lançou com o mesmo nome
  const igual = items.slice().reverse().find(i=>i.tipo===tipo && semAcento(i.descricao)===d);
  if(igual && lista.includes(igual.categoria)) return igual.categoria;
  for(const [re, c] of (tipo==="saida" ? PALAVRAS : PALAVRAS_ENT)) if(re.test(" "+d+" ") && lista.includes(c)) return c;
  const padrao = tipo==="saida" ? "Outros" : "Ganho extra — Outros";
  return lista.includes(padrao) ? padrao : lista[0];
}
function prepararImport(lidos){
  imLinhas = lidos.map(r=>{ const tipo = r.valor<0 ? "saida" : "entrada", valor = Math.round(Math.abs(r.valor)*100)/100;
    const dup = items.some(i=>i.data===r.data && i.tipo===tipo && Math.abs(i.valor-valor)<0.005);
    return {data:r.data, valor, tipo, desc:r.desc.replace(/\s+/g," ").slice(0,120), categoria:sugerirCategoria(r.desc, tipo), dup, ok:!dup}; })
    .sort((a,b)=>b.data.localeCompare(a.data));
  renderImport();
  $("imPasso1").style.display = "none"; $("imPasso2").style.display = ""; $("imOk").style.display = "";
}
function renderImport(){
  const sel = imLinhas.filter(l=>l.ok), dups = imLinhas.filter(l=>l.dup).length;
  const ent = sel.filter(l=>l.tipo==="entrada").reduce((s,l)=>s+l.valor,0), sai = sel.filter(l=>l.tipo==="saida").reduce((s,l)=>s+l.valor,0);
  const datas = imLinhas.map(l=>l.data).sort();
  $("imRes").innerHTML = `<b>${imLinhas.length}</b> ${plural(imLinhas.length,"lançamento encontrado","lançamentos encontrados")}${datas.length ? ` de ${dm(datas[0])}/${datas[0].slice(2,4)} a ${dm(datas[datas.length-1])}/${datas[datas.length-1].slice(2,4)}` : ""}.`
    + (dups ? ` <b>${dups}</b> ${plural(dups,"parece","parecem")} já ${plural(dups,"existir","existir")} e ${plural(dups,"ficou desmarcado","ficaram desmarcados")}.` : "")
    + `<br>Selecionados: <b>${sel.length}</b> · entradas <b class="pos">${brl(ent)}</b> · saídas <b class="neg">${brl(sai)}</b>`;
  $("imList").innerHTML = imLinhas.map((l,k)=>`<div class="imrow${l.dup?" dup":""}">
      <input type="checkbox" data-k="${k}" ${l.ok?"checked":""} aria-label="Importar ${esc(l.desc)}">
      <div style="min-width:0"><div class="d">${esc(l.desc)}</div><div class="m">${dm(l.data)}/${l.data.slice(2,4)}${l.dup?" · <b>já existe</b>":""}</div></div>
      <div class="v ${l.tipo==="saida"?"neg":"pos"}">${l.tipo==="saida"?"−":"+"} ${brl(l.valor)}</div>
      <select data-kc="${k}" aria-label="Categoria">${catsFor(l.tipo).map(c=>`<option ${c===l.categoria?"selected":""}>${esc(c)}</option>`).join("")}</select>
    </div>`).join("");
  $("imOk").textContent = sel.length ? `Importar ${sel.length}` : "Importar";
  $("imOk").disabled = !sel.length;
}
function abrirImport(){
  imLinhas = []; $("imArq").value = ""; $("imErr").textContent = ""; $("imErr2").textContent = "";
  $("imPasso1").style.display = ""; $("imPasso2").style.display = "none"; $("imOk").style.display = "none";
  $("imOverlay").classList.add("open");
}
function fecharImport(){ $("imOverlay").classList.remove("open"); imLinhas = []; }
async function lerArquivo(){
  const f = $("imArq").files[0]; if(!f) return;
  $("imErr").textContent = "";
  if(f.size > 5*1024*1024){ $("imErr").textContent = "Arquivo grande demais (máximo 5 MB)."; return; }
  try{
    const t = lerTexto(await f.arrayBuffer());
    const lidos = /<OFX>|<STMTTRN>/i.test(t) ? parseOFX(t) : parseCSV(t);
    if(!lidos.length){ $("imErr").textContent = "Não encontrei lançamentos nesse arquivo. Confira se é um extrato OFX ou CSV."; return; }
    prepararImport(lidos);
  }catch(err){ $("imErr").textContent = err.message==="colunas" ? "Não reconheci as colunas desse CSV. Ele precisa ter pelo menos data e valor." : "Não consegui ler esse arquivo. Tente exportar de novo em OFX ou CSV."; }
}
async function importar(){
  const sel = imLinhas.filter(l=>l.ok); if(!sel.length) return;
  $("imOk").disabled = true; $("imErr2").textContent = "";
  const rows = sel.map(l=>({tipo:l.tipo, valor:l.valor, data:l.data, descricao:l.desc, categoria:l.categoria, necessidade:l.tipo==="saida"?"muito":null, obs:"Importado do extrato"}));
  let feitos = 0;
  try{
    for(let k=0; k<rows.length; k+=200){
      const {data, error} = await sb.from("lancamentos").insert(rows.slice(k, k+200)).select();
      if(error) throw error;
      data.forEach(r=>items.push(norm(r))); feitos += data.length;
    }
    const ult = sel[0].data; cur = new Date(+ult.slice(0,4), +ult.slice(5,7)-1, 1);
    fecharImport(); render(); renderCartoes(); showView("mes");
    toast(`✓ ${feitos} ${plural(feitos,"lançamento importado","lançamentos importados")}`);
  }catch(err){
    if(feitos){ render(); }
    $("imErr2").textContent = feitos ? `Importei ${feitos} de ${rows.length}, mas houve um erro no resto. Tente importar de novo (os já importados vão aparecer como "já existe").` : "Não foi possível importar. Verifique a internet e tente de novo.";
    $("imOk").disabled = false;
  }
}

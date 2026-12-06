// ----- form -----
// ----- categorias personalizadas -----
let custom = {saida:[], entrada:[]};
function catsFor(t){
  if(t==="saida"){ const base = CAT_SAIDA.filter(c=>c!=="Outros"); return [...base, ...custom.saida, "Outros"]; }
  return [...CAT_ENTRADA, ...custom.entrada];
}
function fillCats(t, selected){
  const list = catsFor(t).slice();
  if(selected && !list.includes(selected)) list.push(selected);
  $("categoria").innerHTML = list.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join("") +
    `<option value="__new__">＋ Nova categoria…</option>`;
  if(selected && list.includes(selected)) $("categoria").value = selected;
  $("newCatBox").style.display = "none";
}
async function loadCats(){
  const {data, error} = await sb.from("categorias").select("tipo,nome").order("nome");
  if(error) return;
  custom = {saida: data.filter(r=>r.tipo==="saida").map(r=>r.nome), entrada: data.filter(r=>r.tipo==="entrada").map(r=>r.nome)};
  renderMgr();
}
async function addCategory(t, name){
  name = String(name||"").trim().replace(/\s+/g," ");
  if(!name){ toast("Digite o nome da categoria"); return false; }
  if(catsFor(t).some(c=>c.toLowerCase()===name.toLowerCase())){ toast("Essa categoria já existe"); return name; }
  const {error} = await sb.from("categorias").insert({tipo:t, nome:name});
  if(error){ toast("Não foi possível salvar a categoria"); return false; }
  custom[t] = [...custom[t], name]; renderMgr();
  toast("Categoria adicionada");
  return name;
}
async function removeCategory(t, name){
  const {error} = await sb.from("categorias").delete().eq("tipo",t).eq("nome",name);
  if(error){ toast("Não foi possível remover"); return; }
  custom[t] = custom[t].filter(c=>c!==name); renderMgr();
  toast("Categoria removida");
}
function renderMgr(){
  const block = (t, title) => {
    const tags = custom[t].length
      ? custom[t].map(c=>`<span class="ctag">${esc(c)}<button type="button" data-rm="${esc(c)}" data-t="${t}" aria-label="Remover ${esc(c)}">✕</button></span>`).join("")
      : `<span class="empty" style="padding:0">Nenhuma criada ainda.</span>`;
    return `<div class="mgrh">${title}</div><div class="ctags">${tags}</div>`;
  };
  $("mgrList").innerHTML = block("saida","Gastos") + block("entrada","Ganhos") +
    `<div class="empty" style="padding:0">As categorias padrão continuam disponíveis. Remover uma categoria não apaga os lançamentos que já usam ela.</div>`;
}

function setTipo(t, selected){
  formTipo = t;
  document.querySelectorAll(".seg button").forEach(b=>b.classList.toggle("on", b.dataset.t===t));
  const prev = $("categoria").value;
  fillCats(t, selected || (catsFor(t).includes(prev) ? prev : null));
  $("needField").style.display = t==="saida"?"":"none";
  $("catLabel").textContent = t==="saida"?"Categoria do gasto":"Tipo de ganho";
  if($("pgForma").options.length) atualizarPagamento();
}
function setNeed(n){
  formNeed = n;
  document.querySelectorAll("#needBtns button").forEach(b=>{
    const on = b.dataset.n===n; b.classList.toggle("on",on);
    b.style.borderColor = on?NEED[b.dataset.n].color:""; b.style.color = on?NEED[b.dataset.n].color:"";
  });
}
function openForm(item){
  editing = item||null;
  $("formTitle").textContent = item?"Editar lançamento":"Novo lançamento";
  $("delBtn").style.display = item?"":"none";
  $("confirm").classList.remove("open");
  $("err").textContent = "";
  $("categoria").value = "";
  setTipo(item?item.tipo:"saida", item?item.categoria:null);
  $("valor").value = item? item.valor.toFixed(2).replace(".",",") : "";
  const mk = monthKey(cur), t = todayISO();
  $("data").value = item? item.data : (t.startsWith(mk)? t : mk+"-01");
  $("descricao").value = item? (item.descricao||"") : "";
  setNeed(item? (item.necessidade||"muito") : "muito");
  $("obs").value = item? (item.obs||"") : "";
  $("repetir").checked = !item && !!abrirComoFixo; abrirComoFixo = false; $("repetir").disabled = false;
  preencherPagamento(item);
  prepararComprovante(item);
  $("repBox").style.display = item ? "none" : "";
  $("repHint").style.display = item && item.recorrenteId ? "" : "none";
  $("repHint").textContent = item && item.recorrenteId ? "🔁 Este é um lançamento fixo. Mudanças aqui valem só para este mês; para mudar os próximos meses, use Menu → Lançamentos fixos." : "";
  atualizarRepHint();
  $("overlay").classList.add("open");
  if(!item) setTimeout(()=>focarSeLivre("valor"),50);
}
function closeForm(){ $("overlay").classList.remove("open"); editing=null; }

function parseValor(s){
  s = String(s).trim().replace(/[R$\s]/g,"");
  if(s.includes(",")) s = s.replace(/\./g,"").replace(",",".");
  const v = parseFloat(s);
  return isFinite(v) ? Math.round(v*100)/100 : NaN;
}

async function save(e){
  e.preventDefault();
  const valor = parseValor($("valor").value);
  if(!(valor>0)){ $("err").textContent="Informe um valor maior que zero."; return; }
  if(!$("data").value){ $("err").textContent="Informe a data."; return; }
  if($("categoria").value==="__new__"){ $("err").textContent="Adicione a nova categoria ou escolha uma da lista."; return; }
  const body = {
    tipo: formTipo, valor, data: $("data").value,
    descricao: $("descricao").value.trim(),
    categoria: $("categoria").value,
    necessidade: formTipo==="saida"? formNeed : null,
    obs: $("obs").value.trim()
  };
  const cdSel = formTipo==="saida" ? cartaoDe($("pgForma").value) : null;
  body.cartao_id = cdSel ? cdSel.id : null;
  const nParc = cdSel && !editing ? (+$("parcN").value || 1) : 1;
  // lançamento repetido? (mesmo valor, até 3 dias de diferença, mesma categoria ou mesmo nome)
  if(!editing && nParc === 1){
    const dup = lancamentoRepetido(body);
    if(dup){
      const r = await perguntar("Parece repetido",
        `Em ${dm(dup.data)} você já lançou <b>${nomeGasto(dup)} — ${brl(dup.valor)}</b>${dup.tipo === "entrada" ? " (entrada)" : ""}. Lançar mesmo assim?`,
        [{k:"nao", t:"Não, cancelar", primario:true}, {k:"sim", t:"É outro, lançar"}]);
      if(r !== "sim") return;
    }
  }
  if(nParc > 1){
    $("saveBtn").disabled = true;
    try{
      const grupo = newId(), base = Math.floor(valor/nParc*100)/100, rows = [];
      for(let k=1; k<=nParc; k++){
        const mk = addMesMk(body.data.slice(0,7), k-1), dia = diaNoMes(mk, +body.data.slice(8,10));
        rows.push({...body, valor: k<nParc ? base : Math.round((valor - base*(nParc-1))*100)/100, data:`${mk}-${pad(dia)}`,
          descricao: `${body.descricao || body.categoria} (${k}/${nParc})`, parcela:k, parcelas:nParc, grupo});
      }
      const {data, error} = await sb.from("lancamentos").insert(rows).select();
      if(error) throw error;
      const novos = data.map(norm); novos.forEach(r=>items.push(r));
      if(compArquivo){ const p1 = novos.find(r=>r.parcela===1); if(p1) await enviarComprovante(p1, compArquivo); }
      const d = new Date(body.data+"T12:00"); cur = new Date(d.getFullYear(), d.getMonth(), 1);
      closeForm(); render(); renderCartoes(); toast(`Compra em ${nParc}x de ${brl(base)} no ${cdSel.nome}`);
    }catch(err){ $("err").textContent = "Não foi possível salvar. Verifique a internet e tente de novo."; }
    finally{ $("saveBtn").disabled = false; }
    return;
  }
  let semRepetir = false;
  if(!editing && $("repetir").checked && body.tipo === "saida"){
    const cp = contaParecida(body);
    if(cp){
      const r = await perguntar("Essa conta já está cadastrada",
        `Você já tem <b>${nomeGasto(cp)}</b> (${brl(cp.valor)}, vence ${dm(cp.vencimento)}) em Contas a pagar. Quando marcar como paga, ela já lança o gasto. Se criar também como fixo, ele vai contar duas vezes por mês.`,
        [{k:"sem", t:"Lançar só este, sem repetir", primario:true}, {k:"criar", t:"Criar o fixo mesmo assim"}, {k:null, t:"Cancelar"}]);
      if(!r) return;
      semRepetir = r === "sem";
    }
  }
  $("saveBtn").disabled = true;
  let novoRec = null;
  try{
    if(!editing && $("repetir").checked && !semRepetir){
      const {data:r, error:er} = await sb.from("recorrentes").insert({tipo:body.tipo, valor:body.valor, descricao:body.descricao||null, categoria:body.categoria,
        necessidade:body.necessidade, dia:+body.data.slice(8,10), inicio:body.data.slice(0,7)}).select().single();
      if(er) throw er;
      novoRec = r; body.recorrente_id = r.id; body.recorrente_mes = body.data.slice(0,7);
    }
    const q = editing ? sb.from("lancamentos").update(body).eq("id", editing.id) : sb.from("lancamentos").insert(body);
    const {data, error} = await q.select().single();
    if(error) throw error;
    let row = norm(data);
    if(editing) items = items.map(i=>i.id===row.id?row:i); else items.push(row);
    if(editing){   // saída de uma conta paga: a conta acompanha valor e categoria
      const conta = contas.find(c=>c.lancamentoId===row.id);
      if(conta && (conta.valor !== row.valor || conta.categoria !== row.categoria)){
        const r3 = await sb.from("contas").update({valor:row.valor, categoria:row.categoria, necessidade:row.necessidade||conta.necessidade}).eq("id", conta.id).select();
        if(!r3.error && r3.data) upsertLocal(r3.data);
      }
    }
    if(novoRec) recs.push(normRec(novoRec));
    const compFalhou = compArquivo ? !(await enviarComprovante(row, compArquivo)) : false;
    const d = new Date(body.data+"T12:00"); cur = new Date(d.getFullYear(), d.getMonth(), 1);
    closeForm(); render(); renderFixos(); renderCartoes();
    toast(compFalhou ? "Lançamento salvo, mas o comprovante não foi enviado. Abra o lançamento e anexe de novo." : novoRec ? `Lançamento fixo criado: entra todo dia ${novoRec.dia}` : "Lançamento salvo");
  }catch(err){
    if(novoRec) await sb.from("recorrentes").delete().eq("id", novoRec.id);
    $("err").textContent = "Não foi possível salvar. Verifique a internet e tente de novo.";
  }finally{ $("saveBtn").disabled = false; }
}

// lançamento → linha do banco (para recriar igual ao desfazer)
const linhaDe = i => ({comprovante:i.comprovante||null, id:i.id, tipo:i.tipo, valor:i.valor, data:i.data, descricao:i.descricao||null, categoria:i.categoria, necessidade:i.necessidade||null,
  obs:i.obs||null, recorrente_id:i.recorrenteId, recorrente_mes:i.recorrenteMes, cartao_id:i.cartaoId, parcela:i.parcela, parcelas:i.parcelas, grupo:i.grupo});
async function desfazerExclusao(item){
  try{
    const {data, error} = await sb.from("lancamentos").insert(linhaDe(item)).select().single();
    if(error) throw error;
    items.push(norm(data));
    if(item.recorrenteId && item.recorrenteMes){ const r = recs.find(x=>x.id===item.recorrenteId);
      if(r && r.pulados.includes(item.recorrenteMes)){ const pul = r.pulados.filter(m=>m!==item.recorrenteMes);
        const {error:e2} = await sb.from("recorrentes").update({pulados:pul}).eq("id", r.id); if(!e2) r.pulados = pul; } }
    render(); renderCartoes(); toast("Lançamento recuperado");
  }catch(err){ toast("Não foi possível recuperar. Lance de novo, se precisar."); }
}
// ----- comprovante -----
let compArquivo = null;
function prepararComprovante(item){
  compArquivo = null; $("compArq").value = "";
  const tem = !!(item && item.comprovante);
  $("compTem").style.display = tem ? "" : "none";
  $("compAdd").style.display = tem ? "none" : "";
  $("compAdd").classList.remove("tem"); $("compNome").textContent = "📷 Anexar foto ou PDF";
}
// reduz fotos grandes (lado maior 1600 px, JPEG) para caber rápido e não gastar o limite
async function reduzirImagem(f){
  if(!f.type.startsWith("image/") || f.type==="image/heic") return f;
  try{
    const img = await createImageBitmap(f), max = 1600, k = Math.min(1, max/Math.max(img.width, img.height));
    if(k===1 && f.size < 900*1024) return f;
    const c = document.createElement("canvas"); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(r=>c.toBlob(r, "image/jpeg", 0.82));
    return b && b.size < f.size ? new File([b], "comprovante.jpg", {type:"image/jpeg"}) : f;
  }catch(e){ return f; }
}
async function enviarComprovante(item, arquivo){
  try{
    const f = await reduzirImagem(arquivo);
    if(f.size > 5*1024*1024){ toast("Arquivo grande demais (máximo 5 MB)."); return false; }
    const ext = f.type==="application/pdf" ? "pdf" : f.type==="image/png" ? "png" : f.type==="image/webp" ? "webp" : f.type==="image/heic" ? "heic" : "jpg";
    const caminho = `${me.id}/${item.id}-${Date.now()}.${ext}`;
    const {error} = await sb.storage.from("comprovantes").upload(caminho, f, {contentType:f.type, upsert:false});
    if(error) throw error;
    const {error:e2} = await sb.from("lancamentos").update({comprovante:caminho}).eq("id", item.id);
    if(e2){ await sb.storage.from("comprovantes").remove([caminho]); throw e2; }
    if(item.comprovante) sb.storage.from("comprovantes").remove([item.comprovante]);
    item.comprovante = caminho; render();
    return true;
  }catch(err){ return false; }
}
async function verComprovante(item){
  const janela = window.open("", "_blank");
  const {data, error} = await sb.storage.from("comprovantes").createSignedUrl(item.comprovante, 300);
  if(error || !data){ if(janela) janela.close(); toast(modoDemo ? "Na demonstração os comprovantes não ficam guardados." : "Não foi possível abrir o comprovante."); return; }
  if(janela) janela.location = data.signedUrl; else location.href = data.signedUrl;
}
async function removerComprovante(item){
  const {error} = await sb.from("lancamentos").update({comprovante:null}).eq("id", item.id);
  if(error){ toast("Não foi possível remover. Tente de novo."); return; }
  sb.storage.from("comprovantes").remove([item.comprovante]);
  item.comprovante = null; prepararComprovante(item); render(); toast("Comprovante removido");
}
async function del(){
  if(!editing) return;
  const id = editing.id;
  // ligado a uma conta paga ou a um plano concluído: recriar não refaz o vínculo, então não oferece desfazer
  const ligado = contas.some(c=>c.lancamentoId===id) || planos.some(p=>p.lancamentoId===id);
  try{
    const {error} = await sb.from("lancamentos").delete().eq("id", id);
    if(error) throw error;
    const apagado = editing;
    items = items.filter(i=>i.id!==id);
    planos.forEach(p=>{ if(p.lancamentoId===id) p.lancamentoId = null; });   // o banco também solta o vínculo
    closeForm(); render(); renderCartoes();
    toast(apagado.recorrenteId ? "Lançamento excluído só deste mês" : "Lançamento excluído", ligado ? null : {rotulo:"Desfazer", fn:()=>{ apagado._volta = true; desfazerExclusao(apagado); }});
    if(apagado.comprovante) setTimeout(()=>{ if(!apagado._volta) sb.storage.from("comprovantes").remove([apagado.comprovante]); }, ligado ? 0 : 7000);
    unlinkLanc(id);
    if(apagado.recorrenteId && apagado.recorrenteMes) pularMesFixo(apagado.recorrenteId, apagado.recorrenteMes);
  }catch(err){ $("err").textContent="Não foi possível excluir. Tente de novo."; }
}

// ----- events -----
$("prev").onclick = ()=>{ cur = new Date(cur.getFullYear(), cur.getMonth()-1, 1); showAll = false; render(); };
$("next").onclick = ()=>{ cur = new Date(cur.getFullYear(), cur.getMonth()+1, 1); showAll = false; render(); };
$("listMore").onclick = ()=>{
  const wasAll = showAll; showAll = !showAll; render();
  if(wasAll) $("list").closest("section").scrollIntoView({behavior:"smooth", block:"start"});
};
$("addBtn").onclick = ()=> curView==="con" ? openConta() : curView==="pla" ? openPlano() : curView==="fix" ? (abrirComoFixo = true, openForm()) : openForm();
$("cancelBtn").onclick = closeForm;
$("overlay").addEventListener("click", e=>{ if(e.target.id==="overlay") closeForm(); });
document.querySelectorAll(".seg button").forEach(b=>b.onclick=()=>setTipo(b.dataset.t));
document.querySelectorAll("#needBtns button").forEach(b=>b.onclick=()=>setNeed(b.dataset.n));
$("form").addEventListener("submit", save);
$("delBtn").onclick = ()=>$("confirm").classList.add("open");
$("confNo").onclick = ()=>$("confirm").classList.remove("open");
$("confYes").onclick = del;
let buscaTimer = null;
$("busca").addEventListener("input", ()=>{
  $("buscaLimpar").style.display = $("busca").value ? "" : "none";
  clearTimeout(buscaTimer); buscaTimer = setTimeout(()=>{ busca = $("busca").value; showAll = !!busca.trim(); render(); }, 150);
});
$("busca").addEventListener("keydown", e=>{ if(e.key==="Enter") e.target.blur(); });
function escolherCategoria(c){
  filtroCat = filtroCat===c ? null : c; showAll = !!filtroCat; render();
  if(filtroCat) $("catFiltro").scrollIntoView({behavior:"smooth", block:"start"});
}
$("catList").addEventListener("click", e=>{ const r = e.target.closest("[data-cat]"); if(r) escolherCategoria(r.dataset.cat); });
$("catList").addEventListener("keydown", e=>{ const r = e.target.closest("[data-cat]"); if(r && (e.key==="Enter"||e.key===" ")){ e.preventDefault(); escolherCategoria(r.dataset.cat); } });
$("catFiltro").addEventListener("click", e=>{ if(e.target.id==="catFiltroX"){ filtroCat = null; showAll = false; render(); } });
$("compArq").addEventListener("change", ()=>{
  const f = $("compArq").files[0]; compArquivo = f || null;
  $("compAdd").classList.toggle("tem", !!f);
  $("compNome").textContent = f ? `📎 ${f.name} (será enviado ao salvar)` : "📷 Anexar foto ou PDF";
  if(f && editing && editing.comprovante){ $("compTem").style.display = "none"; $("compAdd").style.display = ""; }
});
$("compVer").onclick = ()=>{ if(editing) verComprovante(editing); };
$("compRem").onclick = ()=>{ if(editing) removerComprovante(editing); };
$("buscaEsc").addEventListener("click", e=>{ const b = e.target.closest("[data-e]"); if(!b) return;
  buscaEscopo = b.dataset.e; document.querySelectorAll("#buscaEsc .chip").forEach(c=>c.classList.toggle("on", c===b)); render(); });
$("buscaLimpar").onclick = ()=>{ $("busca").value = ""; busca = ""; showAll = false; $("buscaLimpar").style.display = "none"; render(); $("busca").focus(); };
$("filters").addEventListener("click", e=>{
  const b = e.target.closest(".chip"); if(!b) return;
  filter = b.dataset.f; showAll = false;
  document.querySelectorAll("#filters .chip").forEach(c=>c.classList.toggle("on", c===b));
  render();
});
$("list").addEventListener("click", e=>{
  const it = e.target.closest(".item"); if(!it) return;
  const item = items.find(i=>i.id===it.dataset.id); if(item) openForm(item);
});
document.addEventListener("keydown", e=>{ if(e.key==="Escape"){ closeForm(); $("pOverlay").classList.remove("open"); } });
function showView(v){
  document.querySelectorAll("#tabs button").forEach(b=>b.classList.toggle("on", b.dataset.v===v));
  curView = v;
  ["ini","mes","con","pla","rel","cat","fix","orc"].forEach(k=>$("v-"+k).classList.toggle("on", v===k));
  $("addBtn").style.display = (v==="ini"||v==="mes"||v==="con"||v==="pla"||v==="fix")?"":"none";
  $("addBtn").textContent = v==="con" ? "+ Conta" : v==="pla" ? "+ Plano" : v==="fix" ? "+ Fixo" : "+ Lançamento";
  window.scrollTo(0,0);
  esconderTip();
  if(v==="ini" && items.length) renderInicio();
  if(v==="rel") renderReport();
  if(v==="orc") renderOrcMgr();
  if(v==="fix") renderFixos();
}
$("tabs").addEventListener("click", e=>{ const b=e.target.closest("button"); if(b) showView(b.dataset.v); });
function irParaMesAtual(){ const d = new Date(); cur = new Date(d.getFullYear(), d.getMonth(), 1); showAll = false; render(); showView("mes"); }
$("iniSaldo").addEventListener("click", irParaMesAtual);
$("iniMeses").addEventListener("click", e=>{ const b = e.target.closest(".im"); if(!b) return;
  const [y,m] = b.dataset.mk.split("-").map(Number); cur = new Date(y, m-1, 1); showAll = false; render(); showView("mes"); });
$("tGas").onclick = irParaMesAtual;
$("tPla").onclick = ()=>showView("pla");
$("tSau").onclick = ()=>{ renderDiagFull(); $("dOverlay").classList.add("open"); };
$("tCon").onclick = ()=>{ const d = new Date(); cmes = new Date(d.getFullYear(), d.getMonth(), 1);
  const temPend = contas.some(c=>!c.paga && daysUntil(c.vencimento)<=7);
  cFilter = temPend ? "pend" : "all";
  document.querySelectorAll("#cFilters .chip").forEach(c=>c.classList.toggle("on", c.dataset.f===cFilter));
  renderContas(); showView("con"); };
$("catBtn").onclick = ()=>showView("cat");
$("fixBtn").onclick = ()=>showView("fix");
$("cardAdd").onclick = ()=>abrirCartao(null);
$("impBtn").onclick = abrirImport;
$("imArq").addEventListener("change", lerArquivo);
$("imCancel").onclick = fecharImport;
$("imOk").onclick = importar;
$("imOverlay").addEventListener("click", e=>{ if(e.target.id==="imOverlay") fecharImport(); });
$("imList").addEventListener("change", e=>{
  const c = e.target.closest("[data-k]"); if(c){ imLinhas[+c.dataset.k].ok = c.checked; renderImport(); return; }
  const s = e.target.closest("[data-kc]"); if(s) imLinhas[+s.dataset.kc].categoria = s.value; });
$("imTodos").onclick = ()=>{ imLinhas.forEach(l=>l.ok = true); renderImport(); };
$("imNenhum").onclick = ()=>{ imLinhas.forEach(l=>l.ok = false); renderImport(); };
$("imInverter").onclick = ()=>{ imLinhas.forEach(l=>{ l.tipo = l.tipo==="saida" ? "entrada" : "saida"; l.categoria = sugerirCategoria(l.desc, l.tipo);
  l.dup = items.some(i=>i.data===l.data && i.tipo===l.tipo && Math.abs(i.valor-l.valor)<0.005); }); renderImport(); };
$("cardList").addEventListener("click", e=>{ const b = e.target.closest("[data-cartao]"); if(b) abrirFatura(cartaoDe(b.dataset.cartao)); });
$("crForm").addEventListener("submit", salvarCartao);
$("crCancel").onclick = fecharCartao;
$("crDel").onclick = ()=>$("crConfirm").classList.add("open");
$("crConfNo").onclick = ()=>$("crConfirm").classList.remove("open");
$("crConfYes").onclick = excluirCartao;
$("crOverlay").addEventListener("click", e=>{ if(e.target.id==="crOverlay") fecharCartao(); });
$("ftPrev").onclick = ()=>{ ftMesMk = addMesMk(ftMesMk, -1); renderFatura(); };
$("ftNext").onclick = ()=>{ ftMesMk = addMesMk(ftMesMk, 1); renderFatura(); };
$("ftClose").onclick = ()=>$("ftOverlay").classList.remove("open");
$("ftPagar").onclick = alternarFaturaPaga;
$("ftEdit").onclick = ()=>abrirCartao(ftCard);
$("ftOverlay").addEventListener("click", e=>{ if(e.target.id==="ftOverlay") $("ftOverlay").classList.remove("open"); });
$("ftList").addEventListener("click", e=>{ const it = e.target.closest(".item"); if(!it) return; const item = items.find(i=>i.id===it.dataset.id);
  if(item){ $("ftOverlay").classList.remove("open"); openForm(item); } });
["pgForma","parcN","valor","data"].forEach(id=>$(id).addEventListener(id==="valor"?"input":"change", atualizarPagamento));
$("repetir").addEventListener("change", atualizarRepHint);
$("data").addEventListener("change", atualizarRepHint);
$("fxList").addEventListener("click", e=>{ const it = e.target.closest("[data-rec]"); if(!it) return; const r = recs.find(x=>x.id===it.dataset.rec); if(r) abrirFixo(r); });
$("fxForm").addEventListener("submit", salvarFixo);
$("fxCancel").onclick = fecharFixo;
$("fxDel").onclick = ()=>$("fxConfirm").classList.add("open");
$("fxConfNo").onclick = ()=>$("fxConfirm").classList.remove("open");
$("fxConfYes").onclick = excluirFixo;
$("fxOverlay").addEventListener("click", e=>{ if(e.target.id==="fxOverlay") fecharFixo(); });
$("goOrc").onclick = ()=>showView("orc");
$("orcBtn").onclick = ()=>showView("orc");
$("catGoOrc").onclick = ()=>showView("orc");
$("orcList").addEventListener("input", e=>{ if(e.target.matches("input[data-orc]")) orcMudou(e.target); });
$("orcList").addEventListener("change", e=>{ const i = e.target.closest("input[data-orc]"); if(i) salvarOrc(i); });   // saiu do campo: salva também
$("orcList").addEventListener("click", e=>{ const b = e.target.closest("[data-salvar]"); if(b) salvarOrc(b.closest(".orow").querySelector("input[data-orc]")); });
$("orcList").addEventListener("pointerdown", e=>{ if(e.target.closest("[data-salvar]")) e.preventDefault(); });   // não tira o foco antes do clique
$("orcList").addEventListener("keydown", e=>{ if(e.key==="Enter" && e.target.matches("input[data-orc]")){ e.preventDefault(); salvarOrc(e.target); e.target.blur(); } });
$("iniOrc").addEventListener("click", e=>{
  if(e.target.id==="orcX"){ try{ localStorage.setItem("orc-dica-" + me.id, "1"); }catch(_){} $("iniOrc").style.display = "none"; return; }
  showView("orc"); });
$("goCats").onclick = ()=>{ closeForm(); showView("cat"); };
$("yprev").onclick = ()=>{ year--; renderReport(); };
$("ynext").onclick = ()=>{ year++; renderReport(); };
$("exportBtn").onclick = exportXlsx;
$("eAno").onclick = ()=>exportarPlanilha(year);
$("eTudo").onclick = ()=>exportarPlanilha(null);
$("eCancel").onclick = ()=>$("eOverlay").classList.remove("open");
$("eOverlay").addEventListener("click", e=>{ if(e.target.id==="eOverlay") $("eOverlay").classList.remove("open"); });
$("categoria").addEventListener("change", ()=>{
  const isNew = $("categoria").value==="__new__";
  $("newCatBox").style.display = isNew ? "" : "none";
  if(isNew){ $("newCat").value=""; setTimeout(()=>focarSeLivre("newCat"),30); }
});
async function formAddCat(){
  const name = await addCategory(formTipo, $("newCat").value);
  if(name) fillCats(formTipo, name);
}
$("newCatOk").onclick = formAddCat;
$("newCat").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); formAddCat(); } });
async function mgrAdd(){
  if(await addCategory($("mgrTipo").value, $("mgrName").value)) $("mgrName").value="";
}
$("mgrAdd").onclick = mgrAdd;
$("mgrName").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); mgrAdd(); } });
$("mgrList").addEventListener("click", e=>{
  const b = e.target.closest("button[data-rm]"); if(b) removeCategory(b.dataset.t, b.dataset.rm);
});
$("yMeses").addEventListener("click", e=>{
  const b = e.target.closest(".ym"); if(!b) return;
  cur = new Date(year, +b.dataset.m, 1); showAll = false; render(); showView("mes");
});
$("tblToggle").onclick = ()=>{ const box = $("tblBox"), abrir = box.hidden; box.hidden = !abrir;
  $("tblToggle").setAttribute("aria-expanded", abrir ? "true" : "false"); $("tblToggle").textContent = abrir ? "Esconder tabela" : "Ver tabela completa"; };
$("tbl").addEventListener("click", e=>{
  const tr = e.target.closest("tr[data-m]"); if(!tr) return;
  cur = new Date(year, +tr.dataset.m, 1); render(); showView("mes");
});

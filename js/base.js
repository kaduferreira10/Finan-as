const CAT_SAIDA = ["Moradia","Alimentação","Mercado","Transporte","Saúde","Educação","Lazer","Assinaturas","Compras","Contas (luz, água, internet)","Trabalho / Ferramentas","Impostos e taxas","Dívidas / Parcelas","Investimentos","Outros"];
const CAT_ENTRADA = ["Salário","Ganho extra — Freelance","Ganho extra — Vendas","Ganho extra — Comissão / Bônus","Ganho extra — Outros","Rendimentos","Reembolso","Empréstimo recebido"];
const NEED = {
  muito:{label:"Muito necessário", color:"var(--n1)"},
  pouco:{label:"Pouco necessário", color:"var(--n2)"},
  nao:{label:"Não necessário", color:"var(--n3)"}
};
const $ = id => document.getElementById(id);
const brl = v => (v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const pad = n => String(n).padStart(2,"0");
const todayISO = () => { const d=new Date(); return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); };

let items = [];           // {id, tipo, valor, data, descricao, categoria, necessidade, obs}
// ===== NOME DO APP (troque aqui; troque também no manifest.json) =====
const APP_NOME = "Salduu+";
// ===== CONFIGURAÇÃO DO SUPABASE =====
const SUPABASE_URL = "https://gdgkbhcvonkieesivspy.supabase.co";
const SUPABASE_KEY = "sb_publishable_x_eFABu3sypprNK8_ujkQw_QZA_R3t_";
// ===== VENDAS E SUPORTE (preencha) =====
const LINK_ASSINATURA = "";   // link do checkout na Kiwify
// ===== TESTE GRÁTIS =====
// true mostra "Criar conta grátis" no login. Antes de ligar: preencha LINK_ASSINATURA
// e marque "Allow new users to sign up" no Supabase (Authentication → Sign In / Providers).
const TESTE_GRATIS = false;
const DIAS_TESTE = 7;         // só o texto; o prazo de verdade fica no banco (função novo_assinante)
const SUPORTE_WHATSAPP = "";  // só números, com DDI e DDD. Ex.: 5511999999999
// ===== TERMOS E PRIVACIDADE (troque quando tiver o domínio próprio) =====
const TERMOS_URL = "https://kaduferreira10.github.io/P-gina-de-Vendas/termos.html";
const PRIVACIDADE_URL = "https://kaduferreira10.github.io/P-gina-de-Vendas/privacidade.html";
// ====================================
const HELP_URL = SUPORTE_WHATSAPP ? "https://wa.me/"+SUPORTE_WHATSAPP.replace(/\D/g,"")+"?text="+encodeURIComponent("Oi! Preciso de ajuda com o "+APP_NOME+".") : "";
const HASH = new URLSearchParams(location.hash.slice(1));
const AUTH_TYPE = HASH.get("type");            // invite | recovery (links de e-mail)
const AUTH_ERR = HASH.get("error_description"); // link expirado etc.
let needPassword = AUTH_TYPE==="invite" || AUTH_TYPE==="recovery";
let sb = null, me = null, loaded = false;
let cur = new Date(); cur.setDate(1);
let filter = "all";
const LIST_LIMIT = 15; // quantos lançamentos aparecem antes do "Ver todos"
let showAll = false;
let orcs = {};          // {categoria: limite mensal}
const ORC_PERTO = 0.8;  // a partir de 80% do limite, fica amarelo
let busca = "", buscaEscopo = "mes", filtroCat = null;
// entrada de empréstimo/financiamento: é dinheiro emprestado, não ganho (fica fora de relatórios e da saúde financeira)
const ehEmprestimo = i => i.tipo==="entrada" && /emprest|financiament/.test(semAcento(i.categoria));
const ehGanho = i => i.tipo==="entrada" && !ehEmprestimo(i);
const semAcento = s => String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
let editing = null;
let formTipo = "saida", formNeed = "muito";

function isExtra(cat){ return cat !== "Salário"; }

function mesAno(d){ const s=d.toLocaleDateString("pt-BR",{month:"long",year:"numeric"}); return s.charAt(0).toUpperCase()+s.slice(1); }
function monthKey(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1); }

function situacaoOrc(byCat){
  const passou = [], perto = [];
  Object.entries(orcs).forEach(([c,lim])=>{ const v = byCat[c]||0, r = v/lim;
    if(r>1) passou.push({c, v, lim, r}); else if(r>=ORC_PERTO) perto.push({c, v, lim, r}); });
  passou.sort((a,b)=>b.r-a.r); perto.sort((a,b)=>b.r-a.r);
  return {passou, perto};
}
function renderOrcMgr(){
  const box = $("orcList"); if(!box) return;
  const list = catsFor("saida").slice();
  Object.keys(orcs).forEach(c=>{ if(!list.includes(c)) list.push(c); });
  const mk = monthKey(new Date());
  const gasto = {}; items.forEach(i=>{ if(i.tipo==="saida" && (i.data||"").startsWith(mk)) gasto[i.categoria] = (gasto[i.categoria]||0)+i.valor; });
  box.innerHTML = list.map(c=>{ const info = gasto[c] ? `gasto este mês: ${brl(gasto[c])}` : "sem gasto este mês";
    return `<div class="orow"><span>${esc(c)}<small data-info="${esc(info)}">${info}</small></span>
    <input inputmode="decimal" enterkeyhint="done" placeholder="Sem limite" data-orc="${esc(c)}" value="${orcs[c] ? vBR(orcs[c]) : ""}" aria-label="Limite por mês para ${esc(c)}">
    <button type="button" class="orcok" data-salvar aria-label="Salvar orçamento de ${esc(c)}">Salvar</button></div>`; }).join("");
}
// mostra o botão "Salvar" só quando o valor digitado é diferente do que está salvo
function orcMudou(inp){
  const c = inp.dataset.orc, txt = inp.value.trim(), v = txt ? parseValor(txt) : 0;
  inp.closest(".orow").classList.toggle("sujo", (orcs[c]||0) !== (isFinite(v) ? v : -1));
}
function orcSalvo(inp, txt){
  const row = inp.closest(".orow"), sm = row.querySelector("small");
  row.classList.remove("sujo"); row.classList.add("salvo"); sm.textContent = txt;
  clearTimeout(row._t); row._t = setTimeout(()=>{ row.classList.remove("salvo"); sm.textContent = sm.dataset.info; }, 2500);
}
async function salvarOrc(inp){
  if(inp._salvando) return;
  const c = inp.dataset.orc, txt = inp.value.trim(), v = txt ? parseValor(txt) : 0;
  if(txt && !(v>0)){ toast("Digite um valor maior que zero ou deixe em branco"); inp.value = orcs[c] ? vBR(orcs[c]) : ""; orcMudou(inp); return; }
  if((orcs[c]||0) === (v||0)){ inp.closest(".orow").classList.remove("sujo"); return; }
  inp._salvando = true;
  try{
    if(v>0){
      const {error} = await sb.from("orcamentos").upsert({categoria:c, limite:v, user_id:me.id}, {onConflict:"user_id,categoria"});
      if(error) throw error; orcs[c] = v; inp.value = vBR(v); orcSalvo(inp, `✓ Salvo: até ${brl(v)} por mês`);
    } else {
      const {error} = await sb.from("orcamentos").delete().eq("categoria", c);
      if(error) throw error; delete orcs[c]; orcSalvo(inp, "✓ Salvo: sem limite");
    }
    render();
  }catch(err){ toast("Não foi possível salvar o orçamento. Tente de novo."); inp.value = orcs[c] ? vBR(orcs[c]) : ""; orcMudou(inp); }
  finally{ inp._salvando = false; }
}
async function loadOrcs(){
  const {data, error} = await sb.from("orcamentos").select("categoria,limite");
  if(error) return;
  orcs = {}; data.forEach(r=>orcs[r.categoria] = Number(r.limite));
  render(); renderOrcMgr();
}

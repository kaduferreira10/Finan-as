// Funções comuns dos testes: abre o app com dados de exemplo e um "hoje" fixo.
const path = require("path");
const { chromium } = require("playwright");

const RAIZ = path.resolve(__dirname, "..");
const MOCK = path.join(__dirname, "mock-supabase.js");
let navegador = null;

async function iniciar(){ if(!navegador) navegador = await chromium.launch(); return navegador; }
async function encerrar(){ if(navegador){ await navegador.close(); navegador = null; } }

// hoje: [ano, mês 0-11, dia, hora]; seed: {tables, user, falhar}; opcoes: {largura, escuro, arquivo}
async function abrir(seed = {}, hoje = [2026, 10, 26, 10], opcoes = {}){
  const b = await iniciar();
  const ctx = await b.newContext({viewport:{width:opcoes.largura || 390, height:844}, colorScheme:opcoes.escuro ? "dark" : "light"});
  const page = await ctx.newPage();
  const erros = [];
  page.on("pageerror", e => erros.push(e.message));
  await page.route(/supabase-js[@-]/, r => r.fulfill({path:MOCK, contentType:"application/javascript"}));
  await page.route(/fonts\.googleapis|fonts\.gstatic|cdnjs\.cloudflare/, r => r.abort());
  await page.addInitScript(([seed, hoje, ls]) => {
    window.__SEED = seed;
    try{ localStorage.clear(); Object.entries(ls || {}).forEach(([k, v]) => localStorage.setItem(k, v)); }catch(e){}
    // a retrospectiva abre sozinha no começo do mês; nos testes ela começa como "já vista" (menos quando o teste pede)
    if(!seed.__retro){ const p = new Date(hoje[0], hoje[1]-1, 1); try{ localStorage.setItem(`retro-u1-${p.getFullYear()}-${String(p.getMonth()+1).padStart(2,"0")}`, "1"); }catch(e){} }
    if(!seed.__convite){ try{ localStorage.setItem("notif-convite-u1", "1"); }catch(e){} }
    const D = Date, fixo = new D(hoje[0], hoje[1], hoje[2], hoje[3] || 10, 0, 0).getTime();
    window.Date = class extends D { constructor(...a){ super(...(a.length ? a : [fixo])); } static now(){ return fixo; } };
  }, [seed, hoje, opcoes.localStorage || {}]);
  await page.goto("file://" + path.join(RAIZ, opcoes.arquivo || "index.html") + (opcoes.query || "") + (opcoes.hash || ""));
  await page.waitForTimeout(opcoes.espera || 700);
  return {page, erros, fechar: () => ctx.close()};
}

// dados de exemplo: junho a novembro de 2026, com salário, gastos, contas e planos
function dadosExemplo(){
  let n = 0; const id = () => "l" + (++n);
  const L = (data, tipo, valor, categoria, necessidade, descricao) =>
    ({id:id(), tipo, valor, data, categoria, necessidade: tipo === "saida" ? (necessidade || "muito") : null, descricao: descricao || "", obs:"", criado_em:data});
  const lancamentos = [];
  const meses = {"2026-06":[4500,600,3900], "2026-07":[4500,0,4700], "2026-08":[4500,1200,3600], "2026-09":[4500,300,4100], "2026-10":[4800,900,3800]};
  Object.entries(meses).forEach(([m, [sal, ext, gas]]) => {
    lancamentos.push(L(m+"-05", "entrada", sal, "Salário"));
    if(ext) lancamentos.push(L(m+"-14", "entrada", ext, "Ganho extra — Freelance"));
    [0.4, 0.2, 0.15, 0.1, 0.15].forEach((f, k) => lancamentos.push(L(m+"-"+String(6+k*5).padStart(2,"0"), "saida", Math.round(gas*f),
      ["Moradia","Mercado","Lazer","Transporte","Compras"][k], ["muito","muito","pouco","muito","nao"][k])));
  });
  [["05","entrada",4500,"Salário"],["12","entrada",800,"Ganho extra — Freelance"],["06","saida",1400,"Moradia","muito"],["08","saida",650,"Mercado","muito"],
   ["10","saida",320,"Lazer","pouco"],["15","saida",180,"Assinaturas","nao"],["18","saida",260,"Transporte","muito"],["20","saida",210,"Compras","nao"],
   ["02","saida",90,"Alimentação","muito"],["23","saida",140,"Mercado","muito"]].forEach(a => lancamentos.push(L("2026-11-"+a[0], a[1], a[2], a[3], a[4])));
  [["2026-11-03",38.9],["2026-11-09",52.5],["2026-11-21",44],["2026-10-04",61],["2026-10-17",35.5],["2026-09-12",48]].forEach(([d, v]) => lancamentos.push(L(d, "saida", v, "Alimentação", "pouco", "iFood")));
  const contas = [
    {id:"c1", descricao:"Cartão Nubank", valor:890, vencimento:"2026-11-22", paga:false},
    {id:"c2", descricao:"Internet", valor:120, vencimento:"2026-11-25", paga:false},
    {id:"c3", descricao:"Aluguel", valor:1400, vencimento:"2026-11-28", paga:false},
    {id:"c5", descricao:"Luz", valor:180, vencimento:"2026-11-10", paga:true}
  ];
  const planos = [
    {id:"p1", titulo:"Viagem para o Nordeste", tipo:"viagem", valor_alvo:6000, guardado:3900, modo:"mensal", mensal:500, criado_em:"2026-08-01"},
    {id:"p9", titulo:"Mochila nova", tipo:"compra", onde:"Mercado Livre", valor_alvo:200, guardado:200, modo:"mensal", mensal:50, criado_em:"2026-09-01"},
    {id:"p8", titulo:"Bicicleta", tipo:"compra", valor_alvo:900, guardado:900, modo:"mensal", mensal:100, criado_em:"2026-05-01", concluido_em:"2026-10-20T12:00:00Z"}
  ];
  return {
    user: {user_metadata:{nome:"Kadu", sobrenome:"Santos"}},
    tables: {assinantes:[{user_id:"u1", ativo:true}], lancamentos, contas, planos, previsoes:[], categorias:[], orcamentos:[], recorrentes:[], cartoes:[], faturas_pagas:[]}
  };
}

const texto = async (page, sel) => ((await page.textContent(sel)) || "").replace(/\s+/g, " ").trim();
const ops = page => page.evaluate(() => window.__ops);

module.exports = { abrir, encerrar, dadosExemplo, texto, ops };

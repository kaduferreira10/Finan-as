// Contas: "Vai sobrar", empréstimo e cartões
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, texto, ops } = require("./helpers");
after(encerrar);

function mesComEmprestimo(){
  let n = 0; const L = (tipo, valor, data, categoria) => ({id:"x"+(++n), tipo, valor, data, categoria, necessidade: tipo === "saida" ? "muito" : null, descricao:"", obs:"", criado_em:data});
  return {user:{user_metadata:{nome:"Ana", sobrenome:"Lima"}}, tables:{assinantes:[{user_id:"u1", ativo:true}],
    lancamentos:[L("entrada", 2000, "2026-12-04", "Salário"), L("entrada", 3000, "2026-12-03", "Empréstimo recebido"), L("saida", 2500, "2026-12-03", "Dívidas / Parcelas"), L("saida", 300, "2026-12-02", "Mercado")],
    contas:[{id:"c1", descricao:"Aluguel", valor:700, vencimento:"2026-12-10", paga:false}],
    previsoes:[{mes:"padrao", valor:2000}], planos:[], categorias:[], orcamentos:[], recorrentes:[], cartoes:[], faturas_pagas:[]}};
}

test("empréstimo não é ganho no Início, mas conta no Vai sobrar", async () => {
  const {page, erros, fechar} = await abrir(mesComEmprestimo(), [2026, 11, 5, 10]);
  assert.equal(await texto(page, "#iniSaldoLbl"), "Faltou em dezembro");
  assert.equal(await texto(page, "#iniSaldoVal"), "R$ 800,00");
  assert.match(await texto(page, "#iniEmp"), /R\$ 3\.000,00 de empréstimo.*Em conta: R\$ 2\.200,00/);
  await page.click("#tabs [data-v=con]"); await page.waitForTimeout(150);
  assert.equal(await texto(page, "#cSobra"), "R$ 1.500,00");   // 5.000 entrou - 700 contas - 2.800 saídas
  assert.deepEqual(erros, []); await fechar();
});

test("salário previsto que falta entrar é somado", async () => {
  const d = mesComEmprestimo(); d.tables.lancamentos = d.tables.lancamentos.filter(l => l.categoria !== "Salário");
  const {page, fechar} = await abrir(d, [2026, 11, 5, 10]);
  await page.click("#tabs [data-v=con]"); await page.waitForTimeout(150);
  assert.equal(await texto(page, "#cSobra"), "R$ 1.500,00");
  assert.match(await texto(page, "#cSobraSub"), /R\$ 2\.000,00 de salário ainda a receber/);
  await fechar();
});

test("cartão: regra da fatura, compra parcelada e marcar paga", async () => {
  const d = mesComEmprestimo(); d.tables.cartoes = [{id:"k1", nome:"Nubank", fechamento:3, vencimento:10, limite:5000}];
  const {page, erros, fechar} = await abrir(d, [2026, 10, 26, 10]);
  const regra = await page.evaluate(() => { const c = cartaoDe("k1"), c2 = {fechamento:25, vencimento:5};
    return [faturaMes(c,"2026-11-03"), faturaMes(c,"2026-11-04"), faturaMes(c2,"2026-11-20"), faturaMes(c2,"2026-11-26")]; });
  assert.deepEqual(regra, ["2026-11", "2026-12", "2026-12", "2027-01"]);
  await page.click("#addBtn"); await page.fill("#valor", "1000"); await page.fill("#data", "2026-11-26"); await page.fill("#descricao", "Celular");
  await page.selectOption("#pgForma", "k1"); await page.selectOption("#parcN", "3"); await page.click("#saveBtn");
  await page.waitForFunction(() => window.__ops.filter(o => o[0] === "insert" && o[1] === "lancamentos").length >= 3);
  const parc = (await ops(page)).filter(o => o[0] === "insert" && o[1] === "lancamentos").map(o => [o[2].valor, o[2].data, o[2].descricao]);
  assert.deepEqual(parc, [[333.33,"2026-11-26","Celular (1/3)"],[333.33,"2026-12-26","Celular (2/3)"],[333.34,"2027-01-26","Celular (3/3)"]]);
  await page.click("#tabs [data-v=con]"); await page.click('#cardList [data-cartao="k1"]');
  assert.equal(await texto(page, "#ftTotal"), "R$ 333,33");
  await page.click("#ftPagar");
  await page.waitForFunction(() => /Paga/.test(document.getElementById("ftSub").textContent), null, {timeout: 3000}).catch(() => {});
  assert.match(await texto(page, "#ftSub"), /Paga/);
  assert.deepEqual(erros, []); await fechar();
});

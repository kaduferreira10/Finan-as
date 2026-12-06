// Conta paga e a saída lançada no pagamento ficam sempre iguais
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);
function comContaPaga(){
  const d = dadosExemplo(); const c = d.tables.contas.find(x => x.id === "c2");   // Internet R$ 120
  Object.assign(c, {paga:true, paga_em:"2026-11-24", lancamento_id:"lint", categoria:"Moradia"});
  d.tables.lancamentos.push({id:"lint", tipo:"saida", valor:120, data:"2026-11-24", categoria:"Moradia", necessidade:"muito", descricao:"Internet", obs:"Pago pela aba Contas", criado_em:"2026-11-24"});
  return d;
}

test("editar o valor de uma conta paga atualiza a saída ligada", async () => {
  const {page, erros, fechar} = await abrir(comContaPaga());
  await page.click("#tabs [data-v=con]"); await page.click('[data-cid="c2"]');
  assert.match(await texto(page, "#cPaidTxt"), /lançada nas saídas/);
  await page.fill("#cValor", "135,50"); await page.click("#cSave");
  await page.waitForFunction(() => window.__ops.some(o => o[0] === "update" && o[1] === "lancamentos"));
  const up = (await ops(page)).find(o => o[0] === "update" && o[1] === "lancamentos");
  assert.equal(up[2].valor, 135.5); assert.deepEqual(up[3], ["lint"]);
  assert.deepEqual(erros, []); await fechar();
});

test("editar a saída de uma conta paga atualiza a conta", async () => {
  const {page, erros, fechar} = await abrir(comContaPaga());
  await page.click("#tabs [data-v=mes]"); await page.click('#list .item[data-id="lint"]');
  await page.fill("#valor", "130"); await page.click("#saveBtn");
  await page.waitForFunction(() => window.__ops.some(o => o[0] === "update" && o[1] === "contas"));
  const up = (await ops(page)).find(o => o[0] === "update" && o[1] === "contas");
  assert.equal(up[2].valor, 130); assert.deepEqual(up[3], ["c2"]);
  assert.deepEqual(erros, []); await fechar();
});

test("conta marcada só como paga não diz que foi lançada", async () => {
  const d = dadosExemplo(); Object.assign(d.tables.contas.find(x => x.id === "c2"), {paga:true, paga_em:"2026-11-24", lancamento_id:null});
  const {page, fechar} = await abrir(d);
  await page.click("#tabs [data-v=con]"); await page.click('[data-cid="c2"]');
  assert.match(await texto(page, "#cPaidTxt"), /o gasto já estava lançado/);
  await fechar();
});

test("extrato: valores em formatos brasileiro e americano", async () => {
  const {page, fechar} = await abrir(dadosExemplo());
  const r = await page.evaluate(() => ["1.234,56", "-1.234,56", "1.234", "1,234.56", "(50,00)", "50,00-", "R$ 12,5"].map(numBR));
  assert.deepEqual(r, [1234.56, -1234.56, 1234, 1234.56, -50, -50, 12.5]);
  const ofx = await page.evaluate(() => parseOFX("<STMTTRN><TRNAMT>-1.234,56<DTPOSTED>20261105<MEMO>Loja</STMTTRN><STMTTRN><TRNAMT>-12.50<DTPOSTED>20261106<MEMO>Pao</STMTTRN>").map(x => x.valor));
  assert.deepEqual(ofx, [-1234.56, -12.5]);
  await fechar();
});

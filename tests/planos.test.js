// Planos: cards, concluir, desfazer e excluir
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);

test("concluir plano lança a saída e vai para Realizados; desfazer volta", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo(), [2026, 11, 3, 10]);
  await page.click("#tabs [data-v=pla]");
  assert.equal(await page.$$eval("#pList .plano", x => x.length), 2);
  assert.equal(await page.$$eval("#pDoneList .plano", x => x.length), 1);
  await page.click("#pList [data-concluir]");
  assert.equal(await page.inputValue("#kValor"), "200,00");
  assert.equal(await page.inputValue("#kCat"), "Compras");
  await page.fill("#kValor", "189,90"); await page.click("#kOk"); await page.waitForTimeout(200);
  const lanc = (await ops(page)).find(o => o[0] === "insert" && o[1] === "lancamentos")[2];
  assert.equal(lanc.valor, 189.9); assert.equal(lanc.descricao, "Mochila nova");
  assert.equal(await page.$$eval("#pDoneList .plano", x => x.length), 2);
  await page.click('#pDoneList .plano:has-text("Mochila nova") [data-desfazer]');
  await page.click('#pDoneList .plano:has-text("Mochila nova") [data-simdesf]'); await page.waitForTimeout(200);
  assert.match(await texto(page, "#pList"), /Mochila nova/);
  assert.ok((await ops(page)).some(o => o[0] === "delete" && o[1] === "lancamentos"));
  assert.deepEqual(erros, []); await fechar();
});

test("excluir realizado pede confirmação", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#tabs [data-v=pla]");
  await page.click("#pDoneList [data-del]");
  assert.match(await texto(page, "#pDoneList .acoes span"), /Excluir da lista/);
  await page.click("#pDoneList [data-sim]"); await page.waitForTimeout(150);
  assert.equal(await page.isVisible("#pDoneBox"), false);
  assert.deepEqual(erros, []); await fechar();
});

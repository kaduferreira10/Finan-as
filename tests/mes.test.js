// Aba Mês: pesquisa, orçamento e lançamento
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);

test("pesquisa no mês e em todos os meses, sem acento", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#tabs [data-v=mes]");
  await page.fill("#busca", "ifood"); await page.waitForTimeout(300);
  assert.match(await texto(page, "#buscaRes"), /R\$ 135,40/);
  await page.click("#buscaEsc [data-e=tudo]");
  assert.match(await texto(page, "#buscaRes"), /R\$ 279,90.*3 meses/);
  await page.fill("#busca", "alimentacao"); await page.waitForTimeout(300);
  assert.ok(await page.$$eval("#list .item", x => x.length) >= 7);
  assert.deepEqual(erros, []); await fechar();
});

test("orçamento: limite, cores e aviso", async () => {
  const d = dadosExemplo(); d.tables.orcamentos = [{categoria:"Mercado", limite:700}, {categoria:"Lazer", limite:500}];
  const {page, erros, fechar} = await abrir(d);
  assert.match(await texto(page, "#iniOrc"), /Mercado passou do orçamento/);
  await page.click("#tabs [data-v=mes]");
  assert.match(await texto(page, "#orcRes"), /1 categoria passou/);
  assert.ok(await page.$("#catList .track.orc.passou"));
  await page.click("#goOrc"); await page.waitForTimeout(150);
  await page.fill('input[data-orc="Transporte"]', "300"); await page.press('input[data-orc="Transporte"]', "Enter"); await page.waitForTimeout(150);
  assert.ok((await ops(page)).some(o => o[0] === "upsert" && o[1] === "orcamentos" && o[2].categoria === "Transporte" && o[2].limite === 300));
  assert.deepEqual(erros, []); await fechar();
});

test("novo lançamento é gravado e aparece na lista", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#tabs [data-v=mes]"); await page.click("#addBtn");
  await page.fill("#valor", "45,90"); await page.fill("#data", "2026-11-26"); await page.fill("#descricao", "Padaria"); await page.click("#saveBtn"); await page.waitForTimeout(200);
  const ins = (await ops(page)).find(o => o[0] === "insert" && o[1] === "lancamentos")[2];
  assert.equal(ins.valor, 45.9); assert.equal(ins.descricao, "Padaria"); assert.equal(ins.tipo, "saida");
  assert.match(await texto(page, "#list"), /Padaria/);
  assert.deepEqual(erros, []); await fechar();
});

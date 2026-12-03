// Retrospectiva do mês
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto } = require("./helpers");
after(encerrar);

test("abre sozinha no mês novo, uma vez, com o resumo do mês anterior", async () => {
  const d = dadosExemplo(); d.__retro = true; d.tables.orcamentos = [{categoria:"Mercado", limite:700}];
  const {page, erros, fechar} = await abrir(d, [2026, 11, 2, 10], {espera:2200});
  assert.ok(await page.isVisible("#rtOverlay"), "deveria abrir sozinha");
  assert.equal(await texto(page, "#rtTitulo"), "Como foi novembro");
  const corpo = await texto(page, "#rtCorpo");
  assert.match(corpo, /Sobrou\s*R\$ 1\.914,60/);
  assert.match(corpo, /Onde mais gastou\s*Moradia\s*R\$ 1\.400,00/);
  assert.match(corpo, /Orçamentos estourados\s*Mercado\s*R\$ 790,00 de R\$ 700,00/);
  await page.click("#rtPrev"); assert.equal(await texto(page, "#rtTitulo"), "Como foi outubro");
  await page.click("#rtOk");
  assert.equal(await page.evaluate(() => localStorage.getItem("retro-u1-2026-11")), "1");
  assert.deepEqual(erros, []); await fechar();
});

test("não abre de novo depois de vista, mas abre pelo botão em Relatórios", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo(), [2026, 11, 2, 10], {espera:2200});
  assert.equal(await page.isVisible("#rtOverlay"), false);
  await page.click("#tabs [data-v=rel]"); await page.click("#retroBtn");
  assert.ok(await page.isVisible("#rtOverlay"));
  assert.ok(await page.isDisabled("#rtNext") === false);
  await page.click("#rtNext"); assert.ok(await page.isDisabled("#rtNext"), "não passa do mês atual");
  assert.deepEqual(erros, []); await fechar();
});

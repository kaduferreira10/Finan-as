// Aba Início, menu e visual
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto } = require("./helpers");
after(encerrar);

test("Início mostra saldo, quadradinhos, gráfico e resumo mês a mês", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  assert.equal(await texto(page, "#tabs .on"), "Início");
  assert.equal(await texto(page, "#iniSaldoVal"), "R$ 1.914,60");
  assert.match(await texto(page, "#tCon"), /Contas a pagar/);
  assert.match(await texto(page, "#tGas"), /Moradia/);
  assert.equal(await page.$$eval("#iniHistChart .g", x => x.length), 6);
  assert.equal(await page.$$eval("#iniMeses .im", x => x.length), 6);
  await page.click('#iniMeses .im[data-mk="2026-09"]');
  assert.equal(await texto(page, "#monthLabel"), "Setembro de 2026");
  assert.deepEqual(erros, []); await fechar();
});

test("menu abre, fecha e leva às telas", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#menuBtn"); assert.ok(await page.isVisible("#menu"));
  await page.keyboard.press("Escape"); assert.equal(await page.isVisible("#menu"), false);
  await page.click("#menuBtn"); await page.click("#catBtn"); assert.ok(await page.isVisible("#v-cat"));
  await page.click("#menuBtn"); await page.click("#fixBtn"); assert.ok(await page.isVisible("#v-fix"));
  assert.deepEqual(erros, []); await fechar();
});

test("estilos que já se perderam uma vez continuam aplicados", async () => {
  const {page, fechar} = await abrir(dadosExemplo());
  await page.click("#addBtn");
  const link = await page.$eval("#goCats", e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).textDecorationLine]);
  assert.deepEqual(link, ["rgba(0, 0, 0, 0)", "underline"], "link Gerenciar categorias sem estilo");
  await fechar();
});

test("tema: fundo e paleta mudam e vão para a conta", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#menuBtn"); await page.click("#themeBtn");
  await page.click('#tFundo [data-f="nevoa"]'); await page.click('#tGrafico [data-g="daltonico"]'); await page.waitForTimeout(1000);
  const ds = await page.evaluate(() => ({...document.documentElement.dataset}));
  assert.equal(ds.fundo, "nevoa"); assert.equal(ds.grafico, "daltonico");
  assert.ok((await page.evaluate(() => window.__ops)).some(o => o[0] === "updateUser" && o[1].data.tema && o[1].data.tema.fundo === "nevoa"));
  assert.deepEqual(erros, []); await fechar();
});

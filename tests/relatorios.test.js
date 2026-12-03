// Relatórios
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto } = require("./helpers");
after(encerrar);

test("resumo do ano: destaques, cards por mês e tabela", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#tabs [data-v=rel]"); await page.waitForTimeout(200);
  assert.match(await texto(page, "#yDest"), /Melhor mês.*Agosto.*Maior gasto.*Julho.*5 de 6/);
  const nomes = await page.$$eval("#yMeses .ym .nm", x => x.map(e => e.childNodes[0].textContent.trim()));
  assert.deepEqual(nomes, ["Novembro","Outubro","Setembro","Agosto","Julho","Junho","Janeiro a Maio"]);
  assert.ok(await page.isHidden("#tblBox")); await page.click("#tblToggle"); assert.ok(await page.isVisible("#tblBox"));
  await page.click('#yMeses .ym[data-m="8"]'); assert.equal(await texto(page, "#monthLabel"), "Setembro de 2026");
  assert.deepEqual(erros, []); await fechar();
});

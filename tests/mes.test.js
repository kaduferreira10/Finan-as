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
  assert.ok(await page.isVisible("#v-orc"));
  assert.match(await texto(page, "#orcTopo"), /de R\$ 1\.200,00/);
  assert.match(await texto(page, "#orcTopo"), /1 categoria passou do limite/);
  assert.ok(await page.$('.orow[data-cat="Mercado"] .obar b'));
  await page.fill('input[data-orc="Transporte"]', "300");
  assert.ok(await page.isVisible('.orow.sujo [data-salvar]'), "botão Salvar aparece ao digitar");
  await page.click('.orow.sujo [data-salvar]'); await page.waitForTimeout(150);
  const salvos = (await ops(page)).filter(o => o[0] === "upsert" && o[1] === "orcamentos");
  assert.equal(salvos.length, 1, "salva uma vez só");
  assert.equal(salvos[0][2].categoria, "Transporte"); assert.equal(salvos[0][2].limite, 300);
  assert.match(await texto(page, '.orow.salvo small'), /✓ Salvo: até R\$ 300,00 por mês/);
  assert.match(await texto(page, "#orcTopo"), /de R\$ 1\.500,00/);
  assert.equal(await page.isVisible('[data-salvar]'), false, "botão some depois de salvar");
  await page.fill('input[data-orc="Lazer"]', ""); await page.press('input[data-orc="Lazer"]', "Enter"); await page.waitForTimeout(150);
  assert.ok((await ops(page)).some(o => o[0] === "delete" && o[1] === "orcamentos"));
  assert.deepEqual(erros, []); await fechar();
});

test("orçamento fácil de achar: menu, Início e Categorias levam à tela própria", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  assert.match(await texto(page, "#iniOrc"), /Defina quanto quer gastar por categoria/);
  await page.click("#iniOrc"); assert.ok(await page.isVisible("#v-orc"));
  assert.match(await texto(page, "#orcTopo"), /Dê um teto/);
  await page.click("#tabs [data-v=ini]");
  await page.click("#menuBtn"); await page.click("#orcBtn"); assert.ok(await page.isVisible("#v-orc"));
  await page.click("#menuBtn"); await page.click("#catBtn"); await page.click("#catGoOrc"); assert.ok(await page.isVisible("#v-orc"));
  await page.click("#tabs [data-v=ini]"); await page.click("#orcX");
  assert.equal(await page.isVisible("#iniOrc"), false);
  assert.equal(await page.isVisible("#v-orc"), false, "fechar a dica não abre a tela");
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

test("tocar numa categoria filtra a lista e 'Ver todos' volta", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#tabs [data-v=mes]");
  await page.click('#catList [data-cat="Mercado"]'); await page.waitForTimeout(200);
  assert.match(await texto(page, "#catFiltro"), /Mostrando só Mercado · 2 lançamentos · R\$ 790,00/);
  assert.equal(await page.$$eval("#list .item", x => x.length), 2);
  await page.click("#catFiltroX");
  assert.equal(await page.isVisible("#catFiltro"), false);
  assert.deepEqual(erros, []); await fechar();
});

test("excluir lançamento oferece Desfazer, que recria igual", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#tabs [data-v=mes]");
  const antes = await page.$$eval("#list .item", x => x.length);
  const id = await page.$eval("#list .item", e => e.dataset.id);
  await page.click("#list .item"); await page.click("#delBtn"); await page.click("#confYes"); await page.waitForTimeout(200);
  assert.match(await texto(page, "#toast"), /Lançamento excluído\s*Desfazer/);
  await page.click("#toast button"); await page.waitForTimeout(200);
  const ins = (await ops(page)).find(o => o[0] === "insert" && o[1] === "lancamentos")[2];
  assert.equal(ins.id, id, "recriado com o mesmo id");
  assert.equal(await page.$$eval("#list .item", x => x.length), antes);
  assert.deepEqual(erros, []); await fechar();
});

test("atalho do ícone abre o formulário de lançamento", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo(), undefined, {query:"?acao=lancar"});
  assert.ok(await page.isVisible("#overlay"));
  assert.equal(await page.evaluate(() => location.search), "");
  assert.deepEqual(erros, []); await fechar();
});

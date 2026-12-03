// Lançamentos fixos
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);

test("fixos entram nos meses que faltam, respeitando pausa, dia e meses pulados", async () => {
  const d = dadosExemplo();
  d.tables.recorrentes = [
    {id:"r1", tipo:"saida", valor:39.9, descricao:"Netflix", categoria:"Assinaturas", necessidade:"pouco", dia:10, inicio:"2026-09", ativo:true, pulados:["2026-10"]},
    {id:"r2", tipo:"saida", valor:1500, descricao:"Aluguel", categoria:"Moradia", dia:28, inicio:"2026-11", ativo:true, pulados:[]},
    {id:"r3", tipo:"saida", valor:99, descricao:"Academia", categoria:"Saúde", dia:5, inicio:"2026-08", ativo:false, pulados:[]}];
  const {page, erros, fechar} = await abrir(d, [2026, 10, 26, 10], {espera:1200});
  const criados = (await ops(page)).filter(o => o[0] === "insert" && o[1] === "lancamentos").map(o => o[2].descricao + " " + o[2].recorrente_mes);
  assert.deepEqual(criados, ["Netflix 2026-09", "Netflix 2026-11"]);
  await page.click("#menuBtn"); await page.click("#fixBtn");
  assert.equal(await page.$$eval("#fxList .item", x => x.length), 3);
  assert.deepEqual(erros, []); await fechar();
});

test("Repetir todo mês cria o fixo e o primeiro lançamento", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#menuBtn"); await page.click("#fixBtn"); await page.click("#addBtn");
  assert.ok(await page.isChecked("#repetir"));
  await page.click('#form [data-t="entrada"]'); await page.fill("#valor", "4500"); await page.fill("#data", "2026-11-05"); await page.click("#saveBtn"); await page.waitForTimeout(200);
  const o = await ops(page);
  const rec = o.find(x => x[0] === "insert" && x[1] === "recorrentes")[2];
  assert.equal(rec.dia, 5); assert.equal(rec.inicio, "2026-11");
  assert.equal(o.find(x => x[0] === "insert" && x[1] === "lancamentos")[2].recorrente_id, rec.id);
  assert.deepEqual(erros, []); await fechar();
});

test("fixo que ainda não entrou pode ser lançado agora, sem duplicar depois", async () => {
  const d = dadosExemplo();
  d.tables.recorrentes = [{id:"r2", tipo:"saida", valor:1500, descricao:"Aluguel", categoria:"Moradia", necessidade:"muito", dia:28, inicio:"2026-11", ativo:true, pulados:[]}];
  const {page, erros, fechar} = await abrir(d, [2026, 10, 26, 10], {espera:1000});
  await page.click("#menuBtn"); await page.click("#fixBtn");
  await page.click('#fxList [data-rec="r2"]');
  assert.match(await texto(page, "#fxMes"), /Novembro: Entra sozinho dia 28\s*Paguei, lançar agora/);
  await page.click("#fxAgora"); await page.waitForTimeout(200);
  const ins = (await ops(page)).filter(o => o[0] === "insert" && o[1] === "lancamentos").map(o => [o[2].data, o[2].recorrente_mes, o[2].valor]);
  assert.deepEqual(ins, [["2026-11-26", "2026-11", 1500]]);
  assert.match(await texto(page, "#fxList"), /✓ lançado/);
  await page.click('#fxList [data-rec="r2"]');
  assert.match(await texto(page, "#fxMes"), /✓ Lançado em 26\/11/);
  assert.equal(await page.$("#fxAgora"), null);
  assert.deepEqual(erros, []); await fechar();
});

// Aviso de gasto em dobro: conta a pagar × lançamento fixo
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);
const aluguelFixo = (dia = 10) => ({id:"r9", tipo:"saida", valor:1400, descricao:"Aluguel", categoria:"Moradia", necessidade:"muito", dia, inicio:"2026-11", ativo:true, pulados:[]});
function base(){ const d = dadosExemplo(); d.tables.contas.find(c => c.id === "c3").categoria = "Moradia"; return d; }

test("marcar conta como paga quando o fixo já lançou: pergunta e pode só marcar", async () => {
  const d = base(); d.tables.recorrentes = [aluguelFixo(10)];
  const {page, erros, fechar} = await abrir(d, [2026, 10, 26, 10], {espera:1200});
  await page.click("#tabs [data-v=con]"); await page.click('[data-cid="c3"]');
  await page.click("#cPayBtn");
  await page.waitForSelector("#askOverlay.open");
  assert.match(await texto(page, "#askTexto"), /Em 10\/11 já entrou Aluguel de R\$ 1\.400,00 \(lançamento fixo\)/);
  const antes = (await ops(page)).filter(o => o[0] === "insert" && o[1] === "lancamentos").length;
  await page.click("#askBotoes >> text=Só marcar como paga");
  await page.waitForFunction(() => window.__ops.some(o => o[0] === "update" && o[1] === "contas"));
  const o = await ops(page);
  assert.equal(o.filter(x => x[0] === "insert" && x[1] === "lancamentos").length, antes, "não lança de novo");
  const up = o.find(x => x[0] === "update" && x[1] === "contas")[2];
  assert.equal(up.paga, true); assert.equal(up.lancamento_id, null);
  assert.deepEqual(erros, []); await fechar();
});

test("criar fixo igual a uma conta a pagar: avisa e pode lançar sem repetir", async () => {
  const {page, erros, fechar} = await abrir(base());
  await page.click("#menuBtn"); await page.click("#fixBtn"); await page.click("#addBtn");
  await page.fill("#valor", "1400"); await page.fill("#data", "2026-11-28"); await page.fill("#descricao", "Aluguel");
  await page.selectOption("#categoria", "Moradia"); await page.click("#saveBtn");
  await page.waitForSelector("#askOverlay.open");
  assert.match(await texto(page, "#askTexto"), /Você já tem Aluguel \(R\$ 1\.400,00, vence 28\/11\) em Contas a pagar/);
  await page.click("#askBotoes >> text=Lançar só este, sem repetir");
  await page.waitForFunction(() => window.__ops.some(o => o[0] === "insert" && o[1] === "lancamentos"));
  const o = await ops(page);
  assert.ok(!o.some(x => x[1] === "recorrentes"), "não cria o fixo");
  assert.equal(o.find(x => x[0] === "insert" && x[1] === "lancamentos")[2].recorrente_id, undefined);
  assert.deepEqual(erros, []); await fechar();
});

test("cadastrar conta igual a um fixo: avisa e pode pausar o fixo", async () => {
  const d = base(); d.tables.recorrentes = [aluguelFixo(10)];
  const {page, erros, fechar} = await abrir(d, [2026, 10, 26, 10], {espera:1200});
  await page.click("#tabs [data-v=con]"); await page.click("#addBtn");
  await page.fill("#cDesc", "Aluguel"); await page.fill("#cValor", "1400"); await page.fill("#cVenc", "2026-12-10");
  await page.selectOption("#cCat", "Moradia"); await page.click("#cSave");
  await page.waitForSelector("#askOverlay.open");
  assert.match(await texto(page, "#askTitulo"), /Isso já é um lançamento fixo/);
  await page.click("#askBotoes >> text=Cadastrar e pausar o fixo");
  await page.waitForFunction(() => window.__ops.some(o => o[0] === "insert" && o[1] === "contas"));
  const o = await ops(page);
  assert.deepEqual(o.find(x => x[0] === "update" && x[1] === "recorrentes")[2], {ativo:false});
  assert.deepEqual(erros, []); await fechar();
});

test("fixo não entra de novo no mês em que a conta parecida já foi paga", async () => {
  const d = base(); const c3 = d.tables.contas.find(c => c.id === "c3");
  Object.assign(c3, {paga:true, paga_em:"2026-11-20", lancamento_id:"lpago"});
  d.tables.lancamentos.push({id:"lpago", tipo:"saida", valor:1400, data:"2026-11-20", categoria:"Moradia", necessidade:"muito", descricao:"Aluguel", obs:"", criado_em:"2026-11-20"});
  d.tables.recorrentes = [aluguelFixo(25)];
  const {page, erros, fechar} = await abrir(d, [2026, 10, 26, 10], {espera:1200});
  const o = await ops(page);
  assert.ok(!o.some(x => x[0] === "insert" && x[1] === "lancamentos" && x[2].recorrente_id === "r9"), "não lança o fixo");
  assert.deepEqual(o.find(x => x[0] === "update" && x[1] === "recorrentes")[2], {pulados:["2026-11"]});
  assert.deepEqual(erros, []); await fechar();
});

test("lançamento repetido: mesmo valor e categoria em até 3 dias pergunta antes de salvar", async () => {
  const {page, erros, fechar} = await abrir(base());
  await page.click("#tabs [data-v=mes]");
  // já existe Mercado R$ 140 em 23/11
  await page.click("#addBtn"); await page.fill("#valor", "140"); await page.fill("#data", "2026-11-25");
  await page.selectOption("#categoria", "Mercado"); await page.click("#saveBtn");
  await page.waitForSelector("#askOverlay.open");
  assert.match(await texto(page, "#askTexto"), /Em 23\/11 você já lançou Mercado — R\$ 140,00/);
  await page.click("#askBotoes >> text=Não, cancelar");
  assert.ok(!(await ops(page)).some(o => o[0] === "insert" && o[1] === "lancamentos"), "cancelar não salva");
  assert.ok(await page.isVisible("#overlay"), "o formulário continua aberto");
  await page.click("#saveBtn"); await page.waitForSelector("#askOverlay.open");
  await page.click("#askBotoes >> text=É outro, lançar");
  await page.waitForFunction(() => window.__ops.some(o => o[0] === "insert" && o[1] === "lancamentos"));
  // valor diferente não pergunta
  await page.click("#addBtn"); await page.fill("#valor", "139"); await page.fill("#data", "2026-11-25");
  await page.selectOption("#categoria", "Mercado"); await page.click("#saveBtn");
  await page.waitForFunction(() => window.__ops.filter(o => o[0] === "insert" && o[1] === "lancamentos").length === 2);
  assert.equal(await page.isVisible("#askOverlay"), false);
  assert.deepEqual(erros, []); await fechar();
});

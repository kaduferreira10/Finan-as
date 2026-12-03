// Modo demonstração e primeiros passos
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);

test("Ver demonstração abre o app com dados de exemplo e não grava nada no Supabase", async () => {
  const {page, erros, fechar} = await abrir({user:null}, [2026, 11, 20, 10]);
  await page.click("#demoBtn"); await page.waitForTimeout(800);
  assert.ok(await page.isVisible("#demoBar"));
  assert.equal(await texto(page, "#helloTxt"), "Bom dia, Visitante");
  assert.match(await texto(page, "#iniIn"), /R\$ 4\.850,00/);           // salário + freela do mês
  assert.equal(await page.$$eval("#iniMeses .im:not(.vazio)", x => x.length), 6);
  await page.click("#tabs [data-v=con]"); assert.equal(await page.$$eval("#cardList .crd", x => x.length), 1);
  await page.click("#tabs [data-v=pla]"); assert.equal(await page.$$eval("#pDoneList .plano", x => x.length), 1);
  await page.click("#tabs [data-v=mes]"); await page.click("#addBtn");
  await page.fill("#valor", "12"); await page.fill("#descricao", "Teste demo"); await page.click("#saveBtn"); await page.waitForTimeout(200);
  assert.match(await texto(page, "#list"), /Teste demo/);
  assert.deepEqual(await ops(page), [], "nada pode ir para o Supabase simulado");
  await page.click("#demoSair"); await page.waitForTimeout(800);
  assert.ok(await page.isVisible("#login"));
  assert.deepEqual(erros, []); await fechar();
});

test("primeiros passos se marcam sozinhos e levam às telas", async () => {
  const d = dadosExemplo(); d.tables.orcamentos = [{categoria:"Mercado", limite:700}];
  const {page, erros, fechar} = await abrir(d);
  assert.ok(await page.isVisible("#welcome"));
  assert.equal(await texto(page, "#passosCont"), "4 de 7");          // ganho, gasto, orçamento e plano já feitos
  const ok = await page.$$eval("#passosList .passo", x => x.map(p => p.classList.contains("ok")));
  assert.deepEqual(ok, [true, true, false, true, false, true, false]);
  await page.click('[data-passo="cartao"]'); assert.ok(await page.isVisible("#crOverlay"));
  await page.click("#crCancel"); await page.click("#tabs [data-v=ini]");
  await page.click("#welcomeOk"); assert.equal(await page.isVisible("#welcome"), false);
  assert.deepEqual(erros, []); await fechar();
});

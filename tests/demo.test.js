// Modo demonstração e primeiros passos
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);

test("Ver demonstração abre o app com dados de exemplo e não grava nada no Supabase", async () => {
  const {page, erros, fechar} = await abrir({user:null}, [2026, 11, 20, 10]);
  await page.click("#demoBtn"); await page.waitForSelector("#demoBar", {state:"visible"}); await page.waitForFunction(() => /4\.850/.test(document.getElementById("iniIn").textContent));
  assert.ok(await page.isVisible("#demoBar"));
  assert.equal(await texto(page, "#helloTxt"), "Bom dia, Visitante");
  assert.match(await texto(page, "#iniIn"), /R\$ 4\.850,00/);           // salário + freela do mês
  assert.equal(await page.$$eval("#iniMeses .im:not(.vazio)", x => x.length), 6);
  await page.click("#tabs [data-v=con]"); assert.equal(await page.$$eval("#cardList .crd", x => x.length), 1);
  await page.click("#tabs [data-v=pla]"); assert.equal(await page.$$eval("#pDoneList .plano", x => x.length), 1);
  await page.click("#tabs [data-v=mes]"); await page.click("#addBtn");
  await page.fill("#valor", "12"); await page.fill("#descricao", "Teste demo"); await page.click("#saveBtn"); await page.waitForFunction(() => /Teste demo/.test(document.getElementById("list").textContent));
  assert.match(await texto(page, "#list"), /Teste demo/);
  assert.deepEqual(await ops(page), [], "nada pode ir para o Supabase simulado");
  await page.click("#demoSair"); await page.waitForSelector("#login", {state:"visible"});
  assert.ok(await page.isVisible("#login"));
  assert.deepEqual(erros, []); await fechar();
});

test("primeiros passos se marcam sozinhos e levam às telas", async () => {
  const d = dadosExemplo(); d.tables.orcamentos = [{categoria:"Mercado", limite:700}];
  const {page, erros, fechar} = await abrir(d);
  assert.ok(await page.isVisible("#welcome"));
  assert.equal(await texto(page, "#passosCont"), "4 de 8");          // ganho, gasto, orçamento e plano já feitos
  const ok = await page.$$eval("#passosList .passo", x => x.map(p => p.classList.contains("ok")));
  assert.deepEqual(ok, [true, true, false, true, false, true, false, false]);
  await page.click('[data-passo="cartao"]'); assert.ok(await page.isVisible("#crOverlay"));
  await page.click("#crCancel"); await page.click("#tabs [data-v=ini]");
  await page.click("#welcomeOk"); assert.equal(await page.isVisible("#welcome"), false);
  assert.deepEqual(erros, []); await fechar();
});

test("pular um passo guarda na conta; desfazer volta", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click('[data-pular="cartao"]'); await page.waitForTimeout(200);
  assert.match(await texto(page, "#passosCont"), /3 de 8 · 1 pulado/);
  assert.match(await texto(page, '#passosList .passo.pul'), /Cadastre seu cartão de crédito\s*Pulado/);
  assert.ok((await ops(page)).some(o => o[0] === "updateUser" && JSON.stringify(o[1].data.passos_pulados) === '["cartao"]'));
  await page.click('[data-despular="cartao"]'); await page.waitForTimeout(200);
  assert.equal(await texto(page, "#passosCont"), "3 de 8");
  assert.deepEqual(erros, []); await fechar();
});

test("com tudo feito ou pulado, a lista some sozinha", async () => {
  const d = dadosExemplo(); d.user.user_metadata.passos_pulados = ["fixo", "orc", "cartao", "avisos", "extrato"];
  const {page, fechar} = await abrir(d);
  assert.equal(await page.isVisible("#welcome"), false);
  await fechar();
});

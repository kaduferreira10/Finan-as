// Login, senha, assinatura e teste grátis
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);

test("sem sessão mostra o login, com olhinho na senha", async () => {
  const {page, erros, fechar} = await abrir({user:null});
  assert.ok(await page.isVisible("#login"));
  assert.equal(await page.$$eval(".pweye", x => x.length), 4);
  await page.fill("#lPass", "segredo1"); await page.click("#login .pweye");
  assert.equal(await page.getAttribute("#lPass", "type"), "text");
  assert.equal(await page.isVisible("#toSignup"), false, "teste grátis está desligado");
  assert.deepEqual(erros, []); await fechar();
});

test("esqueci a senha: sucesso, falha de envio e limite", async () => {
  for(const [erro, esperado] of [[null, /Pronto! Enviamos para a@b\.invalid/], [{status:500, message:"Error sending recovery email"}, /Não foi possível enviar/], [{status:429, message:"only request this after 30 seconds"}, /Aguarde um minuto/]]){
    const {page, fechar} = await abrir({user:null, resetErro:erro});
    await page.fill("#lEmail", "a@b.invalid"); await page.click("#forgot"); await page.waitForTimeout(150);
    assert.match(await texto(page, "#lErr") + await texto(page, "#lMsg"), esperado);
    await fechar();
  }
});

test("assinatura inativa e teste vencido mostram a tela de bloqueio certa", async () => {
  const d = dadosExemplo(); d.tables.assinantes = [{user_id:"u1", ativo:false, teste_ate:null}];
  let {page, fechar} = await abrir(d);
  assert.equal(await texto(page, "#gateTitle"), "Assinatura inativa"); await fechar();
  d.tables.assinantes = [{user_id:"u1", ativo:false, teste_ate:"2026-11-20T00:00:00Z"}];
  ({page, fechar} = await abrir(d));
  assert.equal(await texto(page, "#gateTitle"), "Seu teste grátis terminou"); await fechar();
  d.tables.assinantes = [{user_id:"u1", ativo:false, teste_ate:"2026-11-30T12:00:00Z"}];
  ({page, fechar} = await abrir(d));
  assert.ok(await page.isVisible("#trialBar")); assert.match(await texto(page, "#trialTxt"), /faltam 5 dias/); await fechar();
});

test("usuário sem nome é perguntado uma vez e a saudação usa o nome", async () => {
  const d = dadosExemplo(); d.user = {user_metadata:{}};
  const {page, erros, fechar} = await abrir(d, [2026, 10, 26, 15]);
  assert.ok(await page.isVisible("#nome"));
  await page.fill("#nNome", " Maria "); await page.fill("#nSobre", "Silva"); await page.click("#nBtn"); await page.waitForTimeout(150);
  assert.equal(await texto(page, "#helloTxt"), "Boa tarde, Maria");
  assert.deepEqual((await ops(page)).find(o => o[0] === "updateUser")[1], {data:{nome:"Maria", sobrenome:"Silva"}});
  assert.deepEqual(erros, []); await fechar();
});

// Notificações: regras do aviso diário e criptografia do Web Push (sem navegador)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const pasta = path.join(__dirname, "..", "supabase", "functions", "notificacoes");
const carregar = n => import(path.join(pasta, n));

test("aviso: contas de hoje, amanhã, atrasadas e fora da janela", async () => {
  const { montarAviso } = await carregar("regras.mjs");
  const contas = [
    {descricao:"Aluguel", valor:630, vencimento:"2026-12-05"},
    {descricao:"Internet", valor:99.9, vencimento:"2026-12-05"},
    {descricao:"Academia", valor:89, vencimento:"2026-12-20"},     // fora da janela
    {descricao:"Luz", valor:120, vencimento:"2026-12-01"}];        // atrasada
  let a = montarAviso({hoje:"2026-12-04", antecedencia:1, contas});
  assert.equal(a.titulo, "2 contas vencem amanhã · 1 atrasada");
  assert.equal(a.corpo, "Luz R$ 120,00 · Aluguel R$ 630,00 · Internet R$ 99,90 · Total R$ 849,90");
  assert.equal(a.url, "./?acao=contas");
  a = montarAviso({hoje:"2026-12-05", antecedencia:0, contas:[contas[0]]});
  assert.equal(a.titulo, "Aluguel vence hoje"); assert.equal(a.corpo, "Aluguel R$ 630,00 · vence 05/12");
  a = montarAviso({hoje:"2026-12-04", antecedencia:3, contas:contas.slice(0,2).concat({descricao:"Água", valor:80, vencimento:"2026-12-07"})});
  assert.equal(a.titulo, "3 contas vencem até dia 07/12");
  assert.equal(montarAviso({hoje:"2026-12-04", antecedencia:1, contas:[contas[2]]}), null, "nada a avisar");
  a = montarAviso({hoje:"2026-12-04", antecedencia:0, contas:[contas[3]]});
  assert.equal(a.titulo, "Luz está atrasada");
  assert.equal(a.corpo, "Luz R$ 120,00 · venceu 01/12");
});

test("aviso: fatura do cartão aberta entra, paga não entra", async () => {
  const { montarAviso, faturaMes } = await carregar("regras.mjs");
  const cartoes = [{id:"k1", nome:"Nubank", fechamento:3, vencimento:10}];
  assert.equal(faturaMes(cartoes[0], "2026-11-03"), "2026-11");
  assert.equal(faturaMes(cartoes[0], "2026-11-04"), "2026-12");
  assert.equal(faturaMes({fechamento:25, vencimento:5}, "2026-11-26"), "2027-01");
  const compras = [{cartao_id:"k1", valor:300, data:"2026-11-20"}, {cartao_id:"k1", valor:50.5, data:"2026-12-02"}];
  let a = montarAviso({hoje:"2026-12-09", antecedencia:1, cartoes, compras, faturasPagas:[]});
  assert.equal(a.titulo, "Fatura Nubank vence amanhã");
  assert.equal(a.corpo, "Fatura Nubank R$ 350,50 · vence 10/12");
  assert.equal(montarAviso({hoje:"2026-12-09", antecedencia:1, cartoes, compras, faturasPagas:[{cartao_id:"k1", mes:"2026-12"}]}), null);
});

test("Web Push: a mensagem criptografada abre do lado do aparelho (RFC 8291) e o VAPID é válido", async () => {
  const wp = await carregar("webpush.mjs");
  const s = crypto.subtle, te = new TextEncoder();
  // "aparelho": chaves que o navegador gera na inscrição
  const ua = await s.generateKey({name:"ECDH", namedCurve:"P-256"}, true, ["deriveBits"]);
  const uaPub = new Uint8Array(await s.exportKey("raw", ua.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  const texto = JSON.stringify({titulo:"Aluguel vence amanhã", corpo:"R$ 630,00 · ✓ acentuação"});
  const corpo = await wp.criptografar(texto, wp.b64u.enc(uaPub), wp.b64u.enc(auth));
  // decifra como o navegador faria
  const sal = corpo.slice(0, 16), idlen = corpo[20], asPub = corpo.slice(21, 21 + idlen), cifrado = corpo.slice(21 + idlen);
  assert.equal(new DataView(corpo.buffer, corpo.byteOffset + 16, 4).getUint32(0), 4096);
  const asKey = await s.importKey("raw", asPub, {name:"ECDH", namedCurve:"P-256"}, false, []);
  const ecdh = new Uint8Array(await s.deriveBits({name:"ECDH", public:asKey}, ua.privateKey, 256));
  const hk = async (salt, ikm, info, n) => new Uint8Array(await s.deriveBits({name:"HKDF", hash:"SHA-256", salt, info}, await s.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n*8));
  const junta = (...p) => { const o = new Uint8Array(p.reduce((t,x)=>t+x.length,0)); let i=0; p.forEach(x=>{o.set(x,i); i+=x.length;}); return o; };
  const ikm = await hk(auth, ecdh, junta(te.encode("WebPush: info\0"), uaPub, asPub), 32);
  const cek = await hk(sal, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hk(sal, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const claro = new Uint8Array(await s.decrypt({name:"AES-GCM", iv:nonce}, await s.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), cifrado));
  assert.equal(claro[claro.length - 1], 2, "delimitador do último registro");
  assert.equal(new TextDecoder().decode(claro.slice(0, -1)), texto);
  // VAPID
  const v = await wp.gerarChavesVapid();
  const cab = await wp.cabecalhoVapid("https://fcm.googleapis.com/fcm/send/x", v.publica, v.privadaJwk, "https://exemplo.invalid/");
  const [, jwt, k] = cab.match(/^vapid t=([^,]+), k=(.+)$/); const [h, p, sig] = jwt.split(".");
  const pub = await s.importKey("raw", wp.b64u.dec(k), {name:"ECDSA", namedCurve:"P-256"}, false, ["verify"]);
  assert.ok(await s.verify({name:"ECDSA", hash:"SHA-256"}, pub, wp.b64u.dec(sig), te.encode(h + "." + p)));
  assert.equal(JSON.parse(Buffer.from(p, "base64url").toString()).aud, "https://fcm.googleapis.com");
});

// ----- tela de Notificações no app (navegador simulado) -----
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
test.after(encerrar);

async function simularPush(page){
  await page.route(/functions\/v1\/notificacoes/, r => {
    const corpo = r.request().postData();
    r.fulfill({contentType:"application/json", body: corpo && corpo.includes("teste") ? '{"enviados":1}' : JSON.stringify({publica: "B" + "A".repeat(86)})});
  });
  await page.evaluate(() => {
    let perm = "default", sub = null;
    window.PushManager = function(){};
    window.Notification = {get permission(){ return perm; }, requestPermission: async () => (perm = "granted")};
    const pushManager = {
      getSubscription: async () => sub,
      subscribe: async o => (sub = {options:o, unsubscribe: async () => { sub = null; }, endpoint:"https://push.exemplo/abc",
        toJSON: () => ({endpoint:"https://push.exemplo/abc", keys:{p256dh:"chave", auth:"segredo"}})})
    };
    Object.defineProperty(navigator, "serviceWorker", {configurable:true, value:{ready: Promise.resolve({pushManager})}});
  });
}

test("notificações: escolhe horário e antecedência, liga o aparelho e envia teste", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await simularPush(page);
  await page.evaluate(() => abrirNotificacoes());
  await page.waitForTimeout(200);
  assert.match(await texto(page, "#ntEstado"), /ainda não recebe/);
  await page.selectOption("#ntHora", "20");
  await page.selectOption("#ntAnt", "3");
  await page.click("#ntSalvar");
  await page.waitForTimeout(300);
  assert.equal(await texto(page, "#ntMsg"), "✓ Salvo. Você vai receber o aviso às 20h, a partir de 3 dias antes.");
  assert.match(await texto(page, "#ntEstado"), /Este aparelho recebe/);
  const o = (await ops(page)).filter(x => x[0] === "upsert");
  const insc = o.find(x => x[1] === "push_inscricoes")[2], pref = o.find(x => x[1] === "notif_prefs")[2];
  assert.equal(insc.endpoint, "https://push.exemplo/abc");
  assert.equal(insc.p256dh, "chave");
  assert.deepEqual([pref.ativo, pref.hora, pref.antecedencia], [true, 20, 3]);
  assert.ok(await page.isVisible("#ntTeste"));
  await page.click("#ntTeste");
  await page.waitForTimeout(200);
  assert.match(await texto(page, "#ntMsg"), /enviado para 1 aparelho/);
  assert.deepEqual(erros, []);
  await fechar();
});

test("notificações: desligar só guarda a preferência, sem pedir permissão", async () => {
  const {page, fechar} = await abrir(dadosExemplo());
  await simularPush(page);
  await page.evaluate(() => abrirNotificacoes());
  await page.uncheck("#ntAtivo");
  await page.click("#ntSalvar");
  await page.waitForTimeout(200);
  assert.equal(await texto(page, "#ntMsg"), "✓ Avisos desligados.");
  const o = (await ops(page)).filter(x => x[0] === "upsert");
  assert.ok(!o.some(x => x[1] === "push_inscricoes"));
  assert.equal(o.find(x => x[1] === "notif_prefs")[2].ativo, false);
  await fechar();
});

test("convite: aparece uma vez para quem não configurou; 'Ligar avisos' abre a configuração", async () => {
  const seed = dadosExemplo(); seed.__convite = true;
  const {page, erros, fechar} = await abrir(seed);
  await simularPush(page); await page.evaluate(() => convidarNotif()); await page.waitForTimeout(2300);
  assert.ok(await page.isVisible("#nvOverlay"));
  assert.match(await texto(page, ".nvexemplo"), /vence 27\/11/);
  await page.click("#nvLigar");
  await page.waitForTimeout(200);
  assert.ok(!(await page.isVisible("#nvOverlay")));
  assert.ok(await page.isVisible("#ntOverlay"));
  assert.equal(await page.evaluate(() => localStorage.getItem("notif-convite-u1")), "1");
  assert.deepEqual(erros, []);
  await fechar();
});

test("convite: não aparece para quem já configurou; 'Agora não' guarda a escolha", async () => {
  const seed = dadosExemplo(); seed.__convite = true; seed.tables.notif_prefs = [{user_id:"u1", ativo:false, hora:9, antecedencia:1}];
  let r = await abrir(seed);
  await simularPush(r.page); await r.page.evaluate(() => loadNotifPrefs()); await r.page.waitForTimeout(2300);
  assert.ok(!(await r.page.isVisible("#nvOverlay")));
  await r.fechar();
  const seed2 = dadosExemplo(); seed2.__convite = true;
  r = await abrir(seed2);
  await simularPush(r.page); await r.page.evaluate(() => convidarNotif()); await r.page.waitForTimeout(2300);
  await r.page.click("#nvDepois");
  assert.ok(!(await r.page.isVisible("#nvOverlay")));
  assert.equal(await r.page.evaluate(() => localStorage.getItem("notif-convite-u1")), "1");
  await r.fechar();
});

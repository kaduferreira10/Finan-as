// Importar extrato OFX/CSV
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "extratos-"));
const ofx = "OFXHEADER:100\nCHARSET:1252\n<OFX><BANKTRANLIST>\n<STMTTRN><DTPOSTED>20261124<TRNAMT>-87.45<MEMO>SUPERMERCADO SÃO JOÃO\n</STMTTRN>\n<STMTTRN><DTPOSTED>20261123<TRNAMT>-32,90<MEMO>IFOOD *RESTAURANTE\n</STMTTRN>\n<STMTTRN><DTPOSTED>20261118<TRNAMT>-260.00<MEMO>Transporte\n</STMTTRN>\n</BANKTRANLIST></OFX>\n";
fs.writeFileSync(path.join(pasta, "extrato.ofx"), Buffer.from(ofx, "latin1"));
fs.writeFileSync(path.join(pasta, "nubank.csv"), "date,title,amount\n2026-11-21,Uber *Trip,23.50\n2026-11-15,Pagamento recebido,-500.00\n");
fs.writeFileSync(path.join(pasta, "conta.csv"), '﻿Data;Histórico;Valor\n02/11/2026;"PIX ENVIADO, JOÃO";-1.234,56\n');

test("OFX em Latin-1: acentos, categorias e repetidos", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#menuBtn"); await page.click("#impBtn");
  await page.setInputFiles("#imArq", path.join(pasta, "extrato.ofx")); await page.waitForTimeout(200);
  const linhas = await page.$$eval("#imList .imrow", x => x.map(r => [r.querySelector(".d").textContent, r.querySelector("select").value, r.querySelector("input").checked]));
  assert.deepEqual(linhas, [["SUPERMERCADO SÃO JOÃO","Mercado",true],["IFOOD *RESTAURANTE","Alimentação",true],["Transporte","Outros",false]]);
  await page.click("#imOk"); await page.waitForTimeout(200);
  assert.equal((await ops(page)).filter(o => o[0] === "insert" && o[1] === "lancamentos").length, 2);
  assert.deepEqual(erros, []); await fechar();
});

test("CSV do Nubank e de conta com ; e 1.234,56", async () => {
  const {page, fechar} = await abrir(dadosExemplo());
  await page.click("#menuBtn"); await page.click("#impBtn");
  await page.setInputFiles("#imArq", path.join(pasta, "nubank.csv")); await page.waitForTimeout(200);
  assert.match(await texto(page, "#imList"), /Uber \*Trip.*− R\$ 23,50.*Pagamento recebido.*\+ R\$ 500,00/);
  await page.click("#imCancel"); await page.click("#menuBtn"); await page.click("#impBtn");
  await page.setInputFiles("#imArq", path.join(pasta, "conta.csv")); await page.waitForTimeout(200);
  assert.match(await texto(page, "#imList"), /PIX ENVIADO, JOÃO.*− R\$ 1\.234,56/);
  await fechar();
});

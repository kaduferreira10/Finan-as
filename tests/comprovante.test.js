// Foto do comprovante
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, encerrar, dadosExemplo, texto, ops } = require("./helpers");
after(encerrar);
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("anexar comprovante ao salvar, mostrar 📎 e remover", async () => {
  const {page, erros, fechar} = await abrir(dadosExemplo());
  await page.click("#tabs [data-v=mes]"); await page.click("#addBtn");
  await page.fill("#valor", "30"); await page.fill("#data", "2026-11-26"); await page.fill("#descricao", "Farmácia");
  await page.setInputFiles("#compArq", {name:"nota.png", mimeType:"image/png", buffer:PNG});
  assert.match(await texto(page, "#compNome"), /nota\.png \(será enviado ao salvar\)/);
  await page.click("#saveBtn");
  await page.waitForFunction(() => window.__ops.some(x => x[0] === "update" && x[1] === "lancamentos" && x[2].comprovante));
  const o = await ops(page);
  const up = o.find(x => x[0] === "upload");
  assert.equal(up[1], "comprovantes"); assert.match(up[2], /^u1\/.+\.png$/);
  assert.ok(o.some(x => x[0] === "update" && x[1] === "lancamentos" && x[2].comprovante === up[2]));
  assert.match(await texto(page, "#toast"), /Lançamento salvo/);
  const item = page.locator("#list .item", {hasText:"Farmácia"});
  await item.locator(".tag.comp").waitFor({timeout: 3000}).catch(() => {});
  assert.equal(await item.locator(".tag.comp").count(), 1);
  await item.click();
  assert.ok(await page.isVisible("#compTem"));
  await page.click("#compRem");
  await page.waitForFunction(() => window.__ops.some(x => x[0] === "remove"));
  assert.ok((await ops(page)).some(x => x[0] === "remove" && x[2][0] === up[2]));
  assert.ok(await page.isVisible("#compAdd"));
  assert.deepEqual(erros, []); await fechar();
});

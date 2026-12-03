// Arquivos do app: tudo o que o index.html carrega existe e está na lista do service worker (para funcionar offline)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const raiz = path.resolve(__dirname, "..");

test("index.html, arquivos e service worker estão de acordo", () => {
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  const locais = [...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => m[1]);
  assert.ok(locais.length >= 13, "esperava o CSS e os arquivos JS");
  locais.forEach(f => assert.ok(fs.existsSync(path.join(raiz, f)), "arquivo não existe: " + f));
  const sw = fs.readFileSync(path.join(raiz, "sw.js"), "utf8");
  locais.forEach(f => assert.ok(sw.includes('"./' + f + '"'), "falta no sw.js: " + f));
});

test("manifest tem os atalhos do ícone", () => {
  const m = JSON.parse(fs.readFileSync(path.join(raiz, "manifest.json"), "utf8"));
  assert.deepEqual(m.shortcuts.map(s => s.url), ["./?acao=lancar", "./?acao=contas", "./?acao=importar"]);
});

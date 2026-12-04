// Salduu+ — notificações de contas a vencer (Web Push)
// GET  ?acao=chave          → chave pública VAPID (para o navegador se inscrever)
// POST {acao:"teste"}       → envia um aviso de teste para os aparelhos de quem chamou (precisa estar logado)
// POST {acao:"enviar"}      → rotina de hora em hora (pg_cron); só com o token da rotina
import { gerarChavesVapid, enviarPush } from "./webpush.mjs";
import { montarAviso } from "./regras.mjs";

const BASE = Deno.env.get("SUPABASE_URL")!, SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CONTATO = "https://kaduferreira10.github.io/Finan-as/";
const CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS"};
const resposta = (d: unknown, status = 200) => new Response(JSON.stringify(d), {status, headers: {...CORS, "Content-Type": "application/json"}});

async function rest(caminho: string, init: RequestInit = {}) {
  const r = await fetch(`${BASE}/rest/v1/${caminho}`, {...init, headers: {apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, "Content-Type": "application/json", ...(init.headers || {})}});
  if (!r.ok) throw new Error(`banco ${r.status}: ${await r.text()}`);
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
// chaves VAPID: geradas aqui na primeira vez e guardadas na tabela push_config (só o servidor lê)
async function configuracao() {
  let [c] = await rest("push_config?id=eq.1&select=*");
  if (!c || !c.vapid_publica) {
    const k = await gerarChavesVapid();
    if (!c) await rest("push_config", {method: "POST", headers: {Prefer: "resolution=ignore-duplicates"}, body: JSON.stringify({id: 1})});
    await rest("push_config?id=eq.1&vapid_publica=is.null", {method: "PATCH", body: JSON.stringify({vapid_publica: k.publica, vapid_privada: k.privadaJwk})});
    [c] = await rest("push_config?id=eq.1&select=*");
  }
  return c;
}
const iguais = (a: string, b: string) => { if (!a || !b || a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
const lista = (ids: string[]) => `(${ids.map(encodeURIComponent).join(",")})`;

async function enviarPara(userIds: string[], mensagens: Map<string, unknown>, cfg: any) {
  const insc = userIds.length ? await rest(`push_inscricoes?user_id=in.${lista(userIds)}&select=id,user_id,endpoint,p256dh,auth`) : [];
  const vapid = {publica: cfg.vapid_publica, privadaJwk: cfg.vapid_privada, contato: CONTATO};
  let enviados = 0, removidos = 0, falhas = 0;
  await Promise.all(insc.map(async (i: any) => {
    const msg = mensagens.get(i.user_id); if (!msg) return;
    try {
      const status = await enviarPush(i, msg, vapid);
      if (status === 404 || status === 410) { await rest(`push_inscricoes?id=eq.${i.id}`, {method: "DELETE"}); removidos++; }
      else if (status >= 200 && status < 300) { enviados++; await rest(`push_inscricoes?id=eq.${i.id}`, {method: "PATCH", body: JSON.stringify({ultimo_envio: new Date().toISOString()})}); }
      else falhas++;
    } catch (_) { falhas++; }
  }));
  return {aparelhos: insc.length, enviados, removidos, falhas};
}

async function rotina(cfg: any) {
  const quem: {user_id: string, antecedencia: number, hoje: string}[] = await rest("rpc/usuarios_para_avisar", {method: "POST", body: "{}"});
  if (!quem.length) return {usuarios: 0};
  const ids = quem.map(q => q.user_id), menorHoje = quem.map(q => q.hoje).sort()[0];
  const desde = new Date(new Date(menorHoje + "T12:00:00Z").getTime() - 100 * 864e5).toISOString().slice(0, 10);
  const [contas, cartoes, pagas, compras] = await Promise.all([
    rest(`contas?user_id=in.${lista(ids)}&paga=eq.false&select=user_id,descricao,valor,vencimento`),
    rest(`cartoes?user_id=in.${lista(ids)}&select=id,user_id,nome,fechamento,vencimento`),
    rest(`faturas_pagas?user_id=in.${lista(ids)}&select=user_id,cartao_id,mes`),
    rest(`lancamentos?user_id=in.${lista(ids)}&cartao_id=not.is.null&tipo=eq.saida&data=gte.${desde}&select=user_id,cartao_id,valor,data`)]);
  const mensagens = new Map<string, unknown>();
  for (const q of quem) {
    const de = (arr: any[]) => arr.filter(x => x.user_id === q.user_id);
    const aviso = montarAviso({hoje: q.hoje, antecedencia: q.antecedencia, contas: de(contas), cartoes: de(cartoes), faturasPagas: de(pagas), compras: de(compras)});
    if (aviso) mensagens.set(q.user_id, aviso);
  }
  const r = await enviarPara([...mensagens.keys()], mensagens, cfg);
  // marca o dia como avisado (mesmo sem contas), para não repetir na mesma data
  for (const q of quem) await rest(`notif_prefs?user_id=eq.${q.user_id}`, {method: "PATCH", body: JSON.stringify({ultimo_aviso: q.hoje})});
  return {usuarios: quem.length, comAviso: mensagens.size, ...r};
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers: CORS});
  try {
    const cfg = await configuracao();
    const corpo = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const acao = new URL(req.url).searchParams.get("acao") || corpo.acao || "chave";
    if (acao === "chave") return resposta({publica: cfg.vapid_publica});
    if (acao === "enviar") {
      if (!iguais(req.headers.get("x-rotina") || "", cfg.token_rotina)) return resposta({erro: "não autorizado"}, 401);
      return resposta(await rotina(cfg));
    }
    if (acao === "teste") {
      const u = await fetch(`${BASE}/auth/v1/user`, {headers: {apikey: SERVICO, Authorization: req.headers.get("Authorization") || ""}});
      if (!u.ok) return resposta({erro: "faça login"}, 401);
      const {id} = await u.json();
      const msg = {titulo: "🔔 Notificações ligadas!", corpo: "É assim que o Salduu+ vai avisar sobre as contas a vencer.", url: "./?acao=contas", tag: "teste"};
      return resposta(await enviarPara([id], new Map([[id, msg]]), cfg));
    }
    return resposta({erro: "ação desconhecida"}, 400);
  } catch (e) {
    console.error(e);
    return resposta({erro: "falha interna"}, 500);
  }
});

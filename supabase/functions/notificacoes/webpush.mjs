// Web Push sem dependências: VAPID (RFC 8292) + criptografia aes128gcm (RFC 8291) só com WebCrypto.
// Funciona igual no Deno (Supabase Edge Functions) e no Node (usado nos testes).
const te = new TextEncoder();
export const b64u = {
  enc(buf){ let s = ""; new Uint8Array(buf).forEach(b => s += String.fromCharCode(b)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  dec(str){ const s = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4)); return Uint8Array.from(s, c => c.charCodeAt(0)); }
};
const junta = (...partes) => { const n = partes.reduce((t, p) => t + p.length, 0), out = new Uint8Array(n); let o = 0; for(const p of partes){ out.set(p, o); o += p.length; } return out; };
const hkdf = async (salt, ikm, info, bytes) => {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF", hash:"SHA-256", salt, info}, k, bytes * 8));
};

// par de chaves VAPID (o público vai para o navegador; o privado fica só no servidor)
export async function gerarChavesVapid(){
  const par = await crypto.subtle.generateKey({name:"ECDSA", namedCurve:"P-256"}, true, ["sign", "verify"]);
  return { publica: b64u.enc(await crypto.subtle.exportKey("raw", par.publicKey)), privadaJwk: await crypto.subtle.exportKey("jwk", par.privateKey) };
}

// cabeçalho Authorization do VAPID para o serviço de push do endpoint
export async function cabecalhoVapid(endpoint, publica, privadaJwk, contato){
  const chave = await crypto.subtle.importKey("jwk", privadaJwk, {name:"ECDSA", namedCurve:"P-256"}, false, ["sign"]);
  const cab = b64u.enc(te.encode(JSON.stringify({typ:"JWT", alg:"ES256"})));
  const corpo = b64u.enc(te.encode(JSON.stringify({aud:new URL(endpoint).origin, exp:Math.floor(Date.now()/1000) + 12*3600, sub:contato})));
  const assinatura = await crypto.subtle.sign({name:"ECDSA", hash:"SHA-256"}, chave, te.encode(cab + "." + corpo));   // r||s (64 bytes), como o JWT pede
  return `vapid t=${cab}.${corpo}.${b64u.enc(assinatura)}, k=${publica}`;
}

// criptografa a mensagem para um aparelho (chaves p256dh e auth que o navegador entregou na inscrição)
export async function criptografar(texto, p256dh, auth){
  const uaPublica = b64u.dec(p256dh), segredo = b64u.dec(auth);
  const efemera = await crypto.subtle.generateKey({name:"ECDH", namedCurve:"P-256"}, true, ["deriveBits"]);
  const asPublica = new Uint8Array(await crypto.subtle.exportKey("raw", efemera.publicKey));
  const uaChave = await crypto.subtle.importKey("raw", uaPublica, {name:"ECDH", namedCurve:"P-256"}, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH", public:uaChave}, efemera.privateKey, 256));
  const ikm = await hkdf(segredo, ecdh, junta(te.encode("WebPush: info\0"), uaPublica, asPublica), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sal, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const chaveAes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM", iv:nonce}, chaveAes, junta(te.encode(texto), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]);   // tamanho do registro: 4096
  return junta(sal, rs, new Uint8Array([asPublica.length]), asPublica, cifrado);
}

// envia; devolve o status HTTP (201 = entregue ao serviço; 404/410 = inscrição não existe mais)
export async function enviarPush(inscricao, mensagem, vapid, fetchFn = fetch){
  const corpo = await criptografar(JSON.stringify(mensagem), inscricao.p256dh, inscricao.auth);
  const r = await fetchFn(inscricao.endpoint, {method:"POST", body:corpo, headers:{
    "Authorization": await cabecalhoVapid(inscricao.endpoint, vapid.publica, vapid.privadaJwk, vapid.contato),
    "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", "TTL": "86400", "Urgency": "normal"}});
  return r.status;
}

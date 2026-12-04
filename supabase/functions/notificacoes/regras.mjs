// Regras do aviso diário: quais contas e faturas entram e o texto da notificação.
// Sem dependências, para rodar no Deno (Edge Function) e nos testes (Node).
const pad = n => String(n).padStart(2, "0");
const diasNoMes = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();            // m = 1..12
const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMes = (mk, n) => { const [y, m] = mk.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const brl = v => "R$ " + v.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const dm = iso => iso.slice(8, 10) + "/" + iso.slice(5, 7);

// mesma regra do app: mês (AAAA-MM) do vencimento da fatura em que a compra cai
export function faturaMes(c, iso){
  const [y, m, d] = iso.split("-").map(Number);
  const F = Math.min(c.fechamento, diasNoMes(y, m));
  let fm = d <= F ? m - 1 : m;
  if(c.vencimento <= c.fechamento) fm += 1;
  return new Date(Date.UTC(y, fm, 1)).toISOString().slice(0, 7);
}
const vencFatura = (c, mk) => { const [y, m] = mk.split("-").map(Number); return `${mk}-${pad(Math.min(c.vencimento, diasNoMes(y, m)))}`; };

// dados: {hoje, antecedencia, contas:[{descricao, valor, vencimento}], cartoes:[{id, nome, fechamento, vencimento}],
//         faturasPagas:[{cartao_id, mes}], compras:[{cartao_id, valor, data}]}
// devolve null (nada a avisar) ou {titulo, corpo, url, tag}
export function montarAviso(dados){
  const {hoje, antecedencia} = dados, limite = somaDias(hoje, antecedencia), desde = somaDias(hoje, -60);
  const itens = (dados.contas || [])
    .filter(c => c.vencimento >= desde && c.vencimento <= limite)
    .map(c => ({nome: c.descricao || "Conta", valor: Number(c.valor), venc: c.vencimento}));
  const pagas = new Set((dados.faturasPagas || []).map(f => f.cartao_id + "|" + f.mes));
  for(const c of dados.cartoes || []){
    for(const k of [-2, -1, 0, 1]){
      const mk = addMes(hoje.slice(0, 7), k), venc = vencFatura(c, mk);
      if(pagas.has(c.id + "|" + mk) || venc < desde || venc > limite) continue;
      const total = (dados.compras || []).filter(x => x.cartao_id === c.id && faturaMes(c, x.data) === mk).reduce((s, x) => s + Number(x.valor), 0);
      if(total > 0) itens.push({nome: "Fatura " + c.nome, valor: Math.round(total * 100) / 100, venc});
    }
  }
  if(!itens.length) return null;
  itens.sort((a, b) => a.venc.localeCompare(b.venc) || b.valor - a.valor);
  const atrasadas = itens.filter(i => i.venc < hoje), proximas = itens.filter(i => i.venc >= hoje);
  const quando = v => v === hoje ? "hoje" : v === somaDias(hoje, 1) ? "amanhã" : "dia " + dm(v);
  let titulo;
  if(proximas.length){
    const ultimo = proximas[proximas.length - 1].venc, mesmoDia = proximas.every(i => i.venc === proximas[0].venc);
    titulo = proximas.length === 1 ? `${proximas[0].nome} vence ${quando(proximas[0].venc)}`
      : mesmoDia ? `${proximas.length} contas vencem ${quando(ultimo)}` : `${proximas.length} contas vencem até ${quando(ultimo)}`;
    if(atrasadas.length) titulo += ` · ${atrasadas.length} atrasada${atrasadas.length > 1 ? "s" : ""}`;
  } else titulo = atrasadas.length === 1 ? `${atrasadas[0].nome} está atrasada` : `${atrasadas.length} contas atrasadas`;
  const total = itens.reduce((s, i) => s + i.valor, 0);
  const lista = itens.slice(0, 3).map(i => `${i.nome} ${brl(i.valor)}`).join(" · ") + (itens.length > 3 ? ` · +${itens.length - 3}` : "");
  return {titulo, corpo: itens.length > 1 ? `${lista} · Total ${brl(total)}` : `${lista} · ${itens[0].venc < hoje ? "venceu" : "vence"} ${dm(itens[0].venc)}`, url: "./?acao=contas", tag: "contas-" + hoje};
}

// ----- modo demonstração -----
// "Ver demonstração" no login: o app inteiro funcionando com dados de exemplo guardados só na memória do navegador.
// Nada vai para o Supabase; ao sair (ou recarregar), tudo some.
let modoDemo = false;
function clienteMemoria(tabelas, usuario){
  const db = tabelas, uid = () => (crypto.randomUUID ? crypto.randomUUID() : "d" + Math.random().toString(36).slice(2));
  const tab = t => (db[t] = db[t] || []);
  function query(table){
    let op = "select", body = null, single = false, maybe = false, filtros = [], ordem = null, faixa = null, onConflict = null;
    const q = {
      select(){ return q; }, insert(b){ op = "insert"; body = b; return q; }, update(b){ op = "update"; body = b; return q; },
      upsert(b, o){ op = "upsert"; body = b; onConflict = o && o.onConflict; return q; }, delete(){ op = "delete"; return q; },
      eq(c, v){ filtros.push(r => r[c] === v); return q; }, neq(c, v){ filtros.push(r => r[c] !== v); return q; },
      in(c, vs){ filtros.push(r => vs.includes(r[c])); return q; }, gte(c, v){ filtros.push(r => r[c] >= v); return q; },
      lte(c, v){ filtros.push(r => r[c] <= v); return q; }, is(c, v){ filtros.push(r => (r[c] ?? null) === v); return q; },
      order(c){ ordem = c; return q; }, range(a, b){ faixa = [a, b]; return q; },
      single(){ single = true; return q; }, maybeSingle(){ single = true; maybe = true; return q; },
      then(ok, fail){ return Promise.resolve().then(run).then(ok, fail); }
    };
    const casa = r => filtros.every(f => f(r));
    function run(){
      const rows = tab(table); let out;
      if(op === "select"){ out = rows.filter(casa); if(ordem) out = out.slice().sort((a, b) => String(a[ordem] ?? "").localeCompare(String(b[ordem] ?? ""))); if(faixa) out = out.slice(faixa[0], faixa[1] + 1); }
      else if(op === "insert"){ out = [].concat(body).map(b => Object.assign({id:uid(), user_id:usuario.id, criado_em:new Date().toISOString()}, b)); out.forEach(r => rows.push(r)); }
      else if(op === "update"){ out = rows.filter(casa); out.forEach(r => Object.assign(r, body)); }
      else if(op === "delete"){ out = rows.filter(casa); db[table] = rows.filter(r => !casa(r)); }
      else { const ch = (onConflict || "id").split(","); out = [].concat(body).map(b => { const ex = rows.find(r => ch.every(k => r[k] === b[k])); if(ex) return Object.assign(ex, b); const n = Object.assign({id:uid()}, b); rows.push(n); return n; }); }
      out = JSON.parse(JSON.stringify(out));
      if(single) return maybe && !out.length ? {data:null, error:null} : {data:out[0] ?? null, error:out.length ? null : {message:"não encontrado"}};
      return {data:out, error:null};
    }
    return q;
  }
  return {
    from: query,
    auth: {
      onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; },
      async getSession(){ return {data:{session:{user:usuario}}}; },
      async updateUser(b){ if(b.data) Object.assign(usuario.user_metadata, b.data); return {data:{user:JSON.parse(JSON.stringify(usuario))}, error:null}; },
      async signOut(){ return {error:null}; }
    },
    storage: { from: () => ({ async upload(path){ return {data:{path}, error:null}; }, async remove(){ return {data:null, error:null}; },
      async createSignedUrl(){ return {data:null, error:{message:"Comprovantes não ficam guardados na demonstração."}}; } }) }
  };
}
// dados de exemplo dos últimos 6 meses (até hoje)
function dadosDemo(usuario){
  const hoje = new Date(), mkHoje = monthKey(hoje), L = [], u = usuario.id;
  const novo = (data, tipo, valor, categoria, descricao, necessidade, extra) =>
    L.push(Object.assign({id:"dm"+L.length, user_id:u, tipo, valor, data, categoria, descricao, necessidade: tipo === "saida" ? (necessidade || "muito") : null, obs:"", criado_em:data}, extra || {}));
  const recs = [
    {id:"dr1", user_id:u, tipo:"entrada", valor:4200, descricao:"Salário", categoria:"Salário", necessidade:null, dia:5, inicio:addMesMk(mkHoje, -5), ativo:true, pulados:[]},
    {id:"dr2", user_id:u, tipo:"saida", valor:1300, descricao:"Aluguel", categoria:"Moradia", necessidade:"muito", dia:10, inicio:addMesMk(mkHoje, -5), ativo:true, pulados:[]},
    {id:"dr3", user_id:u, tipo:"saida", valor:44.9, descricao:"Streaming", categoria:"Assinaturas", necessidade:"pouco", dia:15, inicio:addMesMk(mkHoje, -5), ativo:true, pulados:[]}];
  const gastos = [["Mercado","Mercado do mês",0.17,"muito",8],["Alimentação","iFood",0.04,"pouco",12],["Transporte","Combustível",0.07,"muito",14],
    ["Lazer","Cinema e lanche",0.04,"nao",18],["Contas (luz, água, internet)","Luz",0.035,"muito",20],["Compras","Loja online",0.05,"nao",22],["Saúde","Farmácia",0.02,"muito",24]];
  for(let k=5; k>=0; k--){
    const mk = addMesMk(mkHoje, -k), atual = k===0, fator = [1, 1.15, .9, 1.05, .95, 1][5-k];
    const dentro = d => !atual || d <= hoje.getDate();
    recs.forEach(r => { const d = diaNoMes(mk, r.dia); if(dentro(d)) novo(`${mk}-${pad(d)}`, r.tipo, r.valor, r.categoria, r.descricao, r.necessidade, {recorrente_id:r.id, recorrente_mes:mk}); });
    if(k % 2 === 0 && dentro(16)) novo(`${mk}-16`, "entrada", 650, "Ganho extra — Freelance", "Freela de design");
    gastos.forEach(([c, desc, f, n, d]) => { if(dentro(d)) novo(`${mk}-${pad(diaNoMes(mk, d))}`, "saida", Math.round(4200*f*fator*100)/100, c, desc, n); });
  }
  const cartao = {id:"dk1", user_id:u, nome:"Cartão roxo", fechamento:3, vencimento:10, limite:4000};
  const compra = addMesMk(mkHoje, -1);
  [1,2,3].forEach(p => novo(`${addMesMk(compra, p-1)}-${pad(diaNoMes(addMesMk(compra, p-1), 12))}`, "saida", 266.66 + (p===3 ? .02 : 0), "Compras", `Fone de ouvido (${p}/3)`, "pouco", {cartao_id:"dk1", parcela:p, parcelas:3, grupo:"dg1"}));
  // contas vencendo daqui a alguns dias (dentro do mês)
  const fimMes = new Date(hoje.getFullYear(), hoje.getMonth()+1, 0).getDate();
  const venc = n => `${mkHoje}-${pad(Math.min(fimMes, hoje.getDate()+n))}`;
  const pagas = [-3,-2,-1,0].map(k=>({user_id:u, cartao_id:"dk1", mes:addMesMk(mkHoje, k)}));
  return {
    assinantes:[{user_id:u, ativo:true}],
    lancamentos: L.filter(l => l.data <= todayISO() || l.cartao_id),
    recorrentes: recs, cartoes:[cartao], faturas_pagas:pagas,
    contas:[{id:"dc1", user_id:u, descricao:"Internet", para:"Operadora", valor:99.9, vencimento:venc(3), paga:false},
            {id:"dc2", user_id:u, descricao:"Parcela do celular", para:"Loja", valor:150, vencimento:venc(9), paga:false, parcela:4, parcelas:10},
            {id:"dc3", user_id:u, descricao:"Condomínio", para:"Prédio", valor:320, vencimento:`${mkHoje}-01`, paga:true}],
    previsoes:[{user_id:u, mes:"padrao", valor:4200}],
    planos:[{id:"dp1", user_id:u, titulo:"Viagem de férias", tipo:"viagem", onde:"Nordeste", valor_alvo:5000, guardado:3100, modo:"mensal", mensal:400, criado_em:addMesMk(mkHoje,-5)+"-01"},
            {id:"dp2", user_id:u, titulo:"Reserva de emergência", tipo:"reserva", valor_alvo:12000, guardado:3600, modo:"mensal", mensal:500, criado_em:addMesMk(mkHoje,-5)+"-01"},
            {id:"dp3", user_id:u, titulo:"Bicicleta", tipo:"compra", valor_alvo:1200, guardado:1200, modo:"mensal", mensal:200, criado_em:addMesMk(mkHoje,-6)+"-01", concluido_em:addMesMk(mkHoje,-1)+"-20T12:00:00Z"}],
    orcamentos:[{id:"do1", user_id:u, categoria:"Mercado", limite:750}, {id:"do2", user_id:u, categoria:"Lazer", limite:150}],
    categorias:[]
  };
}
function entrarDemo(){
  const usuario = {id:"demo", email:"demonstracao@salduu", user_metadata:{nome:"Visitante", sobrenome:""}};
  modoDemo = true;
  sb = clienteMemoria(dadosDemo(usuario), usuario);
  lastUser = usuario.id;
  try{ localStorage.setItem(`retro-demo-${addMesMk(monthKey(new Date()), -1)}`, "1"); localStorage.setItem("passos-demo", "1"); }catch(e){}
  $("demoBar").style.display = "";
  onSession({user:usuario});
}
function sairDemo(){ location.replace(location.pathname); }

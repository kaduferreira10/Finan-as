// Simulação do supabase-js para os testes (substitui a biblioteca carregada do CDN).
// Os dados ficam em memória: window.__SEED define as tabelas e o usuário; window.__ops registra cada gravação.
(function(){
  const seed = window.__SEED || {};
  const db = JSON.parse(JSON.stringify(seed.tables || {}));
  const user = seed.user === null ? null : Object.assign({id:"u1", email:"cliente@exemplo.com", user_metadata:{}}, seed.user || {});
  window.__db = db; window.__ops = [];
  const uid = () => "id-" + Math.random().toString(36).slice(2, 10);
  const tab = t => (db[t] = db[t] || []);

  function query(table){
    let op = "select", body = null, single = false, maybe = false, filtros = [], ordem = null, faixa = null, onConflict = null;
    const q = {
      select(){ return q; },
      insert(b){ op = "insert"; body = b; return q; },
      update(b){ op = "update"; body = b; return q; },
      upsert(b, o){ op = "upsert"; body = b; onConflict = o && o.onConflict; return q; },
      delete(){ op = "delete"; return q; },
      eq(c, v){ filtros.push(r => r[c] === v); return q; },
      neq(c, v){ filtros.push(r => r[c] !== v); return q; },
      in(c, vs){ filtros.push(r => vs.includes(r[c])); return q; },
      gte(c, v){ filtros.push(r => r[c] >= v); return q; },
      lte(c, v){ filtros.push(r => r[c] <= v); return q; },
      is(c, v){ filtros.push(r => (r[c] ?? null) === v); return q; },
      order(c){ ordem = c; return q; },
      range(a, b){ faixa = [a, b]; return q; },
      single(){ single = true; return q; },
      maybeSingle(){ single = true; maybe = true; return q; },
      then(ok, fail){ return Promise.resolve().then(run).then(ok, fail); }
    };
    const casa = r => filtros.every(f => f(r));
    function run(){
      if(seed.falhar && seed.falhar[table + ":" + op]) return {data:null, error:{message:seed.falhar[table + ":" + op], status:500}};
      const rows = tab(table);
      let out;
      if(op === "select"){
        out = rows.filter(casa);
        if(ordem) out = out.slice().sort((a, b) => String(a[ordem] ?? "").localeCompare(String(b[ordem] ?? "")));
        if(faixa) out = out.slice(faixa[0], faixa[1] + 1);
      } else if(op === "insert"){
        out = [].concat(body).map(b => Object.assign({id:uid(), user_id:user && user.id, criado_em:new Date().toISOString()}, b));
        out.forEach(r => { rows.push(r); window.__ops.push(["insert", table, r]); });
      } else if(op === "update"){
        out = rows.filter(casa); out.forEach(r => Object.assign(r, body)); window.__ops.push(["update", table, body, out.map(r => r.id)]);
      } else if(op === "delete"){
        out = rows.filter(casa); db[table] = rows.filter(r => !casa(r)); window.__ops.push(["delete", table, out.map(r => r.id ?? r)]);
      } else if(op === "upsert"){
        const chaves = (onConflict || "id").split(",");
        out = [].concat(body).map(b => { const ex = rows.find(r => chaves.every(k => r[k] === b[k]));
          if(ex){ Object.assign(ex, b); return ex; } const n = Object.assign({id:uid()}, b); rows.push(n); return n; });
        window.__ops.push(["upsert", table, body]);
      }
      out = JSON.parse(JSON.stringify(out));
      if(single) return maybe && !out.length ? {data:null, error:null} : {data:out[0] ?? null, error:out.length ? null : {message:"not found"}};
      return {data:out, error:null};
    }
    return q;
  }

  window.supabase = {createClient: () => ({
    from: query,
    auth: {
      onAuthStateChange(cb){ setTimeout(() => cb(user ? "INITIAL_SESSION" : "SIGNED_OUT", user ? {user} : null), 5); return {data:{subscription:{unsubscribe(){}}}}; },
      async getSession(){ return {data:{session: user ? {user} : null}}; },
      async updateUser(b){ window.__ops.push(["updateUser", b]); if(b.data) Object.assign(user.user_metadata, b.data); return {data:{user:JSON.parse(JSON.stringify(user))}, error:null}; },
      async signOut(){ return {error:null}; },
      async signInWithPassword(){ return {error:seed.loginErro ? {message:"Invalid login credentials"} : null}; },
      async resetPasswordForEmail(){ return {error:seed.resetErro || null}; },
      async signUp(b){ window.__ops.push(["signUp", b]); return {data:{user:{id:"novo", identities:[{}]}, session:null}, error:null}; }
    },
    storage: { from: bucket => ({
      async upload(path, file){ window.__ops.push(["upload", bucket, path, file && file.size]); return {data:{path}, error:null}; },
      async remove(paths){ window.__ops.push(["remove", bucket, paths]); return {data:null, error:null}; },
      async createSignedUrl(path){ return {data:{signedUrl:"data:image/png;base64,iVBORw0KGgo="}, error:null}; }
    })}
  })};
})();

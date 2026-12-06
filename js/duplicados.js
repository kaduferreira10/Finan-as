// ----- aviso de gasto em dobro (conta a pagar × lançamento fixo × lançamento manual) -----
// Ex.: o aluguel cadastrado como fixo E como conta a pagar entra duas vezes no mês.
const palavraChave = s => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !["conta", "pagamento", "parcela"].includes(w))[0] || "";
const valorPerto = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(a, b);
// mesmo gasto? mesma categoria e (mesmo nome, ou valor quase igual quando um dos dois não tem nome)
function parecido(a, b){
  if(a.categoria !== b.categoria) return false;
  const pa = palavraChave(a.descricao), pb = palavraChave(b.descricao);
  if(pa && pb) return pa === pb && valorPerto(a.valor, b.valor, 0.35);
  return valorPerto(a.valor, b.valor, 0.1);
}
const ligadosAContas = () => new Set(contas.filter(c => c.lancamentoId).map(c => c.lancamentoId));
// saída já lançada no mês que parece ser esta conta (fixo, ou manual com o mesmo nome)
function gastoJaLancado(conta, mk){
  const ligados = ligadosAContas();
  return items.find(i => i.tipo === "saida" && (i.data || "").startsWith(mk) && !ligados.has(i.id) && !i.cartaoId
    && (i.recorrenteId ? parecido(i, conta) : palavraChave(i.descricao) && parecido(i, conta)));
}
// conta a pagar (ainda não paga, deste mês em diante) parecida com um fixo novo
function contaParecida(fixo){
  const mk = monthKey(new Date());
  return contas.find(c => !c.paga && c.vencimento.slice(0, 7) >= mk && parecido(c, fixo));
}
// fixo ativo parecido com uma conta nova
const fixoParecido = conta => recs.find(r => r.ativo && r.tipo === "saida" && parecido(r, conta));
// conta já paga no mês que cobre o que o fixo lançaria
function contaPagaNoMes(fixo, mk){
  return contas.find(c => c.paga && c.lancamentoId && (c.pagaEm || c.vencimento || "").slice(0, 7) === mk && parecido(c, fixo));
}

// lançamento manual igual a um que já existe (o extrato importado e as parcelas do cartão têm controle próprio)
function lancamentoRepetido(novo){
  const t = new Date(novo.data + "T12:00").getTime(), chave = palavraChave(novo.descricao);
  return items.find(i => i.tipo === novo.tipo && Math.abs(i.valor - novo.valor) < 0.005 && !(i.parcelas > 1)
    && Math.abs(new Date(i.data + "T12:00").getTime() - t) <= 3 * 864e5
    && (i.categoria === novo.categoria || (chave && palavraChave(i.descricao) === chave)));
}
// pergunta com botões; devolve a chave do botão escolhido (ou null ao fechar)
function perguntar(titulo, texto, botoes){
  return new Promise(res => {
    $("askTitulo").textContent = titulo; $("askTexto").innerHTML = texto;
    const box = $("askBotoes"); box.innerHTML = "";
    botoes.forEach(b => { const el = document.createElement("button"); el.type = "button";
      el.className = "btn " + (b.primario ? "primary" : "ghost"); el.textContent = b.t;
      el.onclick = () => { $("askOverlay").classList.remove("open"); res(b.k); }; box.appendChild(el); });
    $("askOverlay").onclick = e => { if(e.target.id === "askOverlay"){ $("askOverlay").classList.remove("open"); res(null); } };
    $("askOverlay").classList.add("open");
  });
}
const nomeGasto = x => esc(x.descricao || x.categoria);

# Salduu+

Controle de entradas, saídas, contas, planos e cartões — descubra quanto do seu dinheiro sobra.
Site estático (GitHub Pages) + Supabase (login e banco).

## Estrutura
- `index.html` — telas (HTML)
- `css/app.css` — visual e temas
- `js/` — código, carregado nesta ordem:
  `base` (configuração e utilitários) → `importar` (extrato OFX/CSV) → `cartoes` → `lancamentos` (fixos e lista do mês) →
  `relatorios` (relatórios e planilha) → `formulario` (lançamento, categorias, eventos) → `contas` → `inicio` →
  `temas` → `planos` → `diagnostico` (saúde financeira) → `sessao` (login, assinatura, carregamento)
- `sw.js` — funciona offline (guarda os arquivos acima)
- `supabase/migrations/` — histórico das mudanças no banco
- `tests/` — testes automáticos (veja `tests/README.md`)

## Configuração
No começo de `js/base.js`: nome do app, Supabase, link da assinatura (Kiwify), WhatsApp de suporte,
teste grátis e links de Termos/Privacidade.

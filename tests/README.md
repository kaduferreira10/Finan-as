# Testes do Salduu+

Abrem o `index.html` num navegador de verdade (Chromium, via Playwright) com o Supabase **simulado**
(`mock-supabase.js`): nenhum teste toca no banco real. Os dados de exemplo ficam em `helpers.js`.

Rodar: `npm install && npx playwright install chromium && npm test`

O GitHub roda tudo sozinho em cada pull request (`.github/workflows/testes.yml`).
Se um teste falhar, o pull request mostra um ❌ antes do merge.

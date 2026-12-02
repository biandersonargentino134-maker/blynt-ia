# Blynt IA — Progresso Atual

**Atualizado em:** 2026-12-02

## Fase atual
Dia 3 — Tarefa 03: Integração inicial com CoinGecko (concluída, testada com respostas simuladas; falta teste com a API real).

## Funcionalidades implementadas
- Frontend: layout dark mode, rotas dos 5 módulos (placeholders) e indicador de status da API.
- Backend: `GET /api/health`.
- Backend: `GET /api/market/prices?ids=bitcoin,solana` com preço, market cap, ranking, volume 24h, variação 24h e 7d, máxima/mínima 24h (USD). Sem `ids`, usa 8 ativos padrão.
- Validação de entrada (1–25 IDs), cache de 60 s, timeout de 8 s, campos ausentes viram `null`, IDs inexistentes retornam em `notFound`.
- Erros: 429 da CoinGecko → 429; timeout → 504; demais falhas → 502; tratamento centralizado em `app.js`.

Módulos 02 a 05 não implementados. Nenhuma IA integrada.

## Funcionalidades pendentes
Ver `DEVELOPMENT_PLAN.md` (seção "Ajuste de plano").

## Arquivos criados (Tarefa 03)
```
backend/src/config/assets.js
backend/src/services/coingecko.js
backend/src/routes/market.js
backend/test/market.test.js
```

## Arquivos modificados (Tarefa 03)
```
backend/src/app.js  backend/package.json (script test)
.env.example  backend/.env.example (COINGECKO_BASE_URL)
docs/ARCHITECTURE.md  docs/DEVELOPMENT_PLAN.md  docs/CURRENT_PROGRESS.md
```

## Tecnologias utilizadas
- Frontend: React 19, Vite, Tailwind CSS v4, Lucide React, React Router.
- Backend: Node.js 20.19+, Express, cors, dotenv; testes com `node --test`.

## Integrações concluídas
Frontend ↔ backend (`/api/health`). CoinGecko: implementada e testada apenas com respostas simuladas.

## Testes realizados
- `npm test` no backend: 7 testes passando (normalização, cache, campos nulos, 429, falha de rede, validação, ativos padrão). A CoinGecko foi simulada, pois o ambiente de desenvolvimento não acessa a API real.
- NÃO testado: chamada real à CoinGecko (verificar localmente com `curl http://localhost:3001/api/market/prices?ids=solana`).

## Problemas conhecidos
- Formato real da resposta da CoinGecko e uso da chave Demo precisam ser confirmados localmente.
- Provedor de IA em aberto (D7); agente em espera por decisão do usuário.
- Deploy na Vercel exigirá `vercel.json` com fallback de SPA.

## Variáveis de ambiente necessárias
Backend: `PORT`, `FRONTEND_URL`, `COINGECKO_API_KEY` (opcional), `COINGECKO_BASE_URL` (opcional), `SOLANA_RPC_URL`, `AI_API_KEY` (futuro), `SUPABASE_*` (só se usado).
Frontend: `VITE_API_URL`.

## Última tarefa concluída
Tarefa 03 — Integração inicial com CoinGecko.

## Próxima tarefa exata
Tarefa 04 — Consulta de carteiras Solana (backend): serviço e rota que, dado um endereço público, retornam saldo de SOL e tokens SPL via RPC, com validação do endereço e tratamento de erros. Somente leitura; sem Phantom no frontend ainda.

## Instruções para continuar
1. Ler este arquivo; consultar `ARCHITECTURE.md` só se necessário.
2. Rodar `cd backend && npm test` para validar o estado atual.
3. Executar apenas a próxima tarefa; atualizar este documento ao final.
4. Sugerir commit; o usuário executa.

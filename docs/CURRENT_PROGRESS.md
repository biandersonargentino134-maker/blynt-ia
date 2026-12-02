# Blynt IA — Progresso Atual

**Atualizado em:** 2026-12-02

## Fase atual
Dia 3 — Tarefa 03: Integração inicial com CoinGecko. Concluída: testes automatizados (simulados) e teste real com a API da CoinGecko executados com sucesso em 2026-12-02.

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
Frontend ↔ backend (`/api/health`). CoinGecko: implementada e validada com a API real (2026-12-02).

## Testes realizados
- `npm test` no backend: 7 testes passando (normalização, cache, campos nulos, 429, falha de rede, validação, ativos padrão). A CoinGecko foi simulada, pois o ambiente de desenvolvimento não acessa a API real.
- NÃO testado: chamada real à CoinGecko (verificar localmente com `curl http://localhost:3001/api/market/prices?ids=solana`).

## Teste real da CoinGecko — EXECUTADO COM SUCESSO (2026-12-02)
Ambiente: Windows PowerShell, Node.js v26.14.0, backend em `localhost:3001`, sem chave de API (limite público). Nenhuma alteração de código foi necessária.

Resultados:
- Ping direto `https://api.coingecko.com/api/v3/ping`: 200, `gecko_says` presente.
- `GET /api/health`: 200 `{"status":"ok"}`.
- `GET /api/market/prices?ids=bitcoin,solana`: 200, `source: "coingecko"`, `cached: false`, dados de BTC e SOL com preço, market cap, ranking, volume, variação 24h/7d, máxima/mínima e `lastUpdated` (20:50:56 UTC, segundos antes do `fetchedAt` 20:51:05 UTC).
- Mesma chamada logo em seguida: `cached: true` (cache de 60 s funcionando).
- `?ids=solana,naoexiste`: 200 com `notFound: ["naoexiste"]` e SOL retornado.

Critérios:
- [x] HTTP 200 com `source: "coingecko"`, `priceUsd` preenchido e `cached: false`.
- [ ] Comparação manual do preço de SOL com o site da CoinGecko: não registrada (verificação opcional; os timestamps `lastUpdated` vindos da CoinGecko já indicam dado real e recente).
- [x] Segunda chamada em até 60 s retorna `cached: true`.
- [x] `notFound` retorna o ID inexistente.

Não testado ao vivo: respostas 429, 504 e 502 (cobertas apenas por testes simulados) e uso de chave Demo.

Limitações conhecidas da implementação (sem alteração nesta etapa):
- Somente chave Demo é suportada. Chave Pro exige URL `pro-api.coingecko.com` e cabeçalho `x-cg-pro-api-key`, que não estão implementados.
- Chave inválida (401/403) aparece como HTTP 502 `UPSTREAM_STATUS`, com o status da CoinGecko na mensagem.

## Problemas conhecidos
- Uso de chave Demo e erros reais (429/504/502) ainda não exercitados contra a API real.
- Provedor de IA em aberto (D7); agente em espera por decisão do usuário.
- Deploy na Vercel exigirá `vercel.json` com fallback de SPA.

## Variáveis de ambiente necessárias
Backend: `PORT`, `FRONTEND_URL`, `COINGECKO_API_KEY` (opcional), `COINGECKO_BASE_URL` (opcional), `SOLANA_RPC_URL`, `AI_API_KEY` (futuro), `SUPABASE_*` (só se usado).
Frontend: `VITE_API_URL`.

## Última tarefa concluída
Tarefa 03 — Integração inicial com CoinGecko.

## Ambiente do usuário
Windows + PowerShell; Node.js v26.14.0; projeto em `Desktop\Blynt AI\blynt-ia-bootstrap` (caminho com espaço: usar aspas no `cd`). Scripts do PowerShell liberados com `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Próxima tarefa exata
Tarefa 04 — Consulta de carteiras Solana (backend): serviço e rota que, dado um endereço público, retornam saldo de SOL e tokens SPL via RPC, com validação do endereço e tratamento de erros. Somente leitura; sem Phantom no frontend ainda.

## Instruções para continuar
1. Ler este arquivo; consultar `ARCHITECTURE.md` só se necessário.
2. Rodar `cd backend && npm test` para validar o estado atual.
3. Executar apenas a próxima tarefa; atualizar este documento ao final.
4. Sugerir commit; o usuário executa.

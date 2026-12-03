# Blynt IA — Progresso Atual

**Atualizado em:** 2026-12-03

## Fase atual
Dia 5 — Tarefa 05: Análise de portfólio (backend). Código implementado e testado com dados simulados (25/25); **teste real PENDENTE**. Não dar como concluída antes disso.

Tarefas anteriores: 01 (bootstrap), 02 (layout/rotas), 03 (CoinGecko, validada com API real em 2026-12-02), 04 (carteiras Solana, validada com RPC real em 2026-12-03).

## Funcionalidades implementadas
- Frontend: layout dark mode, rotas dos 5 módulos (placeholders) e indicador de status da API. Ainda não consome os endpoints de mercado/carteira.
- Backend:
  - `GET /api/health`.
  - `GET /api/market/prices?ids=...` (CoinGecko `/coins/markets`; cache 60 s).
  - `GET /api/wallet/:address/balances` (SOL e tokens SPL via RPC; cache 15 s).
  - `GET /api/wallet/:address/portfolio` (NOVO): valor total em USD, posições ordenadas por valor com `sharePct`, concentração (`top1Pct`, `top3Pct`, `hhi`, `assetsCount`), variação 24h estimada, contagens (tokens na carteira, precificados, sem preço, ignorados por limite, NFT-like ignorados) e `warnings`.
- Regras do portfólio:
  - SOL precificado por `/coins/markets` (obrigatório: se falhar, retorna o erro da CoinGecko, sem inventar valor).
  - Tokens SPL precificados por `/simple/token_price/solana` em lotes de 100, até 300 tokens por análise (conhecidos como USDC/USDT/wSOL/JUP/BONK primeiro). Falha parcial vira aviso e os tokens ficam "sem preço".
  - NFT-like (0 decimais e quantidade 1) é ignorado. Tokens sem preço na CoinGecko não entram no valor nem na concentração.
  - Tokens aparecem só com `mint` (nome/símbolo apenas para os conhecidos).
  - `hhi` é o índice Herfindahl-Hirschman (0–10000; 10000 = tudo em um ativo).
  - `change24hPct` considera só posições com dado de variação.
- Arquivos de deploy (separados, ver `docs/DEPLOY.md`): `backend/api/index.js`, `backend/vercel.json`, `frontend/vercel.json`. Não testados na Vercel.

Módulos 03 a 05 (riscos, agente, alertas) não implementados. Nenhuma IA integrada.

## Funcionalidades pendentes
Ver `DEVELOPMENT_PLAN.md` ("Ajuste de plano").

## Arquivos criados (Tarefa 05)
```
backend/src/services/portfolio.js
backend/src/config/tokens.js
backend/test/portfolio.test.js
```

## Arquivos modificados (Tarefa 05)
```
backend/src/services/coingecko.js  (getSolanaTokenPrices)
backend/src/routes/wallet.js       (rota /portfolio)
docs/ARCHITECTURE.md  docs/DEVELOPMENT_PLAN.md  docs/CURRENT_PROGRESS.md
```

## Arquivos de deploy (commit separado sugerido)
```
backend/api/index.js  backend/vercel.json  frontend/vercel.json  docs/DEPLOY.md
```

## Tecnologias utilizadas
- Frontend: React 19, Vite, Tailwind CSS v4, Lucide React, React Router.
- Backend: Node.js 20.19+, Express 5, cors, dotenv; testes com `node --test`.

## Integrações concluídas
- Frontend ↔ backend (`/api/health`).
- CoinGecko `/coins/markets`: validada com API real (2026-12-02).
- Solana RPC (`getBalance`, `getTokenAccountsByOwner`): validada com RPC real (2026-12-03).
- CoinGecko `/simple/token_price/solana`: implementada; **não validada com API real**.

## Testes realizados
- `npm test` no backend: 25/25 passando (market, wallet, portfolio), com RPC e CoinGecko simulados.
- Teste real da CoinGecko (2026-12-02): 200, dados reais, cache, `notFound`. OK.
- Teste real da Solana (2026-12-03): endereço System Program retornou 4868 tokens, `sol` preenchido (0.000000001), `cached: False` na 1ª chamada e `cached: True` na 2ª com mesmo `fetchedAt`; endereço inválido retornou 400; carteira do usuário (`HQGXhgY1Vm6nwgZsSHWBM73YJKo3etZpZzbU7hoiV82c`) retornou 0 SOL e sem tokens. Não conferido: saldo de SOL contra carteira com saldo > 0 (a carteira do usuário está zerada).

## Teste real do portfólio — PENDENTE
Critérios (marcar só após ver o resultado):
- [ ] Carteira com saldo: `totals.valueUsd` coerente com a Phantom/Solscan; SOL e tokens conhecidos com preço.
- [ ] `sharePct` soma ~100 e `concentration.top1Pct` coincide com a primeira posição.
- [ ] Chave de preço de token: confirmar que a CoinGecko devolve as chaves com a caixa esperada (o código aceita igualdade exata ou minúsculas).
- [ ] Carteira com muitos tokens (ex.: System Program, 4868 tokens): `tokensSkippedByLimit` > 0 e aviso de limite; resposta rápida o bastante e sem 429.
- [ ] Carteira vazia (a do usuário): 200 com `valueUsd: 0`, `positions: []`, `concentration: null`.
Resultado: _a preencher após a execução._

## Problemas conhecidos
- Provedor de IA em aberto (D7); agente em espera por decisão do usuário.
- Respostas de `/balances` podem ter centenas de KB em endereços muito povoados (a `/portfolio` não devolve a lista de tokens sem preço, só contagens).
- Limites do RPC público e da CoinGecko sem chave podem causar 429 em uso intenso.
- Deploy na Vercel configurado, mas nunca executado.

## Variáveis de ambiente necessárias
Backend: `PORT`, `FRONTEND_URL`, `COINGECKO_API_KEY` (opcional), `COINGECKO_BASE_URL` (opcional), `SOLANA_RPC_URL` (opcional), `AI_API_KEY` (futuro), `SUPABASE_*` (só se usado).
Frontend: `VITE_API_URL`.

## Ambiente do usuário
Windows + PowerShell; Node.js v26.14.0; projeto em `Desktop\Blynt AI\blynt-ia-bootstrap` (caminho com espaço: usar aspas no `cd`). Scripts do PowerShell liberados com `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Última tarefa concluída
Tarefa 04 — Consulta de carteiras Solana.

## Próxima tarefa exata
Primeiro: teste real do portfólio (seção acima). Depois, Tarefa 06 — Detecção de riscos baseada em regras (quedas, volatilidade, concentração, volume), usando `buildPortfolio` e os dados de mercado, sem IA e com indicador, valor, período e critério em cada alerta.

## Instruções para continuar
1. Ler este arquivo; consultar `ARCHITECTURE.md` só se necessário.
2. Rodar `cd backend && npm test` para validar o estado atual.
3. Executar apenas a próxima tarefa; atualizar este documento ao final e enviar o arquivo atualizado.
4. Sugerir commit; o usuário executa.

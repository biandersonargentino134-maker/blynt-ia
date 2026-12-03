# Blynt IA — Progresso Atual

**Atualizado em:** 2026-12-03

## Fase atual
Dia 5 — Tarefa 05: Análise de portfólio (backend) **concluída** em 2026-12-03, validada com APIs reais (RPC da Solana + CoinGecko com chave Demo).

Tarefas concluídas: 01 (bootstrap), 02 (layout/rotas), 03 (CoinGecko), 04 (carteiras Solana), 05 (portfólio).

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
- CoinGecko `/simple/token_price/solana`: validada com chave Demo, direto e pela rota `/portfolio` (2026-12-03). Sem chave: 1 endereço funciona, 5 ou mais retornam 400 e há limite de ~5 chamadas/min (429). **Chave Demo é necessária para o portfólio.**

## Testes realizados
- `npm test` no backend: 26/26 passando (market, wallet, portfolio), com RPC e CoinGecko simulados.
- Teste real da CoinGecko (2026-12-02): 200, dados reais, cache, `notFound`. OK.
- Teste real da Solana (2026-12-03): endereço System Program retornou 4868 tokens, `sol` preenchido (0.000000001), `cached: False` na 1ª chamada e `cached: True` na 2ª com mesmo `fetchedAt`; endereço inválido retornou 400; carteira do usuário (`HQGXhgY1Vm6nwgZsSHWBM73YJKo3etZpZzbU7hoiV82c`) retornou 0 SOL e sem tokens. Não conferido: saldo de SOL contra carteira com saldo > 0 (a carteira do usuário está zerada).

## Teste real do portfólio — CONCLUÍDO (2026-12-03)
Carteira `Bq1pvmrs49ks4DTy7ts5HDGoALaGhC81upSyZ9YttMLu`, com `COINGECKO_API_KEY` (Demo) no `backend/.env`:
- `valueUsd` 1783,30; `pricedAssets` 68 (SOL + 67 tokens); `tokensInWallet` 77; `tokensPriced` 67; `tokensWithoutPrice` 10; `tokensSkippedByLimit` 0; `warnings` vazio; `change24hPct` -5.
- Maiores posições: wSOL 19,575985296 × 67,90 = 1329,21 (74,54%); token sem símbolo 145,90 × 1,081 = 157,72 (8,84%); USDC 150,40 × 0,9992 = 150,29 (8,43%); SOL 1,0959 × 68,04 = 74,56 (4,18%).
- Conferência aritmética feita a partir da saída: quantidade × preço bate com `valueUsd`; `top3Pct` 91,81 = 74,54 + 8,84 + 8,43; `hhi` 5724 coerente com as participações.
- Observação: a carteira é viva; entre testes o número de tokens passou de 76 para 77 e o saldo de SOL mudou.

Critérios:
- [x] Rota `/portfolio` responde 200 e calcula valor, participação e concentração.
- [x] Preço de tokens SPL via CoinGecko (com chave Demo) funcionando na rota.
- [x] Limite de tokens e aviso de limite funcionam (testado com o endereço de 4868 tokens, ainda sem chave).
- [x] Falha de preços de tokens degrada com aviso, sem derrubar a análise (observado sem chave).
- [ ] Conferência do valor total contra explorador/Phantom (opcional; não feita).
- [ ] Carteira vazia (a do usuário) com a rota nova: coberta por teste automatizado, não repetida com a API real.

Pontos para a próxima etapa:
- **wSOL e SOL são contados como ativos separados.** Nesta carteira, 74,54% é wSOL e 4,18% é SOL; a exposição real ao SOL é ~78,7%. A detecção de riscos (Tarefa 06) deve agrupar wSOL com SOL na regra de concentração, ou o portfólio deve expor esse agrupamento.
- Tokens fora da lista de conhecidos aparecem só com `mint` (ex.: a 2ª maior posição, 8,84%, não tem símbolo). Nomes/símbolos podem ser obtidos depois (para a interface), sem mudar os cálculos.

Diagnóstico (2026-12-03), consultas diretas à CoinGecko com os tokens reais da carteira de teste (76 tokens):
- Sem chave: 1 token → 200; 5, 10, 25 e 50 tokens → 400 (corpo vazio); 76 tokens → 429 (limite de requisições; o acesso sem chave tem ~5 chamadas/min). Limite exato de endereços sem chave (entre 2 e 4) não medido.
- Com chave Demo: token sozinho → 200; 2 → 200 (2 com preço); 5 → 200 (4 com preço); 25 → 200 (21 com preço); 76 → 200 (67 com preço, em **uma** requisição). Um dos tokens (#3) não tem preço na CoinGecko, o que é esperado.
- Chaves da resposta vêm com a mesma caixa do endereço enviado.
- Conclusão: a falha era o acesso sem chave. O lote de 100 funciona com chave Demo. O aviso do portfólio agora sugere configurar `COINGECKO_API_KEY` quando não há chave.

Próximo passo do teste: colocar a chave em `backend/.env` (`COINGECKO_API_KEY=...`, arquivo fora do Git), reiniciar o backend e repetir o teste da rota `/portfolio` nas duas carteiras. Esperado na carteira de 76 tokens: `tokensPriced` próximo de 67 (varia com preço/valor), `warnings` vazio e `valueUsd` maior que o do SOL sozinho se os tokens tiverem valor.
Resultado final: _a preencher._

## Problemas conhecidos
- Provedor de IA em aberto (D7); agente em espera por decisão do usuário.
- Respostas de `/balances` podem ter centenas de KB em endereços muito povoados (a `/portfolio` não devolve a lista de tokens sem preço, só contagens).
- Sem `COINGECKO_API_KEY` o portfólio de tokens não funciona de forma confiável (ver diagnóstico). Limites do RPC público também podem causar 429 em uso intenso.
- Deploy na Vercel configurado, mas nunca executado.

## Variáveis de ambiente necessárias
Backend: `PORT`, `FRONTEND_URL`, `COINGECKO_API_KEY` (opcional), `COINGECKO_BASE_URL` (opcional), `SOLANA_RPC_URL` (opcional), `AI_API_KEY` (futuro), `SUPABASE_*` (só se usado).
Frontend: `VITE_API_URL`.

## Ambiente do usuário
Windows + PowerShell; Node.js v26.14.0; projeto em `Desktop\Blynt AI\blynt-ia-bootstrap` (caminho com espaço: usar aspas no `cd`). Scripts do PowerShell liberados com `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Última tarefa concluída
Tarefa 05 — Análise de portfólio.

## Próxima tarefa exata
Tarefa 06 — Detecção de riscos baseada em regras (quedas, volatilidade, concentração, volume), usando `buildPortfolio` e os dados de mercado, sem IA e com indicador, valor, período e critério em cada alerta.

## Instruções para continuar
1. Ler este arquivo; consultar `ARCHITECTURE.md` só se necessário.
2. Rodar `cd backend && npm test` para validar o estado atual.
3. Executar apenas a próxima tarefa; atualizar este documento ao final e enviar o arquivo atualizado.
4. Sugerir commit; o usuário executa.

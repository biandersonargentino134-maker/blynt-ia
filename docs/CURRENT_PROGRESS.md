# Blynt IA — Progresso Atual

**Atualizado em:** 2026-12-03

## Fase atual
Dia 4 — Tarefa 04: Consulta de carteiras Solana (backend). Código implementado, testado com RPC simulado e **parcialmente validado com o RPC real da Solana (2026-12-02)**. Faltam confirmar o cache em chamada real e o saldo de SOL em uma carteira com saldo maior que zero. Não dar como concluída antes disso.

Tarefa anterior (03, CoinGecko): concluída e validada com a API real em 2026-12-02.

### Fase da Tarefa 03
Dia 3 — Tarefa 03: Integração inicial com CoinGecko. Concluída: testes automatizados (simulados) e teste real com a API da CoinGecko executados com sucesso em 2026-12-02.

## Funcionalidades implementadas
- Frontend: layout dark mode, rotas dos 5 módulos (placeholders) e indicador de status da API.
- Backend: `GET /api/health`.
- Backend: `GET /api/wallet/:address/balances` — saldo de SOL (lamports e SOL) e tokens SPL (programas Token e Token-2022) de um endereço público, via JSON-RPC. Tokens do mesmo mint são somados, saldos zerados são omitidos, valores em BigInt/string (sem perda de precisão). Cache de 15 s, timeout de 10 s, validação base58 de 32 bytes. Somente leitura (`getBalance` e `getTokenAccountsByOwner`).
- Erros do RPC: 429 → 429; timeout → 504; demais → 502 (`UPSTREAM_STATUS`, `RPC_ERROR`, `NETWORK`, `BAD_RESPONSE`).
- Backend: `GET /api/market/prices?ids=bitcoin,solana` com preço, market cap, ranking, volume 24h, variação 24h e 7d, máxima/mínima 24h (USD). Sem `ids`, usa 8 ativos padrão.
- Validação de entrada (1–25 IDs), cache de 60 s, timeout de 8 s, campos ausentes viram `null`, IDs inexistentes retornam em `notFound`.
- Erros: 429 da CoinGecko → 429; timeout → 504; demais falhas → 502; tratamento centralizado em `app.js`.

Módulo 02 parcial (apenas leitura de saldos no backend; sem Phantom, sem preços/valor do portfólio). Módulos 03 a 05 não implementados. Nenhuma IA integrada.

## Funcionalidades pendentes
Ver `DEVELOPMENT_PLAN.md` (seção "Ajuste de plano").

## Arquivos criados (Tarefa 04)
```
backend/src/services/solana.js
backend/src/routes/wallet.js
backend/test/wallet.test.js
```

## Arquivos modificados (Tarefa 04)
```
backend/src/app.js (rota /api/wallet e erro SolanaError)
docs/ARCHITECTURE.md  docs/DEVELOPMENT_PLAN.md  docs/CURRENT_PROGRESS.md
```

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

## Teste real da carteira Solana — PARCIALMENTE EXECUTADO (2026-12-02)
Ambiente: Windows PowerShell, Node.js v26.14.0, RPC público (`api.mainnet-beta.solana.com`), sem chave.

Resultados observados:
- Endereço System Program (`11111111111111111111111111111111`): HTTP 200 com milhares de tokens SPL reais, `amount` em string, `rawAmount`, `decimals` e `accounts` (ex.: mint de SOL embrulhado com 7 contas somadas; outros mints com 73 e 201 contas somadas). Isso confirma a leitura de `getTokenAccountsByOwner`, a soma por mint e o formato de saída. **A expectativa anterior de `tokens: []` para esse endereço estava errada:** ele recebe tokens enviados por engano. A saída colada foi só o final do terminal (o início foi cortado): aparecem ~2.400 mints e o `fetchedAt` 21:03:54 UTC, mas não aparecem o campo `sol` nem o campo `cached` desse endereço. A resposta tem ~359 KB só para este endereço.
- `/api/wallet/abc/balances`: HTTP 400 `{"error":"Endereço Solana inválido."}`.
- Carteira Phantom do usuário (`HQGXhgY1Vm6nwgZsSHWBM73YJKo3etZpZzbU7hoiV82c`): HTTP 200, `sol.lamports: "0"`, `tokens: []`, `cached: false`. Resposta coerente com carteira vazia na mainnet. Falta confirmar que a Phantom também mostra saldo zero (ou se está em outra rede/conta).

Critérios:
- [x] HTTP 200 com `source: "solana-rpc"` em carteira real.
- [x] Tokens SPL lidos, somados por mint e com decimais corretos.
- [x] Endereço inválido retorna 400.
- [ ] Saldo de SOL conferido contra uma carteira com saldo maior que zero (carteira do usuário está zerada).
- [ ] Segunda chamada em até 15 s retorna `cached: true` (o campo não ficou visível na saída colada; fechar com o script de verificação abaixo).

Script para fechar os itens pendentes (imprime só um resumo, sem despejar a resposta inteira):
```powershell
$u = "http://localhost:3001/api/wallet/11111111111111111111111111111111/balances"
1..2 | ForEach-Object {
  $j = (Invoke-WebRequest -Uri $u -UseBasicParsing).Content | ConvertFrom-Json
  "Chamada $_ -> cached: $($j.cached) | SOL: $($j.sol.amount) | lamports: $($j.sol.lamports) | tokens: $($j.tokens.Count) | fetchedAt: $($j.fetchedAt)"
}
```
Esperado: chamada 1 com `cached: False` e chamada 2 com `cached: True`, com o mesmo `fetchedAt`. O saldo de SOL do System Program é só uma checagem de que o campo vem preenchido; a conferência de valor contra a Phantom exige uma carteira com saldo.

Observações:
- Payload: endereços muito povoados geram respostas de centenas de KB. Considerar limite/paginação ou filtro na Tarefa 05 (ex.: só tokens com preço conhecido).
- O RPC público funcionou nesta execução, sem 403/429. Pode limitar em uso intenso; se ocorrer, usar RPC próprio em `SOLANA_RPC_URL` (sem commitar a URL).
- Carteiras podem ter muitos tokens desconhecidos/sem preço; `amount` (string) é exato e `amountNumber` é aproximado para valores muito grandes. A Tarefa 05 deverá precificar só o que a CoinGecko reconhece e tratar o restante como "sem preço".
- Respostas de endereços muito povoados são grandes; avaliar limite/paginação na Tarefa 05 se necessário.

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
Backend: `PORT`, `FRONTEND_URL`, `COINGECKO_API_KEY` (opcional), `COINGECKO_BASE_URL` (opcional), `SOLANA_RPC_URL` (opcional; padrão: RPC público), `AI_API_KEY` (futuro), `SUPABASE_*` (só se usado).
Frontend: `VITE_API_URL`.

## Última tarefa concluída
Tarefa 03 — Integração inicial com CoinGecko.

## Ambiente do usuário
Windows + PowerShell; Node.js v26.14.0; projeto em `Desktop\Blynt AI\blynt-ia-bootstrap` (caminho com espaço: usar aspas no `cd`). Scripts do PowerShell liberados com `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Próxima tarefa exata
Primeiro: fechar os dois itens pendentes do teste real da carteira Solana (seção acima). Depois, Tarefa 05 — Análise de portfólio: valor em USD (SOL via CoinGecko; tokens SPL pelo endpoint de preço por contrato da CoinGecko), distribuição percentual e concentração, sem IA.

## Instruções para continuar
1. Ler este arquivo; consultar `ARCHITECTURE.md` só se necessário.
2. Rodar `cd backend && npm test` para validar o estado atual.
3. Executar apenas a próxima tarefa; atualizar este documento ao final.
4. Sugerir commit; o usuário executa.

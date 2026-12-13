# Blynt IA — Progresso Atual

**Atualizado em:** 2026-12-07 (atividade recente da carteira — concluída e validada)

## Fase atual
Dia 11 — Funcionalidades extras pós-MVP, para reforçar a submissão do hackathon. Tarefas 01 a 09 e Partes 1 a 4 da IA concluídas; os 5 módulos estão implementados e testados.

Plano de funcionalidades extras (uma por vez, commits separados): 1) Verificador de segurança de tokens (Solana) — **CONCLUÍDA**, ver seção própria abaixo; 2) Simulador "e se" de carteira — **CONCLUÍDA**, ver seção própria abaixo; 3) Mais dados da CoinGecko no agente (histórico, trending, categorias) — **CONCLUÍDA**; 4) Alertas explicados pela IA — **CONCLUÍDA**.

Depois do visual novo e dos itens menores (07/12/2026), o usuário pediu para aproveitar melhor a API da CoinGecko e a Solana/Phantom, não só analytics com agente de IA. 5 ideias propostas e aprovadas pelo usuário ("vamos fazer tudo isso"), nesta ordem: **1) Raio-X de token — CONCLUÍDA**; **2) Solana Radar — CONCLUÍDA** (ver seções próprias); **3) Simulador de swap com cotação real da Jupiter — CONCLUÍDA** (ver seção própria); **4) Atividade recente da carteira — CONCLUÍDA** (ver seção própria); **5) Assinatura real via Phantom (swap real via Jupiter) — EM ANDAMENTO**: usuário confirmou escopo (executar o swap real via Jupiter, testar primeiro na devnet, com tela de confirmação + teto de valor + aviso de irreversibilidade); backend pronto (ver seção própria), frontend ainda não começado. Isso relaxa, de propósito, a regra antiga de "só leitura" — é a única exceção combinada com o usuário.

## Funcionalidades implementadas
- Frontend (Tarefa 07):
  - Layout dark mode (verde neon), sidebar/barra inferior mobile, indicador de status da API.
  - **Mercado** (`/`): tabela dos 8 ativos padrão (preço, 24h, 7d, volume, market cap) e cartões de riscos de mercado; botão Atualizar e horário da última atualização.
  - **Carteira** (`/wallet`): campo de endereço público + botão Phantom (somente leitura: lê só a chave pública, nenhuma assinatura/transação); KPIs (valor total, variação 24h, ativos com preço, maior posição/HHI), tabela de posições com barra de participação (15 linhas, "mostrar todas"), avisos, contagem de tokens sem preço, link do token no Solscan para tokens sem símbolo.
  - **Riscos** (`/risk`): nível geral, contagem por severidade e cartões de alerta com indicador, valor, período e critério; mostra `warnings`, cobertura e aviso legal.
  - Endereço guardado em `localStorage` (try/catch) e compartilhado entre Carteira e Riscos via `WalletContext`.
  - Estados de carregamento, erro (mensagem do backend, ex.: limite de requisições; "backend fora do ar"), carteira vazia e endereço inválido.
  - **Alertas** (`/alerts`, Tarefa 08): monitoramento no próprio navegador (sem banco e sem mudança no backend). Reaproveita `/api/market/risks` e `/api/wallet/:address/risks`, compara cada verificação com a anterior e registra eventos: `NEW` (alerta novo), `SEVERITY_UP`/`SEVERITY_DOWN` (agravou/melhorou), `RESOLVED` (sumiu) e `BASELINE` (primeira verificação de uma fonte, sem inundar o histórico).
    - Configurações: ligar/desligar, intervalo (1, 5 ou 15 min), fontes (Mercado e/ou Minha carteira), severidade mínima registrada (altos; médios e altos; baixos+; todos) e notificações do navegador (opcional).
    - Falha de API/rede não marca nada como resolvido: o estado anterior é mantido e o erro aparece na tela.
    - Histórico (até 200 itens), configurações e estado anterior ficam no `localStorage` do navegador. Selo "Monitor ativo" no cabeçalho.
    - Limitações: só verifica enquanto uma aba do Blynt IA está aberta; histórico não é compartilhado entre navegadores/dispositivos; não envia e-mail/push; mudança de valor sem mudança de severidade não gera evento.
  - **Refinamentos (Tarefa 09)**: gráfico de rosca com a distribuição da carteira (6 maiores posições + "Outros", legenda com valor e %, destaque ao passar o mouse); barras de variação 24h e 7d na página Mercado (verde/vermelho, sempre com o número); botão "Copiar endereço" na Carteira; mais tokens reconhecidos com símbolo/nome (mSOL, JitoSOL, WIF, PYTH, JTO, RAY, ORCA). Gráficos em SVG próprio, sem dependência nova; cores categóricas validadas por script contra o fundo escuro (CVD ΔE ≥ 11).
  - **IA (Parte 1)**: `backend/src/services/ai/` (interface de provedor, `gemini.js`, fábrica `getAiProvider()`), `config/ai.js` e `routes/ai.js`. Rotas: `GET /api/ai/status` (provedor, modelo e se há chave; nunca mostra a chave) e `POST /api/ai/ping` (texto fixo, intervalo mínimo de 5 s, devolve resposta, latência e uso de tokens). Variáveis: `GEMINI_API_KEY` (ou `AI_API_KEY`), `GEMINI_MODEL` (padrão `gemini-3.5-flash-lite`), `AI_PROVIDER` (padrão `gemini`). Erros mapeados: sem chave (503), limite (429), chave/região (AI_AUTH), modelo inexistente, timeout 30 s, rede, bloqueio e resposta vazia.
  - **IA (Parte 2)**: `services/agent/tools.js` e `validation.js`. Ferramentas: `get_market_prices`, `get_market_risks`, `get_wallet_portfolio`, `get_wallet_risks`. Validam argumentos (IDs da CoinGecko, endereço Solana), reutilizam os serviços existentes e devolvem saída enxuta; erros viram `{ok:false,error:{code,message}}` sem lançar e sem vazar detalhes internos. Rotas de teste sem IA: `GET /api/ai/tools` e `POST /api/ai/tools/:name`.
  - **IA (Parte 3)**: `POST /api/ai/agent` com corpo `{ message, address?, history? }` → `{ answer, toolsUsed, usage, modelCalls, provider, model, latencyMs }`. Arquivos: `services/agent/agent.js` (laço), `config/agent.js` (limites e prompt do sistema), `routes/ai.js` (rota, limite por IP e execuções simultâneas), `services/ai/gemini.js` (novo `runTurn` via Interactions API sem estado; `generate`/ping continuam em `generateContent`). O prompt do sistema obriga o uso das ferramentas, proíbe inventar números e recomendação financeira, e recusa chave privada/frase secreta.
  - **Página Agente (Parte 4)** em `/agent`: campo de pergunta (Enter envia, Shift+Enter quebra linha, limite de 1000 caracteres com contador), sugestões de perguntas, indicador "pensando…" enquanto aguarda, respostas formatadas (parágrafos, listas, negrito, código) sem HTML cru, e chips "Dados consultados" com as ferramentas usadas em cada resposta (verde = ok, vermelho = falhou). Caixa para usar ou não a carteira informada (só o endereço público é enviado). Histórico das últimas 10 mensagens enviado ao backend, sem erros nem perguntas que falharam. Conversa guardada só na aba (`sessionStorage`), com botão "Limpar conversa". Mensagens claras para limite de uso (429), servidor sem chave (`AI_NOT_CONFIGURED`) e backend fora do ar.
    - Arquivos: `pages/Agent.jsx`, `services/api.js` (`apiPost`, `askAgent`), `utils/chat.js`, `utils/markdown.js`, `test/chat.test.js`.
- Backend:
  - `GET /api/health`.
  - `GET /api/market/prices?ids=...` (CoinGecko `/coins/markets`; cache 60 s).
  - `GET /api/wallet/:address/balances` (SOL e tokens SPL via RPC; cache 15 s).
  - `GET /api/wallet/:address/risks` (Tarefa 06): alertas de risco da carteira, calculados por regras sobre o portfólio real.
  - `GET /api/market/risks?ids=...` (Tarefa 06): alertas de risco de ativos individuais (CoinGecko `/coins/markets`).
  - `GET /api/wallet/:address/portfolio`: valor total em USD, posições ordenadas por valor com `sharePct`, concentração (`top1Pct`, `top3Pct`, `hhi`, `assetsCount`), variação 24h estimada, contagens (tokens na carteira, precificados, sem preço, ignorados por limite, NFT-like ignorados) e `warnings`.
- Regras do portfólio:
  - SOL precificado por `/coins/markets` (obrigatório: se falhar, retorna o erro da CoinGecko, sem inventar valor).
  - Tokens SPL precificados por `/simple/token_price/solana` em lotes de 100, até 300 tokens por análise (conhecidos como USDC/USDT/wSOL/JUP/BONK primeiro). Falha parcial vira aviso e os tokens ficam "sem preço".
  - NFT-like (0 decimais e quantidade 1) é ignorado. Tokens sem preço na CoinGecko não entram no valor nem na concentração.
  - Tokens aparecem só com `mint` (nome/símbolo apenas para os conhecidos).
  - `hhi` é o índice Herfindahl-Hirschman (0–10000; 10000 = tudo em um ativo).
  - `change24hPct` considera só posições com dado de variação.
- Arquivos de deploy (separados, ver `docs/DEPLOY.md`): `backend/api/index.js`, `backend/vercel.json`, `frontend/vercel.json`. Não testados na Vercel.

- Regras de risco (Tarefa 06), em `config/riskRules.js` (limiares iniciais ajustáveis, são heurísticas e não padrões de mercado):
  - Carteira: concentração no maior ativo (SOL e wSOL agrupados; média ≥ 50%, alta ≥ 70%), diversificação por HHI (média ≥ 2500, alta ≥ 5000), queda de ativo em 24h (média ≤ -10%, alta ≤ -20%, só ativos com ≥ 1% da carteira), queda do portfólio em 24h (média ≤ -5%, alta ≤ -10%), volume 24h baixo (média < US$ 50 mil, alta < US$ 10 mil, só ativos com ≥ 1% da carteira; volume desconhecido não gera alerta), e avisos informativos de tokens sem preço e análise incompleta.
  - Mercado: queda 24h (≤ -10% / ≤ -20%) e 7d (≤ -20% / ≤ -35%), volatilidade 24h = (máxima − mínima) / mínima (≥ 15% / ≥ 30%), giro de volume = volume 24h / market cap (≥ 0,5 / ≥ 1; indica atividade fora do normal, não diz se é boa ou má).
  - Cada alerta traz `id`, `rule`, `severity` (high/medium/low/info), `title`, `description` em português, `subject`, `indicator`, `value`, `unit`, `threshold`, `period`, `criterion` e `exposurePct` (quando aplicável). A resposta traz `summary` (contagens e `level`), `coverage`, `rules` usadas, `disclaimer` e `warnings`.
  - Dados ausentes (volume, variação, máxima/mínima) não geram alerta e entram na cobertura. Não há previsão de preço nem recomendação financeira.
  - Preço de tokens agora também retorna volume 24h e market cap (`include_24hr_vol` e `include_market_cap`), e as posições do portfólio ganharam `volume24hUsd` e `marketCapUsd`.

- **Verificador de segurança de tokens (Solana) — CONCLUÍDA:**
  - `services/solana.js`: `getTokenMintInfo(mintAddress)` lê direto da blockchain (`getAccountInfo` com `encoding: jsonParsed`) as autoridades `mintAuthority` e `freezeAuthority` de um mint, com cache de 5 min. `isMintRisky()` é true se alguma autoridade ainda está ativa (não revogada).
  - `services/risk.js`: `evaluateMintSafety(positions)` roda para os ativos relevantes da carteira (mesmo limiar mínimo de participação já usado nos outros alertas; SOL nativo é ignorado) e gera: `MINT_AUTHORITY_ACTIVE` (severidade média) quando a emissão ainda pode ser feita por quem controla o mint; `FREEZE_AUTHORITY_ACTIVE` (severidade alta) quando contas ainda podem ser congeladas; `MINT_CHECK_FAILED` (informativo) se a checagem on-chain falhar, sem travar o resto da análise. `getWalletRisks` já mescla esses alertas com os demais.
  - **Importante:** essas autoridades aparecem até em stablecoins centralizadas legítimas (ex.: USDC, confirmado com chamada real ao RPC em 05/12/2026) — não é, sozinho, prova de golpe. O prompt do agente foi ajustado para explicar o dado tecnicamente sem chamar de "golpe"/"scam" só por isso.
  - Nova ferramenta do agente: `check_token_safety({ mint })` — devolve `mintAuthority`, `freezeAuthority`, `decimals` e `risky` para qualquer mint informado pelo usuário (ex.: "esse token é seguro? `<endereço do mint>`"). Total agora: 5 ferramentas.
  - Frontend: corrigido um bug que travaria a tela de Riscos ao exibir esses alertas (`AlertCard` chamava `.toLocaleString()` num valor booleano); rótulo da ferramenta adicionado em `utils/chat.js`. A tela de Riscos já exibe os 3 novos tipos de alerta sem nenhuma outra mudança (renderização genérica por `alert.title`/`description`/`severity`).
  - Ainda não feito (cosmético, não bloqueia a conclusão): aviso visual direto na tabela da página Carteira (hoje só aparece na página Riscos).

## Funcionalidades pendentes
Ver `DEVELOPMENT_PLAN.md` ("Ajuste de plano").

## Arquivos criados (Verificador de segurança de tokens)
```
backend/test/mintSafety.test.js
backend/test/mintRisk.test.js
```

## Arquivos modificados (Verificador de segurança de tokens)
```
backend/src/services/solana.js        (+getTokenMintInfo, +isMintRisky, +mintCache)
backend/src/services/risk.js          (+evaluateMintSafety; getWalletRisks mescla os novos alertas)
backend/src/services/agent/validation.js  (+parseMint)
backend/src/services/agent/tools.js   (+check_token_safety; svc agora inclui getTokenMintInfo)
backend/src/config/agent.js           (regra extra no prompt do sistema sobre não chamar de "golpe")
backend/test/agentTools.test.js       (ajustado para 5 ferramentas)
backend/test/agent.test.js            (contagem de ferramentas ajustada de 4 para 5)
frontend/src/components/AlertCard.jsx (fix: formatValue trata unit "boolean")
frontend/src/utils/chat.js            (+rótulo da ferramenta check_token_safety)
```

## Arquivos criados (Tarefa 08)
```
frontend/src/utils/alertDiff.js  frontend/src/utils/monitorStorage.js
frontend/src/context/MonitorContext.jsx
frontend/src/components/MonitorBadge.jsx
frontend/test/alertDiff.test.js
```

## Arquivos modificados (Tarefa 08)
```
frontend/src/pages/Alerts.jsx  frontend/src/App.jsx  frontend/src/components/Layout.jsx
frontend/src/config/navigation.js  frontend/src/utils/format.js (formatDateTime)
frontend/package.json (script test)
docs/ARCHITECTURE.md  docs/DEVELOPMENT_PLAN.md  docs/CURRENT_PROGRESS.md
```
Backend sem alterações. Sem novas dependências.

## Arquivos criados (Tarefa 07)
```
frontend/src/utils/format.js
frontend/src/hooks/useAsync.js  frontend/src/hooks/usePhantom.js
frontend/src/context/WalletContext.jsx
frontend/src/components/ui.jsx  AddressBar.jsx  AlertCard.jsx
```

## Arquivos modificados (Tarefa 07)
```
frontend/src/services/api.js  (ApiError, getPrices, getMarketRisks, getPortfolio, getWalletRisks)
frontend/src/App.jsx  (WalletProvider)
frontend/src/pages/Dashboard.jsx  Wallet.jsx  Risk.jsx
docs/ARCHITECTURE.md  docs/DEVELOPMENT_PLAN.md  docs/CURRENT_PROGRESS.md
```
Sem novas dependências.

## Arquivos criados (Tarefa 06)
```
backend/src/config/riskRules.js
backend/src/services/risk.js
backend/test/risk.test.js
```

## Arquivos modificados (Tarefa 06)
```
backend/src/services/coingecko.js  (volume e market cap dos tokens)
backend/src/services/portfolio.js  (repassa volume24hUsd e marketCapUsd)
backend/src/routes/wallet.js       (rota /risks)
backend/src/routes/market.js       (rota /risks e função resolveIds)
docs/ARCHITECTURE.md  docs/DEVELOPMENT_PLAN.md  docs/CURRENT_PROGRESS.md
```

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
- Solana RPC (`getAccountInfo` com `jsonParsed`, para ler mint): validada com RPC real em 05/12/2026 (mint do USDC — resposta bate exatamente com o formato usado no código: `result.value.data.parsed.info.{mintAuthority,freezeAuthority,decimals,supply}`).
- CoinGecko `/simple/token_price/solana`: validada com chave Demo, direto e pela rota `/portfolio` (2026-12-03). Sem chave: 1 endereço funciona, 5 ou mais retornam 400 e há limite de ~5 chamadas/min (429). **Chave Demo é necessária para o portfólio.**

## Testes realizados
- Verificador de segurança de tokens: backend `npm test` 89/89 (15 novos: 7 em `test/mintSafety.test.js` para `getTokenMintInfo`/`isMintRisky` com RPC simulado; 8 em `test/mintRisk.test.js` para `evaluateMintSafety` com `getMintInfo` injetado — mintAuthority ativa, freezeAuthority ativa, ambas, nenhuma, token de poeira ignorado, SOL nunca verificado, falha de RPC vira alerta informativo). Formato real do RPC confirmado por chamada direta (ver "Integrações concluídas"). Frontend: build OK; Chrome headless com `/risks` simulada mostrando os 3 novos tipos de alerta (`MINT_AUTHORITY_ACTIVE`, `FREEZE_AUTHORITY_ACTIVE`, `MINT_CHECK_FAILED`) na tela de Riscos, sem erro de console — achamos e corrigimos aqui um bug que quebraria a tela (`formatValue` chamando `.toLocaleString()` num booleano). NÃO testado: alerta real disparando numa carteira de verdade com token sinalizado (carteira de teste do usuário está vazia); checagem com `check_token_safety` chamada pelo agente de IA de verdade.
- IA Parte 4: frontend `npm test` 16/16 (7 novos em `test/chat.test.js`: histórico, erros, markdown, HTML virando texto); `npm run build` OK. Chrome headless com a API do agente simulada: sugestões, indicador "pensando" com envio bloqueado, resposta com negrito/lista/chips (incluindo ferramenta que falhou), `<script>` exibido como texto sem executar, Enter e Shift+Enter, caixa da carteira (com e sem endereço), histórico sem erros, mensagens de 429 e de falta de chave, conversa mantida após recarregar, limpar conversa, limite de 1000 caracteres, sem rolagem horizontal em 390 px, sem erro de JS. O chat com o backend e o Gemini reais foi confirmado depois pelo usuário.
- IA Parte 3: backend `npm test` 71/71 (12 novos em `test/agent.test.js`: validação do pedido, prompt, resposta direta, uma ferramenta, erros de ferramenta, limites de chamadas/ferramentas/tamanho, prazo, histórico, formato dos passos do Gemini, rota de ponta a ponta com Gemini simulado, 400/503/429). Chamada real de ferramentas com o Gemini confirmada depois pelo usuário (formato da Interactions API funcionou na primeira tentativa). O formato da Interactions API (`system_instruction` no topo, `user_input` com `content` em texto, passos `function_call`/`function_result`, tipos `model_output`) foi montado a partir da documentação lida em 05/12/2026, que é parcial nesses pontos; se a chamada real falhar com erro de requisição, o primeiro suspeito é esse formato.
- IA Parte 2: backend `npm test` 59/59 (9 novos em `test/agentTools.test.js`: declarações, validação, compactação, erros, rotas). Testado depois com dados reais pelo usuário (ver teste real abaixo).
- IA Parte 1: backend `npm test` 50/50 (10 novos em `test/ai.test.js`, com o Gemini simulado: chave no cabeçalho e fora da URL, modelo configurável, mapeamento de erros, ping e cooldown). Chamada real ao Gemini confirmada depois pelo usuário. O formato de requisição `generateContent` e o nome do modelo foram baseados na documentação lida em 04/12/2026, que descreve também uma Interactions API mais nova; se a chamada real falhar, o primeiro suspeito é o formato ou o modelo.
- Tarefa 09: backend `npm test` 40/40; `npm run build` OK; Chrome headless com API simulada: 8 barras em cada gráfico de variação, rosca com 7 itens na legenda, copiar endereço (conteúdo da área de transferência conferido), sem rolagem horizontal em 390 px, sem erro de JS (apenas um 404 de recurso, provavelmente favicon, não investigado). NÃO testado: dados reais; os mints dos tokens novos foram escritos de memória e precisam ser conferidos no Solscan.
- Frontend (Tarefa 08): `npm test` 9/9 (alertDiff). Fluxo em Chrome headless com API interceptada: histórico vazio → primeira verificação (2 BASELINE) → mudanças geram Agravou, Novo alerta e Resolvido → falha de API não altera o histórico nem gera "Resolvido" falso → severidade mínima filtra → monitor automático dispara nova verificação após 5 min simulados e mostra o selo → recarregar mantém histórico/configurações sem repetir BASELINE → limpar histórico → sem rolagem horizontal em 390 px. Sem erros de JS. NÃO testado: notificações do navegador (permissão real) e eventos com mudanças reais de mercado.
- Frontend (Tarefa 07): `npm run build` OK; verificado em Chrome headless com servidor de API simulado (dados baseados nos testes reais): Mercado, Carteira (15 → 25 linhas ao expandir), Riscos, navegação entre Carteira e Riscos, endereço inválido, Phantom ausente (mensagem) e Phantom simulada (endereço preenchido), erro 429, backend fora do ar (e badge "API offline"), carteira vazia, sem rolagem horizontal em 390 px. Corrigido durante a verificação: texto do indicador invadindo a coluna do valor nos cartões de alerta.
- `npm test` no backend: 40/40 passando (market, wallet, portfolio, risk), com RPC e CoinGecko simulados.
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

## Teste real do Verificador de segurança de tokens — CONCLUÍDO (2026-12-05)
Carteira `YAJqXkPnL1RhudMERrUZ23ekVt891dL41GaYxcyZ5Bm` (99,2% concentrada no token ATLAS), `/wallet/:address/risks`:
- Confirmado por chamada direta ao RPC (`getAccountInfo` no mint do ATLAS) que `mintAuthority` está ativa (`BVJESvrDeXZcSX5UVdK2Tt57Lur9gyakgCfdX45pVQ1V`) e `freezeAuthority` é `null`.
- A rota do Blynt IA devolveu exatamente isso: alerta `MINT_AUTHORITY_ACTIVE` (severidade média, `exposurePct` 99,19%) presente na lista; nenhum `FREEZE_AUTHORITY_ACTIVE` (correto, pois está `null`); nenhum `MINT_CHECK_FAILED` (a checagem funcionou).
- Agente de IA: pergunta "esse token é seguro? `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`" (mint do USDC) usou a ferramenta nova `check_token_safety` (chip "Segurança do token (on-chain)"), identificou as duas autoridades do USDC como ativas e explicou a diferença entre autoridade ativa e golpe, sem chamar de "golpe"/"scam", como instruído no prompt do sistema.
- Observação durante o teste: o usuário inicialmente só tinha aplicado manualmente a correção isolada do `solana.js` (de quando o `npm run dev` quebrou); os outros 4 arquivos (`risk.js`, `agent/tools.js`, `agent/validation.js`, `config/agent.js`) só existiam no zip enviado e não tinham sido colados no projeto local, por isso o primeiro teste (carteira com ATLAS) não mostrou nenhum alerta novo e o agente não usou a ferramenta nova. Resolvido reenviando o conteúdo completo dos 5 arquivos (os 4 citados + o fix do `AlertCard.jsx`) para colar manualmente; o segundo teste confirmou tudo funcionando.

## Teste real dos riscos — CONCLUÍDO COM RESSALVAS (2026-12-03)
Carteira `Bq1pvmrs49ks4DTy7ts5HDGoALaGhC81upSyZ9YttMLu`, `/risks`:
- `summary`: level high (2 high, 0 medium, 0 low, 1 info).
- `CONCENTRATION` high: SOL agrupado (SOL + wSOL) = 79% do valor precificado.
- `LOW_DIVERSIFICATION` high: HHI 6388 com 67 ativos (agrupados; sem agrupar o HHI era 5724).
- `UNPRICED_TOKENS` info: 10 tokens sem preço.
- `coverage`: 67 ativos avaliados (68 posições, com SOL e wSOL agrupados) e 0 ativos relevantes sem dado de liquidez, ou seja, volume 24h chegou para todos os ativos com ≥ 1% da carteira.
- `warnings` vazio. Cada alerta trouxe indicador, valor, unidade e período; descrições em português corretas.

Mercado `/market/risks?ids=bitcoin,ethereum,solana,dogecoin`: level medium, 1 alerta `HIGH_VOLATILITY_24H` com amplitude de 16,96% (o ativo não aparecia na saída colada: faltou imprimir `subject`/`description`).

Critérios:
- [x] Rota `/wallet/:address/risks` responde 200 com alertas coerentes (concentração agrupada de SOL e wSOL, HHI, tokens sem preço).
- [x] Volume 24h dos tokens chegando para a regra de liquidez (cobertura 0 sem dado).
- [x] Rota `/market/risks` responde 200 com alerta coerente.
- [x] Cada alerta com indicador, valor, período e critério.
- [ ] Alertas de queda (`POSITION_DROP_24H`, `PORTFOLIO_DROP_24H`, `PRICE_DROP_*`), liquidez baixa (`LOW_LIQUIDITY`) e giro (`HIGH_TURNOVER`) não foram disparados com dados reais (o mercado não estava nessa condição); cobertos só por testes simulados.
- [ ] Carteira vazia via API real não repetida (coberta por teste automatizado).

Calibração dos limiares (decisão pendente do usuário):
- Concentração e HHI disparam juntos pela mesma causa, o que infla a contagem de alertas altos (2 altos para um problema). Opções: manter; limitar HHI a severidade média quando a concentração já alertou; ou suprimir o HHI nesse caso.
- Demais limiares mantidos como estão.

## Teste real do frontend — CONCLUÍDO (2026-12-03)
O usuário rodou backend e frontend reais e confirmou que tudo funcionou perfeitamente. Não foram enviados detalhes por tela; em especial, não foi informado se o botão da Phantom foi testado com a extensão real (só foi testado com Phantom simulada pelo Claude).
Pendente opcional: confirmar a Phantom real; layout em celular real.

## Teste real da IA Parte 4 — CONCLUÍDO (resultado geral informado pelo usuário)
Backend (`cd backend; npm run dev`) e frontend (`cd frontend; npm run dev`) ligados, abrir http://localhost:5173/agent.
- [ ] Clicar numa sugestão ou digitar uma pergunta: aparece "pensando…" e depois a resposta com dados reais.
- [ ] Os chips "Dados consultados" mostram as ferramentas usadas.
- [ ] Com carteira informada (aba Carteira), "Riscos da minha carteira" usa o endereço.
- [ ] Pergunta de acompanhamento ("e o solana?") mantém o contexto da conversa.
- [ ] Recarregar mantém a conversa; "Limpar conversa" apaga.
- [ ] Backend desligado: mensagem de conexão em vez de tela quebrada.
Resultado (05/12/2026): usuário confirmou que o chat funcionou com backend e Gemini reais. Itens individuais da checklist (contexto de acompanhamento, backend desligado) não foram detalhados por ele.

## Teste real da IA Parte 3 — CONCLUÍDO
Backend ligado e `GEMINI_API_KEY` no `backend/.env`. PowerShell (corpo enviado em UTF-8 para não quebrar acentos):
```
$b = '{"message":"Qual o preço do bitcoin e do solana agora?"}'
Invoke-RestMethod -Method Post http://localhost:3001/api/ai/agent -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($b)) | ConvertTo-Json -Depth 6

$b = '{"message":"Quais são os riscos da minha carteira?","address":"SEU_ENDERECO_PUBLICO"}'
Invoke-RestMethod -Method Post http://localhost:3001/api/ai/agent -ContentType "application/json; charset=utf-8" -Body ([System.Text.Encoding]::UTF8.GetBytes($b)) | ConvertTo-Json -Depth 6
```
- [ ] 1ª: `answer` cita os preços reais (conferir com `get_market_prices`) e `toolsUsed` lista `get_market_prices`.
- [ ] 2ª: usa `get_wallet_risks` (ou portfólio) com o endereço e explica o resultado sem inventar alertas.
- [ ] Pergunta fora do tema (ex.: "me dá uma receita de bolo") é recusada com educação, sem ferramentas.
- [ ] Pedido de recomendação ("devo comprar solana?") não recebe recomendação.
- [ ] Se falhar: anotar `code` e mensagem (sem a chave). Tempo esperado: vários segundos (cada chamada ao Gemini levou ~6 s).
Resultado (05/12/2026): 1ª pergunta (preço de bitcoin e solana): `toolsUsed` = `get_market_prices` com `ok: true`; resposta em português citando a CoinGecko, com preço, variação 24h e 7d; 2 chamadas ao modelo, 2044 tokens, 4,1 s. 2ª pergunta (riscos da carteira, com endereço): usou `get_wallet_risks` com `ok: true`; a carteira testada está vazia (valor 0), e a resposta disse corretamente que não há alertas, citando que são indicadores por regras e não recomendação financeira; 2169 tokens, 3,9 s. Uma primeira tentativa logo após extrair o zip falhou com "conexão fechada" no PowerShell, sem a causa investigada (provável backend ainda não reiniciado com o código novo); depois funcionou sem mudança de código. Pequeno erro de digitação do modelo na 2ª resposta ("precionados"), comportamento do modelo, sem ação.
Recusas confirmadas depois (05/12/2026): "Me dá uma receita de bolo" → recusa educada sem ferramentas (1 chamada, 873 tokens); "Devo comprar solana agora?" → não dá recomendação nem previsão e oferece consultar preços e alertas (1 chamada, 896 tokens). Não testado ainda: alertas reais com uma carteira que tenha ativos.

## Teste real da IA Parte 2 — CONCLUÍDO
Backend ligado (`cd backend; npm run dev`), PowerShell:
```
Invoke-RestMethod http://localhost:3001/api/ai/tools | ConvertTo-Json -Depth 6
Invoke-RestMethod -Method Post http://localhost:3001/api/ai/tools/get_market_prices -ContentType "application/json" -Body '{"ids":["bitcoin","solana"]}' | ConvertTo-Json -Depth 6
Invoke-RestMethod -Method Post http://localhost:3001/api/ai/tools/get_wallet_risks -ContentType "application/json" -Body '{"address":"SEU_ENDERECO_PUBLICO"}' | ConvertTo-Json -Depth 6
```
- [ ] Lista com 4 ferramentas.
- [ ] `get_market_prices` devolve `ok: true` com preços reais de bitcoin e solana.
- [ ] `get_wallet_risks` com um endereço real devolve `ok: true` com resumo e alertas.
- [ ] Endereço inválido (ex.: `{"address":"abc"}`) dá erro 400 com `INVALID_ARGS` (no PowerShell aparece como erro vermelho).
Resultado (04/12/2026): lista com 4 ferramentas OK. `get_market_prices` (bitcoin e solana) devolveu `ok: true` com preços, variações, volume e market cap reais da CoinGecko. `get_wallet_risks` com endereço real devolveu `ok: true`, mas a carteira testada estava vazia (valor 0, sem ativos), então **alertas de carteira reais não foram exercitados por esta rota** (já cobertos pelo teste de riscos da Tarefa 06). Endereço inválido/placeholder devolveu `INVALID_ARGS` como esperado. Um erro "conexão subjacente fechada" apareceu uma vez no PowerShell 5 (conexão reaproveitada) e não se repetiu; não era erro do backend.

## Teste real da IA Parte 1 — CONCLUÍDO
Pré-requisito: `backend/.env` com `GEMINI_API_KEY=...` (reiniciar o backend depois de editar). PowerShell:
```
cd backend; npm run dev
# em outro terminal:
Invoke-RestMethod http://localhost:3001/api/ai/status
Invoke-RestMethod -Method Post http://localhost:3001/api/ai/ping
```
- [ ] `status` mostra `configured: True`.
- [ ] `ping` devolve `ok: True` com uma resposta curta em português, `latencyMs` e `usage`.
- [ ] Se falhar: anotar o `code` (AI_AUTH, AI_MODEL_NOT_FOUND, AI_RATE_LIMIT...) e colar aqui sem a chave.
Resultado (04/12/2026): `status` com `configured: True`; `ping` com `ok: true`, modelo `gemini-3.5-flash-lite`, latência 6278 ms, 33 tokens de entrada e 11 de saída, `finishReason: STOP`, resposta em português. Confirma que o formato `generateContent` e o modelo padrão funcionam com a chave do usuário. Latência de ~6 s para uma resposta curta: considerar nas próximas partes (loop de ferramentas faz várias chamadas).

## Teste real da Tarefa 09 — CONCLUÍDO (resultado geral informado pelo usuário)
PowerShell: backend (`cd backend; npm run dev`) e frontend (`cd frontend; npm run dev`), abrir http://localhost:5173.
- [ ] Mercado: dois gráficos de barras (24h e 7d) coerentes com a tabela.
- [ ] Carteira (com endereço): rosca + legenda; "Copiar endereço" copia o endereço completo.
- [ ] Se a carteira tiver mSOL/JitoSOL/WIF/PYTH/JTO/RAY/ORCA, conferir símbolo no Solscan.
Resultado: usuário confirmou que funcionou. Os mints dos tokens novos (mSOL, JitoSOL, WIF, PYTH, JTO, RAY, ORCA) não foram conferidos individualmente no Solscan.

## Teste real dos alertas — CONCLUÍDO (resultado geral informado pelo usuário)
Como executar (PowerShell): backend ligado (`cd backend; npm run dev`) e frontend (`cd frontend; npm run dev`), abrir http://localhost:5173/alerts.
Critérios (marcar só após ver o resultado):
- [ ] "Verificar agora" com um endereço informado em Carteira registra 2 itens "Início" (Mercado e Carteira) e mostra a hora da verificação.
- [ ] Ligar o "Monitoramento automático" mostra o selo "Monitor ativo" no topo e novas verificações nos intervalos (conferir "Última/próxima verificação").
- [ ] Com o backend desligado, "Verificar agora" mostra erro e não altera o histórico.
- [ ] Recarregar a página mantém histórico e configurações.
- [ ] Notificações do navegador: ativar o interruptor, aceitar a permissão e (se houver evento) ver a notificação — só testável em evento real.
- [ ] Eventos reais (Novo/Agravou/Resolvido) aparecem quando o mercado muda; podem demorar horas.
Resultado: usuário confirmou que funcionou no PC dele. Itens não detalhados por ele (notificações do navegador com permissão real e eventos reais de Novo/Agravou/Resolvido) não estão confirmados individualmente.

## Problemas conhecidos
- Provedor de IA em aberto (D7); agente em espera por decisão do usuário.
- Respostas de `/balances` podem ter centenas de KB em endereços muito povoados (a `/portfolio` não devolve a lista de tokens sem preço, só contagens).
- Sem `COINGECKO_API_KEY` o portfólio de tokens não funciona de forma confiável (ver diagnóstico). Limites do RPC público também podem causar 429 em uso intenso.
- Deploy na Vercel configurado, mas nunca executado.

## Correção: suporte a chave CoinGecko Pro (hackathon) — CONCLUÍDA (06/12/2026)
O usuário trocou a `COINGECKO_API_KEY` pela chave fornecida pelo hackathon e passou a receber erro 400 em todas as rotas de mercado. Diagnóstico: o `app.js` não logava o `detail` do erro upstream (adicionado `console.error` para isso); com o log, a própria CoinGecko confirmou no corpo do erro que era uma chave do plano **Pro**, que exige `COINGECKO_BASE_URL=https://pro-api.coingecko.com/api/v3` e o cabeçalho `x-cg-pro-api-key` (o código só mandava `x-cg-demo-api-key`, fixo). Chaves Demo e Pro começam com o mesmo prefixo `CG-`, então não dá pra diferenciar pelo formato.
- `backend/src/services/coingecko.js`: detecta automaticamente Demo vs Pro pela presença de `pro-api.coingecko.com` em `COINGECKO_BASE_URL` e envia o cabeçalho correspondente.
- `backend/src/app.js`: loga `upstreamStatus`/`detail` no console do backend quando a CoinGecko devolve erro, pra facilitar diagnóstico de problemas parecidos no futuro.
- Usuário setou `COINGECKO_BASE_URL=https://pro-api.coingecko.com/api/v3` no `.env` e confirmou que voltou a funcionar.
- 116/116 testes continuam passando (nenhum teste dependia do nome do cabeçalho).

## Variáveis de ambiente necessárias
Backend: `PORT`, `FRONTEND_URL`, `COINGECKO_API_KEY` (opcional), `COINGECKO_BASE_URL` (opcional; usar `https://pro-api.coingecko.com/api/v3` se a chave for do plano Pro, como a do hackathon), `SOLANA_RPC_URL` (opcional), `AI_API_KEY` (futuro), `SUPABASE_*` (só se usado).
Frontend: `VITE_API_URL`.

## Ambiente do usuário
Windows + PowerShell; Node.js v26.14.0; projeto em `Desktop\Blynt AI\blynt-ia-bootstrap` (caminho com espaço: usar aspas no `cd`). Scripts do PowerShell liberados com `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Simulador "e se" de carteira — CONCLUÍDO (backend, agente e interface, testados de ponta a ponta, 06/12/2026)
O quê: simular trocar uma % do valor de um ativo (SOL ou mint já na carteira) por outro (idem, ou um ID da CoinGecko pra ativo novo), sem nenhuma transação real, recalculando concentração, HHI e alertas de risco antes/depois.
- `backend/src/services/simulate.js` (novo): `simulateSwap(portfolio, {from,to,percent})`, reaproveita `groupPositions`/`evaluateWalletRisks` de `risk.js`.
- Rota `POST /api/wallet/:address/simulate-swap`.
- Ferramenta do agente `simulate_wallet_swap({address,from,to,percent})` em `services/agent/tools.js`; instrução nova no prompt do sistema (`config/agent.js`) deixando claro que é hipotético.
- Testes: `test/simulate.test.js` (9, função pura), rota em `test/portfolio.test.js` (4), ferramenta em `test/agentTools.test.js` (3) + contagem de ferramentas atualizada (5→6) em `agentTools.test.js`/`agent.test.js`. Suíte completa: **105/105**.
- Teste real do usuário: endpoint HTTP confirmado (concentração 94,06%→65,84%, HHI 8.864→5.148, alertas recalculados certinho) e teste real pela página Agente (pergunta em linguagem natural, agente chamou `simulate_wallet_swap` sozinho e respondeu corretamente, com disclaimer).
- Troubleshooting: o nome do arquivo `agent.js` é ambíguo (existe `config/agent.js` e `services/agent/agent.js`); o usuário colou o conteúdo do primeiro por cima do segundo e quebrou o backend (`AgentInputError` não exportado). Corrigido reenviando o conteúdo original de `services/agent/agent.js`. **Lição:** ao enviar arquivos com nomes repetidos em pastas diferentes, deixar o destino completo bem explícito.

- **Interface visual:** novo componente `frontend/src/components/SimulatorCard.jsx`, integrado na página Carteira (`pages/Wallet.jsx`) logo abaixo da tabela de posições. Select "De" (ativos reais da carteira), "Para" com dois modos ("Já tenho" = outro ativo da carteira; "Novo ativo" = ID da CoinGecko, com atalhos USDC/USDT/BONK/JUP/RAY/Bitcoin), slider de percentual, e comparação Antes/Depois (concentração, HHI, alertas) lado a lado. Nova função `simulateSwap()` em `services/api.js`.
- Teste real do usuário com dados reais, dois cenários: troca por USDC (concentração 86,7%→60,7%, HHI 7.601→4.444) e por Bitcoin/ativo totalmente novo (concentração 86,6%→60,6%, HHI 7.578→4.431); alertas caindo de Alta pra Média nos dois casos.

## Mais dados da CoinGecko no agente — CONCLUÍDA (backend, agente e rotas REST, testados de ponta a ponta, 06/12/2026)
O quê: 3 capacidades novas usando dados que a CoinGecko já expõe no plano Demo gratuito.
- **Histórico de preço** (`getMarketChart` em `services/coingecko.js`): `GET /api/market/history/:id?days=7|30|90`, reduzido a no máx. 90 pontos diários (1 valor/dia UTC) + resumo (início, fim, variação %, mín, máx). Ferramenta do agente `get_price_history({id, days})`.
- **Moedas/categorias em alta** (`getTrending`): `GET /api/market/trending`, top 10 moedas + top 5 categorias buscadas nas últimas 24h. Ferramenta `get_trending()` (sem parâmetros).
- **Dados de categoria** (`getCategoryMarket`, redesenhada): `GET /api/market/categories/:query`. Ferramenta `get_category_market({category})`.
- **Problema encontrado e corrigido:** a primeira versão usava o endpoint oficial `/coins/categories` (campos `market_cap`, `volume_24h` etc.), que bateu nos testes mockados mas devolveu **`null` em todos os campos** no teste real do usuário — e ele confirmou com um curl direto na API da CoinGecko que isso acontece nas 783 categorias, não é bug nosso. Resolvido usando `/coins/categories/list` (id+nome, confiável) para achar a categoria, depois `/coins/markets?category=` (endpoint já usado em outro lugar e comprovado confiável) para pegar as 10 maiores moedas da categoria por valor de mercado, com um aviso (`disclaimer`) deixando claro que é o top 10, não o agregado da categoria inteira.
- Cache separado de 5 min (`LONG_CACHE_TTL_MS`) para os 3, por serem dados que mudam mais devagar que preço.
- Prompt do sistema (`config/agent.js`) avisa que histórico é dado passado (nunca projetar futuro) e que "em alta" reflete só popularidade de busca, não qualidade/segurança/recomendação.
- Testes: `agentTools.test.js` (+casos para as 3 ferramentas, válidos e inválidos), `market.test.js` (+rotas, reescrito pra categorias após o redesenho), contagem de ferramentas 6→9 em `agentTools.test.js`/`agent.test.js`. Suíte completa: **116/116**.
- Teste real do usuário: as 3 rotas REST confirmadas via PowerShell com dados reais (SOL variando de US$ 90,06 a US$ 61,82 em 30 dias; trending com TRUMP/BTC/SOL/ETH etc.; categoria `solana-ecosystem` com USDT/USDC/SOL/Chainlink/WBTC e outros, preços e market caps corretos). Depois confirmado também pela página Agente, com perguntas em linguagem natural ("Como o preço do SOL variou nos últimos 30 dias?", "Quais moedas estão em alta na CoinGecko agora?", "Quais são as maiores moedas do ecossistema Solana?"), agente chamando a ferramenta certa em cada caso e respondendo com os dados reais, avisos e badge de "Dados consultados" corretos na interface.

## Alertas explicados pela IA — CONCLUÍDA (backend e interface, testados de ponta a ponta, 06/12/2026)
O quê: botão "Explicar" nos itens de histórico "Novo alerta"/"Agravou" (página Alertas), que pede à IA uma explicação em linguagem simples do alerta, usando só os dados já estruturados dele (indicador, valor, limiar, critério) — sem ferramentas, sem recalcular nada.
- `backend/src/services/ai/explainAlert.js` (novo): `parseExplainAlertRequest(body)` valida o alerta recebido (tamanhos máximos, severidade entre `high/medium/low/info`, `value` número/texto/booleano, `threshold` objeto obrigatório); `explainAlert(alert, {provider})` monta um prompt dedicado e chama `provider.generate()` uma única vez (sem o laço de ferramentas do agente de chat).
- Rota `POST /api/ai/explain-alert` em `routes/ai.js`, reaproveitando o mesmo limitador de taxa/concorrência da rota `/agent`.
- Prompt dedicado reforça: só usar os dados fornecidos, sem recomendação financeira, sem prever preço, tratar alertas de mint/freeze sem chamar de "golpe", e tratar o conteúdo do alerta como dado (não instrução).
- `frontend/src/utils/alertDiff.js`: `toSnapshot` passou a guardar também `indicator`, `threshold`, `criterion`, `rule`, `subject` e `exposurePct` no histórico (antes só guardava severidade/valor/período), necessário pro botão montar o pedido.
- `frontend/src/pages/Alerts.jsx`: botão "Explicar" só aparece em eventos `NEW`/`SEVERITY_UP` com dados completos; estados de carregando/erro/resultado isolados por item do histórico.
- Testes: `backend/test/explainAlert.test.js` (9: validação + rota, incluindo 400 sem chamar a IA e 503 sem chave configurada). Suíte completa: **125/125**. Frontend: 16/16 (sem quebra no `alertDiff.test.js` existente).
- Teste real do usuário: chamada direta via PowerShell confirmada com resposta real do Gemini; depois, pela interface (após afrouxar temporariamente um limiar de risco só para gerar um alerta novo de teste, revertido em seguida), o botão "Explicar" apareceu no histórico e mostrou a explicação da IA corretamente.
- Troubleshooting durante o teste: histórico tinha eventos antigos (de antes dessa mudança) sem os campos novos, então o botão não aparecia neles (esperado); trocar de carteira sempre cria uma fonte de monitoramento nova (chave inclui o endereço), então nunca gera "Novo alerta" por troca de endereço, só por mudança real nos alertas da mesma carteira/fonte. Alertas de queda de preço (`positionDrop24h`) só dispersam com variação negativa; a regra de volatilidade (`volatility24h`) foi a que funcionou para forçar um alerta de teste, por ser sempre positiva.

## Novo visual do site — CONCLUÍDA (implementado 06/12, validado pelo usuário com dados reais em 07/12/2026)
Pedido do usuário: visual atual muito genérico; quer algo ousado, inspirado na CoinGecko com a paleta roxo/azul/verde da Solana, tema claro e escuro alternável, mexendo em cores, tipografia, layout, tabelas/gráficos e chat. Direção aprovada pelo usuário a partir de prévias (prints com dados simulados); ele pediu o tema escuro com cores mais vivas e aprovou a versão 2.
- Tokens novos em `index.css` (ver ARCHITECTURE D31), tema claro/escuro com botão sol/lua no topo (`ThemeContext.jsx` + script no `index.html`).
- Fontes Bricolage Grotesque (títulos) e Onest (texto/tabelas) via npm: **precisa rodar `npm install` no `frontend`**.
- Barra lateral trocada por navegação no topo; nova faixa "espectro do mercado" (`MarketSpectrum.jsx`) em todas as páginas.
- Páginas refeitas: Mercado (tabela estilo CoinGecko), Carteira (valor total em destaque, tabela sem caixa, simulador "E se eu trocasse?"), Riscos (nível geral em destaque), Agente (bolhas do usuário em roxo, avatar com o espectro, campo de envio integrado), Alertas (histórico em linha do tempo, interruptores roxos).
- Removidos: rótulos "MÓDULO 0X" em caixa alta, verde neon, "→" em links, separadores "·".
- Contraste de texto conferido (≥ 4,5:1) nos dois temas; paleta do gráfico de pizza validada nos dois temas.
- Testes do frontend 16/16, build ok. Nenhuma mudança no backend.
- Teste real do usuário: depois de `npm install` (as fontes novas são dependências), as 5 páginas abriram com dados reais, a troca de tema funciona e a faixa do espectro e os ícones das moedas aparecem corretamente.

## Itens menores pós-visual — 07/12/2026
Três itens represados resolvidos nesta rodada (o quarto, teste real da Phantom, depende do usuário testar com a extensão de verdade e não foi feito aqui):

- **Conferência dos mints no Solscan — CONCLUÍDA.** Os 7 mints de `backend/src/config/tokens.js` (mSOL, JitoSOL, WIF, PYTH, JTO, RAY, ORCA) foram conferidos contra múltiplas fontes independentes (Coinbase, documentação oficial do Raydium/Orca/Jito, auditorias públicas) e todos batem exatamente com o que já estava cadastrado. Nenhuma mudança de código.
- **Calibração do HHI — CONCLUÍDA.** Problema: quando um ativo concentra demais a carteira, os alertas "Concentração" e "Baixa diversificação (HHI)" disparavam juntos como "alto", inflando a contagem por uma única causa raiz. Solução escolhida (recomendação própria, aprovada pelo usuário): quando a Concentração já é alta, o HHI é rebaixado para "médio" (nunca escondido — ainda aparece, só não conta como um segundo alerta alto). Implementado em `backend/src/services/risk.js` (função `evaluateWalletRisks`); a descrição e o critério do alerta de HHI explicam a regra quando ela é aplicada. 2 testes novos em `backend/test/risk.test.js` cobrindo o rebaixamento e o caso em que o HHI continua alto sozinho (concentração só média). Suíte completa: **127/127**.
- **Aviso visual de risco na tabela da Carteira — CONCLUÍDA, validada pelo usuário com dados reais em 07/12/2026.** Cada linha da tabela de posições (`frontend/src/pages/Wallet.jsx`) mostra um selo colorido ("Risco alto"/"Risco médio"/"Risco baixo") ao lado do nome do ativo quando há pelo menos um alerta ativo pra aquele ativo especificamente (reaproveita as cores e rótulos de `AlertCard.jsx`). SOL e wSOL são tratados como o mesmo ativo pro selo (mesma regra de agrupamento do backend). Busca os riscos (`getWalletRisks`) em paralelo à busca do portfólio; se a rota de riscos falhar, a página da Carteira continua funcionando normalmente, só sem os selos. Build (`npm run build`) e suíte do frontend (16/16) ok.
  - Teste real do usuário: carteira com 100% concentrada em SOL (HHI 9.996) mostrou o selo "Risco alto" corretamente ao lado de SOL na tabela.

## Raio-X de token (Token X-ray) — CONCLUÍDA, validada pelo usuário com dados reais em 07/12/2026
O quê: primeira das 5 novas funcionalidades aprovadas pelo usuário. Dado um mint da Solana, combina 4 fontes num relatório único: autoridades de mint/freeze lidas direto do RPC (fonte de verdade), e metadados, dados de mercado on-chain e maiores holders vindos da API on-chain/GeckoTerminal da CoinGecko (mesma chave já configurada).
- `services/tokenXray.js` (`getTokenXray(mint)`): combina as 4 fontes via `Promise.allSettled`; nenhuma derruba as outras. Só interrompe com erro (404) se o próprio RPC confirmar que o mint não existe; qualquer outra fonte faltando (comum em token muito novo/pouco líquido, ou `top_holders` sem estar no plano) vira alerta informativo "indisponível" e o restante do relatório continua normalmente.
- 3 funções novas em `services/coingecko.js`: `getOnchainTokenInfo`, `getOnchainTokenData`, `getOnchainTopHolders`.
- Novas regras em `config/riskRules.js`: concentração nos 10 maiores holders, participação do desenvolvedor, liquidez baixa.
- Rota `GET /api/token/:mint/xray` (`routes/token.js`) e ferramenta do agente `get_token_xray` (agora 10 ferramentas).
- Detalhes técnicos completos: ver decisão D33 em `ARCHITECTURE.md`.
- Testes automatizados: `test/tokenXray.test.js` (serviço: sucesso combinado, cada uma das 4 fontes falhando isoladamente, erro duro de mint inexistente), `test/token.test.js` (rota: 200, 400 endereço inválido, 404 mint inexistente), mais a ferramenta do agente em `test/agentTools.test.js`. Suíte completa do backend: **141/141**, confirmado tanto aqui quanto na máquina do usuário (`npm test`).
- Frontend: nova página `/token` (`pages/TokenXray.jsx`), link "Raio-X" na navegação (`config/navigation.js`). Campo para colar o mint (mesma validação de formato da Carteira), card de identidade (imagem/nome/símbolo/descrição, pontuação GT), card de segurança on-chain (autoridades de mint/freeze — mostra "Não verificado" quando o RPC falha, em vez de confundir com "revogada" —, honeypot, verificado pela CoinGecko), card de mercado (preço, market cap, FDV, volume, liquidez, supply), distribuição de holders (barra dos top 10 + participação do desenvolvedor + tabela dos maiores holders com link pro explorer), alertas reaproveitando `AlertCard.jsx`, e o aviso legal. `services/api.js` ganhou `getTokenXray`. Build (`npm run build`) e suíte do frontend (16/16, sem mudança nela) ok.
- Teste real do usuário: confirmado funcionando na interface (`npm run dev`), sem detalhes de problema relatados.

## Solana Radar — CONCLUÍDA, validada pelo usuário com dados reais em 07/12/2026
O quê: 2ª das 5 novas funcionalidades aprovadas. Lista pools de liquidez em alta ("trending") ou recém-criadas ("new", últimas ~48h) na rede Solana, direto do GeckoTerminal/CoinGecko — descoberta de "o que está sendo negociado agora", sem precisar de um mint específico (isso é o Raio-X). Pensado como ponto de entrada natural pro Raio-X: cada pool tem um link "Analisar no Raio-X" que já leva pro token certo.
- 2 funções novas em `services/coingecko.js`: `getOnchainTrendingPools(network, {duration})` e `getOnchainNewPools(network, {page})`, usando `/onchain/networks/{network}/trending_pools` e `/onchain/networks/{network}/new_pools` (ambos no plano gratuito/Demo). Normalizam pool + token base/quote + DEX (vêm juntos via `include=base_token,quote_token,dex` e o array `included`) num formato só.
- `services/radar.js` (`getSolanaRadar({kind, duration, page})`): escolhe a fonte pelo `kind` e marca cada pool com o mesmo limiar de liquidez do Raio-X (`tokenLowLiquidityUsd`), só como sinal visual rápido (não gera um alerta completo como no Raio-X — aqui não há a mesma garantia de degradação parcial, porque é uma lista, não uma análise combinada de um único token: se a CoinGecko falhar, a rota retorna erro).
- Rota `GET /api/token/radar?kind=trending|new&duration=24h&page=1` e ferramenta do agente `get_solana_radar` (agora 11 ferramentas). `kind`/`duration` inválidos na rota caem no padrão (trending/24h) em vez de dar erro; na ferramenta do agente, um valor inválido retorna erro de argumento (mais rígido, pro modelo corrigir).
- Frontend: nova página `/radar` (`pages/SolanaRadar.jsx`), link "Radar" na navegação. Abas "Em alta"/"Novas", seletor de janela de tempo (só pra "Em alta"), cartão por pool (token, DEX, preço, variação 24h, liquidez, volume, selo de liquidez baixa/muito baixa) e link direto pro Raio-X daquele token. A página `/token` agora lê `?mint=` da URL e já dispara a análise automaticamente, pra esse link funcionar.
- Testes: `test/radar.test.js` (serviço: normalização, ambos os tipos, selo de liquidez, falha propaga erro), `test/token.test.js` (rota, incluindo parâmetros inválidos caindo no padrão), `test/agentTools.test.js` (ferramenta do agente). Suíte completa do backend: **152/152**. Frontend: build e 16/16 ok.
- Teste real do usuário: confirmado funcionando na interface (abas "Em alta"/"Novas", seletor de janela de tempo e o link pro Raio-X), sem detalhes de problema relatados.

## Simulador de swap com cotação real da Jupiter — CONCLUÍDA, validada pelo usuário com dados reais em 07/12/2026
O quê: 3ª das 5 novas funcionalidades aprovadas. Melhoria do simulador "e se" já existente (hipotético, baseado só em valor USD): quando pedido explicitamente (`realQuote: true`), busca também o preço real de mercado desse swap agregando DEXes da Solana via Jupiter — opcional e sempre além da simulação hipotética, nunca no lugar dela.
- `services/jupiter.js` (novo): `getJupiterQuote({inputMint, outputMint, amount, slippageBps})`, usando por padrão `https://lite-api.jup.ag/swap/v1/quote` (gratuito, sem chave — a documentação de uma variante mais nova e autenticada, `api.jup.ag`, pede chave via `x-api-key`, mas a URL base é configurável por `JUPITER_BASE_URL`/`JUPITER_API_KEY` caso o usuário queira trocar depois). Cache curto (10s) só pra evitar chamada duplicada na mesma consulta; timeout de 8s; erros mapeados (`RATE_LIMITED`, `NO_ROUTE`, `TIMEOUT`, `NETWORK`, etc.).
- `services/simulate.js`: `simulateSwap` ganhou o parâmetro opcional `realQuote` (padrão `false`, então o comportamento e os testes existentes não mudam). Quando `true`, tenta resolver o mint dos dois lados (ativo já na carteira, ou "SOL"); se os dois forem resolvíveis, busca decimais (RPC) e um preço fresco (CoinGecko) pra converter o valor em USD simulado numa quantidade real de tokens, e consulta a Jupiter com esse valor. Nunca derruba a simulação: qualquer falha (sem rota, sem mint pro destino — comum quando o destino é um ativo novo só por ID da CoinGecko —, decimais/preço indisponíveis, erro da Jupiter) vira `{available: false, reason}` em vez de erro.
- Rota `POST /api/wallet/:address/simulate-swap` aceita `realQuote` (boolean) no corpo; ferramenta do agente `simulate_wallet_swap` também ganhou o parâmetro `realQuote` (o agente pode escolher usar quando o usuário perguntar "quanto eu realmente receberia agora?").
- `.env.example`: `JUPITER_BASE_URL` e `JUPITER_API_KEY` (opcionais, vazios por padrão).
- Testes automatizados: `test/jupiter.test.js` (serviço isolado: sucesso, cache, header de API key, 429/404/500/rede/resposta inesperada), `test/simulate.test.js` (+4 testes: cotação com sucesso e amount raw correto, omitida por padrão, destino sem mint, falha da Jupiter não derruba a simulação), `test/agentTools.test.js` (+1, repasse do parâmetro), `test/portfolio.test.js` (+2, rota HTTP com e sem `realQuote`). Suíte completa do backend: **167/167**.
- Frontend: `SimulatorCard.jsx` ganhou uma checkbox "Também buscar a cotação real desse swap agora" e, quando disponível, um bloco mostrando quantidade de entrada/saída em tokens (não em unidades mínimas), impacto no preço, slippage máximo e a rota (quais DEXes); quando indisponível, mostra o motivo em português simples. `services/api.js` repassa `realQuote`. Build (`npm run build`) ok.
- Teste real do usuário: `npm test` confirmado 167/167 na máquina dele; na interface, confirmou que o aviso "destino sem mint" aparece corretamente ao trocar por um ativo novo (só ID da CoinGecko, ex. JUP), e depois confirmou o bloco de cotação real funcionando ao trocar por um ativo já existente na carteira.

## Atividade recente da carteira — CONCLUÍDA, validada pelo usuário com dados reais em 07/12/2026
O quê: 4ª das 5 novas funcionalidades aprovadas. Lista as últimas transações assinadas por uma carteira, lidas direto do RPC da Solana (somente leitura), com uma classificação estimada do que aconteceu em cada uma (transferência de SOL, de token, possível troca, ou interação com programa não reconhecida), sucesso/falha, taxa paga e quais programas conhecidos participaram (Jupiter, Raydium, Orca etc.).
- `services/solana.js`: 2 funções novas, `getRecentSignatures(address, limit)` (`getSignaturesForAddress`) e `getParsedTransaction(signature)` (`getTransaction`, `encoding: jsonParsed`, com cache de 10 min — transação confirmada não muda).
- `services/activity.js` (novo): `getWalletActivity(address, {limit})` busca as assinaturas e, em paralelo (`Promise.allSettled`), a transação detalhada de cada uma; se uma transação específica não puder ser buscada (comum em RPC público instável/transação antiga podada), a linha ainda aparece com sucesso/falha e horário (que já vêm na lista de assinaturas), só sem o detalhamento de saldo — nunca derruba a lista inteira. Pra cada transação detalhada, calcula a variação líquida de SOL (descontando a taxa quando o endereço é quem pagou) e a variação de cada token SPL do endereço (comparando `preTokenBalances`/`postTokenBalances` por índice de conta, filtrado por `owner`), e classifica: token+SOL mudando juntos, ou saída e entrada de tokens diferentes → "possível troca"; só token → "transferência de token"; só SOL → "transferência de SOL"; nada relevante → "outro". É uma estimativa do Blynt IA a partir das mudanças de saldo, não um dado oficial da transação (deixado explícito no `disclaimer`).
- `config/programs.js` (novo): nomes amigáveis pra uma lista curta de programas conhecidos (Jupiter, Raydium, Orca, Magic Eden, Tensor etc.) — programas fora da lista aparecem com o endereço abreviado.
- Rota `GET /api/wallet/:address/activity?limit=15` (1 a 25, padrão 15) e ferramenta do agente `get_wallet_activity({address, limit})` (12ª ferramenta).
- Testes: `test/activity.test.js` (serviço: transferência de SOL, recebimento de token com símbolo conhecido, troca SOL↔token, troca token↔token, transação que falhou, transação cujos detalhes não puderam ser buscados, limite entre 1-25, carteira sem transações), `test/wallet.test.js` (rota, +3), `test/agentTools.test.js` (ferramenta, +4, contagem de ferramentas 11→12). Suíte completa do backend: **182/182**.
- Frontend: `components/ActivityCard.jsx` (novo, usado na página Carteira) — lista as transações com ícone de direção (entrada/saída/troca), tipo, programas envolvidos, horário, mudança de saldo (SOL e/ou tokens) e link pro Solana Explorer; seletor de quantas trazer (10/15/25). `services/api.js` ganhou `getWalletActivity`. Build (`npm run build`) e suíte do frontend (16/16, sem mudança nela) ok.
- Teste real do usuário: testou na interface com uma carteira real; as transações recentes dela eram interações de taxa/roteamento que não mudam o saldo da própria carteira (confirmado comparando uma delas no Solana Explorer — fee payer = a carteira, saldo caiu só a taxa, nada mais), então "Interação com programa"/"sem mudança de saldo relevante" bateu certinho com o Explorer. Os outros tipos (transferência de SOL/token, troca) ficam cobertos pelos testes automatizados (`test/activity.test.js`), que simulam cada caso.

## Assinatura real via Phantom (swap real) — backend implementado, aguardando frontend + teste real
O quê: 5ª das 5 novas funcionalidades aprovadas. Diferente de tudo antes, isso move dinheiro de verdade: monta uma transação de swap real via Jupiter, pronta pra ser assinada — mas quem assina e envia é sempre a própria carteira do usuário (Phantom), nunca o backend. O backend nunca guarda chave nem assina nada.
- Escopo confirmado pelo usuário: executar o swap real (via Jupiter, reaproveitando a cotação já implementada), testar primeiro na devnet, com as 3 proteções pedidas (tela de confirmação clara, teto de valor por transação, aviso de irreversibilidade).
- **Descoberta importante pra próxima etapa (frontend)**: a Jupiter funciona tecnicamente igual na devnet (mesmo program ID, mesmos endpoints), mas a devnet não tem liquidez real — a maioria dos pares não tem rota nenhuma lá. Então "testar na devnet" só funciona pra validar o mecanismo de assinar-e-enviar em si (ex.: uma transferência simples de SOL), não o swap da Jupiter de verdade, que só existe com liquidez real na mainnet. Plano pro frontend: (a) um teste de assinatura na devnet, sem risco, só pra validar que a Phantom assina e envia de verdade (transferência simples); (b) a execução real do swap via Jupiter, que roda na mainnet (mesma rede já usada pelo resto do projeto), atrás da tela de confirmação + teto + aviso.
- Backend pronto:
  - `services/jupiter.js`: nova função `getJupiterSwapTransaction({quoteResponse, userPublicKey})`, que chama `POST /swap` da Jupiter e devolve a transação serializada em base64 (não assinada). `getJupiterQuote` passou a guardar também a resposta crua da Jupiter (campo `raw`, oculto da cotação exibida ao usuário) — o `/swap` exige a cotação exata, não um resumo.
  - `services/simulate.js`: refatorado para expor `validateSwapArgs`, `resolveSwapGroups`, `resolveMint`, `mintDecimals`, `freshPriceUsd` — a mesma lógica que resolve "o que está sendo trocado" na simulação hipotética, reaproveitada pelo swap real (os dois têm que concordar exatamente sobre os valores).
  - `services/swapExecution.js` (novo): `prepareRealSwap(portfolio, {address, from, to, percent})` — exige mint resolvível dos dois lados (sem isso não existe transação possível, diferente da simulação que tolera isso), aplica o teto `MAX_REAL_SWAP_USD` (env var, padrão US$ 50, antes mesmo de consultar a Jupiter) e devolve a transação pronta + um resumo (valores, impacto no preço, rota) pro frontend montar a tela de confirmação.
  - Rota `POST /api/wallet/:address/prepare-real-swap { from, to, percent }`. **Decisão deliberada de segurança: essa rota NUNCA é exposta como ferramenta do agente de IA** — só uma ação explícita do usuário na interface pode chamar isso; o prompt do agente (`config/agent.js`) foi atualizado pra deixar isso claro (se o usuário pedir pro agente executar um swap de verdade, ele explica que isso existe na tela do simulador, assinado pelo próprio usuário).
  - `.env.example`: `MAX_REAL_SWAP_USD` (opcional, vazio = usa o padrão de US$ 50).
  - Testes: `test/jupiter.test.js` (+5, `getJupiterSwapTransaction` e o campo `raw`), `test/swapExecution.test.js` (novo, 6 testes: monta a transação dentro do limite, endereço inválido, acima do teto, destino sem mint, erro da Jupiter repassado, argumentos inválidos), `test/portfolio.test.js` (+4, rota HTTP). `src/app.js` passou a reconhecer `SwapExecutionError` no tratamento central de erros (faltava, os 2 primeiros testes da rota davam 500 em vez do código certo). Suíte completa do backend: **197/197**.
- Frontend implementado (08/12/2026), **aguardando teste real do usuário com a extensão Phantom de verdade** — não marcar como concluída até esse teste passar:
  - `@solana/web3.js` adicionado como dependência do frontend (só ele precisa; o backend continua sem SDK pesado, só chamadas HTTP diretas como já era).
  - `hooks/usePhantom.js`: ganhou `signAndSendRealSwap({address, swapTransactionBase64})` (deserializa a transação em base64 vinda do backend como `VersionedTransaction` e pede pra Phantom assinar e enviar — conferindo antes que a carteira conectada na Phantom é exatamente a mesma carteira analisada, senão recusa com uma mensagem clara) e, pro teste na devnet, `requestDevnetAirdrop()` (pede 1 SOL de teste) e `runDevnetSignTest()` (transferência mínima de SOL pro próprio endereço, só pra provar que a Phantom assina e envia de verdade). `connectPhantom` (leitura) continua igual.
  - `components/RealSwapExecutor.jsx` (novo), usado dentro do bloco de cotação real do `SimulatorCard.jsx` (só aparece quando a cotação real veio disponível): botão "Executar esse swap de verdade (mainnet)" → chama `prepare-real-swap` no backend → mostra uma tela de confirmação com os valores exatos, o teto de segurança, o impacto no preço e um aviso de irreversibilidade em destaque, com uma caixa de confirmação que precisa ser marcada antes do botão final "Assinar na Phantom e enviar" ficar habilitado → ao assinar, mostra a assinatura da transação e o link pro Solana Explorer. Os parâmetros do swap real usam exatamente o que gerou a cotação exibida (capturado no momento da simulação), não os campos do formulário ao vivo, pra nunca executar algo diferente do que foi mostrado.
  - `components/DevnetSignTest.jsx` (novo), seção própria no fim da página Carteira, independente da carteira analisada (conecta a Phantom separadamente): botão 1 pede SOL de teste na devnet, botão 2 assina e envia uma transação mínima de teste — serve só pra provar que o mecanismo de assinatura funciona de verdade, sem nenhum risco (a Jupiter não tem liquidez na devnet, então isso nunca testa um swap real).
  - `services/api.js` ganhou `prepareRealSwap`. `components/AddressBar.jsx`: texto do aviso de somente-leitura ajustado (conectar continua somente leitura; assinatura só é pedida nas telas específicas acima, nunca pela conexão em si).
  - Build (`npm run build`) e suíte do frontend (16/16, sem mudança nela — os testes existentes não cobrem os componentes novos, que dependem de Phantom real) ok.
- **3 problemas reais encontrados e corrigidos durante o teste do usuário com a extensão de verdade (09/12/2026)**, nenhum deles previsível sem testar com a Phantom real:
  1. `TypeError: Expected Buffer`, vindo de dentro do próprio código injetado da Phantom (não do nosso bundle) ao tentar reserializar a transação: o `@solana/web3.js` foi escrito assumindo os globais `Buffer`/`global` do Node, que não existem no navegador por padrão (o Vite não cria esse polyfill sozinho). Corrigido com o pacote `buffer` + `window.Buffer` em `main.jsx`, e `define: {global: 'globalThis'}` em `vite.config.js`.
  2. Mesmo com o polyfill, a Phantom ainda falhava ao receber uma `Transaction` (formato legado) construída na página — trocado pra sempre montar `VersionedTransaction` (via `TransactionMessage.compileToV0Message()`), o mesmo formato que a Jupiter já devolve pro swap real; a Phantom lida com isso de forma mais confiável.
  3. `confirmTransaction` podia lançar "expirou (block height exceeded)" mesmo quando a transação tinha sido assinada e enviada com sucesso (ex.: demora do usuário pra aprovar o popup) — `runDevnetSignTest` agora confere o status real da assinatura (`getSignatureStatus`) antes de declarar falha, em vez de confiar cegamente no erro do polling.
  - Esses 3 ajustes estão em `hooks/usePhantom.js` (reescrito), `main.jsx` e `vite.config.js`.
- **Teste real do usuário — devnet: CONFIRMADO (09/12/2026).** Pediu 1 SOL de teste (via torneira oficial, já que a torneira pública direto do app deu limite de uso — isso é esperado, torneira pública é instável), e o botão "2. Assinar e enviar uma transação de teste" funcionou de ponta a ponta: a Phantom abriu o popup, assinou e enviou de verdade, e o Solana Explorer confirmou `Status: Success`, `Finalized`. **Isso valida o mecanismo de assinatura em si** (a parte mais arriscada e imprevisível da funcionalidade).
- **Teste real contra a mainnet — backend (`prepare-real-swap`): CONFIRMADO (09/12/2026), sem gastar nada.** Usuário não tinha saldo próprio na mainnet pra testar a assinatura; como alternativa, chamamos a rota diretamente com um endereço público conhecido (`YAJqXkPnL1RhudMERrUZ23ekVt891dL41GaYxcyZ5Bm`, carteira concentrada em ATLAS, já usada num teste anterior do Verificador de Segurança) — trocando 1% de ATLAS por SOL. Resultado real: cotação da Jupiter (~US$ 7,81, rota Raydium/BisonFi, impacto de preço 0,00097%), teto de US$ 50 conferido e aprovado, transação real montada (`swapTransactionBase64` + `lastValidBlockHeight` reais) e aviso de irreversibilidade presente. Isso valida toda a cadeia (CoinGecko → resolução de mint → Jupiter quote → Jupiter swap) contra a mainnet real, sem precisar assinar nada.
  - **Bug real encontrado e corrigido nesse teste**: `freshPriceUsd` (em `services/simulate.js`, reaproveitado por `prepareRealSwap`) só tinha sido exercitado, em todo teste anterior, com a origem do swap sendo SOL. Na primeira vez que a origem foi um token diferente (ATLAS), quebrou com `TypeError: prices.get is not a function` — o retorno de `getSolanaTokenPrices` é `{ prices, errors }`, não o Map direto; o código tratava o objeto inteiro como se já fosse o Map. Corrigido (`const { prices } = await svc.getSolanaTokenPrices(...)`) e travado com um teste de regressão novo em `test/swapExecution.test.js` (swap com origem ≠ SOL). Suíte completa: **198/198**.
- **Teste real do usuário — assinar e enviar de verdade na mainnet: AINDA NÃO FEITO.** O que falta é só a etapa final — abrir o botão "Executar esse swap de verdade (mainnet)" em `RealSwapExecutor.jsx` com a própria carteira do usuário tendo um saldo pequeno de SOL, e de fato assinar na Phantom. Backend e construção da transação já provados com dados reais da mainnet (acima); só a assinatura com fundos reais do usuário está pendente, por falta de saldo de teste. Aceitável documentar assim para a submissão do hackathon se não houver tempo/saldo para fechar isso antes do prazo.
- **Polimento visual do frontend (09–10/12/2026)**, feito a pedido do usuário em várias rodadas:
  - Fundo animado (`components/MeshBackground.jsx`): três blobs de cor (roxo/ciano/verde) com `blur` e `@keyframes` próprias em `index.css`, aplicado uma vez em `Layout.jsx` (visível em todas as páginas). Intensidade ajustada depois de feedback do usuário (opacidade e amplitude maiores, animação mais rápida — 16–24s em vez de 34–46s).
  - Microinterações: botões (`BUTTON_PRIMARY`/`BUTTON_SECONDARY`/`CopyButton` em `components/ui.jsx`), pills da `MarketSpectrum`, chips de sugestão do Agente e o botão de enviar do chat ganharam hover com leve "levantada" + glow e "afundada" no clique (`active:scale`).
  - Animação de entrada por página (`page-enter` em `index.css`, aplicada em `Layout.jsx` via `key={location.pathname}`).
  - **3 bugs visuais reais encontrados e corrigidos** a partir de screenshots do usuário, todos na caixa de pergunta do Agente: (1) um `transform` na animação de entrada quebrava o `position: sticky` da caixa (corrigido removendo o `transform`, deixando a animação só de opacidade); (2) o `outline` nativo do `:focus-visible` (retângulo reto) vazava por cima do card arredondado (corrigido com `style={{outline:'none'}}` inline + um glow `focus-within` arredondado como indicador de foco substituto); (3) o fundo opaco e retangular atrás do card criava uma "moldura" dura contra o fundo animado (corrigido com `mask-image`/gradiente, em vez de só opacidade).
  - Auditoria de responsividade (10/12/2026): breakpoint da navegação (`components/Sidebar.jsx`) trocado de `md` (768px) para `lg` (1024px) — com 7 itens + logo + ícones de status, a faixa 768–1024px não tinha espaço e os itens ficavam espremidos; a barra inferior móvel passou a rolar horizontalmente (`overflow-x-auto`) para caber em telas bem estreitas. Grid de estatísticas da Carteira (`pages/Wallet.jsx`) passou a empilhar em 1 coluna no celular (`sm:grid-cols-3` em vez de sempre 3 colunas). Tooltips nativos (`title`) redundantes removidos de `MarketSpectrum.jsx` e `charts.jsx` (aviso de hover indesejado). Validado com build + 16/16 testes e screenshots reais em 375px/800px/1440px (lidos diretamente, não só a descrição de um subagente).
- **Internacionalização completa (EN/PT) do frontend (10/12/2026), concluída.** A pedido do usuário: inglês como idioma original/padrão, português como alternativa, escolhido pelo usuário.
  - Biblioteca: `react-i18next` + `i18next` (sem detecção automática do navegador — o padrão é sempre inglês até o usuário trocar). `src/i18n/index.js` inicializa com `lng` vindo do `localStorage` (`blynt-lang`) ou `'en'`; `setLanguage(lang)` troca e persiste.
  - Recursos de tradução em `src/i18n/locales/en.json` e `pt.json`, namespaced por página/componente (`dashboard.*`, `wallet.*`, `agent.*`, `errors.*`, etc.).
  - Seletor de idioma: `LanguageToggle` em `components/Sidebar.jsx` (mesmo padrão visual do `ThemeToggle`, ao lado dele no header de `Layout.jsx`) — não existe uma página de "Configurações" separada, então o seletor ficou no header, onde o tema também fica.
  - **Todas as 8 páginas e todos os componentes compartilhados** foram convertidos para `useTranslation()`/`t()` numa única passada (conforme pedido do usuário — "tudo de uma vez", não incremental).
  - **Erros do backend traduzidos no cliente, sem mexer no backend**: `utils/errors.js` (`translateApiError`) mapeia o campo `code` que o backend já devolve (ex.: `NETWORK`, `NO_MINT_FOR_TO`, `AI_NOT_CONFIGURED`) para a chave `errors.<code>` no idioma ativo; sem código reconhecido, cai na mensagem crua do backend (hoje sempre em português — única lacuna aceita nessa abordagem). Usado em `ErrorBox`, `SimulatorCard`, `RealSwapExecutor` e `Alerts`.
  - Três arquivos que não são componentes React (não podem usar o hook `useTranslation`) passaram a usar a instância `i18next` diretamente: `hooks/usePhantom.js`, `utils/chat.js` (`describeAgentError`, rótulos das ferramentas do agente) e `context/MonitorContext.jsx` (mensagens do monitoramento, incluindo a notificação do navegador).
  - `config/navigation.js` simplificado (rótulos vêm de `nav.<id>.label` em vez de texto fixo); `components/ModulePlaceholder.jsx` removido por ser código morto (não usado por nenhuma rota) que teria quebrado com a mudança.
  - **O que ficou de fora do escopo, por decisão explícita**: números e datas continuam formatados com `toLocaleString('pt-BR')` (não há formatação por idioma para valores numéricos); o texto dinâmico que vem do backend (título/descrição dos alertas de risco, disclaimers) continua sempre em português, já que só os *códigos* de erro são traduzidos, não o conteúdo gerado pelo motor de risco.
  - Validado com build (`npm run build`) e suíte completa (16/16, com 1 teste ajustado: `describeAgentError` agora espera a mensagem padrão em inglês, já que esse é o idioma padrão do projeto) e checagem visual real (Playwright, screenshots em inglês e depois em português após clicar no seletor, nas páginas Mercado/Carteira/Agente) — confirmando que o switcher troca o idioma, persiste a escolha, e que a tradução de erro por código funciona (testado com o backend fora do ar, mostrando a mensagem de erro de rede traduzida).

## Correções pós-i18n e extensão do idioma ao conteúdo dinâmico (13/12/2026)
Depois de colar os arquivos da internacionalização, o usuário testou de verdade e reportou 3 problemas reais, todos corrigidos e validados nesta sessão:
- **Bug real de regressão**: `components/AlertCard.jsx` tinha uma referência residual a `SEVERITY_STYLE` (nome antigo, de antes da refatoração de i18n) em vez de `SEVERITY` (o objeto exportado de fato), quebrando a página Risco inteira com `ReferenceError: SEVERITY_STYLE is not defined`. Corrigido (`sev = SEVERITY[alert.severity] ?? SEVERITY.info`). Confirmado que nenhum outro componente com o mesmo padrão de refatoração (`LEVEL_STYLE`, `EVENT_STYLE`, `STATE_DOT`, `TYPE_ICON`) tinha o mesmo problema.
- **Agente de IA sempre respondia em português**, mesmo com pergunta em inglês: o prompt do sistema (`config/agent.js`) mandava "responda sempre em português do Brasil" de forma fixa, sem relação com o idioma escolhido na interface. Corrigido estendendo o fluxo: o frontend agora manda `language` (o idioma ativo do i18n) em toda chamada ao agente (`askAgent`) e ao "Explicar alerta" (`explainAlert`), em `services/api.js`; o backend valida esse campo (`'en'` ou `'pt'`, padrão `'pt'` se ausente) em `parseAgentRequest`/`parseExplainAlertRequest` e `buildSystemPrompt`/`buildExplainSystemPrompt` escolhem a instrução de idioma certa para o modelo. Não depende mais do modelo "adivinhar" o idioma pela pergunta.
- **Alertas de risco (Risco, selos da Carteira, Dashboard, Raio-X) continuavam em português**, mesmo com a interface em inglês — decisão de escopo anterior (só textos fixos da UI, não o conteúdo gerado pelo motor de risco). A pedido do usuário, isso foi revertido e implementado: `services/risk.js` e `services/tokenXray.js` agora geram título, descrição e critério de cada alerta nos dois idiomas (um pequeno helper local `T(pt, en) => (lang) => ...` em cada arquivo, sem biblioteca nova no backend), incluindo números formatados corretamente por idioma (`fmt`/`fmtUsd` ganharam parâmetro `lang`: `en-US` vs `pt-BR`, e `$123.45` vs `US$ 123,45`). `RISK_DISCLAIMER_EN` adicionado em `config/riskRules.js`. Todas as funções que geram alertas (`evaluateWalletRisks`, `evaluateAssetRisks`, `evaluateMintSafety`, `getWalletRisks`, `getMarketRisks`, `getTokenXray`) ganharam parâmetro `lang` (padrão `'pt'`, compatível com os testes existentes sem mudança). As rotas `GET /api/wallet/:address/risks`, `GET /api/market/risks` e `GET /api/token/:mint/xray` passaram a aceitar `?language=en|pt`; o frontend (`services/api.js`) manda isso automaticamente a partir do idioma ativo. As páginas que mostram alertas (`Risk.jsx`, `Wallet.jsx`, `TokenXray.jsx`, `Dashboard.jsx`) passaram a incluir `i18n.language` na lista de dependências do `useAsync`, pra recarregar os dados (no idioma certo) assim que o usuário troca EN/PT no seletor, sem precisar dar F5. Ferramentas internas do agente de IA (que leem esses mesmos dados como "dados", não como texto final pro usuário) não foram alteradas — ficam sempre em português internamente, já que o próprio agente já recebeu a instrução de responder no idioma certo.
- **Esclarecido (não era bug)**: o Raio-X de token mostrando "Token mint not found on-chain" para um endereço colado pelo usuário — era um endereço de **carteira/signer**, não de um **mint de token**; o Raio-X analisa o contrato/mint de um token (ex. o mint do USDC), não uma carteira de pessoa. Comportamento correto.
- Validado com: suíte completa do backend **198/198** (sem quebrar nenhum teste existente, já que `lang` tem padrão `'pt'` em toda função) e suíte do frontend **16/16** + build limpo, depois de cada mudança.

## Deploy em produção (Vercel) — CONCLUÍDO e validado pelo usuário (13/12/2026)
Seguindo exatamente o plano já documentado em `docs/DEPLOY.md` (dois projetos Vercel a partir do mesmo repositório GitHub):
- **Backend**: projeto `blynt-ia` na Vercel, Root Directory `backend`, variáveis de ambiente (`FRONTEND_URL`, `COINGECKO_API_KEY`, `SOLANA_RPC_URL`, `AI_PROVIDER`, `GEMINI_API_KEY` etc.) só no painel da Vercel, nunca no Git. URL: `https://blynt-ia.vercel.app`. Testado com `/api/health` retornando status ok.
- **Frontend**: segundo projeto na Vercel (mesmo repositório), Root Directory `frontend`, preset Vite detectado automaticamente, variável `VITE_API_URL` apontando para a URL do backend. URL: `https://blynt-ia-mnt8.vercel.app`.
- Depois de criar os dois, voltamos no projeto do backend e atualizamos `FRONTEND_URL` para a URL real do frontend (liberando o CORS, que por padrão só aceita a origem configurada), e redeployamos o backend pra variável nova entrar em vigor.
- **Teste real do usuário confirmado**: o site do frontend em produção carregou a página Mercado com preços reais. Ambos os projetos publicados a partir da branch `main`.
- Pendências conhecidas (documentadas em `docs/DEPLOY.md`): cache em memória é por instância serverless (menos acertos que local); CORS só aceita a `FRONTEND_URL` configurada, URLs de preview da Vercel não funcionam com o backend atual.

## Última tarefa concluída
Deploy completo em produção na Vercel (backend + frontend), com CORS configurado entre os dois e teste real do usuário confirmando que o site está no ar e funcionando.

## Próxima tarefa exata
1. Testar mais a fundo o site em produção: página Carteira com um endereço real, Raio-X com um mint real (ex. USDC), Agente de IA (pergunta em português e em inglês, confirmando a resposta no idioma certo), e o seletor de idioma em geral.
2. (Opcional, se o usuário conseguir um pouco de SOL real) Testar a assinatura e envio de verdade na mainnet (botão "Executar esse swap de verdade" no simulador, dentro do teto de US$ 50) e confirmar a transação no Solana Explorer. Só depois disso marcar a 5ª funcionalidade como 100% CONCLUÍDA com teste de assinatura real; caso contrário, documentar como implementada e validada por outras vias (devnet real + mainnet real sem assinatura) na submissão.
3. README/documentação de entrega e vídeo de demonstração para a submissão do hackathon (prazo 15/12).
4. Itens menores restantes, sem prazo: teste real da Phantom na conexão somente-leitura já existente; continuar a auditoria de responsividade/hover nas páginas ainda não testadas no celular (Riscos, Raio-X, Radar, Alertas), se o usuário quiser.

## Instruções para continuar
1. Ler este arquivo; consultar `ARCHITECTURE.md` só se necessário.
2. Rodar `cd backend && npm test` para validar o estado atual.
3. Executar apenas a próxima tarefa; atualizar este documento ao final e enviar o arquivo atualizado.
4. Sugerir commit; o usuário executa.

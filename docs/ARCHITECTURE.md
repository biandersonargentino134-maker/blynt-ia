# Blynt IA — Arquitetura

## Estrutura geral
```
Usuário ─► Frontend (React/Vite) ─► Backend (Express) ─┬─► CoinGecko API
                │                                      ├─► Solana RPC
                └─► Phantom (assinatura/endereço)      ├─► Provedor de IA (LLM)
                                                       └─► Supabase (opcional)
```

## Responsabilidade das camadas
- **Frontend**: interface, visualização, chat com o agente, conexão com Phantom (somente endereço público).
- **Backend**: integrações externas, proteção de credenciais, validação de entrada, processamento de dados, orquestração da IA.
- **CoinGecko**: fonte de dados de mercado (acessada só pelo backend).
- **Solana**: leitura de saldos e tokens SPL via RPC.
- **IA**: interpreta dados estruturados e chama ferramentas; nunca é fonte de dados.
- **Supabase**: persistência opcional (preferências, histórico de alertas).

## Comunicação frontend/backend
REST sobre JSON, prefixo `/api`. O frontend usa `VITE_API_URL`. CORS restrito a `FRONTEND_URL`. Erros padronizados: `{ "error": "mensagem" }`.

## Integrações (planejadas)
- **CoinGecko**: serviço no backend (`src/services/coingecko.js`), com tratamento de erros e limites de taxa.
- **Solana**: serviço no backend para saldos/tokens; frontend só conecta a Phantom e lê a chave pública. Sem transferências nem assinatura automática.
- **IA**: arquitetura de agente com ferramentas (market, wallet, risk). Provedor ainda não definido (ver decisões).

## Fluxo dos dados
1. Usuário pergunta ou abre o dashboard.
2. Frontend chama o backend.
3. Backend consulta CoinGecko/Solana e valida os dados.
4. Para o agente: o modelo escolhe ferramentas, o backend as executa e devolve resultados estruturados.
5. O modelo redige a análise apenas com os dados retornados; se faltar dado, informa a limitação.

## Estrutura de diretórios
```
backend/src/
  server.js        # bootstrap do Express
  app.js           # middlewares e rotas
  routes/health.js # GET /api/health
  routes/market.js # GET /api/market/prices?ids=...
  services/coingecko.js  # cliente CoinGecko (timeout, cache 60 s, erros tipados)
  config/assets.js       # ativos padrão e limite de IDs
  routes/wallet.js       # GET /api/wallet/:address/balances
  services/solana.js     # cliente JSON-RPC da Solana (somente leitura, sem dependências extras)
  services/portfolio.js  # análise de portfólio: buildPortfolio (função pura) + getPortfolio (orquestra RPC e CoinGecko)
  config/tokens.js       # tokens conhecidos, limite de tokens precificados e tamanho do lote
  services/risk.js       # regras de risco: evaluateWalletRisks / evaluateAssetRisks (funções puras) + getWalletRisks / getMarketRisks
  config/riskRules.js    # limiares das regras e aviso legal
  routes/market.js       # também expõe GET /api/market/risks
  routes/wallet.js       # também expõe GET /api/wallet/:address/risks
  routes/wallet.js       # também expõe GET /api/wallet/:address/portfolio
backend/test/            # testes (node --test, sem dependências extras)
frontend/src/
  main.jsx · App.jsx (rotas) · index.css (tema Tailwind)
  config/navigation.js   # itens de navegação dos 5 módulos
  services/api.js        # cliente HTTP do backend (VITE_API_URL)
  hooks/useApiHealth.js  # verifica GET /api/health a cada 30 s
  components/            # Layout, Sidebar (Logo/TopNav/MobileNav/ThemeToggle), MarketSpectrum, ApiStatus, ModulePlaceholder
  context/ThemeContext.jsx  # tema claro/escuro (data-theme no <html>, salvo em localStorage)
  pages/                 # Dashboard (Mercado), Wallet (Carteira), Risk (Riscos), Agent, Alerts, NotFound
  context/WalletContext.jsx  # endereço da carteira (localStorage), compartilhado entre Carteira e Riscos
  hooks/useAsync.js      # carga assíncrona com cancelamento, erro e reload
  hooks/usePhantom.js    # Phantom somente leitura (apenas chave pública)
  utils/format.js        # formatação pt-BR de USD, porcentagem, quantidades
  utils/alertDiff.js     # compara verificações de alertas (função pura) e gera eventos
  utils/monitorStorage.js  # configurações, histórico e snapshots no localStorage
  context/MonitorContext.jsx  # monitor periódico (setInterval) que consulta as rotas /risks e grava eventos
  components/MonitorBadge.jsx # selo "Monitor ativo" no cabeçalho
frontend/test/           # testes unitários (node --test)
  components/            # + ui.jsx (Card, Stat, Loading, ErrorBox...), AddressBar, AlertCard
```
Serviços, ferramentas do agente e componentes serão criados nas tarefas dos módulos.

## Decisões arquiteturais iniciais
| # | Decisão | Motivo |
|---|---------|--------|
| D1 | JavaScript apenas, sem TypeScript | Requisito do projeto, menor complexidade |
| D2 | Monorepo simples (`frontend/` + `backend/`), sem workspaces | Simplicidade para o prazo |
| D3 | Chaves só no backend, `.env` fora do Git | Segurança |
| D4 | Tailwind CSS v4 via plugin do Vite | Sem arquivo de config extra |
| D5 | Backend Express com ESM (`"type": "module"`) | Padrão moderno, consistência com o frontend |
| D6 | Carteira em modo leitura | Segurança e escopo |
| D7 | Provedor de IA: **Gemini (plano gratuito do Google AI Studio)**, decidido pelo usuário em 04/12/2026; mantido atrás de uma interface própria | Custo zero para o hackathon; troca futura de provedor sem refazer módulos (D22) |
| D8 | Supabase só quando necessário | Evitar complexidade prematura |
| D11 | Cache em memória de 60 s e chave Demo opcional na CoinGecko | Respeitar limites de taxa; funcionar sem chave em desenvolvimento |
| D12 | Camada de IA adiada e desacoplada: módulos 01–03 expõem funções/rotas que retornam dados estruturados e não dependem de nenhum provedor | O agente futuro as usará como ferramentas por uma interface própria de provedor, sem refazer os módulos |
| D13 | Solana via JSON-RPC com `fetch` e validação base58 própria, sem `@solana/web3.js` no backend | Só leitura de saldos; evita dependência pesada. Reavaliar se surgirem necessidades que a biblioteca resolva melhor |
| D14 | Análise de portfólio separada em função pura (`buildPortfolio`) e orquestração (`getPortfolio`) | Testável sem rede e reutilizável como ferramenta do agente e pelo módulo de riscos |
| D15 | Preço do SOL é obrigatório (erro se falhar); preço de tokens é degradável (aviso + "sem preço") | Nunca inventar valor, mas não derrubar a análise por falha parcial |
| D16 | Risco por regras determinísticas, com limiares em arquivo de configuração e alertas estruturados (indicador, valor, limiar, período, critério) | Explicável e sem IA; o agente futuro só lê estes alertas como ferramenta e os explica, sem recalcular |
| D17 | SOL e wSOL agrupados nas regras de concentração e queda; dado ausente nunca gera alerta | Evitar subestimar concentração e falsos positivos |
| D18 | Frontend consome só o backend (`services/api.js`); nunca chama CoinGecko/RPC direto e não guarda chaves | Segredos ficam no backend |
| D19 | Phantom somente leitura: `connect()` para obter a chave pública, sem `signTransaction`/`signMessage`; endereço manual como alternativa | Segurança e escopo do hackathon |
| D20 | Alertas monitorados no frontend (localStorage), sem persistência no servidor | Backend segue sem estado (compatível com serverless na Vercel) e sem banco; limitação: só roda com a aba aberta. Evolução possível: Supabase + tarefa agendada |
| D21 | Alertas geram evento só em mudança de severidade (novo, agravou, melhorou, resolvido); falha de API preserva o estado anterior | Evitar ruído e falsos "resolvidos" |
| D22 | Camada de IA em `backend/src/services/ai/`: interface `{ name, model, isConfigured(), generate({ system, messages, maxOutputTokens }) }`, fábrica `getAiProvider()` por `AI_PROVIDER`; chave só no backend (cabeçalho `x-goog-api-key`, nunca na URL, nunca em erros/respostas); rota de teste `/api/ai/ping` com texto fixo e intervalo mínimo de 5 s | Proteger a cota gratuita e a chave; novos provedores = um arquivo + registro na fábrica |
| D23 | Ferramentas do agente em `backend/src/services/agent/` (`tools.js`, `validation.js`): declarações neutras de provedor (nome, descrição pt-BR, parâmetros) + `executeTool(name, args)` que valida argumentos, reutiliza os serviços existentes (preços, portfólio, riscos), reduz a saída (10 posições, 30 alertas, sem campos supérfluos) e **nunca lança**: devolve `{ok,data}` ou `{ok:false,error:{code,message}}` | O modelo só recebe dados reais e estruturados e pode explicar limitações; erros internos não vazam. Rotas `GET /api/ai/tools` e `POST /api/ai/tools/:name` permitem testar sem gastar cota da IA |
| D24 | Rota do agente `POST /api/ai/agent` com laço de ferramentas em `services/agent/agent.js`: o provedor expõe `runTurn({system, messages, tools})` (formato de mensagens neutro: user / model / tool); no Gemini usa a Interactions API sem estado (`store:false`), reenviando os passos do modelo exatamente como recebidos. Limites em `config/agent.js`: 4 chamadas ao modelo por pergunta (a última sem ferramentas, para forçar a resposta), 4 ferramentas por rodada, resultado de ferramenta ≤ 12 mil caracteres, prazo de 90 s, pergunta ≤ 1000 caracteres, histórico ≤ 10 itens, 8 perguntas/min por IP e 3 execuções simultâneas | Proteger a cota gratuita e evitar laços; o modelo só responde com dados das ferramentas (regras no prompt do sistema: sem inventar números, sem recomendação financeira, sem chaves privadas, resultados de ferramentas tratados como dados) |
| D25 | Chat do agente no frontend (`pages/Agent.jsx`): sem biblioteca de markdown nem `dangerouslySetInnerHTML` (parser próprio em `utils/markdown.js` que devolve estruturas renderizadas como elementos React, então HTML na resposta vira texto); conversa em `sessionStorage` (só na aba, últimas 60 mensagens); ao backend vão só a pergunta, o endereço público (se o usuário marcar) e as últimas 10 mensagens sem erros (`utils/chat.js`) | Evitar XSS vindo de texto gerado por IA; não persistir conversa entre sessões; respeitar os limites do backend (D24) |
| D26 | Verificador de segurança de tokens: `getTokenMintInfo(mint)` em `services/solana.js` lê `mintAuthority`/`freezeAuthority` direto da blockchain (`getAccountInfo` com `encoding: jsonParsed`), sem biblioteca `@solana/web3.js` — reaproveita a função `rpc()` já existente, igual ao resto do arquivo. Cache próprio de 5 min (autoridade de mint muda raramente). `evaluateMintSafety()` em `services/risk.js` gera alertas (`MINT_AUTHORITY_ACTIVE` médio, `FREEZE_AUTHORITY_ACTIVE` alto, `MINT_CHECK_FAILED` informativo em caso de falha) só para ativos acima do limiar mínimo de participação já usado nos outros alertas de carteira; roda em paralelo (`Promise.allSettled`) e nunca derruba a análise de risco por falha de um token. Nova ferramenta do agente `check_token_safety({mint})` | Dado real on-chain, não estimado; não depender de nova biblioteca; não penalizar a carteira inteira se a checagem de 1 token falhar; deixar claro (no prompt do agente e na descrição da ferramenta) que a autoridade ativa também aparece em stablecoins centralizadas legítimas, não é prova isolada de golpe |
| D9 | `react-router-dom` para rotas do frontend | Um módulo por rota; biblioteca padrão e oficial do ecossistema React |
| D10 | Tema via tokens `@theme` do Tailwind v4 (substituído pela D31) | Consistência visual sem config extra |
| D27 | Simulador "e se" de carteira: `simulateSwap(portfolio, {from,to,percent})` em `services/simulate.js` reaproveita `groupPositions`/`evaluateWalletRisks` de `risk.js` (não duplica lógica de risco) — converte os grupos antes/depois num "portfólio sintético" (`groupsToPortfolioLike`) recalculando a variação 24h ponderada pelo novo valor. `from`/`to` aceitam `"SOL"` ou mint já presente na carteira; `to` também aceita um ID da CoinGecko para simular entrar num ativo novo (busca via `getMarkets`). Trabalha só em termos de valor USD, sem simular preço/slippage da troca (explicitado no campo `disclaimer` do retorno). Rota `POST /api/wallet/:address/simulate-swap`; ferramenta do agente `simulate_wallet_swap({address,from,to,percent})`; interface em `frontend/src/components/SimulatorCard.jsx` (usado na página Carteira), com seletor "De" preenchido pelas posições reais, "Para" em dois modos (ativo já na carteira ou ID da CoinGecko com atalhos) e comparação Antes/Depois | Reuso da lógica de risco já testada evita inconsistência entre "risco real" e "risco simulado"; simplificação explícita (sem slippage/preço durante a troca) evita prometer precisão que a API não garante |
| D31 | Novo sistema visual (06/12/2026): tokens em `frontend/src/index.css` — `bg`, `surface`, `surface-2`, `line`, `fg`, `muted`, `brand` (roxo Solana, texto/realce), `brand-fill` (fundo de botões, contraste 4,5:1 com branco), `brand-2` (ciano), `up`/`down` (só variação de preço, sempre com ▲/▼), `warn`/`info` (status), `on-up`/`on-down` (texto sobre segmentos fortes). Tema escuro (índigo-violeta saturado) e claro (lavanda) alternáveis: `[data-theme]` no `<html>`, aplicado por script inline no `index.html` antes da pintura (segue o sistema na primeira visita, depois `localStorage` `blynt:theme`) e controlado por `context/ThemeContext.jsx`. Fontes empacotadas via npm (`@fontsource-variable/bricolage-grotesque` nos títulos, `@fontsource-variable/onest` no texto, números tabulares). Navegação no topo (`components/Sidebar.jsx` exporta `Logo`, `TopNav`, `MobileNav`, `ThemeToggle`) no lugar da barra lateral. Peça de assinatura: `components/MarketSpectrum.jsx`, faixa abaixo do topo em todas as páginas com os 8 ativos padrão, largura ∝ √market cap e cor por `color-mix` dos tokens (funciona nos dois temas). Gradiente roxo→ciano→verde só no logo, avatar do agente e linha fina do topo. Paleta categórica do gráfico de pizza validada nos dois temas com o validador do skill de dataviz | Visual anterior (preto + verde neon, rótulos "MÓDULO 0X" em caixa alta, tudo em cards) era genérico; pedido do usuário: ousado, inspirado na CoinGecko com a paleta da Solana, claro/escuro alternável. Tokens semânticos permitem trocar o tema sem tocar nas páginas; contraste de texto conferido (≥ 4,5:1) nos dois temas |
| D30 | Alertas explicados pela IA: `backend/src/services/ai/explainAlert.js` faz UMA chamada direta a `provider.generate()` (sem o laço de ferramentas de `agent.js`), com um prompt próprio e dedicado — não reaproveita o prompt do chat (`config/agent.js`) porque a tarefa é diferente (explicar um dado já pronto, não decidir qual ferramenta chamar). `parseExplainAlertRequest` valida tipos e tamanhos antes de montar o prompt (o alerta vem do frontend/localStorage, não confiar cegamente). Rota `POST /api/ai/explain-alert` reaproveita o limitador de taxa já existente da rota `/agent` (mesma cota do Gemini). No frontend, `toSnapshot` (`utils/alertDiff.js`) passou a guardar o alerta quase completo (indicador, limiar, critério, assunto) no histórico salvo em `localStorage`, não só severidade/valor; o botão "Explicar" em `pages/Alerts.jsx` só aparece em eventos `NEW`/`SEVERITY_UP` com esses dados completos | Isolar essa chamada do agente de chat evita misturar prompts com objetivos diferentes e não consome o orçamento de chamadas por pergunta do agente (`AGENT_LIMITS.maxModelCalls`); validar o alerta recebido evita mandar para a IA um payload grande/malformado vindo do navegador |
| D29 | Suporte a chave CoinGecko Demo **e** Pro: `request()` em `services/coingecko.js` detecta o plano pela `COINGECKO_BASE_URL` configurada (`pro-api.coingecko.com` → cabeçalho `x-cg-pro-api-key`; qualquer outra → `x-cg-demo-api-key`) em vez de fixar um só cabeçalho. Erros upstream da CoinGecko (`CoinGeckoError` com `code: 'UPSTREAM_STATUS'`) agora são logados no console do backend (`app.js`) com `upstreamStatus`/`detail` | Chaves Demo e Pro começam com o mesmo prefixo `CG-`, então não dá pra diferenciar pelo formato; detectar pela URL evita pedir ao usuário pra lembrar qual cabeçalho usar. O log facilita diagnosticar erro da CoinGecko sem precisar testar a chave direto na API de fora |
| D28 | Mais dados da CoinGecko: `getMarketChart(id,days)` em `services/coingecko.js` chama `/coins/{id}/market_chart` e reduz a série a no máx. 90 pontos diários (`downsampleDaily`, 1 valor por dia UTC), devolvendo também `summary` (início/fim/variação/mín/máx). `getTrending()` chama `/search/trending` (top 10 moedas + top 5 categorias). `getCategoryMarket(query)` **não** usa `/coins/categories` (esse endpoint devolve `null` em todos os campos, para todas as 783 categorias, no plano Demo gratuito — confirmado por curl direto do usuário) — usa `/coins/categories/list` (id+nome, cache de 5 min) para achar a categoria por id exato ou nome, depois `/coins/markets?category=` (endpoint já comprovado confiável) para as 10 maiores moedas da categoria por valor de mercado, com `disclaimer` deixando claro que não é o agregado da categoria inteira. Cache separado de 5 min (`LONG_CACHE_TTL_MS`) para esses 3, por mudarem mais devagar que preço. Novas rotas `GET /api/market/history/:id`, `GET /api/market/trending`, `GET /api/market/categories/:query`; novas ferramentas do agente `get_price_history`, `get_trending`, `get_category_market`; prompt do sistema avisa que histórico é dado passado (nunca projetar futuro) e que "em alta" é só popularidade de busca, não recomendação | Endpoint oficial de categorias agregadas não é confiável no plano gratuito; o combo lista+mercado usa só dados que já provamos reais e corretos; downsampling evita respostas gigantes de `market_chart` (que devolve pontos a cada poucos minutos para períodos curtos) |

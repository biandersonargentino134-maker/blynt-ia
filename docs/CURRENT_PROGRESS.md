# Blynt IA — Progresso Atual

**Atualizado em:** 2026-12-02

## Fase atual
Dia 2 — Tarefa 02: Configuração de frontend e backend (concluída).

## Funcionalidades implementadas
- Backend Express com `GET /api/health` e CORS restrito a `FRONTEND_URL`.
- Frontend com layout dark mode (verde neon), sidebar no desktop e barra inferior no mobile.
- Rotas: `/` (Mercado), `/wallet`, `/risk`, `/agent`, `/alerts` e página 404, todas com placeholder "Em desenvolvimento".
- Indicador de status da API no cabeçalho (online/offline/verificando), consultando `/api/health` a cada 30 s.

Nenhum dos cinco módulos foi implementado.

## Funcionalidades pendentes
Módulos 01 a 05 (ver `DEVELOPMENT_PLAN.md`).

## Arquivos criados (Tarefa 02)
```
frontend/src/config/navigation.js
frontend/src/services/api.js
frontend/src/hooks/useApiHealth.js
frontend/src/components/{Layout,Sidebar,ApiStatus,ModulePlaceholder}.jsx
frontend/src/pages/{Dashboard,Wallet,Risk,Agent,Alerts,NotFound}.jsx
```

## Arquivos modificados (Tarefa 02)
```
frontend/src/App.jsx  frontend/src/index.css
frontend/package.json  frontend/package-lock.json   (+ react-router-dom)
docs/ARCHITECTURE.md  docs/CURRENT_PROGRESS.md
```

## Tecnologias utilizadas
- Frontend: React 19, Vite, Tailwind CSS v4, Lucide React, React Router.
- Backend: Node.js 20.19+, Express, cors, dotenv.

## Integrações concluídas
Frontend ↔ backend (`/api/health`). Nenhuma integração externa (CoinGecko, Solana, IA) ainda.

## Testes realizados
- `npm run build` do frontend: OK.
- Backend: `/api/health` retorna `{"status":"ok"}`; CORS devolve `Access-Control-Allow-Origin` apenas para `FRONTEND_URL`: OK.
- NÃO testado: renderização visual no navegador (`npm run dev`), responsividade e o indicador de status em uso real.

## Problemas conhecidos
- Provedor de IA ainda não definido (decisão D7).
- Deploy na Vercel exigirá regra de fallback de SPA (`vercel.json`) para rotas diretas; tratar na etapa de deploy.

## Variáveis de ambiente necessárias
Backend: `PORT`, `FRONTEND_URL`, `COINGECKO_API_KEY`, `SOLANA_RPC_URL`, `AI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (as três últimas só quando usadas).
Frontend: `VITE_API_URL`.

## Última tarefa concluída
Tarefa 02 — Layout base, rotas e conexão frontend ↔ backend.

## Próxima tarefa exata
Tarefa 03 — Integração inicial com CoinGecko: serviço no backend (`services/coingecko.js`) e rota para preços/variação/volume/market cap de um conjunto fixo de ativos, com tratamento de erros. Sem IA e sem UI elaborada.

## Instruções para continuar
1. Ler este arquivo; consultar `ARCHITECTURE.md` só se necessário.
2. Verificar o estado real dos arquivos.
3. Executar apenas a próxima tarefa; atualizar este documento ao final.
4. Sugerir commit; o usuário executa.

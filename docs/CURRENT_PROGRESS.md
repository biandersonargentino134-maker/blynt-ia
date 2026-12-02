# Blynt IA — Progresso Atual

**Atualizado em:** 2026-12-02

## Fase atual
Dia 1 — Tarefa 01: Bootstrap do projeto (concluída).

## Funcionalidades implementadas
- Estrutura base de frontend (Vite + React + Tailwind) com tela placeholder.
- Estrutura base de backend (Express) com rota `GET /api/health`.

Nenhum dos cinco módulos foi implementado.

## Funcionalidades pendentes
Módulos 01 a 05 (ver `DEVELOPMENT_PLAN.md`).

## Arquivos criados
```
README.md  .gitignore  .env.example
docs/PROJECT_OVERVIEW.md  docs/ARCHITECTURE.md  docs/DEVELOPMENT_PLAN.md  docs/CURRENT_PROGRESS.md
backend/package.json  backend/package-lock.json  backend/.env.example  backend/src/server.js  backend/src/app.js  backend/src/routes/health.js
frontend/package.json  frontend/package-lock.json  frontend/.env.example  frontend/index.html  frontend/vite.config.js
frontend/src/main.jsx  frontend/src/App.jsx  frontend/src/index.css
```

## Arquivos modificados
Nenhum (repositório novo).

## Tecnologias utilizadas
- Frontend: React, Vite, Tailwind CSS v4, Lucide React.
- Backend: Node.js 20.19+, Express, cors, dotenv.

## Integrações concluídas
Nenhuma.

## Testes realizados
- `npm install` e `npm run build` no frontend: OK.
- Backend iniciado e `GET /api/health` respondeu `{"status":"ok"}`: OK.

## Problemas conhecidos
- Provedor de IA ainda não definido (decisão D7).

## Variáveis de ambiente necessárias
Backend: `PORT`, `FRONTEND_URL`, `COINGECKO_API_KEY`, `SOLANA_RPC_URL`, `AI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (as três últimas só quando usadas).
Frontend: `VITE_API_URL`.

## Última tarefa concluída
Tarefa 01 — Bootstrap do projeto.

## Próxima tarefa exata
Tarefa 02 — Configuração de frontend e backend: layout base dark mode (verde neon), estrutura de rotas/páginas do frontend e comunicação frontend ↔ backend via `/api/health`. Sem integrar CoinGecko ainda.

## Instruções para continuar
1. Ler este arquivo; consultar `ARCHITECTURE.md` só se necessário.
2. Verificar o estado real dos arquivos.
3. Executar apenas a próxima tarefa; atualizar este documento ao final.
4. Sugerir commit; o usuário executa.

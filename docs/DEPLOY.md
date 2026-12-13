# Blynt IA — Deploy (GitHub + Vercel)

Dois projetos Vercel a partir do mesmo repositório: **backend** (pasta `backend`) e **frontend** (pasta `frontend`).

## Ordem
1. Subir o código para o GitHub.
2. Criar o projeto **backend** na Vercel (Root Directory `backend`), com as variáveis de ambiente. Anotar a URL.
3. Criar o projeto **frontend** (Root Directory `frontend`) com `VITE_API_URL` = URL do backend. Anotar a URL.
4. Voltar ao backend e definir `FRONTEND_URL` = URL do frontend. Fazer redeploy do backend.

## Variáveis de ambiente (painel da Vercel, nunca no Git)
Backend: `FRONTEND_URL` (URL do frontend, sem barra no final), `COINGECKO_API_KEY` (opcional), `SOLANA_RPC_URL` (opcional).
Frontend: `VITE_API_URL` (URL do backend, sem barra no final). Variáveis `VITE_*` entram no build: mudou, precisa de novo deploy.

## Arquivos de deploy
- `backend/api/index.js` e `backend/vercel.json`: expõem o Express como função serverless.
- `frontend/vercel.json`: fallback de SPA (rotas diretas como `/wallet` funcionam ao recarregar).

## Limitações conhecidas
- Cache em memória é por instância serverless: pode haver menos acertos de cache que localmente.
- CORS aceita apenas `FRONTEND_URL`; URLs de preview da Vercel não serão aceitas pelo backend.

## Status: deploy concluído e validado (13/12/2026)
- Backend: `https://blynt-ia.vercel.app` (Root Directory `backend`). Testado via `/api/health`.
- Frontend: `https://blynt-ia-mnt8.vercel.app` (Root Directory `frontend`). Testado no navegador, página Mercado carregando preços reais.
- `FRONTEND_URL` do backend configurada com a URL real do frontend acima; CORS liberado.

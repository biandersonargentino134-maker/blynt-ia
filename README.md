# Blynt IA

Plataforma de inteligência de mercado cripto que combina **IA**, dados da **CoinGecko** e a infraestrutura da **Solana**. Projeto para o hackathon Solana x CoinGecko (categoria AI Agents), 2 a 15 de dezembro de 2026.

> Status: fundação do repositório (Tarefa 01). Nenhum módulo implementado ainda. Veja `docs/CURRENT_PROGRESS.md`.

## Módulos

1. AI Market Intelligence
2. Solana Wallet Intelligence
3. AI Risk Detection
4. Personal AI Agent
5. Smart Alerts

## Stack

React + Vite + Tailwind CSS (frontend) · Node.js + Express (backend) · CoinGecko API · Solana / Phantom · JavaScript (sem TypeScript)

## Estrutura

```
blynt-ia/
├── docs/        # documentação do projeto
├── frontend/    # React + Vite
└── backend/     # Node.js + Express
```

## Como rodar

Requisitos: Node.js 20.19+ (exigência do Vite).

```bash
# Backend
cd backend
cp .env.example .env
npm install
npm run dev        # http://localhost:3001/api/health

# Frontend (outro terminal)
cd frontend
cp .env.example .env
npm install
npm run dev        # http://localhost:5173
```

## Documentação

- [Visão geral](docs/PROJECT_OVERVIEW.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Plano de desenvolvimento](docs/DEVELOPMENT_PLAN.md)
- [Progresso atual](docs/CURRENT_PROGRESS.md)

## Segurança

Chaves de API ficam apenas no backend (`.env`, fora do Git). A integração com carteira é somente leitura.

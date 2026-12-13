# Blynt IA

**AI-powered crypto market intelligence for Solana — wallet risk, token forensics, and a real conversational agent, all backed by live CoinGecko and on-chain data.**

Built for **Long Tail — a CoinGecko API Hackathon on Solana** (Superteam Earn), **AI Agents** track, December 2026.

🔗 **Live app:** [blynt-ia-mnt8.vercel.app](https://blynt-ia-mnt8.vercel.app)
🔗 **Live API:** [blynt-ia.vercel.app](https://blynt-ia.vercel.app) ([health check](https://blynt-ia.vercel.app/api/health))

---

## What it does

Blynt IA answers one question for a Solana holder: **"should I be worried about this wallet, or this token?"** — using real data instead of hype.

It reads prices and risk indicators from **CoinGecko** (including its on-chain/GeckoTerminal endpoints), reads balances and token authorities straight from the **Solana** blockchain via JSON-RPC, and gets a **Google Gemini**-powered agent to explain all of it in plain language, in **English or Portuguese**. Nothing here is a price prediction or financial advice — every risk signal is a deterministic rule over real numbers, and the AI only explains data that was actually fetched; it never invents a figure.

### The five features

| # | Feature | What it does |
|---|---------|---------------|
| 1 | **Market dashboard** | Live prices, 24h/7d change, volume and market cap for the top Solana-ecosystem assets, plus market-wide risk alerts (price drops, high volatility, unusual volume). |
| 2 | **Wallet risk analysis** | Paste any public Solana address (read-only, no signature needed) to get its full portfolio, concentration (HHI), 24h drawdown, liquidity, and — reading straight from the chain — whether a held token still has an **active mint or freeze authority**. |
| 3 | **Token X-ray** | Paste any token's mint address for a full safety profile: mint/freeze authority, holder concentration, developer holdings, liquidity, honeypot signal, and market data — combining Solana RPC with CoinGecko's on-chain endpoints, source by source, so one missing data point never blocks the rest. |
| 4 | **Solana Radar** | Trending and brand-new pools on Solana (via GeckoTerminal), one click away from running them straight through Token X-ray. |
| 5 | **AI Agent & swap tools** | A Gemini-backed chat agent that calls the same real tools (prices, wallet risk, token X-ray, radar, activity, price history) to answer questions — plus a **hypothetical swap simulator** (with an optional real Jupiter quote) and a guarded **real-swap execution** flow: the backend only ever *prepares* an unsigned transaction; the user's own Phantom wallet signs and sends it, behind a confirmation screen, a per-transaction USD cap, and an explicit irreversibility warning. |

Everything is also **fully bilingual** (English default, Portuguese switchable from the header) — including the AI agent's replies and every generated risk alert, not just the static UI text.

### A sixth, quieter feature: real wallet activity

The Wallet page also shows the account's **recent on-chain activity** — signatures resolved straight from the Solana RPC, classified (transfer, swap-like, other) by actually diffing balances before/after, with graceful degradation when a public RPC can't return full detail for an older transaction.

---

## Why this is trustworthy, not just another dashboard

- **Read-only by default.** Connecting a wallet only ever reads a public address. A signature is requested *only* in two explicit, opt-in screens: a devnet signing test (zero value) and the real-swap confirmation screen (mainnet, capped, reversible decision up to the last click).
- **Deterministic risk, not an LLM guess.** Every risk alert (concentration, HHI, price drop, active mint authority, honeypot signal, low liquidity, …) comes from fixed, documented thresholds over real data — see `docs/ARCHITECTURE.md` for every rule. The AI agent reads these as data and explains them; it never recalculates or invents a severity.
- **Mint/freeze authority checked on-chain, not estimated.** Blynt IA reads the actual account info from the Solana RPC — the same source of truth a block explorer uses — rather than trusting a third-party label.
- **Graceful degradation everywhere.** Token X-ray combines four independent data sources; if GeckoTerminal has no data yet for a brand-new token, that shows up as a clear "data unavailable" note, never as a crash or a silently wrong number.
- **The AI never has write access.** The agent's tool belt is entirely read-only. Preparing and sending a real swap exists only as an explicit user action in the UI — it is deliberately **never** exposed as an AI agent tool, so no model can move funds on its own.
- **Keys never touch the client.** Every CoinGecko and Gemini call goes through the backend; the frontend only ever talks to Blynt IA's own API.

---

## Tech stack

- **Frontend:** React + Vite, Tailwind CSS v4, Lucide icons, `react-i18next` for EN/PT, `@solana/web3.js` (client-side signing only)
- **Backend:** Node.js + Express 5 (ESM), plain JavaScript (no TypeScript), zero heavy Solana SDK on the server — just direct JSON-RPC
- **Data:** [CoinGecko API](https://www.coingecko.com/en/api) (market data + on-chain/GeckoTerminal endpoints), Solana JSON-RPC, [Jupiter](https://jup.ag) for swap quotes and transaction building
- **AI:** Google Gemini, via a provider-agnostic interface with a bounded tool-calling loop (call limits, timeouts, rate limits, strict read-only tool set)
- **Wallet:** Phantom, connected read-only by default
- **Hosting:** Vercel (two projects, one repo — Express as a serverless function for the backend, a static SPA build for the frontend)
- **Tests:** Node's built-in test runner (`node --test`) — 198 backend tests, 16 frontend tests, all green

---

## Project structure

```
blynt-ia/
├── backend/
│   ├── src/
│   │   ├── routes/       # Express routes (market, wallet, token, ai)
│   │   ├── services/     # CoinGecko, Solana RPC, Jupiter, risk engine, AI agent, token X-ray...
│   │   └── config/       # risk rule thresholds, agent limits & system prompt
│   └── api/index.js      # Vercel serverless entry point
├── frontend/
│   └── src/
│       ├── pages/        # Market, Wallet, Risk, Token X-ray, Radar, Agent, Alerts
│       ├── components/   # shared UI (alerts, charts, swap simulator, real-swap flow...)
│       ├── i18n/          # English/Portuguese translation resources
│       └── services/api.js
└── docs/                 # architecture decisions, progress log, deploy guide
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full list of design decisions (why no heavy Solana SDK on the backend, why HHI gets capped when concentration is already flagged, why the real-swap route is never an agent tool, and more), and [`docs/CURRENT_PROGRESS.md`](docs/CURRENT_PROGRESS.md) for the detailed build log.

---

## Running it locally

Requirements: Node.js 20.19+ (Vite's requirement).

```bash
# Backend
cd backend
cp .env.example .env     # fill in your own keys — see below
npm install
npm run dev               # http://localhost:3001/api/health

# Frontend (in another terminal)
cd frontend
npm install
npm run dev               # http://localhost:5173
```

### Backend environment variables (`backend/.env`)

| Variable | Required | Notes |
|---|---|---|
| `FRONTEND_URL` | yes | CORS origin, e.g. `http://localhost:5173` |
| `COINGECKO_API_KEY` | optional | Works without a key on the public rate limit; a Demo/Pro key raises limits |
| `SOLANA_RPC_URL` | optional | Defaults to the public mainnet-beta RPC |
| `AI_PROVIDER` | yes | `gemini` |
| `GEMINI_API_KEY` | yes (for the AI agent) | Free tier on Google AI Studio |
| `JUPITER_BASE_URL` / `JUPITER_API_KEY` | optional | Defaults to the free, keyless `lite-api.jup.ag` |
| `MAX_REAL_SWAP_USD` | optional | Per-transaction cap for the real-swap feature (default: $50) |

Secrets never live in the frontend or in Git — only in `backend/.env` locally, or in the Vercel dashboard in production. See [`docs/DEPLOY.md`](docs/DEPLOY.md) for the full deploy guide.

---

## Testing

```bash
cd backend && npm test    # 198 tests
cd frontend && npm test   # 16 tests
```

---

## Built for Long Tail — a CoinGecko API Hackathon on Solana

Run by [Superteam](https://superteam.fun) and [CoinGecko API](https://www.coingecko.com/en/api), December 1–15, 2026. Blynt IA uses CoinGecko's market data and on-chain endpoints end-to-end — prices, risk signals, trending pools, and token forensics — alongside direct Solana RPC reads and a real AI agent, in the **AI Agents** track.

## License

MIT

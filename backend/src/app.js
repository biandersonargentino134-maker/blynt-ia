import express from 'express';
import cors from 'cors';
import healthRouter from './routes/health.js';
import marketRouter from './routes/market.js';
import walletRouter from './routes/wallet.js';
import tokenRouter from './routes/token.js';
import aiRouter from './routes/ai.js';
import { CoinGeckoError } from './services/coingecko.js';
import { SolanaError } from './services/solana.js';
import { AIError } from './services/ai/errors.js';
import { SimulationError } from './services/simulate.js';
import { SwapExecutionError } from './services/swapExecution.js';

const app = express();

app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json());

app.use('/api/health', healthRouter);
app.use('/api/market', marketRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/token', tokenRouter);
app.use('/api/ai', aiRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

// Tratamento centralizado de erros
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof CoinGeckoError || err instanceof SolanaError || err instanceof AIError || err instanceof SimulationError || err instanceof SwapExecutionError) {
    if (err instanceof CoinGeckoError && err.code === 'UPSTREAM_STATUS') {
      console.error(`[CoinGecko] status ${err.upstreamStatus} — detalhe: ${err.detail}`);
    }
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  console.error(err);
  res.status(500).json({ error: 'Erro interno do servidor' });
});

export default app;

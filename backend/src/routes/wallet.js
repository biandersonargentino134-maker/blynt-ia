import { Router } from 'express';
import { getWalletBalances, isValidAddress } from '../services/solana.js';
import { getPortfolio } from '../services/portfolio.js';
import { getWalletRisks } from '../services/risk.js';
import { simulateSwap } from '../services/simulate.js';
import { getWalletActivity } from '../services/activity.js';
import { prepareRealSwap } from '../services/swapExecution.js';

const router = Router();

// GET /api/wallet/:address/balances
router.get('/:address/balances', async (req, res) => {
  const { address } = req.params;
  if (!isValidAddress(address)) {
    return res.status(400).json({ error: 'Endereço Solana inválido.' });
  }
  const { cached, ...data } = await getWalletBalances(address);
  res.json({ source: 'solana-rpc', network: 'mainnet-beta', cached, ...data });
});

// GET /api/wallet/:address/portfolio
router.get('/:address/portfolio', async (req, res) => {
  const { address } = req.params;
  if (!isValidAddress(address)) {
    return res.status(400).json({ error: 'Endereço Solana inválido.' });
  }
  const data = await getPortfolio(address);
  res.json({ source: 'blynt-portfolio', ...data });
});

// GET /api/wallet/:address/risks?language=en|pt
router.get('/:address/risks', async (req, res) => {
  const { address } = req.params;
  if (!isValidAddress(address)) {
    return res.status(400).json({ error: 'Endereço Solana inválido.' });
  }
  const language = req.query.language === 'en' ? 'en' : 'pt';
  const data = await getWalletRisks(address, language);
  res.json({ source: 'blynt-risk-rules', network: 'mainnet-beta', currency: 'usd', ...data });
});

// POST /api/wallet/:address/simulate-swap { from, to, percent }
router.post('/:address/simulate-swap', async (req, res) => {
  const { address } = req.params;
  if (!isValidAddress(address)) {
    return res.status(400).json({ error: 'Endereço Solana inválido.' });
  }
  const { from, to, percent, realQuote } = req.body ?? {};
  const portfolio = await getPortfolio(address);
  const result = await simulateSwap(portfolio, { from, to, percent, realQuote: realQuote === true });
  res.json({ source: 'blynt-simulate', address, ...result });
});

// GET /api/wallet/:address/activity?limit=15
router.get('/:address/activity', async (req, res) => {
  const { address } = req.params;
  if (!isValidAddress(address)) {
    return res.status(400).json({ error: 'Endereço Solana inválido.' });
  }
  const parsedLimit = parseInt(req.query.limit, 10);
  const limit = Number.isInteger(parsedLimit) ? parsedLimit : undefined;
  const data = await getWalletActivity(address, { limit });
  res.json({ source: 'solana-rpc', network: 'mainnet-beta', ...data });
});

// POST /api/wallet/:address/prepare-real-swap { from, to, percent }
// Monta uma transação de swap REAL (via Jupiter) pronta pra assinatura, mas NÃO assina nem envia —
// isso é feito só pela própria carteira (Phantom) do usuário, no frontend. Nunca é chamada pelo
// agente de IA; só uma ação explícita do usuário na interface pode disparar isso.
router.post('/:address/prepare-real-swap', async (req, res) => {
  const { address } = req.params;
  if (!isValidAddress(address)) {
    return res.status(400).json({ error: 'Endereço Solana inválido.' });
  }
  const { from, to, percent } = req.body ?? {};
  const portfolio = await getPortfolio(address);
  const result = await prepareRealSwap(portfolio, { address, from, to, percent });
  res.json({ source: 'blynt-swap-execution', address, network: 'mainnet-beta', ...result });
});

export default router;

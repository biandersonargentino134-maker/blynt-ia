import { Router } from 'express';
import { getWalletBalances, isValidAddress } from '../services/solana.js';
import { getPortfolio } from '../services/portfolio.js';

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

export default router;

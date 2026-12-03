import { Router } from 'express';
import { getWalletBalances, isValidAddress } from '../services/solana.js';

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

export default router;

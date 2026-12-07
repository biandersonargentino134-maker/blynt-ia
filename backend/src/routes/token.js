import { Router } from 'express';
import { isValidAddress } from '../services/solana.js';
import { getTokenXray } from '../services/tokenXray.js';

const router = Router();

// GET /api/token/:mint/xray
router.get('/:mint/xray', async (req, res) => {
  const { mint } = req.params;
  if (!isValidAddress(mint)) {
    return res.status(400).json({ error: 'Endereço de mint Solana inválido.' });
  }
  const data = await getTokenXray(mint);
  res.json({ source: 'blynt-token-xray', ...data });
});

export default router;

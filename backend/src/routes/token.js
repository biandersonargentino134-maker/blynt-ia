import { Router } from 'express';
import { isValidAddress } from '../services/solana.js';
import { getTokenXray } from '../services/tokenXray.js';
import { getSolanaRadar } from '../services/radar.js';

const router = Router();

const DURATIONS = new Set(['5m', '1h', '6h', '24h']);

// GET /api/token/radar?kind=trending|new&duration=24h&page=1
// Pools novas/em alta na Solana (GeckoTerminal). Não precisa de endereço.
router.get('/radar', async (req, res) => {
  const kind = req.query.kind === 'new' ? 'new' : 'trending';
  const duration = DURATIONS.has(req.query.duration) ? req.query.duration : '24h';
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const data = await getSolanaRadar({ kind, duration, page });
  res.json({ source: 'blynt-solana-radar', kind, ...data });
});

// GET /api/token/:mint/xray?language=en|pt
router.get('/:mint/xray', async (req, res) => {
  const { mint } = req.params;
  if (!isValidAddress(mint)) {
    return res.status(400).json({ error: 'Endereço de mint Solana inválido.' });
  }
  const language = req.query.language === 'en' ? 'en' : 'pt';
  const data = await getTokenXray(mint, language);
  res.json({ source: 'blynt-token-xray', ...data });
});

export default router;

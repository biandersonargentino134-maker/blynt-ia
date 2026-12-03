import { Router } from 'express';
import { getMarkets } from '../services/coingecko.js';
import { getMarketRisks } from '../services/risk.js';
import { DEFAULT_ASSET_IDS, MAX_IDS_PER_REQUEST } from '../config/assets.js';

const router = Router();
const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

// Lê e valida o parâmetro "ids". Retorna a lista, ou null se já respondeu 400.
function resolveIds(req, res) {
  if (req.query.ids === undefined) return DEFAULT_ASSET_IDS;
  if (typeof req.query.ids !== 'string') {
    res.status(400).json({ error: 'Parâmetro "ids" inválido.' });
    return null;
  }
  const ids = [...new Set(req.query.ids.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
  if (ids.length === 0 || ids.length > MAX_IDS_PER_REQUEST || !ids.every((id) => ID_PATTERN.test(id))) {
    res.status(400).json({
      error: `Informe de 1 a ${MAX_IDS_PER_REQUEST} IDs da CoinGecko (letras minúsculas, números e hífen), separados por vírgula.`,
    });
    return null;
  }
  return ids;
}

// GET /api/market/prices?ids=bitcoin,solana
router.get('/prices', async (req, res) => {
  const ids = resolveIds(req, res);
  if (!ids) return;
  const { assets, notFound, fetchedAt, cached } = await getMarkets(ids);
  res.json({ source: 'coingecko', currency: 'usd', fetchedAt, cached, data: assets, notFound });
});

// GET /api/market/risks?ids=bitcoin,solana
router.get('/risks', async (req, res) => {
  const ids = resolveIds(req, res);
  if (!ids) return;
  const data = await getMarketRisks(ids);
  res.json({ source: 'blynt-risk-rules', currency: 'usd', ...data });
});

export default router;

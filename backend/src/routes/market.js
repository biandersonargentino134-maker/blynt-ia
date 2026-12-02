import { Router } from 'express';
import { getMarkets } from '../services/coingecko.js';
import { DEFAULT_ASSET_IDS, MAX_IDS_PER_REQUEST } from '../config/assets.js';

const router = Router();
const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

// GET /api/market/prices?ids=bitcoin,solana
router.get('/prices', async (req, res) => {
  let ids = DEFAULT_ASSET_IDS;

  if (req.query.ids !== undefined) {
    if (typeof req.query.ids !== 'string') {
      return res.status(400).json({ error: 'Parâmetro "ids" inválido.' });
    }
    ids = [...new Set(req.query.ids.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
    if (ids.length === 0 || ids.length > MAX_IDS_PER_REQUEST || !ids.every((id) => ID_PATTERN.test(id))) {
      return res.status(400).json({
        error: `Informe de 1 a ${MAX_IDS_PER_REQUEST} IDs da CoinGecko (letras minúsculas, números e hífen), separados por vírgula.`,
      });
    }
  }

  const { assets, notFound, fetchedAt, cached } = await getMarkets(ids);
  res.json({ source: 'coingecko', currency: 'usd', fetchedAt, cached, data: assets, notFound });
});

export default router;

const BASE_URL = process.env.COINGECKO_BASE_URL || 'https://api.coingecko.com/api/v3';
const TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 60 * 1000;

const cache = new Map();

export class CoinGeckoError extends Error {
  constructor(message, { status = 502, code = 'UPSTREAM_ERROR' } = {}) {
    super(message);
    this.name = 'CoinGeckoError';
    this.status = status; // status HTTP que o nosso backend deve devolver
    this.code = code;
  }
}

export function clearCache() {
  cache.clear();
}

async function request(path, params = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const headers = { accept: 'application/json' };
  if (process.env.COINGECKO_API_KEY) {
    headers['x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    if (res.status === 429) {
      throw new CoinGeckoError('Limite de requisições da CoinGecko atingido. Tente novamente em instantes.', {
        status: 429,
        code: 'RATE_LIMITED',
      });
    }
    if (!res.ok) {
      throw new CoinGeckoError(`CoinGecko respondeu com erro ${res.status}.`, { code: 'UPSTREAM_STATUS' });
    }
    return await res.json();
  } catch (err) {
    if (err instanceof CoinGeckoError) throw err;
    if (err.name === 'AbortError') {
      throw new CoinGeckoError('Tempo esgotado ao consultar a CoinGecko.', { status: 504, code: 'TIMEOUT' });
    }
    throw new CoinGeckoError('Não foi possível conectar à CoinGecko.', { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function normalizeMarketItem(item) {
  return {
    id: item.id,
    symbol: item.symbol,
    name: item.name,
    image: item.image ?? null,
    priceUsd: num(item.current_price),
    marketCapUsd: num(item.market_cap),
    marketCapRank: num(item.market_cap_rank),
    volume24hUsd: num(item.total_volume),
    change24hPct: num(item.price_change_percentage_24h_in_currency ?? item.price_change_percentage_24h),
    change7dPct: num(item.price_change_percentage_7d_in_currency),
    high24hUsd: num(item.high_24h),
    low24hUsd: num(item.low_24h),
    lastUpdated: item.last_updated ?? null,
  };
}

// Preços e indicadores de mercado em USD. Retorna os ativos encontrados e os IDs não encontrados.
export async function getMarkets(ids) {
  const key = [...ids].sort().join(',');
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return { ...cached.value, cached: true };
  }

  const data = await request('/coins/markets', {
    vs_currency: 'usd',
    ids: ids.join(','),
    price_change_percentage: '24h,7d',
    per_page: String(ids.length),
    page: '1',
  });

  if (!Array.isArray(data)) {
    throw new CoinGeckoError('Resposta inesperada da CoinGecko.', { code: 'BAD_RESPONSE' });
  }

  const assets = data.map(normalizeMarketItem);
  const found = new Set(assets.map((a) => a.id));
  const value = {
    assets,
    notFound: ids.filter((id) => !found.has(id)),
    fetchedAt: new Date().toISOString(),
  };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

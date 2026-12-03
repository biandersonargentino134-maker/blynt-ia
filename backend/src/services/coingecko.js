const BASE_URL = process.env.COINGECKO_BASE_URL || 'https://api.coingecko.com/api/v3';
const TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 60 * 1000;

const cache = new Map();

export class CoinGeckoError extends Error {
  constructor(message, { status = 502, code = 'UPSTREAM_ERROR', upstreamStatus = null, detail = '' } = {}) {
    super(message);
    this.name = 'CoinGeckoError';
    this.status = status; // status HTTP que o nosso backend deve devolver
    this.code = code;
    this.upstreamStatus = upstreamStatus; // status HTTP recebido da CoinGecko (diagnóstico)
    this.detail = detail; // trecho do corpo da resposta de erro da CoinGecko (diagnóstico)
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
      let detail = '';
      try {
        detail = (await res.text()).slice(0, 300);
      } catch {
        // corpo ilegível: segue sem detalhe
      }
      throw new CoinGeckoError(`CoinGecko respondeu com erro ${res.status}.`, {
        code: 'UPSTREAM_STATUS',
        upstreamStatus: res.status,
        detail,
      });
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

// Preços em USD de tokens da Solana pelo endereço do mint (endpoint /simple/token_price/solana).
// Retorna { prices: Map(mint -> { priceUsd, change24hPct }), errors: [codigos] }.
// Falha em um lote não derruba os demais; tokens sem preço na CoinGecko simplesmente não entram no Map.
export async function getSolanaTokenPrices(mints, batchSize = 100) {
  const unique = [...new Set(mints)];
  const prices = new Map();
  const errors = [];

  for (let i = 0; i < unique.length; i += batchSize) {
    const batch = unique.slice(i, i + batchSize);
    const key = `solana-tokens:${[...batch].sort().join(',')}`;
    let data;

    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      data = cached.value;
    } else {
      try {
        data = await request('/simple/token_price/solana', {
          contract_addresses: batch.join(','),
          vs_currencies: 'usd',
          include_24hr_change: 'true',
          include_24hr_vol: 'true',
          include_market_cap: 'true',
        });
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          throw new CoinGeckoError('Resposta inesperada da CoinGecko.', { code: 'BAD_RESPONSE' });
        }
        cache.set(key, { at: Date.now(), value: data });
      } catch (err) {
        if (!(err instanceof CoinGeckoError)) throw err;
        console.warn(`[coingecko] lote de ${batch.length} tokens falhou: ${err.code} ${err.upstreamStatus ?? ''} ${err.detail}`.trim());
        errors.push(err.upstreamStatus ? `${err.code} HTTP ${err.upstreamStatus}` : err.code);
        continue;
      }
    }

    // A CoinGecko pode devolver a chave com caixa diferente da enviada; casa por igualdade exata
    // e, na falta, por minúsculas (só se não houver ambiguidade).
    const lower = new Map();
    for (const k of Object.keys(data)) {
      const l = k.toLowerCase();
      lower.set(l, lower.has(l) ? null : k);
    }
    for (const mint of batch) {
      const found = Object.hasOwn(data, mint) ? mint : lower.get(mint.toLowerCase());
      const entry = found ? data[found] : null;
      const priceUsd = num(entry?.usd);
      if (priceUsd !== null && priceUsd > 0) {
        prices.set(mint, {
          priceUsd,
          change24hPct: num(entry.usd_24h_change),
          volume24hUsd: num(entry.usd_24h_vol),
          marketCapUsd: num(entry.usd_market_cap),
        });
      }
    }
  }
  return { prices, errors };
}

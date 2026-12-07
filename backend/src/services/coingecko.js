const BASE_URL = process.env.COINGECKO_BASE_URL || 'https://api.coingecko.com/api/v3';
const TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 60 * 1000;
const LONG_CACHE_TTL_MS = 5 * 60 * 1000; // histórico, trending e categorias mudam devagar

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
    // Chaves do plano Pro exigem BASE_URL = https://pro-api.coingecko.com/api/v3
    // e um cabeçalho diferente; detectamos pela URL configurada para funcionar com os dois planos.
    const isPro = BASE_URL.includes('pro-api.coingecko.com');
    headers[isPro ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key'] = process.env.COINGECKO_API_KEY;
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

const MAX_HISTORY_POINTS = 90;

// Reduz a série a 1 ponto por dia (o último do dia, em UTC), para caber num número previsível
// de tokens mesmo que a CoinGecko devolva granularidade horária.
function downsampleDaily(points) {
  const byDay = new Map();
  for (const [ts, value] of points) {
    const day = new Date(ts).toISOString().slice(0, 10);
    byDay.set(day, { date: day, value: num(value) }); // o último do dia sobrescreve os anteriores
  }
  return [...byDay.values()].slice(-MAX_HISTORY_POINTS);
}

// Histórico de preço de um ativo (endpoint /coins/{id}/market_chart). `days`: 7, 30 ou 90.
// Retorna 1 ponto por dia (data + preço em USD) e um resumo (variação no período, mínima, máxima).
export async function getMarketChart(id, days) {
  const key = `chart:${id}:${days}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < LONG_CACHE_TTL_MS) {
    return { ...cached.value, cached: true };
  }

  let data;
  try {
    data = await request(`/coins/${id}/market_chart`, { vs_currency: 'usd', days: String(days), interval: 'daily' });
  } catch (err) {
    if (err instanceof CoinGeckoError && err.upstreamStatus === 404) {
      throw new CoinGeckoError(`Ativo "${id}" não encontrado na CoinGecko.`, { status: 404, code: 'NOT_FOUND' });
    }
    throw err;
  }
  const prices = Array.isArray(data?.prices) ? data.prices : null;
  if (!prices) throw new CoinGeckoError('Resposta inesperada da CoinGecko.', { code: 'BAD_RESPONSE' });

  const series = downsampleDaily(prices);
  const values = series.map((p) => p.value).filter((v) => v !== null);
  const first = values[0] ?? null;
  const last = values[values.length - 1] ?? null;
  const changePct = first && last && first > 0 ? Math.round(((last - first) / first) * 10000) / 100 : null;

  const value = {
    id, days, points: series,
    summary: {
      startUsd: first, endUsd: last, changePct,
      minUsd: values.length ? Math.min(...values) : null,
      maxUsd: values.length ? Math.max(...values) : null,
    },
    fetchedAt: new Date().toISOString(),
  };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

// Moedas, NFTs e categorias em alta nas buscas da CoinGecko nas últimas 24h (/search/trending).
export async function getTrending() {
  const key = 'trending';
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < LONG_CACHE_TTL_MS) {
    return { ...cached.value, cached: true };
  }
  const data = await request('/search/trending');
  const coins = Array.isArray(data?.coins)
    ? data.coins.slice(0, 10).map((c) => ({
      id: c.item?.id, symbol: c.item?.symbol, name: c.item?.name, marketCapRank: num(c.item?.market_cap_rank),
    }))
    : [];
  const categories = Array.isArray(data?.categories)
    ? data.categories.slice(0, 5).map((c) => ({ id: c.id, name: c.name, marketCapChange24hPct: num(c.market_cap_1h_change) }))
    : [];
  const value = { coins, categories, fetchedAt: new Date().toISOString() };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

// Lista de categorias (endpoint /coins/categories/list: só "category_id" + "name", sem dado de
// mercado). O endpoint /coins/categories (que traria valor de mercado agregado da categoria
// pronto) devolve null em todos os campos no plano gratuito da CoinGecko — por isso resolvemos
// o ID aqui e buscamos as moedas da categoria via /coins/markets?category=, que tem dado real.
async function getCategoryList() {
  const key = 'categories-list';
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < LONG_CACHE_TTL_MS) return cached.value;
  const data = await request('/coins/categories/list');
  if (!Array.isArray(data)) throw new CoinGeckoError('Resposta inesperada da CoinGecko.', { code: 'BAD_RESPONSE' });
  cache.set(key, { at: Date.now(), value: data });
  return data;
}

const MAX_CATEGORY_COINS = 10;

// Dados de mercado das maiores moedas de uma categoria (ex.: "solana-ecosystem", "meme-token").
// Casa a categoria por ID exato ou, na falta, por nome (sem acento/caixa) contendo o termo buscado,
// depois lista as maiores moedas dela via /coins/markets (dado real; o total/volume agregado da
// categoria não é somado aqui porque cobriria só as moedas listadas, não a categoria inteira).
export async function getCategoryMarket(query) {
  const list = await getCategoryList();
  const norm = (s) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const q = norm(query);
  const found = list.find((c) => c.category_id === query) ?? list.find((c) => norm(c.name).includes(q));
  if (!found) {
    throw new CoinGeckoError(`Categoria "${query}" não encontrada na CoinGecko.`, { status: 404, code: 'NOT_FOUND' });
  }

  const data = await request('/coins/markets', {
    vs_currency: 'usd', category: found.category_id, order: 'market_cap_desc',
    per_page: String(MAX_CATEGORY_COINS), page: '1', price_change_percentage: '24h',
  });
  if (!Array.isArray(data)) throw new CoinGeckoError('Resposta inesperada da CoinGecko.', { code: 'BAD_RESPONSE' });
  const topCoins = data.map(normalizeMarketItem).map((a) => ({
    id: a.id, symbol: a.symbol, name: a.name, priceUsd: a.priceUsd, marketCapUsd: a.marketCapUsd,
    volume24hUsd: a.volume24hUsd, change24hPct: a.change24hPct,
  }));

  return {
    id: found.category_id, name: found.name, coinsShown: topCoins.length, topCoins,
    disclaimer: `Mostra as ${topCoins.length} maiores moedas da categoria por valor de mercado, não o total agregado da categoria inteira.`,
    fetchedAt: new Date().toISOString(),
  };
}

// --- Dados on-chain (GeckoTerminal, expostos pela própria API da CoinGecko em /onchain/...) ---
// Usados pelo Raio-X de token: metadados, holders e dados de mercado direto do par/pool on-chain,
// o que funciona mesmo para tokens recém-criados que ainda não têm uma página de moeda na CoinGecko.

// Metadados (nome, imagem, redes sociais, descrição, honeypot, distribuição de holders, mint/freeze
// segundo a própria CoinGecko). Disponível no plano gratuito (Demo).
export async function getOnchainTokenInfo(network, address) {
  const key = `onchain-info:${network}:${address}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < LONG_CACHE_TTL_MS) return { ...cached.value, cached: true };

  const data = await request(`/onchain/networks/${network}/tokens/${address}/info`);
  const a = data?.data?.attributes;
  if (!a) throw new CoinGeckoError('Resposta inesperada da CoinGecko (onchain/info).', { code: 'BAD_RESPONSE' });

  const dist = a.holders?.distribution_percentage ?? {};
  const value = {
    address: a.address ?? address,
    name: a.name ?? null,
    symbol: a.symbol ?? null,
    decimals: typeof a.decimals === 'number' ? a.decimals : null,
    imageUrl: a.image_url ?? null,
    coingeckoCoinId: a.coingecko_coin_id ?? null,
    description: a.description ?? null,
    websites: Array.isArray(a.websites) ? a.websites : [],
    socials: {
      discordUrl: a.discord_url ?? null,
      telegramHandle: a.telegram_handle ?? null,
      twitterHandle: a.twitter_handle ?? null,
    },
    categories: Array.isArray(a.categories) ? a.categories : [],
    gtScore: num(a.gt_score),
    gtVerified: a.gt_verified ?? null,
    isHoneypot: typeof a.is_honeypot === 'boolean' ? a.is_honeypot : (a.is_honeypot ?? null),
    holders: {
      count: a.holders?.count ?? null,
      top10Pct: num(dist.top_10),
      restPct: num(dist.rest),
      lastUpdatedAt: a.holders?.last_updated ?? null,
    },
    developerHoldingPct: num(a.developer_holding_percentage),
    // Checagem de autoridades feita pela própria CoinGecko (dado complementar/em cache); o Blynt IA
    // usa a leitura direta da blockchain (services/solana.js) como fonte principal desses dois sinais.
    mintAuthorityFlag: a.mint_authority ?? null,
    freezeAuthorityFlag: a.freeze_authority ?? null,
    fetchedAt: new Date().toISOString(),
  };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

// Dados de mercado on-chain (preço, FDV, market cap, volume e liquidez do(s) pool(s)). Disponível no
// plano gratuito (Demo). Útil para tokens muito novos, sem par de mercado "oficial" na CoinGecko ainda.
export async function getOnchainTokenData(network, address) {
  const key = `onchain-data:${network}:${address}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { ...cached.value, cached: true };

  const data = await request(`/onchain/networks/${network}/tokens/${address}`);
  const a = data?.data?.attributes;
  if (!a) throw new CoinGeckoError('Resposta inesperada da CoinGecko (onchain/data).', { code: 'BAD_RESPONSE' });

  const value = {
    priceUsd: num(Number(a.price_usd)),
    fdvUsd: num(Number(a.fdv_usd)),
    marketCapUsd: num(Number(a.market_cap_usd)),
    volume24hUsd: num(Number(a.volume_usd?.h24)),
    totalReserveUsd: num(Number(a.total_reserve_in_usd)),
    totalSupply: a.total_supply ?? null,
    lastTradeAt: a.last_trade_timestamp ? new Date(a.last_trade_timestamp * 1000).toISOString() : null,
    fetchedAt: new Date().toISOString(),
  };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

// Maiores holders do token (endereço, % do supply, valor em USD). Endpoint exclusivo dos planos
// pagos (Analyst/Lite/Pro/Enterprise) — propaga erro 4xx da CoinGecko se a chave não tiver acesso.
export async function getOnchainTopHolders(network, address, { holders = 20 } = {}) {
  const key = `onchain-holders:${network}:${address}:${holders}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < LONG_CACHE_TTL_MS) return { ...cached.value, cached: true };

  const data = await request(`/onchain/networks/${network}/tokens/${address}/top_holders`, { holders: String(holders) });
  const a = data?.data?.attributes;
  if (!a || !Array.isArray(a.holders)) {
    throw new CoinGeckoError('Resposta inesperada da CoinGecko (onchain/top_holders).', { code: 'BAD_RESPONSE' });
  }

  const value = {
    lastUpdatedAt: a.last_updated_at ?? null,
    list: a.holders.map((h) => ({
      rank: h.rank ?? null,
      address: h.address ?? null,
      label: h.label ?? null,
      amount: h.amount ?? null,
      pct: num(Number(h.percentage)),
      valueUsd: num(Number(h.value)),
      explorerUrl: h.explorer_url ?? null,
    })),
    fetchedAt: new Date().toISOString(),
  };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

// Extrai o endereço do mint de um id do formato "<network>_<endereço>" usado pela CoinGecko
// nos relacionamentos (ex.: "solana_EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v").
function addressFromRelId(id, network) {
  if (typeof id !== 'string') return null;
  const prefix = `${network}_`;
  return id.startsWith(prefix) ? id.slice(prefix.length) : id;
}

// Normaliza um item de pool (data[]) + o mapa de "included" (tokens/dex) num formato enxuto,
// comum às duas listas (novas/em alta). Usado só internamente por este arquivo.
function normalizePool(item, includedById, network) {
  const a = item.attributes ?? {};
  const baseId = item.relationships?.base_token?.data?.id;
  const quoteId = item.relationships?.quote_token?.data?.id;
  const dexId = item.relationships?.dex?.data?.id;
  const base = includedById.get(baseId);
  const quote = includedById.get(quoteId);
  const dex = includedById.get(dexId);
  const vol = a.volume_usd ?? {};
  const chg = a.price_change_percentage ?? {};
  const tx24h = a.transactions?.h24 ?? {};

  return {
    poolAddress: a.address ?? null,
    poolName: a.name ?? null,
    poolUrl: a.address ? `https://www.geckoterminal.com/${network}/pools/${a.address}` : null,
    dexName: dex?.attributes?.name ?? null,
    createdAt: a.pool_created_at ?? null,
    baseToken: base ? {
      mint: addressFromRelId(baseId, network),
      name: base.attributes?.name ?? null,
      symbol: base.attributes?.symbol ?? null,
      imageUrl: base.attributes?.image_url ?? null,
      coingeckoCoinId: base.attributes?.coingecko_coin_id ?? null,
    } : { mint: addressFromRelId(baseId, network), name: null, symbol: null, imageUrl: null, coingeckoCoinId: null },
    quoteToken: quote ? { mint: addressFromRelId(quoteId, network), symbol: quote.attributes?.symbol ?? null } : null,
    priceUsd: num(Number(a.base_token_price_usd)),
    fdvUsd: num(Number(a.fdv_usd)),
    marketCapUsd: num(Number(a.market_cap_usd)),
    liquidityUsd: num(Number(a.reserve_in_usd)),
    volume24hUsd: num(Number(vol.h24)),
    priceChange24hPct: num(Number(chg.h24)),
    transactions24h: { buys: tx24h.buys ?? null, sells: tx24h.sells ?? null, buyers: tx24h.buyers ?? null, sellers: tx24h.sellers ?? null },
  };
}

function toIncludedMap(included) {
  const map = new Map();
  for (const item of included ?? []) map.set(item.id, item);
  return map;
}

// Pools em alta na rede (ranqueadas pela própria CoinGecko/GeckoTerminal: atividade + engajamento).
// Disponível no plano gratuito (Demo).
export async function getOnchainTrendingPools(network, { duration = '24h' } = {}) {
  const key = `onchain-trending-pools:${network}:${duration}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { ...cached.value, cached: true };

  const data = await request(`/onchain/networks/${network}/trending_pools`, { include: 'base_token,quote_token,dex', duration });
  if (!Array.isArray(data?.data)) throw new CoinGeckoError('Resposta inesperada da CoinGecko (onchain/trending_pools).', { code: 'BAD_RESPONSE' });

  const includedById = toIncludedMap(data.included);
  const value = { pools: data.data.map((item) => normalizePool(item, includedById, network)), fetchedAt: new Date().toISOString() };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

// Pools criadas recentemente na rede (últimas ~48h, segundo a documentação da CoinGecko).
// Disponível no plano gratuito (Demo).
export async function getOnchainNewPools(network, { page = 1 } = {}) {
  const key = `onchain-new-pools:${network}:${page}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { ...cached.value, cached: true };

  const data = await request(`/onchain/networks/${network}/new_pools`, { include: 'base_token,quote_token,dex', page: String(page) });
  if (!Array.isArray(data?.data)) throw new CoinGeckoError('Resposta inesperada da CoinGecko (onchain/new_pools).', { code: 'BAD_RESPONSE' });

  const includedById = toIncludedMap(data.included);
  const value = { pools: data.data.map((item) => normalizePool(item, includedById, network)), fetchedAt: new Date().toISOString() };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { clearCache } from '../src/services/coingecko.js';
import { getSolanaRadar } from '../src/services/radar.js';

const realFetch = globalThis.fetch;
const BASE_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SOL_MINT = 'So11111111111111111111111111111111111111112';

let trendingHandler;
let newHandler;

function poolItem({ address = 'Pool1', reserve = '50000', createdAt = '2026-12-01T00:00:00Z' } = {}) {
  return {
    id: `solana_${address}`,
    type: 'pool',
    attributes: {
      address, name: 'TOK / SOL', pool_created_at: createdAt,
      base_token_price_usd: '0.002', fdv_usd: '200000', market_cap_usd: null,
      price_change_percentage: { h24: '15.5' },
      transactions: { h24: { buys: 120, sells: 80, buyers: 60, sellers: 40 } },
      volume_usd: { h24: '75000' },
      reserve_in_usd: reserve,
    },
    relationships: {
      base_token: { data: { id: `solana_${BASE_MINT}`, type: 'token' } },
      quote_token: { data: { id: `solana_${SOL_MINT}`, type: 'token' } },
      dex: { data: { id: 'raydium', type: 'dex' } },
    },
  };
}

const included = () => ([
  { id: `solana_${BASE_MINT}`, type: 'token', attributes: { address: BASE_MINT, name: 'Teste Token', symbol: 'TST', decimals: 6, image_url: null, coingecko_coin_id: null } },
  { id: `solana_${SOL_MINT}`, type: 'token', attributes: { address: SOL_MINT, name: 'Wrapped SOL', symbol: 'SOL', decimals: 9, image_url: null, coingecko_coin_id: 'wrapped-solana' } },
  { id: 'raydium', type: 'dex', attributes: { name: 'Raydium' } },
]);

globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.includes('/onchain/networks/solana/trending_pools')) {
    const out = trendingHandler();
    if (out.throws) throw out.throws;
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  if (u.includes('/onchain/networks/solana/new_pools')) {
    const out = newHandler();
    if (out.throws) throw out.throws;
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  return realFetch(url, opts);
};

beforeEach(() => {
  clearCache();
  trendingHandler = () => ({ body: { data: [poolItem()], included: included() } });
  newHandler = () => ({ body: { data: [poolItem({ address: 'PoolNovo', reserve: '1000', createdAt: '2026-12-07T00:00:00Z' })], included: included() } });
});
after(() => { globalThis.fetch = realFetch; });

test('trending: normaliza pool, token base/quote, dex e marca liquidez baixa/alta pelo mesmo limiar do raio-X', async () => {
  const r = await getSolanaRadar({ kind: 'trending', duration: '24h' });
  assert.equal(r.network, 'solana');
  assert.equal(r.duration, '24h');
  assert.equal(r.pools.length, 1);
  const p = r.pools[0];
  assert.equal(p.poolAddress, 'Pool1');
  assert.equal(p.dexName, 'Raydium');
  assert.equal(p.baseToken.mint, BASE_MINT);
  assert.equal(p.baseToken.symbol, 'TST');
  assert.equal(p.quoteToken.symbol, 'SOL');
  assert.equal(p.liquidityUsd, 50000);
  assert.equal(p.volume24hUsd, 75000);
  assert.equal(p.priceChange24hPct, 15.5);
  assert.equal(p.transactions24h.buys, 120);
  assert.equal(p.liquidityLevel, null); // 50000 está acima do limiar médio (20000)
});

test('new: lista pools recém-criadas; liquidez bem baixa gera nível "high"', async () => {
  const r = await getSolanaRadar({ kind: 'new', page: 1 });
  assert.equal(r.duration, undefined);
  assert.equal(r.pools[0].poolAddress, 'PoolNovo');
  assert.equal(r.pools[0].liquidityLevel, 'high'); // 1000 está abaixo do limiar alto (5000)
});

test('falha da CoinGecko propaga erro (sem relatório parcial, diferente do raio-X)', async () => {
  trendingHandler = () => ({ status: 500, body: {} });
  await assert.rejects(() => getSolanaRadar({ kind: 'trending' }));
});

test('resposta sem data[] vira erro de resposta inesperada', async () => {
  trendingHandler = () => ({ body: { data: null } });
  await assert.rejects(() => getSolanaRadar({ kind: 'trending' }));
});

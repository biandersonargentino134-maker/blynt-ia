import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { clearCache } from '../src/services/coingecko.js';

const realFetch = globalThis.fetch;
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let upstreamCalls = 0;
let upstream = () => ({ status: 200, body: [] });

// Intercepta apenas chamadas à CoinGecko; o resto passa direto.
globalThis.fetch = async (url, opts) => {
  if (String(url).includes('api.coingecko.com')) {
    upstreamCalls++;
    globalThis.__lastUrl = String(url);
    const { status, body, throws } = upstream(String(url));
    if (throws) throw throws;
    return new Response(JSON.stringify(body), { status });
  }
  return realFetch(url, opts);
};

beforeEach(() => { clearCache(); upstreamCalls = 0; });
after(() => server.close());

const sample = {
  id: 'solana', symbol: 'sol', name: 'Solana', image: 'x.png',
  current_price: 150.5, market_cap: 7e10, market_cap_rank: 5, total_volume: 2e9,
  price_change_percentage_24h_in_currency: -3.2, price_change_percentage_7d_in_currency: 8.1,
  high_24h: 155, low_24h: 148, last_updated: '2026-12-02T00:00:00Z',
};

test('normaliza dados e informa IDs não encontrados', async () => {
  upstream = () => ({ status: 200, body: [sample] });
  const r = await realFetch(`${base}/api/market/prices?ids=solana,naoexiste`);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.data[0].priceUsd, 150.5);
  assert.equal(j.data[0].change24hPct, -3.2);
  assert.equal(j.data[0].change7dPct, 8.1);
  assert.deepEqual(j.notFound, ['naoexiste']);
  assert.match(globalThis.__lastUrl, /price_change_percentage=24h%2C7d/);
});

test('usa cache na segunda chamada', async () => {
  upstream = () => ({ status: 200, body: [sample] });
  await realFetch(`${base}/api/market/prices?ids=solana`);
  const j = await (await realFetch(`${base}/api/market/prices?ids=solana`)).json();
  assert.equal(upstreamCalls, 1);
  assert.equal(j.cached, true);
});

test('campos ausentes viram null (sem inventar valores)', async () => {
  upstream = () => ({ status: 200, body: [{ id: 'solana', symbol: 'sol', name: 'Solana' }] });
  const j = await (await realFetch(`${base}/api/market/prices?ids=solana`)).json();
  assert.equal(j.data[0].priceUsd, null);
  assert.equal(j.data[0].change7dPct, null);
});

test('429 da CoinGecko vira 429', async () => {
  upstream = () => ({ status: 429, body: {} });
  const r = await realFetch(`${base}/api/market/prices?ids=solana`);
  assert.equal(r.status, 429);
  assert.equal((await r.json()).code, 'RATE_LIMITED');
});

test('falha de rede vira 502', async () => {
  upstream = () => ({ throws: new Error('boom') });
  const r = await realFetch(`${base}/api/market/prices?ids=solana`);
  assert.equal(r.status, 502);
});

test('valida entrada: ids inválidos e excesso de ids', async () => {
  assert.equal((await realFetch(`${base}/api/market/prices?ids=BTC$`)).status, 400);
  assert.equal((await realFetch(`${base}/api/market/prices?ids=`)).status, 400);
  const many = Array.from({ length: 26 }, (_, i) => `coin${i}`).join(',');
  assert.equal((await realFetch(`${base}/api/market/prices?ids=${many}`)).status, 400);
  assert.equal(upstreamCalls, 0);
});

test('sem ids usa o conjunto padrão', async () => {
  upstream = () => ({ status: 200, body: [] });
  await realFetch(`${base}/api/market/prices`);
  assert.match(globalThis.__lastUrl, /ids=bitcoin%2Cethereum%2Csolana/);
});

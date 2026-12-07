import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { clearCache as clearSolanaCache } from '../src/services/solana.js';
import { clearCache as clearCgCache } from '../src/services/coingecko.js';

process.env.SOLANA_RPC_URL = 'https://rpc.teste.local';
const realFetch = globalThis.fetch;
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

let rpcHandler;
let infoHandler;
let dataHandler;
let holdersHandler;

const mintAccountInfo = ({ mintAuthority = null, freezeAuthority = null } = {}) => ({
  value: { data: { parsed: { type: 'mint', info: { mintAuthority, freezeAuthority, supply: '1000000000', decimals: 6 } } } },
});
const onchainInfoAttrs = () => ({
  address: MINT, name: 'Teste Token', symbol: 'TST', decimals: 6, image_url: null,
  coingecko_coin_id: null, description: 'd', websites: [], discord_url: null,
  telegram_handle: null, twitter_handle: null, categories: [],
  gt_score: 80, gt_verified: true, is_honeypot: false,
  holders: { count: 500, distribution_percentage: { top_10: '10', rest: '90' }, last_updated: 'T' },
  developer_holding_percentage: '1', mint_authority: null, freeze_authority: null,
});
const onchainDataAttrs = () => ({
  price_usd: '0.5', fdv_usd: '1000000', market_cap_usd: '900000', volume_usd: { h24: '100000' },
  total_reserve_in_usd: '50000', total_supply: '2000000', last_trade_timestamp: 1700000000,
});

globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.startsWith('https://rpc.teste.local')) {
    const out = rpcHandler();
    if (out.throws) throw out.throws;
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  if (u.includes('/onchain/') && u.endsWith('/info')) {
    const out = infoHandler();
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  if (u.includes('/onchain/') && u.includes('/top_holders')) {
    const out = holdersHandler();
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  if (u.includes('/onchain/')) {
    const out = dataHandler();
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  return realFetch(url, opts);
};

beforeEach(() => {
  clearSolanaCache();
  clearCgCache();
  rpcHandler = () => ({ body: { result: mintAccountInfo() } });
  infoHandler = () => ({ body: { data: { attributes: onchainInfoAttrs() } } });
  dataHandler = () => ({ body: { data: { attributes: onchainDataAttrs() } } });
  holdersHandler = () => ({ body: { data: { attributes: { last_updated_at: 'T', holders: [] } } } });
});
after(() => { server.close(); globalThis.fetch = realFetch; });

test('GET /api/token/:mint/xray retorna o relatório combinado', async () => {
  const r = await realFetch(`${base}/api/token/${MINT}/xray`);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.source, 'blynt-token-xray');
  assert.equal(j.mint, MINT);
  assert.equal(j.identity.symbol, 'TST');
});

test('GET /api/token/:mint/xray com endereço inválido retorna 400', async () => {
  const r = await realFetch(`${base}/api/token/abc/xray`);
  const j = await r.json();
  assert.equal(r.status, 400);
  assert.ok(j.error);
});

test('GET /api/token/:mint/xray com mint inexistente na blockchain retorna 404', async () => {
  rpcHandler = () => ({ body: { result: { value: null } } });
  const r = await realFetch(`${base}/api/token/${MINT}/xray`);
  const j = await r.json();
  assert.equal(r.status, 404);
  assert.equal(j.code, 'MINT_NOT_FOUND');
});

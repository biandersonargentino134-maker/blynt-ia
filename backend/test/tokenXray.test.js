import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { clearCache as clearSolanaCache, SolanaError } from '../src/services/solana.js';
import { clearCache as clearCgCache } from '../src/services/coingecko.js';
import { getTokenXray } from '../src/services/tokenXray.js';

process.env.SOLANA_RPC_URL = 'https://rpc.teste.local';
const realFetch = globalThis.fetch;
const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

let rpcHandler;
let infoHandler;
let dataHandler;
let holdersHandler;

const mintAccountInfo = ({ mintAuthority = null, freezeAuthority = null, type = 'mint' } = {}) => ({
  value: { data: { parsed: { type, info: { mintAuthority, freezeAuthority, supply: '1000000000', decimals: 6 } } } },
});

const onchainInfoAttrs = (overrides = {}) => ({
  address: MINT, name: 'Teste Token', symbol: 'TST', decimals: 6, image_url: null,
  coingecko_coin_id: null, description: 'd', websites: [], discord_url: null,
  telegram_handle: null, twitter_handle: null, categories: [],
  gt_score: 80, gt_verified: true, is_honeypot: false,
  holders: { count: 500, distribution_percentage: { top_10: 42.5, rest: 57.5 }, last_updated: 'T' },
  developer_holding_percentage: 3.1, mint_authority: null, freeze_authority: null,
  ...overrides,
});

const onchainDataAttrs = (overrides = {}) => ({
  price_usd: '0.5', fdv_usd: '1000000', market_cap_usd: '900000', volume_usd: { h24: '100000' },
  total_reserve_in_usd: '50000', total_supply: '2000000', last_trade_timestamp: 1700000000,
  ...overrides,
});

const onchainHolder = (rank) => ({
  rank, address: `Holder${rank}`, label: null, amount: '1000', percentage: '1.0', value: '500', explorer_url: 'https://x',
});

globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.startsWith('https://rpc.teste.local')) {
    const out = rpcHandler();
    if (out.throws) throw out.throws;
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  if (u.includes('/onchain/networks/solana/tokens/') && u.endsWith('/info')) {
    const out = infoHandler();
    if (out.throws) throw out.throws;
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  if (u.includes('/onchain/networks/solana/tokens/') && u.includes('/top_holders')) {
    const out = holdersHandler();
    if (out.throws) throw out.throws;
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  if (u.includes('/onchain/networks/solana/tokens/')) {
    const out = dataHandler();
    if (out.throws) throw out.throws;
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
  holdersHandler = () => ({ body: { data: { attributes: { last_updated_at: 'T', holders: [onchainHolder(1), onchainHolder(2)] } } } });
});
after(() => { globalThis.fetch = realFetch; });

test('combina as 4 fontes com sucesso e não gera alertas "indisponível"', async () => {
  const r = await getTokenXray(MINT);
  assert.equal(r.mint, MINT);
  assert.equal(r.identity.symbol, 'TST');
  assert.equal(r.holders.top10Pct, 42.5);
  assert.equal(r.holders.list.length, 2);
  assert.equal(r.market.priceUsd, 0.5);
  assert.equal(r.security.risky, false);
  assert.equal(r.dataAvailability.mintCheck, true);
  assert.equal(r.dataAvailability.metadata, true);
  assert.equal(r.dataAvailability.marketData, true);
  assert.equal(r.dataAvailability.holdersList, true);
  const unavailable = r.alerts.filter((a) => a.rule.includes('UNAVAILABLE') || a.rule === 'MINT_CHECK_FAILED');
  assert.equal(unavailable.length, 0);
});

test('autoridades ativas geram alertas de mint/freeze a partir do RPC', async () => {
  rpcHandler = () => ({ body: { result: mintAccountInfo({ mintAuthority: 'Auth111', freezeAuthority: 'Freeze111' }) } });
  const r = await getTokenXray(MINT);
  assert.equal(r.security.risky, true);
  assert.ok(r.alerts.some((a) => a.rule === 'MINT_AUTHORITY_ACTIVE'));
  assert.ok(r.alerts.some((a) => a.rule === 'FREEZE_AUTHORITY_ACTIVE' && a.severity === 'high'));
});

test('concentração alta nos 10 maiores holders e participação alta do dev geram alerta', async () => {
  infoHandler = () => ({ body: { data: { attributes: onchainInfoAttrs({
    holders: { count: 500, distribution_percentage: { top_10: 80, rest: 20 }, last_updated: 'T' },
    developer_holding_percentage: 30,
  }) } } });
  const r = await getTokenXray(MINT);
  const conc = r.alerts.find((a) => a.rule === 'HIGH_HOLDER_CONCENTRATION');
  const dev = r.alerts.find((a) => a.rule === 'HIGH_DEVELOPER_HOLDING');
  assert.equal(conc.severity, 'high');
  assert.equal(dev.severity, 'high');
});

test('liquidez baixa gera alerta LOW_LIQUIDITY_TOKEN', async () => {
  dataHandler = () => ({ body: { data: { attributes: onchainDataAttrs({ total_reserve_in_usd: '1000' }) } } });
  const r = await getTokenXray(MINT);
  const liq = r.alerts.find((a) => a.rule === 'LOW_LIQUIDITY_TOKEN');
  assert.equal(liq.severity, 'high');
});

test('falha na checagem RPC (não MINT_NOT_FOUND) vira alerta informativo, sem derrubar o restante', async () => {
  rpcHandler = () => ({ status: 500, body: {} });
  const r = await getTokenXray(MINT);
  assert.equal(r.dataAvailability.mintCheck, false);
  assert.ok(r.alerts.some((a) => a.rule === 'MINT_CHECK_FAILED'));
  assert.equal(r.identity.symbol, 'TST'); // demais fontes continuam funcionando
});

test('metadados indisponíveis (CoinGecko onchain/info falha) vira alerta informativo', async () => {
  infoHandler = () => ({ status: 404, body: {} });
  const r = await getTokenXray(MINT);
  assert.equal(r.dataAvailability.metadata, false);
  assert.ok(r.alerts.some((a) => a.rule === 'METADATA_UNAVAILABLE'));
  assert.equal(r.identity.symbol, null);
});

test('dados de mercado indisponíveis vira alerta informativo', async () => {
  dataHandler = () => ({ status: 404, body: {} });
  const r = await getTokenXray(MINT);
  assert.equal(r.dataAvailability.marketData, false);
  assert.ok(r.alerts.some((a) => a.rule === 'MARKET_DATA_UNAVAILABLE'));
});

test('lista de maiores holders indisponível (plano sem acesso) vira alerta informativo', async () => {
  holdersHandler = () => ({ status: 403, body: {} });
  const r = await getTokenXray(MINT);
  assert.equal(r.dataAvailability.holdersList, false);
  assert.ok(r.alerts.some((a) => a.rule === 'HOLDERS_LIST_UNAVAILABLE'));
  assert.deepEqual(r.holders.list, []);
});

test('mint inexistente na blockchain (MINT_NOT_FOUND) propaga erro e interrompe o raio-X', async () => {
  rpcHandler = () => ({ body: { result: { value: null } } });
  await assert.rejects(() => getTokenXray(MINT), (err) => {
    assert.ok(err instanceof SolanaError);
    assert.equal(err.code, 'MINT_NOT_FOUND');
    return true;
  });
});

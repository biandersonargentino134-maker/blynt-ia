import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { createTools, listToolDeclarations, executeTool } from '../src/services/agent/tools.js';
import { parseAssetIds, parseAddress, ToolArgError } from '../src/services/agent/validation.js';
import { CoinGeckoError } from '../src/services/coingecko.js';
import { SimulationError } from '../src/services/simulate.js';
import { DEFAULT_ASSET_IDS } from '../src/config/assets.js';

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

const ADDR = 'Bq1pvmrs49ks4DTy7ts5HDGoALaGhC81upSyZ9YttMLu';
const alert = (i) => ({ id: `a${i}`, severity: 'high', title: 't', description: 'd', subject: {}, indicator: 'i', value: 1, unit: '%', threshold: 1, period: '24h', criterion: 'c', extra: 'x' });
const fakes = {
  getMarkets: async (ids) => ({ assets: [{ id: ids[0], symbol: 'btc', name: 'Bitcoin', marketCapRank: 1, priceUsd: 1, change24hPct: 2, change7dPct: 3, volume24hUsd: 4, marketCapUsd: 5, image: 'x.png' }], notFound: ['zzz'], fetchedAt: 'T' }),
  getMarketRisks: async () => ({ fetchedAt: 'T', notFound: [], summary: { level: 'high' }, alerts: Array.from({ length: 35 }, (_, i) => alert(i)), coverage: {}, rules: { big: 1 }, disclaimer: 'd' }),
  getPortfolio: async (address) => ({ address, fetchedAt: 'T', totals: { valueUsd: 10 }, concentration: { top1Pct: 50 }, warnings: [], positions: Array.from({ length: 12 }, (_, i) => ({ type: 'TOKEN', symbol: `S${i}`, name: null, mint: `m${i}`, amount: 1, priceUsd: 1, change24hPct: 0, valueUsd: 1, sharePct: 1, volume24hUsd: 9, marketCapUsd: 9 })) }),
  getWalletRisks: async (address) => ({ address, fetchedAt: 'T', portfolio: { valueUsd: 10 }, summary: { level: 'none' }, alerts: [], coverage: {}, rules: {}, disclaimer: 'd', warnings: ['w'] }),
  getTokenMintInfo: async (mint) => ({ mint, mintAuthority: 'Auth1111111111111111111111111111111111111', freezeAuthority: null, decimals: 6, supply: '1000', fetchedAt: 'T' }),
  simulateSwap: async (portfolio, { from, to, percent }) => ({
    swap: { from: { key: from, symbol: from, mint: null }, to: { key: to, symbol: to, mint: null, isNew: false }, percent, amountUsd: 1, totalValueUsd: 10 },
    before: { concentration: { key: from, symbol: from, pct: 90 }, hhi: 8100, summary: { level: 'high' }, alerts: Array.from({ length: 32 }, (_, i) => alert(i)) },
    after: { concentration: { key: from, symbol: from, pct: 70 }, hhi: 5000, summary: { level: 'medium' }, alerts: [] },
    disclaimer: 'd',
  }),
};
const tools = createTools(fakes);

test('declarações têm nome, descrição e parâmetros; 5 ferramentas', () => {
  const decl = listToolDeclarations(tools);
  assert.deepEqual(decl.map((d) => d.name), ['get_market_prices', 'get_market_risks', 'get_wallet_portfolio', 'check_token_safety', 'get_wallet_risks', 'simulate_wallet_swap']);
  for (const d of decl) { assert.ok(d.description.length > 20); assert.equal(d.parameters.type, 'object'); assert.equal(d.execute, undefined); }
  assert.deepEqual(decl[2].parameters.required, ['address']);
  assert.deepEqual(decl[3].parameters.required, ['mint']);
});

test('parseAssetIds: padrão, normalização, lista inválida', () => {
  assert.equal(parseAssetIds(undefined), DEFAULT_ASSET_IDS);
  assert.deepEqual(parseAssetIds(['Bitcoin', ' solana ', 'bitcoin']), ['bitcoin', 'solana']);
  assert.deepEqual(parseAssetIds('bitcoin,solana'), ['bitcoin', 'solana']);
  assert.throws(() => parseAssetIds(['bit coin!']), ToolArgError);
  assert.throws(() => parseAssetIds([1]), ToolArgError);
  assert.throws(() => parseAssetIds(Array.from({ length: 26 }, (_, i) => `a${i}`)), ToolArgError);
});

test('parseAddress valida endereço Solana', () => {
  assert.equal(parseAddress(` ${ADDR} `), ADDR);
  assert.throws(() => parseAddress('abc'), ToolArgError);
  assert.throws(() => parseAddress(undefined), ToolArgError);
});

test('get_market_prices devolve só campos úteis (sem image)', async () => {
  const r = await executeTool('get_market_prices', { ids: ['bitcoin'] }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.assets[0].id, 'bitcoin');
  assert.equal(r.data.assets[0].image, undefined);
  assert.deepEqual(r.data.notFound, ['zzz']);
});

test('riscos: limita alertas a 30, informa omitidos e remove campos extras', async () => {
  const r = await executeTool('get_market_risks', {}, tools);
  assert.equal(r.data.alerts.length, 30);
  assert.equal(r.data.alertsOmitted, 5);
  assert.equal(r.data.alerts[0].extra, undefined);
  assert.equal(r.data.rules, undefined);
});

test('portfólio: 10 posições, informa omitidas, sem volume/market cap', async () => {
  const r = await executeTool('get_wallet_portfolio', { address: ADDR }, tools);
  assert.equal(r.data.positions.length, 10);
  assert.equal(r.data.positionsOmitted, 2);
  assert.equal(r.data.positions[0].volume24hUsd, undefined);
});

test('check_token_safety: risky=true quando mintAuthority está ativa', async () => {
  const r = await executeTool('check_token_safety', { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.risky, true);
  assert.equal(r.data.mintAuthority, 'Auth1111111111111111111111111111111111111');
  assert.equal(r.data.freezeAuthority, null);
});

test('check_token_safety: risky=false quando as duas autoridades estão nulas', async () => {
  const safe = createTools({ ...fakes, getTokenMintInfo: async (mint) => ({ mint, mintAuthority: null, freezeAuthority: null, decimals: 9, fetchedAt: 'T' }) });
  const r = await executeTool('check_token_safety', { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' }, safe);
  assert.equal(r.data.risky, false);
});

test('check_token_safety: mint inválido retorna INVALID_ARGS', async () => {
  const r = await executeTool('check_token_safety', { mint: 'abc' }, tools);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'INVALID_ARGS');
});

test('wallet_risks traz portfolio e warnings', async () => {
  const r = await executeTool('get_wallet_risks', { address: ADDR }, tools);
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.warnings, ['w']);
  assert.equal(r.data.portfolio.valueUsd, 10);
});

test('simulate_wallet_swap: devolve swap, before/after compactados e disclaimer', async () => {
  const r = await executeTool('simulate_wallet_swap', { address: ADDR, from: 'SOL', to: 'usd-coin', percent: 30 }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.swap.percent, 30);
  assert.equal(r.data.before.concentration.pct, 90);
  assert.equal(r.data.after.hhi, 5000);
  assert.ok(r.data.before.alerts.length <= 30); // compactAlerts corta em MAX_ALERTS
  assert.equal(r.data.disclaimer, 'd');
});

test('simulate_wallet_swap: endereço inválido retorna INVALID_ARGS sem chamar simulateSwap', async () => {
  const r = await executeTool('simulate_wallet_swap', { address: 'x', from: 'SOL', to: 'usd-coin', percent: 30 }, tools);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'INVALID_ARGS');
});

test('simulate_wallet_swap: erro de simulação (ex.: ativo não encontrado) vira código próprio', async () => {
  const bad = createTools({ ...fakes, simulateSwap: async () => { throw new SimulationError('não achei', { code: 'FROM_NOT_FOUND' }); } });
  const r = await executeTool('simulate_wallet_swap', { address: ADDR, from: 'SOL', to: 'usd-coin', percent: 30 }, bad);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'FROM_NOT_FOUND');
});

test('erros: ferramenta desconhecida, argumentos inválidos, falha do upstream, falha inesperada', async () => {
  assert.equal((await executeTool('nao_existe', {}, tools)).error.code, 'TOOL_NOT_FOUND');
  assert.equal((await executeTool('get_wallet_risks', { address: 'x' }, tools)).error.code, 'INVALID_ARGS');
  assert.equal((await executeTool('get_wallet_risks', 'texto', tools)).error.code, 'INVALID_ARGS');
  assert.equal((await executeTool('get_wallet_risks', [1], tools)).error.code, 'INVALID_ARGS');
  const up = createTools({ ...fakes, getMarkets: async () => { throw new CoinGeckoError('limite', { status: 429, code: 'RATE_LIMITED' }); } });
  const r = await executeTool('get_market_prices', {}, up);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'RATE_LIMITED');
  const boom = createTools({ ...fakes, getMarkets: async () => { throw new Error('segredo interno'); } });
  const orig = console.error; console.error = () => {};
  const r2 = await executeTool('get_market_prices', {}, boom);
  console.error = orig;
  assert.equal(r2.error.code, 'TOOL_FAILED');
  assert.ok(!JSON.stringify(r2).includes('segredo interno'));
});

test('rotas: GET /api/ai/tools e POST com ferramenta desconhecida / argumento inválido', async () => {
  const list = await (await fetch(`${base}/api/ai/tools`)).json();
  assert.equal(list.tools.length, 6);
  const nf = await fetch(`${base}/api/ai/tools/xyz`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(nf.status, 404);
  const bad = await fetch(`${base}/api/ai/tools/get_wallet_risks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: 'abc' }) });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, 'INVALID_ARGS');
});

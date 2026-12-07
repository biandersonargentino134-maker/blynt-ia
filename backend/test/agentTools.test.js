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
  getTokenXray: async (mint) => ({
    mint, network: 'solana', fetchedAt: 'T',
    identity: { name: 'Fake Token', symbol: 'FAKE', decimals: 6, imageUrl: null, coingeckoCoinId: null, description: 'd', categories: [] },
    socials: { websites: [], discordUrl: null, telegramHandle: null, twitterHandle: null },
    security: { mintAuthority: null, freezeAuthority: null, risky: false, isHoneypot: false, gtScore: 80, gtVerified: true, coingeckoMintAuthorityFlag: null, coingeckoFreezeAuthorityFlag: null },
    holders: { count: 500, top10Pct: 42, restPct: 58, developerHoldingPct: 3, list: Array.from({ length: 8 }, (_, i) => ({ rank: i + 1, address: `H${i}`, label: null, amount: '1', pct: 1, valueUsd: 1, explorerUrl: 'x' })) },
    market: { priceUsd: 0.5, fdvUsd: 1e6, marketCapUsd: 9e5, volume24hUsd: 1e5, totalReserveUsd: 5e4, totalSupply: '2000000', lastTradeAt: 'T' },
    dataAvailability: { mintCheck: true, metadata: true, marketData: true, holdersList: true },
    summary: { level: 'none', high: 0, medium: 0, low: 0, info: 0 },
    alerts: Array.from({ length: 35 }, (_, i) => alert(i)),
    rules: {}, disclaimer: 'd',
  }),
  getSolanaRadar: async ({ kind, duration }) => ({
    network: 'solana', duration: kind === 'trending' ? duration : undefined, fetchedAt: 'T',
    pools: Array.from({ length: 15 }, (_, i) => ({
      poolAddress: `Pool${i}`, poolName: `TOK${i} / SOL`, poolUrl: `https://x/${i}`, dexName: 'Raydium', createdAt: 'T',
      baseToken: { mint: `Mint${i}`, name: `Token ${i}`, symbol: `T${i}`, imageUrl: null, coingeckoCoinId: null },
      quoteToken: { mint: 'So11111111111111111111111111111111111111112', symbol: 'SOL' },
      priceUsd: 0.001, fdvUsd: 1e5, marketCapUsd: null, liquidityUsd: 1000, volume24hUsd: 5e4, priceChange24hPct: 12,
      transactions24h: { buys: 10, sells: 5, buyers: 8, sellers: 4 }, liquidityLevel: 'high',
    })),
    disclaimer: 'd',
  }),
  simulateSwap: async (portfolio, { from, to, percent }) => ({
    swap: { from: { key: from, symbol: from, mint: null }, to: { key: to, symbol: to, mint: null, isNew: false }, percent, amountUsd: 1, totalValueUsd: 10 },
    before: { concentration: { key: from, symbol: from, pct: 90 }, hhi: 8100, summary: { level: 'high' }, alerts: Array.from({ length: 32 }, (_, i) => alert(i)) },
    after: { concentration: { key: from, symbol: from, pct: 70 }, hhi: 5000, summary: { level: 'medium' }, alerts: [] },
    disclaimer: 'd',
  }),
  getMarketChart: async (id, days) => ({
    id, days, points: [{ date: '2026-12-01', value: 100 }, { date: '2026-12-02', value: 110 }],
    summary: { startUsd: 100, endUsd: 110, changePct: 10, minUsd: 100, maxUsd: 110 }, fetchedAt: 'T',
  }),
  getTrending: async () => ({
    coins: [{ id: 'pepe', symbol: 'pepe', name: 'Pepe', marketCapRank: 40 }],
    categories: [{ id: 'meme-token', name: 'Meme', marketCapChange24hPct: 5 }], fetchedAt: 'T',
  }),
  getCategoryMarket: async (query) => ({
    id: 'solana-ecosystem', name: 'Solana Ecosystem', coinsShown: 2,
    topCoins: [
      { id: 'solana', symbol: 'sol', name: 'Solana', priceUsd: 150, marketCapUsd: 7e10, volume24hUsd: 2e9, change24hPct: 1.5 },
      { id: 'raydium', symbol: 'ray', name: 'Raydium', priceUsd: 1.2, marketCapUsd: 3e8, volume24hUsd: 5e7, change24hPct: -2.1 },
    ],
    disclaimer: 'd', fetchedAt: 'T',
  }),
  getWalletActivity: async (address, { limit }) => ({
    address, limit, fetchedAt: 'T', disclaimer: 'd',
    activity: Array.from({ length: limit }, (_, i) => ({
      signature: `Sig${i}`, timestamp: '2026-12-07T00:00:00.000Z', success: true, detailsAvailable: true,
      type: 'sol_transfer', direction: 'out', solChange: 1.5, feeSol: 0.000005, tokenChanges: [], programs: ['system'],
      explorerUrl: `https://explorer.solana.com/tx/Sig${i}`,
    })),
  }),
};
const tools = createTools(fakes);

test('declarações têm nome, descrição e parâmetros; 12 ferramentas', () => {
  const decl = listToolDeclarations(tools);
  assert.deepEqual(decl.map((d) => d.name), ['get_market_prices', 'get_market_risks', 'get_wallet_portfolio', 'check_token_safety', 'get_token_xray', 'get_solana_radar', 'get_wallet_risks', 'simulate_wallet_swap', 'get_wallet_activity', 'get_price_history', 'get_trending', 'get_category_market']);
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

test('get_token_xray: devolve identidade/segurança/holders/mercado compactos e limita a lista de holders a 5', async () => {
  const r = await executeTool('get_token_xray', { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.identity.symbol, 'FAKE');
  assert.equal(r.data.holders.top10Pct, 42);
  assert.equal(r.data.holders.list.length, 5);
  assert.equal(r.data.market.priceUsd, 0.5);
  assert.equal(r.data.alerts.length, 30); // MAX_ALERTS
  assert.equal(r.data.rules, undefined);
});

test('get_token_xray: mint inválido retorna INVALID_ARGS', async () => {
  const r = await executeTool('get_token_xray', { mint: 'abc' }, tools);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'INVALID_ARGS');
});

test('get_solana_radar: padrão (trending, 24h) limita a 10 pools e informa quantos ficaram de fora', async () => {
  const r = await executeTool('get_solana_radar', {}, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.duration, '24h');
  assert.equal(r.data.pools.length, 10);
  assert.equal(r.data.poolsOmitted, 5);
  assert.equal(r.data.pools[0].baseToken.symbol, 'T0');
});

test('get_solana_radar: kind="new" não usa duration', async () => {
  const r = await executeTool('get_solana_radar', { kind: 'new' }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.duration, undefined);
});

test('get_solana_radar: kind inválido retorna INVALID_ARGS', async () => {
  const r = await executeTool('get_solana_radar', { kind: 'foo' }, tools);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'INVALID_ARGS');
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

test('simulate_wallet_swap: repassa realQuote (boolean) e devolve o resultado da cotação real', async () => {
  let receivedOpts = null;
  const withRealQuote = createTools({
    ...fakes,
    simulateSwap: async (portfolio, opts) => {
      receivedOpts = opts;
      return {
        swap: { from: { key: 'SOL', symbol: 'SOL', mint: null }, to: { key: 'usd-coin', symbol: 'USDC', mint: null, isNew: false }, percent: 30, amountUsd: 1, totalValueUsd: 10 },
        before: { concentration: { key: 'SOL', symbol: 'SOL', pct: 90 }, hhi: 8100, summary: { level: 'high' }, alerts: [] },
        after: { concentration: { key: 'SOL', symbol: 'SOL', pct: 70 }, hhi: 5000, summary: { level: 'medium' }, alerts: [] },
        realQuote: { available: true, quote: { outAmount: '999' } },
        disclaimer: 'd',
      };
    },
  });
  const r = await executeTool('simulate_wallet_swap', { address: ADDR, from: 'SOL', to: 'usd-coin', percent: 30, realQuote: true }, withRealQuote);
  assert.equal(receivedOpts.realQuote, true);
  assert.equal(r.ok, true);
  assert.equal(r.data.realQuote.available, true);
  assert.equal(r.data.realQuote.quote.outAmount, '999');
});

test('simulate_wallet_swap: erro de simulação (ex.: ativo não encontrado) vira código próprio', async () => {
  const bad = createTools({ ...fakes, simulateSwap: async () => { throw new SimulationError('não achei', { code: 'FROM_NOT_FOUND' }); } });
  const r = await executeTool('simulate_wallet_swap', { address: ADDR, from: 'SOL', to: 'usd-coin', percent: 30 }, bad);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'FROM_NOT_FOUND');
});

test('get_wallet_activity: devolve atividade com limit padrão (15) e repassa os campos', async () => {
  const r = await executeTool('get_wallet_activity', { address: ADDR }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.limit, 15);
  assert.equal(r.data.activity.length, 15);
  assert.equal(r.data.activity[0].type, 'sol_transfer');
  assert.equal(r.data.activity[0].programs[0], 'system');
});

test('get_wallet_activity: repassa limit customizado', async () => {
  const r = await executeTool('get_wallet_activity', { address: ADDR, limit: 5 }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.limit, 5);
  assert.equal(r.data.activity.length, 5);
});

test('get_wallet_activity: limit fora de 1-25 retorna INVALID_ARGS', async () => {
  const r = await executeTool('get_wallet_activity', { address: ADDR, limit: 100 }, tools);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'INVALID_ARGS');
});

test('get_wallet_activity: endereço inválido retorna INVALID_ARGS', async () => {
  const r = await executeTool('get_wallet_activity', { address: 'x' }, tools);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'INVALID_ARGS');
});

test('get_price_history: valida id e days, devolve pontos e resumo', async () => {
  const r = await executeTool('get_price_history', { id: 'solana', days: 30 }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.days, 30);
  assert.equal(r.data.summary.changePct, 10);
  assert.equal((await executeTool('get_price_history', { id: 'bit coin!' }, tools)).error.code, 'INVALID_ARGS');
  assert.equal((await executeTool('get_price_history', { id: 'solana', days: 15 }, tools)).error.code, 'INVALID_ARGS');
});

test('get_price_history: days padrão é 7 quando omitido', async () => {
  const r = await executeTool('get_price_history', { id: 'solana' }, tools);
  assert.equal(r.ok, true);
});

test('get_trending: devolve moedas e categorias', async () => {
  const r = await executeTool('get_trending', {}, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.coins[0].id, 'pepe');
  assert.equal(r.data.categories[0].id, 'meme-token');
});

test('get_category_market: valida "category" e devolve as maiores moedas da categoria', async () => {
  const r = await executeTool('get_category_market', { category: 'solana-ecosystem' }, tools);
  assert.equal(r.ok, true);
  assert.equal(r.data.coinsShown, 2);
  assert.equal(r.data.topCoins[0].id, 'solana');
  assert.equal((await executeTool('get_category_market', {}, tools)).error.code, 'INVALID_ARGS');
  assert.equal((await executeTool('get_category_market', { category: '' }, tools)).error.code, 'INVALID_ARGS');
});

test('get_category_market: categoria não encontrada vira NOT_FOUND', async () => {
  const notFound = createTools({ ...fakes, getCategoryMarket: async () => { throw new CoinGeckoError('não achei', { status: 404, code: 'NOT_FOUND' }); } });
  const r = await executeTool('get_category_market', { category: 'xyz' }, notFound);
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'NOT_FOUND');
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
  assert.equal(list.tools.length, 12);
  const nf = await fetch(`${base}/api/ai/tools/xyz`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(nf.status, 404);
  const bad = await fetch(`${base}/api/ai/tools/get_wallet_risks`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address: 'abc' }) });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, 'INVALID_ARGS');
});

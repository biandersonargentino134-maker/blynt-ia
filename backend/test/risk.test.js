import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { clearCache as clearCg } from '../src/services/coingecko.js';
import { clearCache as clearSol } from '../src/services/solana.js';
import { evaluateWalletRisks, evaluateAssetRisks, groupPositions } from '../src/services/risk.js';

const WSOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

const pos = (o) => ({ type: 'TOKEN', mint: null, symbol: null, name: null, amount: '1', priceUsd: 1,
  change24hPct: null, volume24hUsd: null, marketCapUsd: null, valueUsd: 0, ...o });
const totals = (o = {}) => ({ valueUsd: 0, pricedAssets: 0, change24hPct: null, tokensWithoutPrice: 0, tokensSkippedByLimit: 0, ...o });
const ids = (r) => r.alerts.map((a) => a.id);

// ---------- carteira (função pura) ----------
test('agrupa SOL e wSOL e usa os dados do SOL nativo', () => {
  const g = groupPositions([
    pos({ type: 'TOKEN', mint: WSOL, symbol: 'wSOL', valueUsd: 700, change24hPct: -3 }),
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 100, change24hPct: -4 }),
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 200 }),
  ]);
  assert.equal(g.length, 2);
  assert.equal(g[0].key, 'SOL');
  assert.equal(g[0].valueUsd, 800);
  assert.equal(g[0].sharePct, 80);
  assert.equal(g[0].change24hPct, -4);
  assert.deepEqual(g[0].includes, ['SOL', 'wSOL']);
});

test('concentração considera SOL + wSOL e classifica como alta', () => {
  const r = evaluateWalletRisks({
    totals: totals(),
    positions: [
      pos({ mint: WSOL, symbol: 'wSOL', valueUsd: 700 }),
      pos({ type: 'SOL', symbol: 'SOL', valueUsd: 100 }),
      pos({ mint: USDC, symbol: 'USDC', valueUsd: 200 }),
    ],
  });
  const a = r.alerts.find((x) => x.rule === 'CONCENTRATION');
  assert.equal(a.severity, 'high');
  assert.equal(a.value, 80);
  assert.equal(a.period, 'snapshot');
  assert.ok(a.criterion.includes('70%'));
  assert.equal(r.summary.level, 'high');
});

test('HHI é rebaixado para média quando a concentração já é alta (mesma causa)', () => {
  // SOL+wSOL = 80% (concentração alta) -> HHI = 80² + 20² = 6800 (seria "alta" sozinho, >= 5000)
  const r = evaluateWalletRisks({
    totals: totals(),
    positions: [
      pos({ mint: WSOL, symbol: 'wSOL', valueUsd: 700 }),
      pos({ type: 'SOL', symbol: 'SOL', valueUsd: 100 }),
      pos({ mint: USDC, symbol: 'USDC', valueUsd: 200 }),
    ],
  });
  const hhi = r.alerts.find((x) => x.rule === 'LOW_DIVERSIFICATION');
  assert.equal(hhi.severity, 'medium');
  assert.ok(hhi.description.includes('já há alerta de concentração alta'));
  // só 1 alerta "high" no resumo (concentração), não 2, mesmo com HHI tecnicamente alto
  assert.equal(r.summary.high, 1);
  assert.equal(r.summary.medium, 1);
});

test('HHI mantém severidade alta quando a concentração do maior ativo está só em média', () => {
  // top = 65% (banda média, 50–70) mas HHI = 65² + 30² + 5² = 5150 (>= 5000, alta)
  const r = evaluateWalletRisks({
    totals: totals(),
    positions: [
      pos({ mint: 'A', symbol: 'A', valueUsd: 65 }),
      pos({ mint: 'B', symbol: 'B', valueUsd: 30 }),
      pos({ mint: 'C', symbol: 'C', valueUsd: 5 }),
    ],
  });
  const conc = r.alerts.find((x) => x.rule === 'CONCENTRATION');
  const hhi = r.alerts.find((x) => x.rule === 'LOW_DIVERSIFICATION');
  assert.equal(conc.severity, 'medium');
  assert.equal(hhi.severity, 'high');
  assert.ok(!hhi.description.includes('já há alerta de concentração alta'));
});

test('limiares de concentração: abaixo de 50 não alerta, 50–70 média', () => {
  const mk = (a, b) => evaluateWalletRisks({ totals: totals(), positions: [pos({ mint: 'A', symbol: 'A', valueUsd: a }), pos({ mint: 'B', symbol: 'B', valueUsd: b })] });
  assert.equal(mk(45, 55).alerts.find((x) => x.rule === 'CONCENTRATION').severity, 'medium');
  assert.equal(mk(50, 50).alerts.find((x) => x.rule === 'CONCENTRATION').severity, 'medium'); // 50 exato
  const diversified = evaluateWalletRisks({ totals: totals(), positions: ['A', 'B', 'C', 'D', 'E'].map((m) => pos({ mint: m, symbol: m, valueUsd: 20 })) });
  assert.equal(diversified.alerts.length, 0);
  assert.equal(diversified.summary.level, 'none');
});

test('queda 24h: só ativos com participação mínima e severidade por limiar', () => {
  const r = evaluateWalletRisks({
    totals: totals(),
    positions: [
      pos({ mint: 'A', symbol: 'A', valueUsd: 40, change24hPct: -25 }),   // alta
      pos({ mint: 'B', symbol: 'B', valueUsd: 40, change24hPct: -12 }),   // média
      pos({ mint: 'C', symbol: 'C', valueUsd: 19.5, change24hPct: -5 }),  // sem alerta
      pos({ mint: 'D', symbol: 'D', valueUsd: 0.5, change24hPct: -90 }),  // 0,5%: abaixo da participação mínima
    ],
  });
  const drops = r.alerts.filter((x) => x.rule === 'POSITION_DROP_24H');
  assert.deepEqual(drops.map((d) => [d.subject.id, d.severity]), [['A', 'high'], ['B', 'medium']]);
  assert.equal(drops[0].period, '24h');
  assert.equal(drops[0].indicator, 'price_change_24h_pct');
});

test('liquidez: volume baixo alerta; volume desconhecido NÃO alerta e entra na cobertura', () => {
  const r = evaluateWalletRisks({
    totals: totals(),
    positions: [
      pos({ mint: 'A', symbol: 'A', valueUsd: 50, volume24hUsd: 5000 }),     // alta
      pos({ mint: 'B', symbol: 'B', valueUsd: 30, volume24hUsd: 30000 }),    // média
      pos({ mint: 'C', symbol: 'C', valueUsd: 20, volume24hUsd: null }),     // sem dado
    ],
  });
  const lv = r.alerts.filter((x) => x.rule === 'LOW_LIQUIDITY');
  assert.deepEqual(lv.map((x) => [x.subject.id, x.severity]), [['A', 'high'], ['B', 'medium']]);
  assert.equal(r.coverage.relevantAssetsWithoutLiquidityData, 1);
});

test('queda do portfólio, tokens sem preço e análise incompleta', () => {
  const r = evaluateWalletRisks({
    totals: totals({ change24hPct: -7, tokensWithoutPrice: 10, tokensSkippedByLimit: 3 }),
    positions: ['A', 'B', 'C', 'D', 'E'].map((m) => pos({ mint: m, symbol: m, valueUsd: 20 })),
  });
  assert.equal(r.alerts.find((x) => x.rule === 'PORTFOLIO_DROP_24H').severity, 'medium');
  assert.equal(r.alerts.find((x) => x.rule === 'UNPRICED_TOKENS').severity, 'info');
  assert.equal(r.alerts.find((x) => x.rule === 'INCOMPLETE_ANALYSIS').value, 3);
});

test('carteira vazia: sem alertas e sem números inventados', () => {
  const r = evaluateWalletRisks({ totals: totals(), positions: [] });
  assert.deepEqual(r.alerts, []);
  assert.equal(r.summary.level, 'none');
  assert.equal(r.coverage.assetsEvaluated, 0);
  assert.ok(r.disclaimer.length > 0);
});

test('alertas ordenados por severidade e todos trazem indicador, valor, período e critério', () => {
  const r = evaluateWalletRisks({
    totals: totals({ change24hPct: -6, tokensWithoutPrice: 1 }),
    positions: [pos({ mint: 'A', symbol: 'A', valueUsd: 90, change24hPct: -30 }), pos({ mint: 'B', symbol: 'B', valueUsd: 10 })],
  });
  const order = r.alerts.map((a) => a.severity);
  assert.deepEqual(order, [...order].sort((x, y) => ['high', 'medium', 'low', 'info'].indexOf(x) - ['high', 'medium', 'low', 'info'].indexOf(y)));
  for (const a of r.alerts) {
    for (const k of ['indicator', 'value', 'period', 'criterion', 'title', 'description']) {
      assert.ok(a[k] !== undefined && a[k] !== '', `${a.id} sem ${k}`);
    }
  }
});

// ---------- ativos de mercado (função pura) ----------
const asset = (o) => ({ id: 'x', symbol: 'x', name: 'X', change24hPct: null, change7dPct: null, high24hUsd: null, low24hUsd: null, volume24hUsd: null, marketCapUsd: null, ...o });

test('mercado: quedas 24h/7d, volatilidade e giro de volume', () => {
  const r = evaluateAssetRisks([
    asset({ id: 'a', change24hPct: -22, change7dPct: -25, high24hUsd: 130, low24hUsd: 100, volume24hUsd: 600, marketCapUsd: 1000 }),
    asset({ id: 'b', change24hPct: 2, change7dPct: 5, high24hUsd: 101, low24hUsd: 100, volume24hUsd: 10, marketCapUsd: 1000 }),
  ]);
  const byRule = Object.fromEntries(r.alerts.map((x) => [x.rule, x]));
  assert.equal(byRule.PRICE_DROP_24H.severity, 'high');
  assert.equal(byRule.PRICE_DROP_7D.severity, 'medium');
  assert.equal(byRule.HIGH_VOLATILITY_24H.severity, 'high'); // 30% exato
  assert.equal(byRule.HIGH_VOLATILITY_24H.value, 30);
  assert.equal(byRule.HIGH_TURNOVER.severity, 'medium');
  assert.ok(r.alerts.every((a) => a.subject.id === 'a'));
});

test('mercado: dados ausentes não geram alerta', () => {
  const r = evaluateAssetRisks([asset({ id: 'a' })]);
  assert.deepEqual(r.alerts, []);
});

// ---------- rotas (RPC e CoinGecko simulados) ----------
process.env.SOLANA_RPC_URL = 'https://rpc.teste.local';
const realFetch = globalThis.fetch;
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const ADDR = '11111111111111111111111111111111';
let cgHandler;
const tokenAcc = (mint, amount, decimals) => ({ account: { data: { parsed: { info: { mint, tokenAmount: { amount, decimals } } } } } });

globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.startsWith('https://rpc.teste.local')) {
    const body = JSON.parse(opts.body);
    if (body.method === 'getBalance') return new Response(JSON.stringify({ result: { value: 1_000_000_000 } })); // 1 SOL
    if (body.params[1].programId.startsWith('Tokenkeg')) {
      return new Response(JSON.stringify({ result: { value: [tokenAcc(WSOL, '9000000000', 9), tokenAcc('Low', '1000000', 6)] } })); // 9 wSOL, 1 Low
    }
    return new Response(JSON.stringify({ result: { value: [] } }));
  }
  if (u.includes('api.coingecko.com')) {
    const { status = 200, body } = cgHandler(u);
    return new Response(JSON.stringify(body), { status });
  }
  return realFetch(url, opts);
};

const okCg = (u) => {
  if (u.includes('/coins/markets')) {
    return { body: [{ id: 'solana', symbol: 'sol', name: 'Solana', current_price: 100, total_volume: 5e9, market_cap: 5e10,
      price_change_percentage_24h_in_currency: -12, high_24h: 110, low_24h: 98 }] };
  }
  return { body: {
    [WSOL]: { usd: 100, usd_24h_change: -12, usd_24h_vol: 5e9, usd_market_cap: 5e10 },
    Low: { usd: 10, usd_24h_change: 0, usd_24h_vol: 2000, usd_market_cap: 100000 }, // 1 token * 10 = 10 USD
  } };
};

beforeEach(() => { clearCg(); clearSol(); cgHandler = okCg; });
after(() => server.close());

test('rota /wallet/:address/risks: concentração agrupada, queda e liquidez baixa', async () => {
  const r = await realFetch(`${base}/api/wallet/${ADDR}/risks`);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.source, 'blynt-risk-rules');
  // SOL 100 + wSOL 900 + Low 10 = 1010 -> SOL agrupado 99,0%
  const conc = j.alerts.find((a) => a.rule === 'CONCENTRATION');
  assert.equal(conc.severity, 'high');
  assert.ok(conc.value > 98 && conc.value < 100);
  assert.ok(j.alerts.some((a) => a.rule === 'POSITION_DROP_24H' && a.severity === 'medium'));
  assert.ok(!j.alerts.some((a) => a.rule === 'LOW_LIQUIDITY')); // Low pesa menos de 1%
  assert.equal(j.summary.level, 'high');
  assert.ok(j.disclaimer);
});

test('rota /wallet/:address/risks: endereço inválido retorna 400', async () => {
  assert.equal((await realFetch(`${base}/api/wallet/abc/risks`)).status, 400);
});

test('rota /wallet/:address/risks: erro do preço do SOL é repassado', async () => {
  cgHandler = () => ({ status: 429, body: {} });
  const r = await realFetch(`${base}/api/wallet/${ADDR}/risks`);
  assert.equal(r.status, 429);
});

test('rota /market/risks: avalia ativos e valida ids', async () => {
  const r = await realFetch(`${base}/api/market/risks?ids=solana`);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.ok(j.alerts.some((a) => a.rule === 'PRICE_DROP_24H' && a.severity === 'medium'));
  assert.equal((await realFetch(`${base}/api/market/risks?ids=BTC$`)).status, 400);
});

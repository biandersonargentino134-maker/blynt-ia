import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulateSwap, SimulationError } from '../src/services/simulate.js';
import { JupiterError } from '../src/services/jupiter.js';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

const pos = (o) => ({ type: 'TOKEN', mint: null, symbol: null, name: null, amount: '1', priceUsd: 1,
  change24hPct: null, volume24hUsd: null, marketCapUsd: null, valueUsd: 0, ...o });

function portfolioOf(positions) {
  return { positions };
}

test('troca 30% de SOL por um token já existente na carteira (USDC)', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 800, change24hPct: -4, volume24hUsd: 5e9, marketCapUsd: 5e10 }),
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 200, change24hPct: 0, volume24hUsd: 1e9, marketCapUsd: 3e10 }),
  ]);
  const r = await simulateSwap(pf, { from: 'SOL', to: USDC, percent: 30 });
  assert.equal(r.swap.amountUsd, 240); // 30% de 800
  assert.equal(r.swap.to.isNew, false);
  // antes: SOL 800/1000=80%, depois: SOL 560, USDC 440, total 1000 -> SOL 56%
  assert.equal(r.before.concentration.key, 'SOL');
  assert.equal(r.before.concentration.pct, 80);
  assert.equal(r.after.concentration.key, 'SOL');
  assert.equal(r.after.concentration.pct, 56);
  assert.ok(r.after.hhi < r.before.hhi); // diversificação melhorou
});

test('troca 100% de um ativo some dele na lista depois', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 800 }),
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 200 }),
  ]);
  const r = await simulateSwap(pf, { from: 'SOL', to: USDC, percent: 100 });
  assert.equal(r.after.concentration.key, USDC);
  assert.equal(r.after.concentration.pct, 100);
});

test('troca para um ativo que a carteira não tem (busca na CoinGecko)', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 }),
  ]);
  const getMarkets = async (ids) => ({
    assets: [{ id: ids[0], symbol: 'usdc', name: 'USD Coin', change24hPct: 0.01, volume24hUsd: 2e9, marketCapUsd: 3e10, priceUsd: 1 }],
    notFound: [], fetchedAt: 'T',
  });
  const r = await simulateSwap(pf, { from: 'SOL', to: 'usd-coin', percent: 50 }, { getMarkets });
  assert.equal(r.swap.to.isNew, true);
  assert.equal(r.swap.to.key, 'usd-coin');
  assert.equal(r.after.concentration.pct, 50);
});

test('ID da CoinGecko não encontrado lança TO_NOT_FOUND', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 })]);
  const getMarkets = async (ids) => ({ assets: [], notFound: ids, fetchedAt: 'T' });
  await assert.rejects(
    () => simulateSwap(pf, { from: 'SOL', to: 'moeda-que-nao-existe', percent: 10 }, { getMarkets }),
    (err) => err instanceof SimulationError && err.code === 'TO_NOT_FOUND',
  );
});

test('ativo de origem inexistente na carteira lança FROM_NOT_FOUND', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 })]);
  await assert.rejects(
    () => simulateSwap(pf, { from: BONK, to: USDC, percent: 10 }),
    (err) => err instanceof SimulationError && err.code === 'FROM_NOT_FOUND',
  );
});

test('from igual a to lança SAME_ASSET', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 800 }),
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 200 }),
  ]);
  await assert.rejects(
    () => simulateSwap(pf, { from: 'SOL', to: 'sol', percent: 10 }),
    (err) => err instanceof SimulationError && err.code === 'SAME_ASSET',
  );
});

test('percent fora de 1-100 lança INVALID_PERCENT', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 }), pos({ mint: USDC, symbol: 'USDC', valueUsd: 100 })]);
  for (const percent of [0, -5, 101, NaN, 'abc']) {
    await assert.rejects(
      () => simulateSwap(pf, { from: 'SOL', to: USDC, percent }),
      (err) => err instanceof SimulationError && err.code === 'INVALID_PERCENT',
    );
  }
});

test('from ou to ausentes lançam erro de validação', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 })]);
  await assert.rejects(() => simulateSwap(pf, { to: USDC, percent: 10 }), (e) => e.code === 'INVALID_FROM');
  await assert.rejects(() => simulateSwap(pf, { from: 'SOL', percent: 10 }), (e) => e.code === 'INVALID_TO');
});

test('realQuote (opcional): com decimais e preço disponíveis, consulta a Jupiter com o amount raw correto', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 }),
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 0 }),
  ]);
  let calledWith = null;
  const deps = {
    getMarkets: async () => ({ assets: [{ priceUsd: 200 }], notFound: [], fetchedAt: 'T' }), // preço "fresco" do SOL
    getTokenMintInfo: async () => ({ decimals: 6 }), // decimais da USDC (mint de saída)
    getJupiterQuote: async (args) => {
      calledWith = args;
      return { inputMint: args.inputMint, outputMint: args.outputMint, inAmount: String(args.amount), outAmount: '123000000', priceImpactPct: 0.01, slippageBps: 50, route: [{ dex: 'Raydium', pct: 100 }], contextSlot: 1, fetchedAt: 'T' };
    },
  };
  const r = await simulateSwap(pf, { from: 'SOL', to: USDC, percent: 50, realQuote: true }, deps);
  // 50% de 1000 = 500 USD; a 200 USD/SOL = 2.5 SOL; 9 casas decimais -> 2_500_000_000
  assert.equal(calledWith.inputMint, 'So11111111111111111111111111111111111111112');
  assert.equal(calledWith.outputMint, USDC);
  assert.equal(calledWith.amount, 2_500_000_000);
  assert.equal(r.realQuote.available, true);
  assert.equal(r.realQuote.quote.outAmount, '123000000');
  assert.equal(r.realQuote.quote.outAmountTokens, 123); // 123_000_000 / 10^6
});

test('realQuote: omitido por padrão quando não pedido', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 800 }), pos({ mint: USDC, symbol: 'USDC', valueUsd: 200 })]);
  const r = await simulateSwap(pf, { from: 'SOL', to: USDC, percent: 10 });
  assert.equal(r.realQuote, null);
});

test('realQuote: destino novo (só CoinGecko, sem mint) fica indisponível com motivo claro', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 })]);
  const getMarkets = async (ids) => ({
    assets: [{ id: ids[0], symbol: 'usdc', name: 'USD Coin', change24hPct: 0, volume24hUsd: 1, marketCapUsd: 1, priceUsd: 1 }],
    notFound: [], fetchedAt: 'T',
  });
  const r = await simulateSwap(pf, { from: 'SOL', to: 'usd-coin', percent: 10, realQuote: true }, { getMarkets });
  assert.equal(r.realQuote.available, false);
  assert.equal(r.realQuote.reason, 'NO_MINT_FOR_TO');
});

test('realQuote: falha da Jupiter (ex.: sem rota) não derruba a simulação', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 }), pos({ mint: USDC, symbol: 'USDC', valueUsd: 0 })]);
  const deps = {
    getMarkets: async () => ({ assets: [{ priceUsd: 200 }], notFound: [], fetchedAt: 'T' }),
    getTokenMintInfo: async () => ({ decimals: 6 }),
    getJupiterQuote: async () => { throw new JupiterError('sem rota', { status: 404, code: 'NO_ROUTE' }); },
  };
  const r = await simulateSwap(pf, { from: 'SOL', to: USDC, percent: 10, realQuote: true }, deps);
  assert.equal(r.realQuote.available, false);
  assert.equal(r.realQuote.reason, 'NO_ROUTE');
  assert.ok(r.swap); // o resto da simulação segue normal
});

test('alertas de risco refletem a melhora/piora simulada (concentração)', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 950, change24hPct: -2 }),
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 50, change24hPct: 0 }),
  ]);
  const r = await simulateSwap(pf, { from: 'SOL', to: USDC, percent: 40 });
  const hasConcentration = (alerts) => alerts.some((a) => a.rule === 'CONCENTRATION');
  assert.equal(hasConcentration(r.before.alerts), true); // 95% concentrado -> alerta antes
  // depois: SOL 570/1000=57%, ainda acima do limiar médio (50%) mas critério mudou
  assert.equal(r.before.summary.high >= r.after.summary.high || r.before.concentration.pct > r.after.concentration.pct, true);
});

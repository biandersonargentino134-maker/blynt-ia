import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRealSwap, SwapExecutionError, MAX_REAL_SWAP_USD } from '../src/services/swapExecution.js';
import { JupiterError } from '../src/services/jupiter.js';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const ADDRESS = '4Nd1mYXbVTuYXS6oRFfDo5WCqMZ58jGMwXkYRYXQeKtf'; // endereço válido qualquer (formato base58)

const pos = (o) => ({ type: 'TOKEN', mint: null, symbol: null, name: null, amount: '1', priceUsd: 1,
  change24hPct: null, volume24hUsd: null, marketCapUsd: null, valueUsd: 0, ...o });

function portfolioOf(positions) {
  return { positions };
}

function baseDeps(overrides = {}) {
  return {
    getMarkets: async () => ({ assets: [{ priceUsd: 200 }], notFound: [], fetchedAt: 'T' }),
    getTokenMintInfo: async () => ({ decimals: 6 }),
    getJupiterQuote: async (args) => ({
      inputMint: args.inputMint, outputMint: args.outputMint,
      inAmount: String(args.amount), outAmount: '5000000',
      priceImpactPct: 0.01, slippageBps: 50, route: [{ dex: 'Raydium', pct: 100 }],
      contextSlot: 1, fetchedAt: 'T', raw: { fakeRawQuote: true, inputMint: args.inputMint, outputMint: args.outputMint },
    }),
    getJupiterSwapTransaction: async () => ({ swapTransactionBase64: 'QkFTRTY0RkFLRQ==', lastValidBlockHeight: 12345 }),
    ...overrides,
  };
}

test('monta a transação de um swap real dentro do limite, sem assinar nada', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 100 }), // 20% de 100 = 20 USD, abaixo do teto padrão (50)
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 50 }),
  ]);
  let swapCalledWith = null;
  const deps = baseDeps({
    getJupiterSwapTransaction: async (args) => {
      swapCalledWith = args;
      return { swapTransactionBase64: 'QkFTRTY0RkFLRQ==', lastValidBlockHeight: 999 };
    },
  });
  const r = await prepareRealSwap(pf, { address: ADDRESS, from: 'SOL', to: USDC, percent: 20 }, deps);

  assert.equal(r.amountUsd, 20);
  assert.equal(r.from.mint, 'So11111111111111111111111111111111111111112');
  assert.equal(r.to.mint, USDC);
  assert.equal(r.swapTransactionBase64, 'QkFTRTY0RkFLRQ==');
  assert.equal(r.lastValidBlockHeight, 999);
  assert.equal(r.maxUsd, MAX_REAL_SWAP_USD);
  assert.match(r.disclaimer, /IRREVERSÍVEL/);
  // o userPublicKey repassado pra Jupiter tem que ser o endereço da carteira, e a cotação repassada
  // precisa ser a crua (raw), não o resumo normalizado
  assert.equal(swapCalledWith.userPublicKey, ADDRESS);
  assert.deepEqual(swapCalledWith.quoteResponse, { fakeRawQuote: true, inputMint: 'So11111111111111111111111111111111111111112', outputMint: USDC });
});

test('rejeita endereço inválido antes de tentar montar qualquer coisa', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 100 })]);
  await assert.rejects(
    () => prepareRealSwap(pf, { address: 'endereco-invalido', from: 'SOL', to: USDC, percent: 10 }, baseDeps()),
    (e) => e instanceof SwapExecutionError && e.code === 'INVALID_ADDRESS',
  );
});

test('acima do teto de valor (MAX_REAL_SWAP_USD) é rejeitado antes de chamar a Jupiter', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 1000 }), // 50% de 1000 = 500 USD, acima do teto padrão (50)
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 0 }),
  ]);
  let quoteCalled = false;
  const deps = baseDeps({ getJupiterQuote: async (args) => { quoteCalled = true; return baseDeps().getJupiterQuote(args); } });
  await assert.rejects(
    () => prepareRealSwap(pf, { address: ADDRESS, from: 'SOL', to: USDC, percent: 50 }, deps),
    (e) => e instanceof SwapExecutionError && e.code === 'AMOUNT_OVER_LIMIT',
  );
  assert.equal(quoteCalled, false); // nem chegou a consultar a Jupiter
});

test('destino sem mint (só CoinGecko) não pode virar transação real', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 100 })]);
  const getMarkets = async (ids) => ({
    assets: [{ id: ids[0], symbol: 'usdc', name: 'USD Coin', change24hPct: 0, volume24hUsd: 1e9, marketCapUsd: 1e10, priceUsd: 1 }],
    notFound: [], fetchedAt: 'T',
  });
  await assert.rejects(
    () => prepareRealSwap(pf, { address: ADDRESS, from: 'SOL', to: 'usd-coin', percent: 10 }, baseDeps({ getMarkets })),
    (e) => e instanceof SwapExecutionError && e.code === 'NO_MINT_FOR_TO',
  );
});

test('erro da Jupiter ao montar a transação vira SwapExecutionError com o mesmo código', async () => {
  const pf = portfolioOf([
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 100 }),
    pos({ mint: USDC, symbol: 'USDC', valueUsd: 0 }),
  ]);
  const deps = baseDeps({
    getJupiterSwapTransaction: async () => { throw new JupiterError('sem rota', { status: 404, code: 'NO_ROUTE' }); },
  });
  await assert.rejects(
    () => prepareRealSwap(pf, { address: ADDRESS, from: 'SOL', to: USDC, percent: 10 }, deps),
    (e) => e instanceof SwapExecutionError && e.code === 'NO_ROUTE' && e.status === 404,
  );
});

test('percent/from/to inválidos lançam os mesmos códigos da simulação hipotética', async () => {
  const pf = portfolioOf([pos({ type: 'SOL', symbol: 'SOL', valueUsd: 100 })]);
  await assert.rejects(
    () => prepareRealSwap(pf, { address: ADDRESS, to: USDC, percent: 10 }, baseDeps()),
    (e) => e.code === 'INVALID_FROM',
  );
  await assert.rejects(
    () => prepareRealSwap(pf, { address: ADDRESS, from: 'SOL', to: USDC, percent: 0 }, baseDeps()),
    (e) => e.code === 'INVALID_PERCENT',
  );
});

// Achado num teste real contra a mainnet (09/12/2026): quando a origem do swap NÃO é SOL, o preço
// "fresco" vem de getSolanaTokenPrices (que devolve { prices, errors }), não de getMarkets (usado só
// pro SOL) — um bug anterior em freshPriceUsd tratava o retorno inteiro como se já fosse o Map de
// preços e quebrava com "prices.get is not a function". Esse teste trava essa regressão.
test('origem diferente de SOL usa getSolanaTokenPrices para o preço fresco (regressão)', async () => {
  const ATLAS = 'ATLASXmbPQxBUYbxPsV97usA3fPQYEqzQBUHgiFCUsXx';
  const pf = portfolioOf([
    pos({ mint: ATLAS, symbol: 'ATLAS', valueUsd: 1000 }),
    pos({ type: 'SOL', symbol: 'SOL', valueUsd: 10 }),
  ]);
  let askedMints = null;
  const deps = baseDeps({
    getSolanaTokenPrices: async (mints) => {
      askedMints = mints;
      const prices = new Map();
      for (const m of mints) prices.set(m, { priceUsd: 0.001, change24hPct: 0, volume24hUsd: 1e6, marketCapUsd: 1e7 });
      return { prices, errors: [] };
    },
  });
  const r = await prepareRealSwap(pf, { address: ADDRESS, from: ATLAS, to: 'SOL', percent: 1 }, deps);

  assert.deepEqual(askedMints, [ATLAS]);
  assert.equal(r.amountUsd, 10); // 1% de 1000
  assert.equal(r.from.mint, ATLAS);
  assert.equal(r.to.mint, 'So11111111111111111111111111111111111111112');
});

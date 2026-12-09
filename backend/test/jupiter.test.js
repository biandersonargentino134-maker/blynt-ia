import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { getJupiterQuote, getJupiterSwapTransaction, JupiterError, clearCache } from '../src/services/jupiter.js';

const realFetch = globalThis.fetch;
let handler;

globalThis.fetch = async (url, opts) => handler(String(url), opts);
beforeEach(() => { clearCache(); delete process.env.JUPITER_API_KEY; });
after(() => { globalThis.fetch = realFetch; });

const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

test('getJupiterQuote: sucesso, normaliza resposta e usa lite-api por padrão (sem x-api-key)', async () => {
  let seenUrl, seenHeaders;
  handler = (u, opts) => {
    seenUrl = u; seenHeaders = opts.headers;
    return new Response(JSON.stringify({
      inputMint: SOL, outputMint: USDC, inAmount: '1000000000', outAmount: '200000000',
      otherAmountThreshold: '199000000', priceImpactPct: '0.002', slippageBps: 50,
      routePlan: [{ swapInfo: { label: 'Whirlpool' }, percent: 100 }], contextSlot: 7,
    }));
  };
  const q = await getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1_000_000_000 });
  assert.ok(seenUrl.startsWith('https://lite-api.jup.ag/swap/v1/quote'));
  assert.equal(seenHeaders['x-api-key'], undefined);
  assert.equal(q.outAmount, '200000000');
  assert.equal(q.priceImpactPct, 0.002);
  assert.deepEqual(q.route, [{ dex: 'Whirlpool', pct: 100 }]);
  assert.equal(q.cached, false);
});

test('getJupiterQuote: usa cache por 10s para a mesma chamada', async () => {
  let calls = 0;
  handler = () => { calls += 1; return new Response(JSON.stringify({ inputMint: SOL, outputMint: USDC, inAmount: '1', outAmount: '2' })); };
  await getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 });
  const q2 = await getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 });
  assert.equal(calls, 1);
  assert.equal(q2.cached, true);
});

test('getJupiterQuote: envia x-api-key quando JUPITER_API_KEY está definida', async () => {
  process.env.JUPITER_API_KEY = 'chave-teste';
  let seenHeaders;
  handler = (u, opts) => { seenHeaders = opts.headers; return new Response(JSON.stringify({ inputMint: SOL, outputMint: USDC, inAmount: '1', outAmount: '2' })); };
  await getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 });
  assert.equal(seenHeaders['x-api-key'], 'chave-teste');
});

test('getJupiterQuote: 429 vira JupiterError RATE_LIMITED', async () => {
  handler = () => new Response('{}', { status: 429 });
  await assert.rejects(
    () => getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 }),
    (err) => err instanceof JupiterError && err.code === 'RATE_LIMITED',
  );
});

test('getJupiterQuote: 404 (sem rota de swap) vira JupiterError NO_ROUTE', async () => {
  handler = () => new Response('{}', { status: 404 });
  await assert.rejects(
    () => getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 }),
    (err) => err instanceof JupiterError && err.code === 'NO_ROUTE',
  );
});

test('getJupiterQuote: outro erro HTTP vira JupiterError UPSTREAM_STATUS', async () => {
  handler = () => new Response('erro interno', { status: 500 });
  await assert.rejects(
    () => getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 }),
    (err) => err instanceof JupiterError && err.code === 'UPSTREAM_STATUS',
  );
});

test('getJupiterQuote: falha de rede vira JupiterError NETWORK', async () => {
  handler = () => { throw new Error('boom'); };
  await assert.rejects(
    () => getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 }),
    (err) => err instanceof JupiterError && err.code === 'NETWORK',
  );
});

test('getJupiterQuote: resposta inesperada (sem outAmount) vira JupiterError BAD_RESPONSE', async () => {
  handler = () => new Response(JSON.stringify({ foo: 'bar' }));
  await assert.rejects(
    () => getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 }),
    (err) => err instanceof JupiterError && err.code === 'BAD_RESPONSE',
  );
});

test('getJupiterQuote: inclui a resposta crua em "raw" (exigida depois por getJupiterSwapTransaction)', async () => {
  const raw = { inputMint: SOL, outputMint: USDC, inAmount: '1', outAmount: '2', routePlan: [] };
  handler = () => new Response(JSON.stringify(raw));
  const q = await getJupiterQuote({ inputMint: SOL, outputMint: USDC, amount: 1 });
  assert.deepEqual(q.raw, raw);
});

test('getJupiterSwapTransaction: sucesso, envia POST com quoteResponse e userPublicKey', async () => {
  let seenUrl, seenOpts;
  handler = (u, opts) => {
    seenUrl = u; seenOpts = opts;
    return new Response(JSON.stringify({ swapTransaction: 'QkFTRTY0', lastValidBlockHeight: 42 }));
  };
  const quoteResponse = { inputMint: SOL, outputMint: USDC, outAmount: '2' };
  const r = await getJupiterSwapTransaction({ quoteResponse, userPublicKey: 'minhaChavePublica' });
  assert.equal(seenUrl, 'https://lite-api.jup.ag/swap/v1/swap');
  assert.equal(seenOpts.method, 'POST');
  const body = JSON.parse(seenOpts.body);
  assert.deepEqual(body.quoteResponse, quoteResponse);
  assert.equal(body.userPublicKey, 'minhaChavePublica');
  assert.equal(body.wrapAndUnwrapSol, true);
  assert.equal(r.swapTransactionBase64, 'QkFTRTY0');
  assert.equal(r.lastValidBlockHeight, 42);
});

test('getJupiterSwapTransaction: erro HTTP vira JupiterError UPSTREAM_STATUS', async () => {
  handler = () => new Response('falhou', { status: 400 });
  await assert.rejects(
    () => getJupiterSwapTransaction({ quoteResponse: {}, userPublicKey: 'x' }),
    (err) => err instanceof JupiterError && err.code === 'UPSTREAM_STATUS',
  );
});

test('getJupiterSwapTransaction: resposta sem swapTransaction vira JupiterError BAD_RESPONSE', async () => {
  handler = () => new Response(JSON.stringify({ foo: 'bar' }));
  await assert.rejects(
    () => getJupiterSwapTransaction({ quoteResponse: {}, userPublicKey: 'x' }),
    (err) => err instanceof JupiterError && err.code === 'BAD_RESPONSE',
  );
});

test('getJupiterSwapTransaction: falha de rede vira JupiterError NETWORK', async () => {
  handler = () => { throw new Error('boom'); };
  await assert.rejects(
    () => getJupiterSwapTransaction({ quoteResponse: {}, userPublicKey: 'x' }),
    (err) => err instanceof JupiterError && err.code === 'NETWORK',
  );
});

import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { clearCache as clearCg } from '../src/services/coingecko.js';
import { clearCache as clearSol } from '../src/services/solana.js';
import { clearCache as clearJup } from '../src/services/jupiter.js';
import { buildPortfolio, isNftLike, selectTokensToPrice } from '../src/services/portfolio.js';

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

const tok = (mint, amount, decimals = 6, extra = {}) => ({
  mint, amount: String(amount), amountNumber: Number(amount),
  rawAmount: String(Math.round(Number(amount) * 10 ** decimals)), decimals, accounts: 1, ...extra,
});

// ---------- funções puras ----------
test('buildPortfolio: valores, participação e concentração', () => {
  const r = buildPortfolio({
    sol: { amount: '2', amountNumber: 2 },
    solPrice: { priceUsd: 100, change24hPct: 10 },
    tokens: [tok(USDC, 100), tok('MintX', 50)],
    tokenPrices: new Map([
      [USDC, { priceUsd: 1, change24hPct: 0 }],
      ['MintX', { priceUsd: 0.5, change24hPct: -20 }],
    ]),
    counts: { tokensInWallet: 3, candidates: 3, skippedByLimit: 0, nftLike: 0 },
  });
  assert.equal(r.totals.valueUsd, 325);
  assert.deepEqual(r.positions.map((p) => p.symbol ?? p.mint), ['SOL', 'USDC', 'MintX']);
  near(r.positions[0].sharePct, 61.54);
  near(r.positions[1].sharePct, 30.77);
  near(r.positions.reduce((a, p) => a + p.sharePct, 0), 100, 0.05);
  near(r.concentration.top1Pct, 61.54);
  assert.equal(r.concentration.top3Pct, 100);
  near(r.concentration.hhi, 4793, 2);
  // variação 24h: agora 325; antes 200/1.1 + 100 + 25/0.8
  near(r.totals.change24hPct, ((325 - (200 / 1.1 + 100 + 25 / 0.8)) / (200 / 1.1 + 100 + 25 / 0.8)) * 100);
  assert.equal(r.totals.tokensWithoutPrice, 1); // candidates 3 - priced 2 (MintX e USDC) = 1 (3o token não estava na lista)
});

test('buildPortfolio: tokens sem preço não entram no valor e são contados', () => {
  const r = buildPortfolio({
    sol: { amount: '1', amountNumber: 1 },
    solPrice: { priceUsd: 100, change24hPct: null },
    tokens: [tok('SemPreco', 1000)],
    tokenPrices: new Map(),
    counts: { tokensInWallet: 1, candidates: 1, skippedByLimit: 0, nftLike: 0 },
  });
  assert.equal(r.totals.valueUsd, 100);
  assert.equal(r.totals.tokensWithoutPrice, 1);
  assert.equal(r.positions.length, 1);
  assert.equal(r.totals.change24hPct, null);
});

test('buildPortfolio: carteira vazia não inventa números', () => {
  const r = buildPortfolio({
    sol: { amount: '0', amountNumber: 0 },
    solPrice: { priceUsd: 100, change24hPct: 1 },
    tokens: [], tokenPrices: new Map(),
    counts: { tokensInWallet: 0, candidates: 0, skippedByLimit: 0, nftLike: 0 },
  });
  assert.equal(r.totals.valueUsd, 0);
  assert.deepEqual(r.positions, []);
  assert.equal(r.concentration, null);
  assert.equal(r.totals.change24hPct, null);
});

test('isNftLike e selectTokensToPrice (conhecidos primeiro, respeita limite)', () => {
  assert.equal(isNftLike(tok('N', 1, 0)), true);
  assert.equal(isNftLike(tok('F', 5, 0)), false);
  const tokens = [tok('A', 1), tok('B', 1), tok(USDC, 1), tok('NFT', 1, 0)];
  const s = selectTokensToPrice(tokens, 2);
  assert.deepEqual(s.selected.map((t) => t.mint), [USDC, 'A']);
  assert.equal(s.skippedByLimit, 1);
  assert.equal(s.nftLike, 1);
  assert.equal(s.candidates, 3);
});

// ---------- rota (RPC e CoinGecko simulados) ----------
process.env.SOLANA_RPC_URL = 'https://rpc.teste.local';
const realFetch = globalThis.fetch;
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const ADDR = '11111111111111111111111111111111';
let cgHandler;
const cgUrls = [];

const tokenAcc = (mint, amount, decimals) => ({
  account: { data: { parsed: { info: { mint, tokenAmount: { amount, decimals } } } } },
});

globalThis.fetch = async (url, opts) => {
  const u = String(url);
  if (u.startsWith('https://rpc.teste.local')) {
    const body = JSON.parse(opts.body);
    if (body.method === 'getBalance') return new Response(JSON.stringify({ result: { value: 2_000_000_000 } }));
    if (body.method === 'getAccountInfo') {
      return new Response(JSON.stringify({ result: { value: { data: { parsed: { type: 'mint', info: { mintAuthority: null, freezeAuthority: null, supply: '1', decimals: 6 } } } } } }));
    }
    if (body.params[1].programId.startsWith('Tokenkeg')) {
      return new Response(JSON.stringify({ result: { value: [
        tokenAcc(USDC, '100000000', 6),   // 100 USDC
        tokenAcc('MintX', '50000000', 6), // 50
        tokenAcc('Spam1', '999', 6),
        tokenAcc('NftMint', '1', 0),
      ] } }));
    }
    return new Response(JSON.stringify({ result: { value: [] } }));
  }
  if (u.includes('api.coingecko.com')) {
    cgUrls.push(u);
    const { status = 200, body, throws } = cgHandler(u);
    if (throws) throw throws;
    return new Response(JSON.stringify(body), { status });
  }
  if (u.includes('jup.ag/swap/v1/quote')) {
    return jupiterHandler(u);
  }
  if (u.includes('jup.ag/swap/v1/swap')) {
    return jupiterSwapHandler(JSON.parse(opts.body));
  }
  return realFetch(url, opts);
};

const okCg = (u) => {
  if (u.includes('/coins/markets')) {
    return { body: [{ id: 'solana', symbol: 'sol', name: 'Solana', current_price: 100,
      price_change_percentage_24h_in_currency: 5 }] };
  }
  return { body: {
    [USDC]: { usd: 1, usd_24h_change: 0 },
    mintx: { usd: 0.5, usd_24h_change: -20 }, // caixa diferente da enviada
  } };
};

let jupiterHandler = () => new Response(JSON.stringify({ error: 'não configurado neste teste' }), { status: 404 });
let jupiterSwapHandler = () => new Response(JSON.stringify({ error: 'não configurado neste teste' }), { status: 404 });

beforeEach(() => {
  clearCg(); clearSol(); clearJup(); cgUrls.length = 0; cgHandler = okCg;
  jupiterHandler = () => new Response(JSON.stringify({ error: 'não configurado' }), { status: 404 });
  jupiterSwapHandler = () => new Response(JSON.stringify({ error: 'não configurado' }), { status: 404 });
});
after(() => server.close());

test('rota /portfolio: valor, ranking, sem preço, NFT ignorado e chave com caixa diferente', async () => {
  const r = await realFetch(`${base}/api/wallet/${ADDR}/portfolio`);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.source, 'blynt-portfolio');
  assert.equal(j.totals.valueUsd, 325); // 2 SOL*100 + 100 USDC + 50*0.5
  assert.deepEqual(j.positions.map((p) => p.symbol ?? p.mint), ['SOL', 'USDC', 'MintX']);
  assert.equal(j.totals.tokensWithoutPrice, 1); // Spam1
  assert.equal(j.totals.nftLikeIgnored, 1);
  assert.equal(j.totals.tokensInWallet, 4);
  assert.deepEqual(j.warnings, []);
  assert.ok(!cgUrls.join(' ').includes('NftMint'));
  assert.ok(cgUrls.some((u) => u.includes('/simple/token_price/solana')));
});

test('rota /portfolio: falha nos preços de tokens vira aviso, SOL continua valorizado', async () => {
  cgHandler = (u) => (u.includes('/coins/markets') ? okCg(u) : { status: 429, body: {} });
  const r = await realFetch(`${base}/api/wallet/${ADDR}/portfolio`);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.totals.valueUsd, 200);
  assert.equal(j.totals.tokensPriced, 0);
  assert.equal(j.warnings.length, 1);
  assert.match(j.warnings[0], /RATE_LIMITED/);
});

test('rota /portfolio: aviso inclui o status HTTP recebido da CoinGecko', async () => {
  const warn = console.warn;
  console.warn = () => {};
  cgHandler = (u) => (u.includes('/coins/markets') ? okCg(u) : { status: 400, body: { error: 'x' } });
  try {
    const j = await (await realFetch(`${base}/api/wallet/${ADDR}/portfolio`)).json();
    assert.match(j.warnings[0], /UPSTREAM_STATUS HTTP 400/);
    assert.match(j.warnings[0], /COINGECKO_API_KEY/);
  } finally {
    console.warn = warn;
  }
});

test('rota /portfolio: falha no preço do SOL retorna erro (não inventa valor)', async () => {
  cgHandler = () => ({ status: 429, body: {} });
  const r = await realFetch(`${base}/api/wallet/${ADDR}/portfolio`);
  assert.equal(r.status, 429);
  assert.equal((await r.json()).code, 'RATE_LIMITED');
});

test('rota /portfolio: endereço inválido retorna 400 sem consultar nada', async () => {
  const r = await realFetch(`${base}/api/wallet/abc/portfolio`);
  assert.equal(r.status, 400);
  assert.equal(cgUrls.length, 0);
});

// ---------- rota /simulate-swap ----------
const postSim = (body) => realFetch(`${base}/api/wallet/${ADDR}/simulate-swap`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

test('rota /simulate-swap: troca para um ativo já na carteira (MintX)', async () => {
  const r = await postSim({ from: 'SOL', to: 'MintX', percent: 50 });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.source, 'blynt-simulate');
  assert.equal(j.swap.from.key, 'SOL');
  assert.equal(j.swap.to.key, 'MintX');
  assert.equal(j.swap.to.isNew, false);
  assert.equal(j.swap.amountUsd, 100); // 50% de 200 (2 SOL * 100)
  assert.ok(j.after.concentration.pct < j.before.concentration.pct);
});

test('rota /simulate-swap: com realQuote=true, busca cotação real na Jupiter', async () => {
  jupiterHandler = (u) => {
    const parsed = new URL(u);
    return new Response(JSON.stringify({
      inputMint: parsed.searchParams.get('inputMint'), outputMint: parsed.searchParams.get('outputMint'),
      inAmount: parsed.searchParams.get('amount'), outAmount: '199000000', otherAmountThreshold: '198000000',
      priceImpactPct: '0.001', slippageBps: 50, routePlan: [{ swapInfo: { label: 'Raydium' }, percent: 100 }], contextSlot: 42,
    }));
  };
  const r = await postSim({ from: 'SOL', to: 'MintX', percent: 50, realQuote: true });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.realQuote.available, true);
  assert.equal(j.realQuote.quote.outputMint, 'MintX');
  assert.equal(j.realQuote.quote.outAmount, '199000000');
});

test('rota /simulate-swap: sem realQuote no corpo, não chama a Jupiter', async () => {
  let called = false;
  jupiterHandler = () => { called = true; return new Response('{}', { status: 200 }); };
  const r = await postSim({ from: 'SOL', to: 'MintX', percent: 50 });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.realQuote, null);
  assert.equal(called, false);
});

test('rota /simulate-swap: troca para um ativo fora da carteira (busca na CoinGecko)', async () => {
  cgHandler = (u) => {
    if (u.includes('/coins/markets') && u.includes('ids=usd-coin')) {
      return { body: [{ id: 'usd-coin', symbol: 'usdc', name: 'USD Coin', current_price: 1, price_change_percentage_24h_in_currency: 0 }] };
    }
    return okCg(u);
  };
  const r = await postSim({ from: 'SOL', to: 'usd-coin', percent: 25 });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.swap.to.key, 'usd-coin');
  assert.equal(j.swap.to.isNew, true);
});

test('rota /simulate-swap: corpo inválido retorna 400 com o código do erro', async () => {
  const r = await postSim({ from: 'SOL', percent: 10 }); // sem "to"
  const j = await r.json();
  assert.equal(r.status, 400);
  assert.equal(j.code, 'INVALID_TO');
});

test('rota /simulate-swap: endereço inválido retorna 400 sem consultar nada', async () => {
  const r = await realFetch(`${base}/api/wallet/abc/simulate-swap`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: 'SOL', to: 'MintX', percent: 10 }),
  });
  assert.equal(r.status, 400);
});

// ---------- rota /prepare-real-swap ----------
const postPrepareReal = (body) => realFetch(`${base}/api/wallet/${ADDR}/prepare-real-swap`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

test('rota /prepare-real-swap: monta a transação dentro do limite (não assina nada)', async () => {
  jupiterHandler = (u) => {
    const parsed = new URL(u);
    return new Response(JSON.stringify({
      inputMint: parsed.searchParams.get('inputMint'), outputMint: parsed.searchParams.get('outputMint'),
      inAmount: parsed.searchParams.get('amount'), outAmount: '19000000', otherAmountThreshold: '18900000',
      priceImpactPct: '0.001', slippageBps: 50, routePlan: [{ swapInfo: { label: 'Raydium' }, percent: 100 }], contextSlot: 42,
    }));
  };
  let swapBody = null;
  jupiterSwapHandler = (body) => {
    swapBody = body;
    return new Response(JSON.stringify({ swapTransaction: 'QkFTRTY0', lastValidBlockHeight: 777 }));
  };
  // carteira do teste: 2 SOL a 100 USD = 200 USD; 10% = 20 USD, abaixo do teto padrão (50)
  const r = await postPrepareReal({ from: 'SOL', to: 'MintX', percent: 10 });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.source, 'blynt-swap-execution');
  assert.equal(j.amountUsd, 20);
  assert.equal(j.to.mint, 'MintX');
  assert.equal(j.swapTransactionBase64, 'QkFTRTY0');
  assert.equal(j.lastValidBlockHeight, 777);
  assert.equal(swapBody.userPublicKey, ADDR);
});

test('rota /prepare-real-swap: acima do teto de valor retorna 400 AMOUNT_OVER_LIMIT', async () => {
  // 50% de 200 USD = 100 USD, acima do teto padrão (50)
  const r = await postPrepareReal({ from: 'SOL', to: 'MintX', percent: 50 });
  const j = await r.json();
  assert.equal(r.status, 400);
  assert.equal(j.code, 'AMOUNT_OVER_LIMIT');
});

test('rota /prepare-real-swap: destino sem mint (só CoinGecko) retorna 400 NO_MINT_FOR_TO', async () => {
  cgHandler = (u) => {
    if (u.includes('/coins/markets') && u.includes('ids=usd-coin')) {
      return { body: [{ id: 'usd-coin', symbol: 'usdc', name: 'USD Coin', current_price: 1, price_change_percentage_24h_in_currency: 0 }] };
    }
    return okCg(u);
  };
  const r = await postPrepareReal({ from: 'SOL', to: 'usd-coin', percent: 5 });
  const j = await r.json();
  assert.equal(r.status, 400);
  assert.equal(j.code, 'NO_MINT_FOR_TO');
});

test('rota /prepare-real-swap: endereço inválido retorna 400 sem consultar nada', async () => {
  const r = await realFetch(`${base}/api/wallet/abc/prepare-real-swap`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: 'SOL', to: 'MintX', percent: 5 }),
  });
  assert.equal(r.status, 400);
});

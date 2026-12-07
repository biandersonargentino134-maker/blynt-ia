import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { clearCache, isValidAddress, formatUnits } from '../src/services/solana.js';

process.env.SOLANA_RPC_URL = 'https://rpc.teste.local';
const realFetch = globalThis.fetch;
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const ADDR = '11111111111111111111111111111111'; // endereço válido de 32 bytes
let calls = [];
let handler;

globalThis.fetch = async (url, opts) => {
  if (String(url).startsWith('https://rpc.teste.local')) {
    const body = JSON.parse(opts.body);
    calls.push(body);
    const out = handler(body);
    if (out.throws) throw out.throws;
    return new Response(JSON.stringify(out.body ?? {}), { status: out.status ?? 200 });
  }
  return realFetch(url, opts);
};

const tokenAcc = (mint, amount, decimals) => ({
  account: { data: { parsed: { info: { mint, tokenAmount: { amount, decimals } } } } },
});

const okHandler = (body) => {
  if (body.method === 'getBalance') return { body: { result: { value: 2_500_000_000 } } };
  const programId = body.params[1].programId;
  if (programId.startsWith('Tokenkeg')) {
    return { body: { result: { value: [
      tokenAcc('MintA', '1500000', 6),
      tokenAcc('MintA', '500000', 6),
      tokenAcc('MintZero', '0', 9),
    ] } } };
  }
  return { body: { result: { value: [tokenAcc('MintB', '42', 0)] } } };
};

beforeEach(() => { clearCache(); calls = []; handler = okHandler; });
after(() => server.close());

test('valida endereços', () => {
  assert.equal(isValidAddress(ADDR), true);
  assert.equal(isValidAddress('So11111111111111111111111111111111111111112'), true);
  assert.equal(isValidAddress('abc'), false);
  assert.equal(isValidAddress('0OIl' + 'a'.repeat(30)), false); // caracteres fora do base58
  assert.equal(isValidAddress('z'.repeat(44)), false);          // base58 válido, mas não tem 32 bytes
  assert.equal(isValidAddress(null), false);
});

test('formatUnits', () => {
  assert.equal(formatUnits(2_500_000_000n, 9), '2.5');
  assert.equal(formatUnits(1n, 9), '0.000000001');
  assert.equal(formatUnits(42n, 0), '42');
  assert.equal(formatUnits(0n, 6), '0');
});

test('retorna SOL e tokens agregados, sem saldos zerados', async () => {
  const r = await realFetch(`${base}/api/wallet/${ADDR}/balances`);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.sol.amount, '2.5');
  assert.equal(j.sol.lamports, '2500000000');
  assert.equal(j.tokens.length, 2);
  const a = j.tokens.find((t) => t.mint === 'MintA');
  assert.equal(a.amount, '2');
  assert.equal(a.accounts, 2);
  assert.equal(j.tokens.find((t) => t.mint === 'MintB').amount, '42');
  assert.equal(j.tokens.some((t) => t.mint === 'MintZero'), false);
});

test('somente métodos de leitura são chamados', async () => {
  await realFetch(`${base}/api/wallet/${ADDR}/balances`);
  const methods = new Set(calls.map((c) => c.method));
  assert.deepEqual([...methods].sort(), ['getBalance', 'getTokenAccountsByOwner']);
});

test('endereço inválido retorna 400 sem chamar o RPC', async () => {
  const r = await realFetch(`${base}/api/wallet/abc/balances`);
  assert.equal(r.status, 400);
  assert.equal(calls.length, 0);
});

test('usa cache na segunda chamada', async () => {
  await realFetch(`${base}/api/wallet/${ADDR}/balances`);
  const n = calls.length;
  const j = await (await realFetch(`${base}/api/wallet/${ADDR}/balances`)).json();
  assert.equal(calls.length, n);
  assert.equal(j.cached, true);
});

test('429 do RPC vira 429', async () => {
  handler = () => ({ status: 429 });
  const r = await realFetch(`${base}/api/wallet/${ADDR}/balances`);
  assert.equal(r.status, 429);
  assert.equal((await r.json()).code, 'RATE_LIMITED');
});

test('403 do RPC vira 502 UPSTREAM_STATUS', async () => {
  handler = () => ({ status: 403 });
  const r = await realFetch(`${base}/api/wallet/${ADDR}/balances`);
  assert.equal(r.status, 502);
  assert.equal((await r.json()).code, 'UPSTREAM_STATUS');
});

test('erro JSON-RPC vira 502 RPC_ERROR', async () => {
  handler = () => ({ body: { error: { code: -32602, message: 'x' } } });
  const r = await realFetch(`${base}/api/wallet/${ADDR}/balances`);
  assert.equal(r.status, 502);
  assert.equal((await r.json()).code, 'RPC_ERROR');
});

test('falha de rede vira 502 NETWORK', async () => {
  handler = () => ({ throws: new Error('boom') });
  const r = await realFetch(`${base}/api/wallet/${ADDR}/balances`);
  assert.equal(r.status, 502);
  assert.equal((await r.json()).code, 'NETWORK');
});

// ---------- rota /activity ----------
const activityHandler = (body) => {
  if (body.method === 'getSignaturesForAddress') {
    return { body: { result: [{ signature: 'Sig1', slot: 1, blockTime: 1765000000, err: null }] } };
  }
  if (body.method === 'getTransaction') {
    return {
      body: {
        result: {
          transaction: { message: { accountKeys: [{ pubkey: ADDR, signer: true, writable: true }], instructions: [{ programId: '11111111111111111111111111111111', program: 'system' }] } },
          meta: { err: null, fee: 5000, preBalances: [2_000_000_000], postBalances: [1_000_000_000 - 5000], preTokenBalances: [], postTokenBalances: [] },
        },
      },
    };
  }
  return { body: {} };
};

test('rota /activity: lista a atividade recente com o limite padrão', async () => {
  handler = activityHandler;
  const r = await realFetch(`${base}/api/wallet/${ADDR}/activity`);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.limit, 15);
  assert.equal(j.activity.length, 1);
  assert.equal(j.activity[0].type, 'sol_transfer');
  assert.equal(j.activity[0].solChange, -1);
});

test('rota /activity: aceita ?limit= e aplica o teto de 25', async () => {
  handler = activityHandler;
  let j = await (await realFetch(`${base}/api/wallet/${ADDR}/activity?limit=3`)).json();
  assert.equal(j.limit, 3);
  j = await (await realFetch(`${base}/api/wallet/${ADDR}/activity?limit=999`)).json();
  assert.equal(j.limit, 25);
});

test('rota /activity: endereço inválido retorna 400 sem consultar nada', async () => {
  const r = await realFetch(`${base}/api/wallet/abc/activity`);
  assert.equal(r.status, 400);
});

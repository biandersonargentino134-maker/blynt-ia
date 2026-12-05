import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { clearCache, getTokenMintInfo, isMintRisky, SolanaError } from '../src/services/solana.js';

process.env.SOLANA_RPC_URL = 'https://rpc.teste.local';
const realFetch = globalThis.fetch;
const MINT_SAFE = 'MintSeguroXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';
const MINT_RISKY = 'MintArriscadoXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';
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

const mintAccountInfo = ({ mintAuthority = null, freezeAuthority = null, type = 'mint' } = {}) => ({
  value: {
    data: {
      parsed: {
        type,
        info: { mintAuthority, freezeAuthority, supply: '1000000000', decimals: 6 },
      },
    },
  },
});

beforeEach(() => { clearCache(); calls = []; });
after(() => server?.close?.());
let server;

test('token sem autoridades ativas não é arriscado', async () => {
  handler = () => ({ body: { result: mintAccountInfo() } });
  const info = await getTokenMintInfo(MINT_SAFE);
  assert.equal(info.mintAuthority, null);
  assert.equal(info.freezeAuthority, null);
  assert.equal(isMintRisky(info), false);
});

test('token com mintAuthority ativa é arriscado', async () => {
  handler = () => ({ body: { result: mintAccountInfo({ mintAuthority: 'Alguem1111111111111111111111111111111111' }) } });
  const info = await getTokenMintInfo(MINT_RISKY);
  assert.equal(isMintRisky(info), true);
});

test('token com freezeAuthority ativa é arriscado', async () => {
  handler = () => ({ body: { result: mintAccountInfo({ freezeAuthority: 'Alguem1111111111111111111111111111111111' }) } });
  const info = await getTokenMintInfo(MINT_RISKY);
  assert.equal(isMintRisky(info), true);
});

test('conta que não é mint lança MINT_NOT_FOUND', async () => {
  handler = () => ({ body: { result: mintAccountInfo({ type: 'account' }) } });
  await assert.rejects(
    () => getTokenMintInfo(MINT_RISKY),
    (err) => err instanceof SolanaError && err.code === 'MINT_NOT_FOUND',
  );
});

test('conta inexistente lança MINT_NOT_FOUND', async () => {
  handler = () => ({ body: { result: { value: null } } });
  await assert.rejects(
    () => getTokenMintInfo(MINT_RISKY),
    (err) => err instanceof SolanaError && err.code === 'MINT_NOT_FOUND',
  );
});

test('usa cache na segunda chamada', async () => {
  handler = () => ({ body: { result: mintAccountInfo() } });
  await getTokenMintInfo(MINT_SAFE);
  const n = calls.length;
  const info2 = await getTokenMintInfo(MINT_SAFE);
  assert.equal(calls.length, n);
  assert.equal(info2.cached, true);
});

test('erro de rede no RPC propaga SolanaError NETWORK', async () => {
  handler = () => ({ throws: new Error('boom') });
  await assert.rejects(
    () => getTokenMintInfo(MINT_RISKY),
    (err) => err instanceof SolanaError && err.code === 'NETWORK',
  );
});

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getWalletActivity } from '../src/services/activity.js';
import { clearCache } from '../src/services/solana.js';

const ADDR = 'Bq1pvmrs49ks4DTy7ts5HDGoALaGhC81upSyZ9YttMLu';
const OTHER = 'C9yNBrwRtg6eXYMvEoDzb5fC7pbDnFxjubfUe1JRxWEm';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SYSTEM_PROGRAM = '11111111111111111111111111111111';
const JUPITER = 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4';

const sig = (signature, extra = {}) => ({ signature, slot: 1, blockTime: 1765000000, err: null, memo: null, confirmationStatus: 'confirmed', ...extra });

function baseTx({ accountKeys, preBalances, postBalances, fee = 5000, err = null, instructions = [], preTokenBalances = [], postTokenBalances = [] }) {
  return {
    transaction: { message: { accountKeys: accountKeys.map((pubkey, i) => ({ pubkey, signer: i === 0, writable: true })), instructions } },
    meta: { err, fee, preBalances, postBalances, preTokenBalances, postTokenBalances },
  };
}

let rpcFake;
globalThis.fetch = async (url, opts) => {
  const body = JSON.parse(opts.body);
  return new Response(JSON.stringify({ result: rpcFake(body.method, body.params) }));
};

beforeEach(() => { clearCache(); process.env.SOLANA_RPC_URL = 'https://rpc.teste.local'; });

test('transferência de SOL enviada: tipo sol_transfer, direção out, desconta a taxa', async () => {
  rpcFake = (method, params) => {
    if (method === 'getSignaturesForAddress') return [sig('SigOut1')];
    if (method === 'getTransaction') {
      return baseTx({
        accountKeys: [ADDR, OTHER],
        preBalances: [2_000_000_000, 0],
        postBalances: [1_000_000_000 - 5000, 1_000_000_000], // enviou 1 SOL + taxa
        instructions: [{ programId: SYSTEM_PROGRAM, program: 'system', parsed: { type: 'transfer' } }],
      });
    }
    return null;
  };
  const r = await getWalletActivity(ADDR, { limit: 5 });
  assert.equal(r.activity.length, 1);
  const a = r.activity[0];
  assert.equal(a.detailsAvailable, true);
  assert.equal(a.success, true);
  assert.equal(a.type, 'sol_transfer');
  assert.equal(a.direction, 'out');
  assert.equal(a.solChange, -1);
  assert.equal(a.feeSol, 0.000005);
  assert.deepEqual(a.programs, ['system']);
});

test('recebimento de token SPL: tipo token_transfer, direção in, symbol conhecido (USDC)', async () => {
  rpcFake = (method) => {
    if (method === 'getSignaturesForAddress') return [sig('SigIn1')];
    if (method === 'getTransaction') {
      return baseTx({
        accountKeys: [OTHER, ADDR],
        preBalances: [1_000_000_000, 0],
        postBalances: [1_000_000_000 - 5000, 0],
        preTokenBalances: [{ accountIndex: 2, owner: ADDR, mint: USDC, uiTokenAmount: { uiAmount: 0, decimals: 6 } }],
        postTokenBalances: [{ accountIndex: 2, owner: ADDR, mint: USDC, uiTokenAmount: { uiAmount: 50, decimals: 6 } }],
        instructions: [{ programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', program: 'spl-token', parsed: { type: 'transferChecked' } }],
      });
    }
    return null;
  };
  const r = await getWalletActivity(ADDR, { limit: 5 });
  const a = r.activity[0];
  assert.equal(a.type, 'token_transfer');
  assert.equal(a.direction, 'in');
  assert.equal(a.tokenChanges.length, 1);
  assert.equal(a.tokenChanges[0].symbol, 'USDC');
  assert.equal(a.tokenChanges[0].amount, 50);
  assert.equal(a.tokenChanges[0].direction, 'in');
  assert.equal(a.feeSol, null); // ADDR não é o fee payer (índice 0 é OTHER)
});

test('troca (SOL -> token): tipo swap_like, direção nula, programa Jupiter reconhecido pelo nome', async () => {
  rpcFake = (method) => {
    if (method === 'getSignaturesForAddress') return [sig('SigSwap1')];
    if (method === 'getTransaction') {
      return baseTx({
        accountKeys: [ADDR, OTHER],
        preBalances: [2_000_000_000, 0],
        postBalances: [1_000_000_000 - 5000, 0],
        preTokenBalances: [{ accountIndex: 1, owner: ADDR, mint: USDC, uiTokenAmount: { uiAmount: 0, decimals: 6 } }],
        postTokenBalances: [{ accountIndex: 1, owner: ADDR, mint: USDC, uiTokenAmount: { uiAmount: 95, decimals: 6 } }],
        instructions: [{ programId: JUPITER, accounts: [], data: 'x' }], // sem "program"/"parsed" -> não reconhecido pelo parser, só pelo nosso dicionário
      });
    }
    return null;
  };
  const r = await getWalletActivity(ADDR, { limit: 5 });
  const a = r.activity[0];
  assert.equal(a.type, 'swap_like');
  assert.equal(a.direction, null);
  assert.deepEqual(a.programs, ['Jupiter Aggregator']);
});

test('troca entre dois tokens (sem mudança relevante de SOL): também vira swap_like', async () => {
  rpcFake = (method) => {
    if (method === 'getSignaturesForAddress') return [sig('SigSwap2')];
    if (method === 'getTransaction') {
      const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
      return baseTx({
        accountKeys: [ADDR],
        preBalances: [1_000_000_000],
        postBalances: [1_000_000_000 - 5000],
        preTokenBalances: [
          { accountIndex: 1, owner: ADDR, mint: USDC, uiTokenAmount: { uiAmount: 100, decimals: 6 } },
          { accountIndex: 2, owner: ADDR, mint: BONK, uiTokenAmount: { uiAmount: 0, decimals: 5 } },
        ],
        postTokenBalances: [
          { accountIndex: 1, owner: ADDR, mint: USDC, uiTokenAmount: { uiAmount: 0, decimals: 6 } },
          { accountIndex: 2, owner: ADDR, mint: BONK, uiTokenAmount: { uiAmount: 5_000_000, decimals: 5 } },
        ],
        instructions: [],
      });
    }
    return null;
  };
  const r = await getWalletActivity(ADDR, { limit: 5 });
  const a = r.activity[0];
  assert.equal(a.type, 'swap_like');
  assert.equal(a.tokenChanges.length, 2);
});

test('transação que falhou (err != null): success=false mesmo com detalhes disponíveis', async () => {
  rpcFake = (method) => {
    if (method === 'getSignaturesForAddress') return [sig('SigFail1', { err: { InstructionError: [0, 'Custom'] } })];
    if (method === 'getTransaction') {
      return baseTx({
        accountKeys: [ADDR], preBalances: [1_000_000_000], postBalances: [1_000_000_000 - 5000],
        err: { InstructionError: [0, 'Custom'] },
      });
    }
    return null;
  };
  const r = await getWalletActivity(ADDR, { limit: 5 });
  assert.equal(r.activity[0].success, false);
});

test('getTransaction falha (retorna null/indisponível): linha aparece com sucesso/falha da assinatura, sem detalhamento', async () => {
  rpcFake = (method) => {
    if (method === 'getSignaturesForAddress') return [sig('SigGone1'), sig('SigGone2', { err: { x: 1 } })];
    if (method === 'getTransaction') return null; // transação podada/indisponível no RPC público
    return null;
  };
  const r = await getWalletActivity(ADDR, { limit: 5 });
  assert.equal(r.activity.length, 2);
  assert.equal(r.activity[0].detailsAvailable, false);
  assert.equal(r.activity[0].success, true); // veio do "err: null" da própria assinatura
  assert.equal(r.activity[1].success, false); // "err" presente na assinatura
  assert.deepEqual(r.activity[0].tokenChanges, []);
});

test('limit é limitado entre 1 e 25 (valor alto é cortado)', async () => {
  let receivedLimit = null;
  rpcFake = (method, params) => {
    if (method === 'getSignaturesForAddress') { receivedLimit = params[1].limit; return []; }
    return null;
  };
  await getWalletActivity(ADDR, { limit: 999 });
  assert.equal(receivedLimit, 25);
});

test('sem assinaturas: lista vazia, sem erro', async () => {
  rpcFake = (method) => (method === 'getSignaturesForAddress' ? [] : null);
  const r = await getWalletActivity(ADDR, { limit: 10 });
  assert.deepEqual(r.activity, []);
  assert.equal(r.address, ADDR);
});

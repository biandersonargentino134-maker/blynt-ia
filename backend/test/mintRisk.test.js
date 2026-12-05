import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMintSafety } from '../src/services/risk.js';

const MINT_A = 'TokenAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const MINT_B = 'TokenBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';

const pos = (o) => ({
  type: 'TOKEN', mint: null, symbol: null, name: null, amount: '1', priceUsd: 1,
  change24hPct: null, volume24hUsd: null, marketCapUsd: null, valueUsd: 0, ...o,
});

test('token sem autoridades ativas não gera alerta', async () => {
  const getMintInfo = async () => ({ mintAuthority: null, freezeAuthority: null });
  const alerts = await evaluateMintSafety(
    [pos({ mint: MINT_A, symbol: 'SAFE', valueUsd: 1000 })],
    undefined,
    { getMintInfo },
  );
  assert.deepEqual(alerts, []);
});

test('mintAuthority ativa gera alerta de severidade média', async () => {
  const getMintInfo = async () => ({ mintAuthority: 'Alguem111111111111111111111111111111111111', freezeAuthority: null });
  const alerts = await evaluateMintSafety(
    [pos({ mint: MINT_A, symbol: 'RISKY', valueUsd: 1000 })],
    undefined,
    { getMintInfo },
  );
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].rule, 'MINT_AUTHORITY_ACTIVE');
  assert.equal(alerts[0].severity, 'medium');
  assert.equal(alerts[0].subject.mint, MINT_A);
});

test('freezeAuthority ativa gera alerta de severidade alta', async () => {
  const getMintInfo = async () => ({ mintAuthority: null, freezeAuthority: 'Alguem111111111111111111111111111111111111' });
  const alerts = await evaluateMintSafety(
    [pos({ mint: MINT_A, symbol: 'RISKY', valueUsd: 1000 })],
    undefined,
    { getMintInfo },
  );
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].rule, 'FREEZE_AUTHORITY_ACTIVE');
  assert.equal(alerts[0].severity, 'high');
});

test('token com as duas autoridades ativas gera dois alertas', async () => {
  const getMintInfo = async () => ({ mintAuthority: 'X', freezeAuthority: 'Y' });
  const alerts = await evaluateMintSafety(
    [pos({ mint: MINT_A, symbol: 'RISKY', valueUsd: 1000 })],
    undefined,
    { getMintInfo },
  );
  assert.equal(alerts.length, 2);
  assert.deepEqual(alerts.map((a) => a.rule).sort(), ['FREEZE_AUTHORITY_ACTIVE', 'MINT_AUTHORITY_ACTIVE']);
});

test('token com participação abaixo do limite mínimo é ignorado', async () => {
  let called = false;
  const getMintInfo = async () => { called = true; return { mintAuthority: 'X', freezeAuthority: null }; };
  const alerts = await evaluateMintSafety(
    [
      pos({ mint: MINT_A, symbol: 'DUST', valueUsd: 0.01 }),
      pos({ mint: MINT_B, symbol: 'MAIN', valueUsd: 9999 }),
    ],
    undefined,
    { getMintInfo },
  );
  assert.equal(called, true); // chamado para o MAIN
  assert.equal(alerts.every((a) => a.subject.mint === MINT_B), true);
});

test('falha na checagem on-chain vira alerta informativo, sem derrubar a análise', async () => {
  const getMintInfo = async () => { throw new Error('RPC fora do ar'); };
  const alerts = await evaluateMintSafety(
    [pos({ mint: MINT_A, symbol: 'X', valueUsd: 1000 })],
    undefined,
    { getMintInfo },
  );
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].rule, 'MINT_CHECK_FAILED');
  assert.equal(alerts[0].severity, 'info');
});

test('SOL nativo (sem mint) nunca é verificado', async () => {
  let called = false;
  const getMintInfo = async () => { called = true; return { mintAuthority: null, freezeAuthority: null }; };
  const alerts = await evaluateMintSafety(
    [pos({ type: 'SOL', mint: null, symbol: 'SOL', valueUsd: 1000 })],
    undefined,
    { getMintInfo },
  );
  assert.equal(called, false);
  assert.deepEqual(alerts, []);
});

test('carteira vazia retorna sem chamar o RPC', async () => {
  let called = false;
  const getMintInfo = async () => { called = true; return {}; };
  const alerts = await evaluateMintSafety([], undefined, { getMintInfo });
  assert.equal(called, false);
  assert.deepEqual(alerts, []);
});

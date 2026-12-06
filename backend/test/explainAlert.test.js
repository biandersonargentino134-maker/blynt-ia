import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { resetAgentLimiter } from '../src/routes/ai.js';
import { parseExplainAlertRequest, ExplainAlertInputError } from '../src/services/ai/explainAlert.js';

const realFetch = globalThis.fetch;
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let upstream = () => ({ status: 200, body: {} });
let calls = [];

globalThis.fetch = async (url, opts) => {
  if (String(url).includes('generativelanguage.googleapis.com')) {
    calls.push({ url: String(url), opts });
    const { status, body } = upstream();
    return new Response(JSON.stringify(body), { status });
  }
  return realFetch(url, opts);
};

beforeEach(() => {
  calls = [];
  resetAgentLimiter();
  process.env.GEMINI_API_KEY = 'chave-de-teste-123';
  delete process.env.GEMINI_MODEL;
  delete process.env.AI_PROVIDER;
});
after(() => server.close());

const okResponse = {
  candidates: [{ content: { parts: [{ text: 'Explicação em linguagem simples.' }] }, finishReason: 'STOP' }],
  usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 10, totalTokenCount: 30 },
};

const baseAlert = {
  id: 'concentration:solana', rule: 'CONCENTRATION', severity: 'high', title: 'Concentração em um único ativo',
  description: 'SOL representa 86,7% do valor precificado da carteira.',
  subject: { type: 'asset', id: 'solana', symbol: 'SOL' },
  indicator: 'exposure_pct', value: 86.7, unit: '%', threshold: { medium: 50, high: 70 }, period: 'snapshot',
  criterion: 'Média a partir de 50% e alta a partir de 70% em um único ativo.', exposurePct: 86.7,
};

test('parseExplainAlertRequest aceita um alerta válido e extrai os campos usados no prompt', () => {
  const parsed = parseExplainAlertRequest({ alert: baseAlert });
  assert.equal(parsed.title, baseAlert.title);
  assert.equal(parsed.severity, 'high');
  assert.equal(parsed.subjectLabel, 'SOL / solana');
  assert.equal(parsed.exposurePct, 86.7);
});

test('parseExplainAlertRequest aceita value booleano (alertas de mint/freeze)', () => {
  const alert = { ...baseAlert, indicator: 'freeze_authority_active', value: true, unit: 'boolean', threshold: { info: true } };
  const parsed = parseExplainAlertRequest({ alert });
  assert.equal(parsed.value, true);
});

test('parseExplainAlertRequest rejeita corpo sem "alert"', () => {
  assert.throws(() => parseExplainAlertRequest({}), ExplainAlertInputError);
});

test('parseExplainAlertRequest rejeita severidade inválida', () => {
  assert.throws(() => parseExplainAlertRequest({ alert: { ...baseAlert, severity: 'extrema' } }), ExplainAlertInputError);
});

test('parseExplainAlertRequest rejeita texto maior que o limite', () => {
  assert.throws(() => parseExplainAlertRequest({ alert: { ...baseAlert, title: 'x'.repeat(201) } }), ExplainAlertInputError);
});

test('parseExplainAlertRequest rejeita threshold ausente', () => {
  const { threshold, ...rest } = baseAlert;
  assert.throws(() => parseExplainAlertRequest({ alert: rest }), ExplainAlertInputError);
});

test('POST /api/ai/explain-alert devolve a explicação da IA', async () => {
  upstream = () => ({ status: 200, body: okResponse });
  const res = await realFetch(`${base}/api/ai/explain-alert`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alert: baseAlert }),
  });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.explanation, 'Explicação em linguagem simples.');
  assert.equal(body.usage.totalTokens, 30);
  assert.equal(calls.length, 1);
  const sentBody = JSON.parse(calls[0].opts.body);
  assert.ok(sentBody.systemInstruction.parts[0].text.includes('Você NÃO dá recomendação financeira'));
  assert.ok(sentBody.contents[0].parts[0].text.includes('Concentração em um único ativo'));
});

test('POST /api/ai/explain-alert com alerta inválido devolve 400 sem chamar a IA', async () => {
  const res = await realFetch(`${base}/api/ai/explain-alert`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alert: { title: 'x' } }),
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.code, 'INVALID_REQUEST');
  assert.equal(calls.length, 0);
});

test('POST /api/ai/explain-alert sem chave configurada devolve 503', async () => {
  delete process.env.GEMINI_API_KEY;
  const res = await realFetch(`${base}/api/ai/explain-alert`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ alert: baseAlert }),
  });
  assert.equal(res.status, 503);
});

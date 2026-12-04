import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { getAiProvider } from '../src/services/ai/index.js';

const realFetch = globalThis.fetch;
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let upstream = () => ({ status: 200, body: {} });
let calls = [];

globalThis.fetch = async (url, opts) => {
  if (String(url).includes('generativelanguage.googleapis.com')) {
    calls.push({ url: String(url), opts });
    const { status, body, throws } = upstream();
    if (throws) throw throws;
    return new Response(JSON.stringify(body), { status });
  }
  return realFetch(url, opts);
};

const ok = { candidates: [{ content: { parts: [{ text: 'Conexão ' }, { text: 'funcionando.' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, totalTokenCount: 13 } };

beforeEach(() => {
  calls = [];
  process.env.GEMINI_API_KEY = 'chave-de-teste-123';
  delete process.env.AI_API_KEY;
  delete process.env.GEMINI_MODEL;
  delete process.env.AI_PROVIDER;
});
after(() => server.close());

test('status informa configurado sem vazar a chave', async () => {
  const res = await realFetch(`${base}/api/ai/status`);
  const text = await res.text();
  assert.equal(res.status, 200);
  const body = JSON.parse(text);
  assert.equal(body.provider, 'gemini');
  assert.equal(body.configured, true);
  assert.ok(!text.includes('chave-de-teste-123'));
});

test('status sem chave: configured=false', async () => {
  delete process.env.GEMINI_API_KEY;
  const body = await (await realFetch(`${base}/api/ai/status`)).json();
  assert.equal(body.configured, false);
});

test('provider.generate envia chave no cabeçalho (não na URL) e junta o texto', async () => {
  upstream = () => ({ status: 200, body: ok });
  const p = getAiProvider();
  const r = await p.generate({ system: 'sys', messages: [{ role: 'user', text: 'oi' }, { role: 'model', text: 'olá' }, { role: 'user', text: 'e aí' }] });
  assert.equal(r.text, 'Conexão funcionando.');
  assert.equal(r.usage.totalTokens, 13);
  assert.equal(r.finishReason, 'STOP');
  const c = calls[0];
  assert.ok(c.url.includes('/models/gemini-3.5-flash-lite:generateContent'));
  assert.ok(!c.url.includes('chave-de-teste-123'));
  assert.equal(c.opts.headers['x-goog-api-key'], 'chave-de-teste-123');
  const sent = JSON.parse(c.opts.body);
  assert.equal(sent.systemInstruction.parts[0].text, 'sys');
  assert.deepEqual(sent.contents.map((m) => m.role), ['user', 'model', 'user']);
});

test('GEMINI_MODEL troca o modelo', async () => {
  process.env.GEMINI_MODEL = 'outro-modelo';
  upstream = () => ({ status: 200, body: ok });
  await getAiProvider().generate({ messages: [{ role: 'user', text: 'x' }] });
  assert.ok(calls[0].url.includes('/models/outro-modelo:generateContent'));
});

test('sem chave: AI_NOT_CONFIGURED (503) e nenhuma chamada externa', async () => {
  delete process.env.GEMINI_API_KEY;
  const res = await realFetch(`${base}/api/ai/ping`, { method: 'POST' });
  const body = await res.json();
  assert.equal(res.status, 503);
  assert.equal(body.code, 'AI_NOT_CONFIGURED');
  assert.equal(calls.length, 0);
});

test('mapeia erros do Gemini: 429, 403, 404, 500', async () => {
  const cases = [[429, 'AI_RATE_LIMIT', 429], [403, 'AI_AUTH', 502], [404, 'AI_MODEL_NOT_FOUND', 502], [500, 'AI_UPSTREAM_ERROR', 502]];
  for (const [upStatus, code, status] of cases) {
    upstream = () => ({ status: upStatus, body: { error: { message: 'detalhe' } } });
    await assert.rejects(() => getAiProvider().generate({ messages: [{ role: 'user', text: 'x' }] }), (e) => e.code === code && e.status === status);
  }
});

test('400 com mensagem de API key vira AI_AUTH', async () => {
  upstream = () => ({ status: 400, body: { error: { message: 'API key not valid. Please pass a valid API key.' } } });
  await assert.rejects(() => getAiProvider().generate({ messages: [{ role: 'user', text: 'x' }] }), (e) => e.code === 'AI_AUTH');
});

test('falha de rede, bloqueio e resposta vazia', async () => {
  upstream = () => ({ throws: new Error('fetch failed') });
  await assert.rejects(() => getAiProvider().generate({ messages: [{ role: 'user', text: 'x' }] }), (e) => e.code === 'AI_NETWORK');
  upstream = () => ({ status: 200, body: { promptFeedback: { blockReason: 'SAFETY' } } });
  await assert.rejects(() => getAiProvider().generate({ messages: [{ role: 'user', text: 'x' }] }), (e) => e.code === 'AI_BLOCKED');
  upstream = () => ({ status: 200, body: { candidates: [{ content: { parts: [] } }] } });
  await assert.rejects(() => getAiProvider().generate({ messages: [{ role: 'user', text: 'x' }] }), (e) => e.code === 'AI_EMPTY_RESPONSE');
});

test('provedor desconhecido dá erro claro', async () => {
  process.env.AI_PROVIDER = 'xyz';
  const res = await realFetch(`${base}/api/ai/status`);
  const body = await res.json();
  assert.equal(res.status, 500);
  assert.equal(body.code, 'AI_PROVIDER_UNKNOWN');
});

test('ping retorna resposta e respeita o intervalo mínimo', async () => {
  upstream = () => ({ status: 200, body: ok });
  const first = await realFetch(`${base}/api/ai/ping`, { method: 'POST' });
  const body = await first.json();
  assert.equal(first.status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.reply, 'Conexão funcionando.');
  const second = await realFetch(`${base}/api/ai/ping`, { method: 'POST' });
  assert.equal(second.status, 429);
  assert.equal((await second.json()).code, 'AI_PING_COOLDOWN');
});

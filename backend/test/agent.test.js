import { test, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { resetAgentLimiter } from '../src/routes/ai.js';
import { runAgent, parseAgentRequest, AgentInputError } from '../src/services/agent/agent.js';
import { buildSystemPrompt, AGENT_LIMITS } from '../src/config/agent.js';
import { createTools } from '../src/services/agent/tools.js';
import { toSteps } from '../src/services/ai/gemini.js';

const realFetch = globalThis.fetch;
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let upstream = () => ({ status: 200, body: {} });
let sent = [];
globalThis.fetch = async (url, opts) => {
  if (String(url).includes('generativelanguage.googleapis.com')) {
    sent.push({ url: String(url), body: JSON.parse(opts.body), headers: opts.headers });
    const { status, body } = upstream(sent.length);
    return new Response(JSON.stringify(body), { status });
  }
  return realFetch(url, opts);
};
beforeEach(() => { sent = []; resetAgentLimiter(); process.env.GEMINI_API_KEY = 'chave-de-teste-123'; delete process.env.GEMINI_MODEL; delete process.env.AI_PROVIDER; });
after(() => server.close());

const ADDR = 'Bq1pvmrs49ks4DTy7ts5HDGoALaGhC81upSyZ9YttMLu';
const usage = { inputTokens: 5, outputTokens: 2, totalTokens: 7 };
const fakeTools = createTools({
  getMarkets: async (ids) => ({ assets: [{ id: ids[0], symbol: 'btc', name: 'Bitcoin', priceUsd: 100 }], notFound: [], fetchedAt: 'T' }),
});

// Provedor falso que segue um roteiro de respostas.
function scripted(turns) {
  const calls = [];
  return {
    calls, name: 'fake', model: 'fake-1', isConfigured: () => true,
    async runTurn(args) { calls.push(structuredClone(args)); return { usage, native: [], toolCalls: [], text: '', ...turns[calls.length - 1] }; },
  };
}

test('parseAgentRequest: valida mensagem, endereço e histórico', () => {
  assert.throws(() => parseAgentRequest({}), AgentInputError);
  assert.throws(() => parseAgentRequest({ message: 'x'.repeat(1001) }), AgentInputError);
  assert.throws(() => parseAgentRequest({ message: 'oi', address: 'abc' }), AgentInputError);
  assert.throws(() => parseAgentRequest({ message: 'oi', history: [{ role: 'system', text: 'x' }] }), AgentInputError);
  assert.throws(() => parseAgentRequest({ message: 'oi', history: 'x' }), AgentInputError);
  const ok = parseAgentRequest({ message: ' oi ', address: ADDR, history: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }] });
  assert.equal(ok.message, 'oi');
  assert.equal(ok.address, ADDR);
  assert.deepEqual(ok.history.map((h) => h.role), ['user', 'model']);
  const long = parseAgentRequest({ message: 'oi', history: Array.from({ length: 30 }, (_, i) => ({ role: 'user', text: `m${i}` })) });
  assert.equal(long.history.length, AGENT_LIMITS.maxHistoryItems);
});

test('prompt do sistema inclui o endereço só quando informado e proíbe chaves privadas', () => {
  assert.ok(buildSystemPrompt({ address: ADDR }).includes(ADDR));
  assert.ok(!buildSystemPrompt({}).includes(ADDR));
  assert.match(buildSystemPrompt({}), /chave privada/);
  assert.match(buildSystemPrompt({}), /recomendação financeira/);
});

test('resposta direta sem ferramentas', async () => {
  const provider = scripted([{ text: 'Olá! Posso ajudar com mercado e carteiras.' }]);
  const r = await runAgent({ message: 'oi' }, { provider, tools: fakeTools });
  assert.equal(r.answer, 'Olá! Posso ajudar com mercado e carteiras.');
  assert.deepEqual(r.toolsUsed, []);
  assert.equal(r.modelCalls, 1);
  assert.equal(provider.calls[0].tools.length, 10);
});

test('uma ferramenta: executa, devolve o resultado ao modelo e responde', async () => {
  const native = [{ type: 'thought', signature: 'abc' }, { type: 'function_call', id: 'c1', name: 'get_market_prices', arguments: { ids: ['bitcoin'] } }];
  const provider = scripted([{ toolCalls: [{ id: 'c1', name: 'get_market_prices', args: { ids: ['bitcoin'] } }], native }, { text: 'O Bitcoin está em US$ 100 (CoinGecko).' }]);
  const r = await runAgent({ message: 'preço do bitcoin?' }, { provider, tools: fakeTools });
  assert.equal(r.answer, 'O Bitcoin está em US$ 100 (CoinGecko).');
  assert.deepEqual(r.toolsUsed, [{ name: 'get_market_prices', args: { ids: ['bitcoin'] }, ok: true }]);
  assert.equal(r.usage.totalTokens, 14);
  const second = provider.calls[1].messages;
  assert.deepEqual(second.at(-2).native, native);
  const out = JSON.parse(second.at(-1).results[0].output);
  assert.equal(out.ok, true);
  assert.equal(out.data.assets[0].priceUsd, 100);
  assert.equal(second.at(-1).results[0].callId, 'c1');
});

test('ferramenta com erro (argumento inválido ou desconhecida) volta ao modelo sem quebrar', async () => {
  const provider = scripted([
    { toolCalls: [{ id: 'a', name: 'get_wallet_risks', args: { address: 'x' } }, { id: 'b', name: 'inexistente', args: {} }] },
    { text: 'Preciso de um endereço válido.' },
  ]);
  const r = await runAgent({ message: 'riscos' }, { provider, tools: fakeTools });
  assert.equal(r.answer, 'Preciso de um endereço válido.');
  assert.deepEqual(r.toolsUsed.map((t) => [t.ok, t.errorCode]), [[false, 'INVALID_ARGS'], [false, 'TOOL_NOT_FOUND']]);
});

test('limite de chamadas ao modelo: a última rodada vai sem ferramentas', async () => {
  const loop = { toolCalls: [{ id: 'c', name: 'get_market_prices', args: {} }] };
  const provider = scripted([loop, loop, loop, { text: 'Resposta final.' }]);
  const r = await runAgent({ message: 'x' }, { provider, tools: fakeTools });
  assert.equal(r.modelCalls, 4);
  assert.equal(provider.calls[3].tools.length, 0);
  assert.equal(r.answer, 'Resposta final.');
});

test('limite de ferramentas por rodada e resultado grande demais', async () => {
  const many = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, name: 'get_market_prices', args: {} }));
  const provider = scripted([{ toolCalls: many }, { text: 'ok' }]);
  const r = await runAgent({ message: 'x' }, { provider, tools: fakeTools });
  assert.equal(r.toolsUsed.length, 4);
  const results = provider.calls[1].messages.at(-1).results;
  assert.equal(results.length, 6);
  assert.equal(JSON.parse(results[5].output).error.code, 'TOO_MANY_CALLS');

  const big = createTools({ getMarkets: async () => ({ assets: [{ id: 'x', name: 'x'.repeat(20000) }], notFound: [], fetchedAt: 'T' }) });
  const p2 = scripted([{ toolCalls: [{ id: 'c', name: 'get_market_prices', args: {} }] }, { text: 'ok' }]);
  await runAgent({ message: 'x' }, { provider: p2, tools: big });
  assert.equal(JSON.parse(p2.calls[1].messages.at(-1).results[0].output).error.code, 'RESULT_TOO_LARGE');
});

test('prazo total e resposta vazia', async () => {
  let t = 0;
  const provider = scripted([{ toolCalls: [{ id: 'c', name: 'get_market_prices', args: {} }] }, { text: 'x' }]);
  await assert.rejects(() => runAgent({ message: 'x' }, { provider, tools: fakeTools, now: () => (t += 60000) }), (e) => e.code === 'AI_TIMEOUT');
  await assert.rejects(() => runAgent({ message: 'x' }, { provider: scripted([{ text: '' }]), tools: fakeTools }), (e) => e.code === 'AI_EMPTY_RESPONSE');
});

test('histórico vira mensagens do modelo antes da pergunta atual', async () => {
  const provider = scripted([{ text: 'ok' }]);
  await runAgent({ message: 'e o solana?', history: [{ role: 'user', text: 'bitcoin?' }, { role: 'model', text: 'US$ 100' }] }, { provider, tools: fakeTools });
  assert.deepEqual(provider.calls[0].messages.map((m) => m.role), ['user', 'model', 'user']);
});

test('toSteps (Gemini): formato dos passos e reenvio exato dos passos nativos', () => {
  const native = [{ type: 'thought', x: 1 }, { type: 'function_call', id: 'c1', name: 'f', arguments: {} }];
  const steps = toSteps([
    { role: 'user', text: 'oi' }, { role: 'model', text: 'olá' },
    { role: 'user', text: 'preço?' }, { role: 'model', text: '', native },
    { role: 'tool', results: [{ callId: 'c1', name: 'f', output: '{"ok":true}' }] },
  ]);
  assert.deepEqual(steps[0], { type: 'user_input', content: 'oi' });
  assert.deepEqual(steps[1], { type: 'model_output', content: [{ type: 'text', text: 'olá' }] });
  assert.equal(steps[3], native[0]);
  assert.deepEqual(steps.at(-1), { type: 'function_result', name: 'f', call_id: 'c1', result: [{ type: 'text', text: '{"ok":true}' }] });
});

test('POST /api/ai/agent de ponta a ponta com o Gemini simulado (Interactions API)', async () => {
  const fc = { type: 'function_call', id: 'k1', name: 'get_market_prices', arguments: { ids: ['bitcoin'] } };
  upstream = (n) => (n === 1
    ? { status: 200, body: { status: 'requires_action', steps: [{ type: 'thought', signature: 's' }, fc], usage: { total_input_tokens: 10, total_output_tokens: 2, total_tokens: 12 } } }
    : { status: 200, body: { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Bitcoin: ' }, { type: 'text', text: 'dados obtidos.' }] }], usage: { total_input_tokens: 30, total_output_tokens: 5, total_tokens: 35 } } });
  const res = await realFetch(`${base}/api/ai/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'preço do bitcoin?', address: ADDR }) });
  const text = await res.text();
  assert.equal(res.status, 200);
  assert.ok(!text.includes('chave-de-teste-123'));
  const body = JSON.parse(text);
  assert.equal(body.answer, 'Bitcoin: dados obtidos.');
  assert.equal(body.toolsUsed[0].name, 'get_market_prices');
  assert.equal(body.usage.totalTokens, 47);

  assert.equal(sent.length, 2);
  assert.ok(sent[0].url.endsWith('/interactions'));
  assert.equal(sent[0].headers['x-goog-api-key'], 'chave-de-teste-123');
  assert.equal(sent[0].body.store, false);
  assert.equal(sent[0].body.tools.length, 10);
  assert.equal(sent[0].body.tools[0].type, 'function');
  assert.ok(sent[0].body.system_instruction.includes(ADDR));
  assert.deepEqual(sent[0].body.input, [{ type: 'user_input', content: 'preço do bitcoin?' }]);
  const second = sent[1].body.input;
  assert.deepEqual(second.map((s) => s.type), ['user_input', 'thought', 'function_call', 'function_result']);
  assert.equal(second[3].call_id, 'k1');
});

test('rota do agente: 400 para pedido inválido, 503 sem chave, 429 pelo limite por minuto', async () => {
  const post = (b) => realFetch(`${base}/api/ai/agent`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ message: 'oi', address: 'zzz' })).status, 400);
  delete process.env.GEMINI_API_KEY;
  const nokey = await post({ message: 'oi' });
  assert.equal(nokey.status, 503);
  assert.equal((await nokey.json()).code, 'AI_NOT_CONFIGURED');
  process.env.GEMINI_API_KEY = 'k';
  upstream = () => ({ status: 200, body: { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }] } });
  for (let i = 0; i < AGENT_LIMITS.rateLimitPerMinute; i++) assert.equal((await post({ message: 'oi' })).status, 200);
  const limited = await post({ message: 'oi' });
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).code, 'AGENT_RATE_LIMIT');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHistory, describeAgentError, MAX_HISTORY_ITEMS } from '../src/utils/chat.js';
import { parseMarkdown, parseInline } from '../src/utils/markdown.js';

test('buildHistory ignora erros e mensagens vazias e limita a 10', () => {
  const msgs = [
    { role: 'user', text: 'oi' },
    { role: 'assistant', text: 'falha', error: true },
    { role: 'assistant', text: '   ' },
    { role: 'assistant', text: 'olá' },
  ];
  assert.deepEqual(buildHistory(msgs), []); // 'oi' terminou em erro; 'olá' sozinho não pode abrir o histórico
  const ok = buildHistory([{ role: 'user', text: 'oi' }, { role: 'assistant', text: '   ' }, { role: 'assistant', text: 'olá' }]);
  assert.deepEqual(ok, [{ role: 'user', text: 'oi' }, { role: 'assistant', text: 'olá' }]);
  const many = Array.from({ length: 25 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `m${i}` }));
  const h = buildHistory(many);
  assert.ok(h.length <= MAX_HISTORY_ITEMS);
  assert.equal(h[0].role, 'user');
  assert.equal(h.at(-1).text, 'm24');
});

test('buildHistory descarta a pergunta que terminou em erro', () => {
  const h = buildHistory([
    { role: 'user', text: 'a' }, { role: 'assistant', text: 'resp a' },
    { role: 'user', text: 'b' }, { role: 'assistant', text: 'erro', error: true },
    { role: 'user', text: 'c' },
  ]);
  assert.deepEqual(h.map((x) => x.text), ['a', 'resp a', 'c']);
});

test('describeAgentError traduz os casos comuns', () => {
  assert.match(describeAgentError({ code: 'AI_NOT_CONFIGURED' }), /GEMINI_API_KEY/);
  assert.equal(describeAgentError({ code: 'AGENT_RATE_LIMIT', message: 'Aguarde um minuto.' }), 'Aguarde um minuto.');
  // Idioma padrão do projeto é inglês (i18n) — a mensagem genérica vem traduzida.
  assert.match(describeAgentError(null), /response from the agent/);
});

test('parseInline: negrito, código e texto', () => {
  assert.deepEqual(parseInline('a **b** `c` d'), [
    { type: 'text', text: 'a ' }, { type: 'bold', text: 'b' }, { type: 'text', text: ' ' }, { type: 'code', text: 'c' }, { type: 'text', text: ' d' },
  ]);
});

test('parseMarkdown: parágrafos e listas', () => {
  const blocks = parseMarkdown('Com base nos dados:\n\n* **BTC:** $1\n* **SOL:** $2\n\n1. um\n2. dois\n\nFim');
  assert.deepEqual(blocks.map((b) => b.type), ['p', 'ul', 'ol', 'p']);
  assert.equal(blocks[1].items.length, 2);
  assert.equal(blocks[1].items[0][0].type, 'bold');
});

test('parseMarkdown nunca produz HTML: tags viram texto', () => {
  const blocks = parseMarkdown('<script>alert(1)</script> **x**');
  assert.equal(blocks[0].lines[0][0].text, '<script>alert(1)</script> ');
  assert.equal(blocks[0].lines[0][0].type, 'text');
});

test('parseMarkdown aceita vazio e CRLF', () => {
  assert.deepEqual(parseMarkdown(''), []);
  assert.equal(parseMarkdown('a\r\n\r\nb').length, 2);
});

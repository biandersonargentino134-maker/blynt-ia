import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffAlerts, toSnapshot, rank } from '../src/utils/alertDiff.js';

const alert = (id, severity, extra = {}) => ({ id, severity, title: `T ${id}`, description: `D ${id}`, value: 1, unit: '%', period: '24h', ...extra });
const types = (r) => r.events.map((e) => `${e.type}:${e.alertId}`);

test('toSnapshot guarda severidade e dados do alerta por id', () => {
  const s = toSnapshot([alert('a', 'high', { value: 79 })]);
  assert.deepEqual(Object.keys(s), ['a']);
  assert.equal(s.a.severity, 'high');
  assert.equal(s.a.value, 79);
});

test('alerta novo gera NEW quando atinge a severidade mínima', () => {
  const r = diffAlerts({}, [alert('a', 'high'), alert('b', 'medium'), alert('c', 'low'), alert('d', 'info')], 'medium');
  assert.deepEqual(types(r).sort(), ['NEW:a', 'NEW:b']);
  assert.deepEqual(Object.keys(r.snapshot).sort(), ['a', 'b', 'c', 'd']); // snapshot guarda tudo
});

test('severidade mínima "info" registra todos', () => {
  const r = diffAlerts({}, [alert('a', 'low'), alert('d', 'info')], 'info');
  assert.equal(r.events.length, 2);
});

test('alerta que some gera RESOLVED com os dados antigos', () => {
  const prev = toSnapshot([alert('a', 'high', { description: 'antigo' })]);
  const r = diffAlerts(prev, [], 'medium');
  assert.deepEqual(types(r), ['RESOLVED:a']);
  assert.equal(r.events[0].description, 'antigo');
  assert.deepEqual(r.snapshot, {});
});

test('mudança de severidade gera SEVERITY_UP e SEVERITY_DOWN', () => {
  const prev = toSnapshot([alert('a', 'medium'), alert('b', 'high')]);
  const r = diffAlerts(prev, [alert('a', 'high'), alert('b', 'medium')], 'medium');
  const byId = Object.fromEntries(r.events.map((e) => [e.alertId, e]));
  assert.equal(byId.a.type, 'SEVERITY_UP');
  assert.equal(byId.a.previousSeverity, 'medium');
  assert.equal(byId.b.type, 'SEVERITY_DOWN');
});

test('sem mudança de severidade não gera evento, mesmo com valor diferente', () => {
  const prev = toSnapshot([alert('a', 'high', { value: 79 })]);
  const r = diffAlerts(prev, [alert('a', 'high', { value: 81 })], 'medium');
  assert.deepEqual(r.events, []);
  assert.equal(r.snapshot.a.value, 81);
});

test('abaixo do mínimo nos dois estados é ignorado; cruzando o mínimo gera evento', () => {
  const prev = toSnapshot([alert('a', 'low'), alert('b', 'low')]);
  const r = diffAlerts(prev, [alert('a', 'info'), alert('b', 'medium')], 'medium');
  assert.deepEqual(types(r), ['SEVERITY_UP:b']);
  const gone = diffAlerts(toSnapshot([alert('x', 'low')]), [], 'medium');
  assert.deepEqual(gone.events, []);
});

test('eventos ordenados da severidade maior para a menor', () => {
  const r = diffAlerts({}, [alert('a', 'medium'), alert('b', 'high')], 'medium');
  assert.deepEqual(r.events.map((e) => e.alertId), ['b', 'a']);
});

test('rank desconhecido vale 0', () => {
  assert.equal(rank('xyz'), 0);
  assert.equal(rank('high'), 3);
});

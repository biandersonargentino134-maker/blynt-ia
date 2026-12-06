// Comparação entre verificações de alertas. Funções puras (sem rede e sem navegador).
export const SEVERITY_RANK = { info: 0, low: 1, medium: 2, high: 3 };
export const rank = (severity) => SEVERITY_RANK[severity] ?? 0;

export function toSnapshot(alerts) {
  const snapshot = {};
  for (const a of alerts) {
    snapshot[a.id] = {
      severity: a.severity, title: a.title, description: a.description,
      value: a.value, unit: a.unit, period: a.period,
      // Campos extras guardados só para o botão "Explicar" (IA) poder montar o pedido depois;
      // não afetam a comparação entre verificações (feita por severidade, acima).
      indicator: a.indicator, threshold: a.threshold, criterion: a.criterion,
      rule: a.rule, subject: a.subject, exposurePct: a.exposurePct,
    };
  }
  return snapshot;
}

// Compara o estado anterior (snapshot) com os alertas atuais e devolve os eventos e o novo snapshot.
// minSeverity filtra o que vira evento (um alerta só gera evento se algum dos dois estados atinge o mínimo).
export function diffAlerts(prev, alerts, minSeverity = 'medium') {
  const min = rank(minSeverity);
  const next = toSnapshot(alerts);
  const events = [];

  for (const [id, cur] of Object.entries(next)) {
    const old = prev[id];
    if (!old) {
      if (rank(cur.severity) >= min) events.push({ type: 'NEW', alertId: id, ...cur });
    } else if (old.severity !== cur.severity && Math.max(rank(old.severity), rank(cur.severity)) >= min) {
      events.push({
        type: rank(cur.severity) > rank(old.severity) ? 'SEVERITY_UP' : 'SEVERITY_DOWN',
        alertId: id, previousSeverity: old.severity, ...cur,
      });
    }
  }
  for (const [id, old] of Object.entries(prev)) {
    if (!(id in next) && rank(old.severity) >= min) events.push({ type: 'RESOLVED', alertId: id, ...old });
  }

  events.sort((a, b) => rank(b.severity) - rank(a.severity));
  return { events, snapshot: next };
}

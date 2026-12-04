const LOCALE = 'pt-BR';

export function formatUsd(value) {
  if (value === null || value === undefined) return '—';
  const abs = Math.abs(value);
  if (abs > 0 && abs < 1) return `US$ ${value.toLocaleString(LOCALE, { maximumSignificantDigits: 4 })}`;
  return `US$ ${value.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatCompactUsd(value) {
  if (value === null || value === undefined) return '—';
  return `US$ ${value.toLocaleString(LOCALE, { notation: 'compact', maximumFractionDigits: 1 })}`;
}

export function formatPct(value, digits = 2, { sign = false } = {}) {
  if (value === null || value === undefined) return '—';
  const text = value.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${sign && value > 0 ? '+' : ''}${text}%`;
}

export function formatAmount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1e6) return n.toLocaleString(LOCALE, { notation: 'compact', maximumFractionDigits: 2 });
  return n.toLocaleString(LOCALE, { maximumFractionDigits: 4 });
}

export function shortAddress(addr) {
  return addr && addr.length > 12 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr ?? '';
}

export function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Validação básica de formato (o backend faz a validação definitiva).
export const looksLikeSolanaAddress = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);

export function formatDateTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString(LOCALE, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

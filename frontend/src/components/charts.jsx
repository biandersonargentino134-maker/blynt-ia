import { useState } from 'react';
import { formatPct, formatUsd } from '../utils/format.js';

// Paleta categórica validada (modo escuro, superfície #0d120f): ordem fixa, nunca reciclada.
export const SERIES_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#9887ef'];
const OTHER_COLOR = '#7d8b82';

// Agrupa as maiores posições (por valor) e junta o resto em "Outros".
export function groupForChart(positions, max = SERIES_COLORS.length) {
  const sorted = [...positions].filter((p) => p.valueUsd > 0).sort((a, b) => b.valueUsd - a.valueUsd);
  const label = (p) => p.symbol ?? `Token ${p.mint.slice(0, 4)}…`;
  const head = sorted.slice(0, max).map((p, i) => ({ key: p.mint ?? 'SOL', label: label(p), valueUsd: p.valueUsd, sharePct: p.sharePct, color: SERIES_COLORS[i] }));
  const rest = sorted.slice(max);
  if (rest.length > 0) {
    head.push({
      key: 'others', label: `Outros (${rest.length})`, valueUsd: rest.reduce((s, p) => s + p.valueUsd, 0),
      sharePct: rest.reduce((s, p) => s + p.sharePct, 0), color: OTHER_COLOR,
    });
  }
  return head;
}

export function DonutChart({ slices, centerLabel, centerValue }) {
  const [active, setActive] = useState(null);
  const R = 70, W = 22, C = 2 * Math.PI * R;
  let offset = 0;
  const shown = active ? slices.find((s) => s.key === active) : null;
  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <svg viewBox="0 0 200 200" className="h-44 w-44 shrink-0" role="img" aria-label="Distribuição da carteira por ativo">
        <g transform="rotate(-90 100 100)">
          {slices.map((s) => {
            const len = (s.sharePct / 100) * C;
            const el = (
              <circle
                key={s.key} cx="100" cy="100" r={R} fill="none" stroke={s.color} strokeWidth={active === s.key ? W + 4 : W}
                strokeDasharray={`${Math.max(0, len - 2)} ${C - Math.max(0, len - 2)}`} strokeDashoffset={-offset}
                opacity={active && active !== s.key ? 0.4 : 1}
                onMouseEnter={() => setActive(s.key)} onMouseLeave={() => setActive(null)}
              />
            );
            offset += len;
            return el;
          })}
        </g>
        <text x="100" y="94" textAnchor="middle" pointerEvents="none" className="fill-[#7d8b82]" fontSize="10">{shown ? shown.label : centerLabel}</text>
        <text x="100" y="114" textAnchor="middle" pointerEvents="none" className="fill-[#e6ede8]" fontSize="16" fontWeight="600">
          {shown ? formatPct(shown.sharePct, 1) : centerValue}
        </text>
      </svg>
      <ul className="w-full min-w-0 flex-1 space-y-1.5 text-sm">
        {slices.map((s) => (
          <li
            key={s.key}
            onMouseEnter={() => setActive(s.key)} onMouseLeave={() => setActive(null)}
            className={`flex items-center gap-2 rounded px-1 ${active && active !== s.key ? 'opacity-50' : ''}`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="truncate">{s.label}</span>
            <span className="ml-auto text-xs text-muted">{formatUsd(s.valueUsd)}</span>
            <span className="w-12 text-right text-xs">{formatPct(s.sharePct, 1)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Barras horizontais divergentes: variação % por ativo (positivo = verde, negativo = vermelho, sempre com o número).
export function ChangeBars({ items, title }) {
  const valid = items.filter((i) => i.value !== null && i.value !== undefined);
  if (valid.length === 0) return null;
  const max = Math.max(...valid.map((i) => Math.abs(i.value)), 1);
  return (
    <div role="img" aria-label={title}>
      <ul className="space-y-2">
        {valid.map((i) => {
          const w = (Math.abs(i.value) / max) * 50;
          const pos = i.value >= 0;
          return (
            <li key={i.label} className="grid grid-cols-[4rem_1fr_4.5rem] items-center gap-2 text-sm" title={`${i.label}: ${formatPct(i.value, 2, { sign: true })}`}>
              <span className="truncate text-xs uppercase text-muted">{i.label}</span>
              <div className="relative h-3">
                <div className="absolute left-1/2 top-0 h-full w-px bg-line" />
                <div
                  className={`absolute top-0 h-full ${pos ? 'left-1/2 rounded-r bg-neon' : 'right-1/2 rounded-l bg-red-400'}`}
                  style={{ width: `${w}%` }}
                />
              </div>
              <span className={`text-right text-xs ${pos ? 'text-neon' : 'text-red-400'}`}>{formatPct(i.value, 2, { sign: true })}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

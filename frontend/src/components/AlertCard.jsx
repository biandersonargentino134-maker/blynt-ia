import { Card } from './ui.jsx';
import { formatCompactUsd, formatPct } from '../utils/format.js';

// Severidade: rosa (alta), âmbar (média), ciano (baixa), neutro (informativo). Sempre com o nome escrito.
export const SEVERITY = {
  high: { label: 'Risco alto', cls: 'bg-down/15 text-down', stripe: 'bg-down' },
  medium: { label: 'Risco médio', cls: 'bg-warn/15 text-warn', stripe: 'bg-warn' },
  low: { label: 'Risco baixo', cls: 'bg-info/15 text-info', stripe: 'bg-info' },
  info: { label: 'Informativo', cls: 'bg-surface-2 text-muted', stripe: 'bg-line' },
};
const PERIOD = { snapshot: 'Momento atual', '24h': '24 horas', '7d': '7 dias' };

export function SeverityBadge({ severity }) {
  const s = SEVERITY[severity] ?? SEVERITY.info;
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
}

function formatValue(alert) {
  const { value, unit } = alert;
  if (unit === '%') return formatPct(value);
  if (unit === 'USD') return formatCompactUsd(value);
  if (unit === 'razão') return `${(value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do market cap`;
  if (unit === 'boolean' || typeof value === 'boolean') return value ? 'Sim' : 'Não';
  return `${value.toLocaleString('pt-BR')} ${unit ?? ''}`.trim();
}

export default function AlertCard({ alert }) {
  const sev = SEVERITY[alert.severity] ?? SEVERITY.info;
  return (
    <Card className="relative overflow-hidden p-5 pl-6">
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${sev.stripe}`} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-lg font-semibold leading-snug">{alert.title}</h3>
        <SeverityBadge severity={alert.severity} />
      </div>
      <p className="mt-2 text-sm">{alert.description}</p>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm md:grid-cols-4 [&>div]:min-w-0">
        <div>
          <dt className="text-xs text-muted">Valor</dt>
          <dd className="mt-0.5 font-semibold">{formatValue(alert)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Período</dt>
          <dd className="mt-0.5">{PERIOD[alert.period] ?? alert.period}</dd>
        </div>
        {alert.exposurePct !== undefined && (
          <div>
            <dt className="text-xs text-muted">Peso na carteira</dt>
            <dd className="mt-0.5">{formatPct(alert.exposurePct)}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-muted">Indicador</dt>
          <dd className="mt-0.5 break-all text-muted">{alert.indicator}</dd>
        </div>
      </dl>
      <p className="mt-4 border-t border-line pt-3 text-xs text-muted">Critério: {alert.criterion}</p>
    </Card>
  );
}

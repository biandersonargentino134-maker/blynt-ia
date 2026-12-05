import { Card } from './ui.jsx';
import { formatCompactUsd, formatPct } from '../utils/format.js';

const SEVERITY = {
  high: { label: 'Alta', cls: 'border-red-500/50 bg-red-500/10 text-red-300' },
  medium: { label: 'Média', cls: 'border-yellow-500/50 bg-yellow-500/10 text-yellow-200' },
  low: { label: 'Baixa', cls: 'border-sky-500/50 bg-sky-500/10 text-sky-300' },
  info: { label: 'Informativo', cls: 'border-line bg-surface-2 text-muted' },
};
const PERIOD = { snapshot: 'Momento atual', '24h': '24 horas', '7d': '7 dias' };

export function SeverityBadge({ severity }) {
  const s = SEVERITY[severity] ?? SEVERITY.info;
  return <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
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
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">{alert.title}</h3>
        <SeverityBadge severity={alert.severity} />
      </div>
      <p className="mt-2 text-sm">{alert.description}</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-xs md:grid-cols-4 [&>div]:min-w-0">
        <div>
          <dt className="text-muted">Indicador</dt>
          <dd className="mt-0.5 break-all font-mono">{alert.indicator}</dd>
        </div>
        <div>
          <dt className="text-muted">Valor</dt>
          <dd className="mt-0.5 font-medium">{formatValue(alert)}</dd>
        </div>
        <div>
          <dt className="text-muted">Período</dt>
          <dd className="mt-0.5">{PERIOD[alert.period] ?? alert.period}</dd>
        </div>
        {alert.exposurePct !== undefined && (
          <div>
            <dt className="text-muted">Peso na carteira</dt>
            <dd className="mt-0.5">{formatPct(alert.exposurePct)}</dd>
          </div>
        )}
      </dl>
      <p className="mt-3 border-t border-line pt-3 text-xs text-muted">Critério: {alert.criterion}</p>
    </Card>
  );
}

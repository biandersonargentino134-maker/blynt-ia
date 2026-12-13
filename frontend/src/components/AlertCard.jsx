import { useTranslation } from 'react-i18next';
import { Card } from './ui.jsx';
import { formatCompactUsd, formatPct } from '../utils/format.js';

// Severidade: rosa (alta), âmbar (média), ciano (baixa), neutro (informativo). Sempre com o nome escrito.
// Classes de estilo (fixas, sem texto) — o rótulo em si vem de i18n via severityLabel().
export const SEVERITY = {
  high: { cls: 'bg-down/15 text-down', stripe: 'bg-down' },
  medium: { cls: 'bg-warn/15 text-warn', stripe: 'bg-warn' },
  low: { cls: 'bg-info/15 text-info', stripe: 'bg-info' },
  info: { cls: 'bg-surface-2 text-muted', stripe: 'bg-line' },
};

export function severityLabel(t, severity) {
  const key = SEVERITY[severity] ? severity : 'info';
  return t(`alertCard.severity.${key}`);
}

export function SeverityBadge({ severity }) {
  const { t } = useTranslation();
  const s = SEVERITY[severity] ?? SEVERITY.info;
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>{severityLabel(t, severity)}</span>;
}

function formatValue(alert, t) {
  const { value, unit } = alert;
  if (unit === '%') return formatPct(value);
  if (unit === 'USD') return formatCompactUsd(value);
  if (unit === 'razão') return t('alertCard.ratioOfMarketCap', { pct: (value * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) });
  if (unit === 'boolean' || typeof value === 'boolean') return value ? t('common.yes') : t('common.no');
  return `${value.toLocaleString('pt-BR')} ${unit ?? ''}`.trim();
}

export default function AlertCard({ alert }) {
  const { t } = useTranslation();
  const sev = SEVERITY[alert.severity] ?? SEVERITY.info;
  const periodKey = ['snapshot', '24h', '7d'].includes(alert.period) ? alert.period : null;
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
          <dt className="text-xs text-muted">{t('alertCard.value')}</dt>
          <dd className="mt-0.5 font-semibold">{formatValue(alert, t)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">{t('alertCard.period')}</dt>
          <dd className="mt-0.5">{periodKey ? t(`alertCard.periods.${periodKey}`) : alert.period}</dd>
        </div>
        {alert.exposurePct !== undefined && (
          <div>
            <dt className="text-xs text-muted">{t('alertCard.walletWeight')}</dt>
            <dd className="mt-0.5">{formatPct(alert.exposurePct)}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-muted">{t('alertCard.indicator')}</dt>
          <dd className="mt-0.5 break-all text-muted">{alert.indicator}</dd>
        </div>
      </dl>
      <p className="mt-4 border-t border-line pt-3 text-xs text-muted">{t('alertCard.criterion', { criterion: alert.criterion })}</p>
    </Card>
  );
}

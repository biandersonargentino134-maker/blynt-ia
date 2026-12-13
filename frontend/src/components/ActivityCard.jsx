import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, HelpCircle, ExternalLink, CheckCircle2, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card, Loading, ErrorBox, Notice } from './ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getWalletActivity, ApiError } from '../services/api.js';
import { formatAmount, formatDateTime, shortAddress } from '../utils/format.js';

const TYPE_ICON = {
  sol_transfer: ArrowLeftRight,
  token_transfer: ArrowLeftRight,
  swap_like: ArrowLeftRight,
  other: HelpCircle,
  unknown: HelpCircle,
};

function DirectionIcon({ direction }) {
  if (direction === 'in') return <ArrowDownLeft className="h-4 w-4 text-up" />;
  if (direction === 'out') return <ArrowUpRight className="h-4 w-4 text-down" />;
  return <ArrowLeftRight className="h-4 w-4 text-brand" />;
}

function ChangeLine({ item }) {
  const { t } = useTranslation();
  if (item.kind === 'SOL') {
    return (
      <span className={item.direction === 'in' ? 'text-up' : 'text-down'}>
        {item.direction === 'in' ? '+' : '-'}{formatAmount(item.amount)} SOL
      </span>
    );
  }
  const label = item.symbol ?? t('activity.tokenShort', { address: shortAddress(item.mint) });
  return (
    <span className={item.direction === 'in' ? 'text-up' : 'text-down'}>
      {item.direction === 'in' ? '+' : '-'}{formatAmount(item.amount)} {label}
    </span>
  );
}

function ActivityRow({ item }) {
  const { t } = useTranslation();
  const Icon = TYPE_ICON[item.type] ?? TYPE_ICON.unknown;
  const typeLabel = t(`activity.type.${TYPE_ICON[item.type] ? item.type : 'unknown'}`);
  const changes = [
    ...(item.solChange ? [{ kind: 'SOL', amount: Math.abs(item.solChange), direction: item.solChange > 0 ? 'in' : 'out' }] : []),
    ...item.tokenChanges.map((c) => ({ kind: 'TOKEN', ...c })),
  ];

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-0">
      <div className="flex min-w-0 items-center gap-3">
        <span className="rounded-full bg-surface-2 p-2"><Icon className="h-4 w-4 text-muted" /></span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium">
            {item.detailsAvailable ? <DirectionIcon direction={item.direction} /> : null}
            {typeLabel}
            {item.success === false && <XCircle className="h-3.5 w-3.5 text-down" titleAccess={t('activity.failed')} />}
            {item.success === true && item.detailsAvailable && <CheckCircle2 className="h-3.5 w-3.5 text-up" />}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {formatDateTime(item.timestamp)}
            {item.programs.length > 0 && <> · {item.programs.join(', ')}</>}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-4">
        <div className="text-right text-sm">
          {changes.length === 0 && <span className="text-muted">{item.detailsAvailable ? t('activity.noRelevantChange') : t('activity.notVerified')}</span>}
          {changes.map((c, i) => <div key={i}><ChangeLine item={c} /></div>)}
        </div>
        <a href={item.explorerUrl} target="_blank" rel="noopener noreferrer" title={t('activity.viewOnExplorer')} className="text-muted hover:text-brand">
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>
    </li>
  );
}

export default function ActivityCard({ address }) {
  const { t } = useTranslation();
  const [limit, setLimit] = useState(15);
  const { data, error, loading, reload } = useAsync(address ? (signal) => getWalletActivity(address, { limit }, { signal }) : null, [address, limit]);

  if (!address) return null;

  return (
    <Card className="mt-10 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t('activity.title')}</h2>
          <p className="mt-1 max-w-[62ch] text-sm text-muted">{t('activity.description')}</p>
        </div>
        <select
          value={limit} onChange={(e) => setLimit(Number(e.target.value))}
          className="rounded-lg border border-line bg-bg px-2 py-1 text-sm outline-none focus:border-brand"
        >
          {[10, 15, 25].map((n) => <option key={n} value={n}>{t('activity.lastN', { count: n })}</option>)}
        </select>
      </div>

      {loading && !data && <div className="mt-4"><Loading label={t('activity.loadingLabel')} /></div>}
      {error && <div className="mt-4"><ErrorBox error={error instanceof ApiError ? error : new ApiError(t('activity.loadFailed'))} onRetry={reload} /></div>}

      {data && (
        <>
          {data.activity.length === 0 ? (
            <p className="mt-4 text-sm text-muted">{t('activity.noTransactions')}</p>
          ) : (
            <ul className="mt-4">
              {data.activity.map((item) => <ActivityRow key={item.signature} item={item} />)}
            </ul>
          )}
          <p className="mt-4 text-xs text-muted">{data.disclaimer}</p>
        </>
      )}
    </Card>
  );
}

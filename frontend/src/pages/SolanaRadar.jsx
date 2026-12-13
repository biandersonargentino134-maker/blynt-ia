import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, ScanSearch } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../hooks/useAsync.js';
import { getSolanaRadar } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Notice, Change } from '../components/ui.jsx';
import { formatCompactUsd, formatPct, formatTime } from '../utils/format.js';

const KIND_TABS = ['trending', 'new'];
const DURATIONS = ['5m', '1h', '6h', '24h'];

function LiquidityTag({ level }) {
  const { t } = useTranslation();
  if (!level) return null;
  const cls = level === 'high' ? 'bg-down/15 text-down' : 'bg-warn/15 text-warn';
  const label = level === 'high' ? t('radar.liquidityVeryLow') : t('radar.liquidityLow');
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

function PoolCard({ pool }) {
  const { t } = useTranslation();
  const tok = pool.baseToken;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {tok?.imageUrl && <img src={tok.imageUrl} alt="" className="h-9 w-9 flex-none rounded-full border border-line" />}
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {tok?.symbol ?? t('tokenXray.genericToken')} <span className="font-normal text-muted">/ {pool.quoteToken?.symbol ?? '?'}</span>
            </p>
            <p className="text-xs text-muted">{pool.dexName ?? t('radar.unknownDex')}</p>
          </div>
        </div>
        <LiquidityTag level={pool.liquidityLevel} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm md:grid-cols-4">
        <div><dt className="text-xs text-muted">{t('tokenXray.price')}</dt><dd className="mt-0.5 font-semibold">US$ {pool.priceUsd ?? '—'}</dd></div>
        <div><dt className="text-xs text-muted">{t('radar.change24h')}</dt><dd className="mt-0.5"><Change value={pool.priceChange24hPct} /></dd></div>
        <div><dt className="text-xs text-muted">{t('tokenXray.liquidity')}</dt><dd className="mt-0.5 font-semibold">{formatCompactUsd(pool.liquidityUsd)}</dd></div>
        <div><dt className="text-xs text-muted">{t('tokenXray.volume24h')}</dt><dd className="mt-0.5 font-semibold">{formatCompactUsd(pool.volume24hUsd)}</dd></div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-3 text-sm">
        {tok?.mint && (
          <Link to={`/token?mint=${tok.mint}`} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
            <ScanSearch size={14} /> {t('radar.analyzeInXray')}
          </Link>
        )}
        {pool.poolUrl && (
          <a href={pool.poolUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-muted underline decoration-dotted hover:text-fg">
            GeckoTerminal <ExternalLink size={12} />
          </a>
        )}
      </div>
    </Card>
  );
}

export default function SolanaRadar() {
  const { t } = useTranslation();
  const [kind, setKind] = useState('trending');
  const [duration, setDuration] = useState('24h');
  const { data, error, loading, reload } = useAsync((signal) => getSolanaRadar({ kind, duration }, { signal }), [kind, duration]);

  return (
    <section className="mx-auto max-w-4xl">
      <PageHeader
        title={t('radar.title')}
        description={t('radar.description')}
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1 rounded-lg border border-line p-1">
          {KIND_TABS.map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${kind === k ? 'bg-brand-fill text-brand-ink' : 'text-muted hover:text-fg'}`}
            >
              {t(`radar.kind.${k}`)}
            </button>
          ))}
        </div>
        {kind === 'trending' && (
          <select
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            className="rounded-lg border border-line bg-bg px-3 py-1.5 text-sm outline-none focus:border-brand"
            aria-label={t('radar.durationAria')}
          >
            {DURATIONS.map((d) => <option key={d} value={d}>{t(`radar.duration.${d}`)}</option>)}
          </select>
        )}
      </div>

      {loading && !data && <Loading label={t('radar.loadingLabel')} />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          {kind === 'new' && (
            <Notice tone="info">{t('radar.newPoolsNotice')}</Notice>
          )}
          <div className="mt-4 space-y-4">
            {data.pools.length === 0 && <Notice tone="info">{t('radar.noPools')}</Notice>}
            {data.pools.map((p) => <PoolCard key={p.poolAddress} pool={p} />)}
          </div>
          <p className="mt-4 text-xs text-muted">{t('radar.updatedAt', { time: formatTime(data.fetchedAt) })} {data.disclaimer}</p>
        </>
      )}
    </section>
  );
}

import { useTranslation } from 'react-i18next';
import { useAsync } from '../hooks/useAsync.js';
import { getPrices, getMarketRisks } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Change, RefreshButton, Notice } from '../components/ui.jsx';
import { ChangeBars } from '../components/charts.jsx';
import AlertCard, { SeverityBadge } from '../components/AlertCard.jsx';
import { formatUsd, formatCompactUsd, formatTime } from '../utils/format.js';

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const prices = useAsync((signal) => getPrices(null, { signal }), []);
  // Os textos dos alertas vêm prontos do backend no idioma atual: recarrega ao trocar o idioma.
  const risks = useAsync((signal) => getMarketRisks(null, { signal }), [i18n.language]);

  const reload = () => {
    prices.reload();
    risks.reload();
  };

  return (
      <section className="mx-auto max-w-6xl">
      <PageHeader
        title={t('dashboard.title')}
        description={t('dashboard.description')}
        actions={
          <div className="flex items-center gap-3">
            {prices.data && <span className="text-xs text-muted">{t('dashboard.updatedAt', { time: formatTime(prices.data.fetchedAt) })}</span>}
            <RefreshButton onClick={reload} loading={prices.loading || risks.loading} />
          </div>
        }
      />

      {prices.loading && !prices.data && <Loading />}
      {prices.error && <ErrorBox error={prices.error} onRetry={prices.reload} />}

      {prices.data && (
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <table className="w-full min-w-[760px] text-[0.95rem]">
            <thead>
              <tr className="border-b border-line text-left text-sm text-muted">
                <th className="w-10 py-3 pr-2 font-normal">#</th>
                <th className="py-3 pr-4 font-normal">{t('dashboard.colAsset')}</th>
                <th className="py-3 pl-4 text-right font-normal">{t('dashboard.colPrice')}</th>
                <th className="py-3 pl-4 text-right font-normal">{t('dashboard.col24h')}</th>
                <th className="py-3 pl-4 text-right font-normal">{t('dashboard.col7d')}</th>
                <th className="py-3 pl-4 text-right font-normal">{t('dashboard.colVolume')}</th>
                <th className="py-3 pl-4 text-right font-normal">{t('dashboard.colMarketCap')}</th>
              </tr>
            </thead>
            <tbody>
              {prices.data.data.map((a) => (
                <tr key={a.id} className="border-b border-line transition-colors hover:bg-surface">
                  <td className="py-4 pr-2 text-sm text-muted">{a.marketCapRank ?? '—'}</td>
                  <td className="py-4 pr-4">
                    <div className="flex items-center gap-3">
                      {a.image ? <img src={a.image} alt="" className="h-7 w-7 rounded-full" loading="lazy" /> : <span className="h-7 w-7 rounded-full bg-surface-2" />}
                      <span className="font-semibold">{a.name}</span>
                      <span className="text-sm uppercase text-muted">{a.symbol}</span>
                    </div>
                  </td>
                  <td className="py-4 pl-4 text-right font-semibold">{formatUsd(a.priceUsd)}</td>
                  <td className="py-4 pl-4 text-right"><Change value={a.change24hPct} /></td>
                  <td className="py-4 pl-4 text-right"><Change value={a.change7dPct} /></td>
                  <td className="py-4 pl-4 text-right text-muted">{formatCompactUsd(a.volume24hUsd)}</td>
                  <td className="py-4 pl-4 text-right text-muted">{formatCompactUsd(a.marketCapUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {prices.data && (
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {[['change24hPct', t('dashboard.change24hTitle')], ['change7dPct', t('dashboard.change7dTitle')]].map(([key, title]) => (
            <Card key={key} className="p-5">
              <h2 className="mb-4 text-lg font-semibold">{title}</h2>
              <ChangeBars title={title} items={[...prices.data.data].sort((a, b) => (b[key] ?? -Infinity) - (a[key] ?? -Infinity)).map((a) => ({ label: a.symbol, value: a[key] }))} />
            </Card>
          ))}
        </div>
      )}
      {prices.data?.notFound?.length > 0 && (
        <p className="mt-2 text-xs text-muted">{t('dashboard.notFound', { list: prices.data.notFound.join(', ') })}</p>
      )}

      <div className="mt-12">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">{t('dashboard.marketRisks')}</h2>
          {risks.data && risks.data.summary.level !== 'none' && <SeverityBadge severity={risks.data.summary.level} />}
        </div>
        {risks.loading && !risks.data && <Loading label={t('dashboard.calculatingRisks')} />}
        {risks.error && <ErrorBox error={risks.error} onRetry={risks.reload} />}
        {risks.data && risks.data.alerts.length === 0 && (
          <Notice tone="info">{t('dashboard.noAlerts')}</Notice>
        )}
        {risks.data && risks.data.alerts.length > 0 && (
          <div className="grid gap-3 md:grid-cols-2">
            {risks.data.alerts.map((a) => <AlertCard key={a.id} alert={a} />)}
          </div>
        )}
        {risks.data && <p className="mt-4 text-xs text-muted">{risks.data.disclaimer}</p>}
      </div>
    </section>
  );
}

import { useTranslation } from 'react-i18next';
import { useWallet } from '../context/WalletContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getWalletRisks } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Notice, RefreshButton } from '../components/ui.jsx';
import AddressBar from '../components/AddressBar.jsx';
import AlertCard from '../components/AlertCard.jsx';
import { formatUsd, shortAddress, formatTime } from '../utils/format.js';

const LEVEL_STYLE = {
  high: { cls: 'text-down', stripe: 'bg-down' },
  medium: { cls: 'text-warn', stripe: 'bg-warn' },
  low: { cls: 'text-info', stripe: 'bg-info' },
  none: { cls: 'text-up', stripe: 'bg-up' },
};

function Count({ label, value, cls }) {
  return (
    <div>
      <p className={`font-display text-3xl font-semibold leading-none ${value > 0 ? cls : 'text-muted'}`}>{value}</p>
      <p className="mt-1 text-sm text-muted">{label}</p>
    </div>
  );
}

export default function Risk() {
  const { t, i18n } = useTranslation();
  const { address } = useWallet();
  // Os textos dos alertas vêm prontos do backend no idioma atual: recarrega ao trocar o idioma.
  const { data, error, loading, reload } = useAsync(address ? (signal) => getWalletRisks(address, { signal }) : null, [address, i18n.language]);
  const level = data ? LEVEL_STYLE[data.summary.level] : null;
  const levelLabel = data ? t(`risk.level.${data.summary.level}`) : null;

  return (
    <section className="mx-auto max-w-4xl">
      <PageHeader
        title={t('risk.title')}
        description={t('risk.description')}
        actions={address && <RefreshButton onClick={reload} loading={loading} />}
      />
      <AddressBar />

      {!address && <Notice tone="info">{t('risk.noAddress')}</Notice>}
      {address && loading && !data && <Loading label={t('risk.loadingLabel')} />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <Card className="relative overflow-hidden p-6 md:p-8">
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${level.stripe}`} />
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="min-w-0">
                <p className="text-sm text-muted">{t('risk.overallLevel')}</p>
                <p className={`font-display mt-2 text-4xl font-semibold leading-none md:text-5xl ${level.cls}`}>{levelLabel}</p>
                <p className="mt-3 text-sm text-muted">
                  {t('risk.walletSummary', {
                    address: shortAddress(data.address),
                    value: formatUsd(data.portfolio.valueUsd),
                    count: data.portfolio.pricedAssets,
                    time: formatTime(data.fetchedAt),
                  })}
                </p>
              </div>
              <div className="flex gap-8">
                <Count label={t('risk.countHigh')} value={data.summary.high} cls="text-down" />
                <Count label={t('risk.countMedium')} value={data.summary.medium} cls="text-warn" />
                <Count label={t('risk.countLow')} value={data.summary.low} cls="text-info" />
                <Count label={t('risk.countInfo')} value={data.summary.info} cls="text-fg" />
              </div>
            </div>
          </Card>

          {data.warnings.length > 0 && (
            <div className="mt-4 space-y-2">{data.warnings.map((w) => <Notice key={w}>{w}</Notice>)}</div>
          )}

          <div className="mt-6 space-y-3">
            {data.alerts.length === 0 && (
              <Notice tone="info">{t('risk.noAlerts')}</Notice>
            )}
            {data.alerts.map((a) => <AlertCard key={a.id} alert={a} />)}
          </div>

          {data.coverage.relevantAssetsWithoutLiquidityData > 0 && (
            <p className="mt-4 text-xs text-muted">
              {t('risk.noLiquidityData', { count: data.coverage.relevantAssetsWithoutLiquidityData })}
            </p>
          )}
          <p className="mt-4 text-xs text-muted">{data.disclaimer}</p>
        </>
      )}
    </section>
  );
}

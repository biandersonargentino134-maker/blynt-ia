import { useAsync } from '../hooks/useAsync.js';
import { getPrices, getMarketRisks } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Change, RefreshButton, Notice } from '../components/ui.jsx';
import { ChangeBars } from '../components/charts.jsx';
import AlertCard, { SeverityBadge } from '../components/AlertCard.jsx';
import { formatUsd, formatCompactUsd, formatTime } from '../utils/format.js';

export default function Dashboard() {
  const prices = useAsync((signal) => getPrices(null, { signal }), []);
  const risks = useAsync((signal) => getMarketRisks(null, { signal }), []);

  const reload = () => {
    prices.reload();
    risks.reload();
  };

  return (
    <section className="mx-auto max-w-6xl">
      <PageHeader
        module="Módulo 01"
        title="Mercado"
        description="Preços, variações, volume e market cap em USD, com dados da CoinGecko."
        actions={
          <div className="flex items-center gap-3">
            {prices.data && <span className="text-xs text-muted">Atualizado às {formatTime(prices.data.fetchedAt)}</span>}
            <RefreshButton onClick={reload} loading={prices.loading || risks.loading} />
          </div>
        }
      />

      {prices.loading && !prices.data && <Loading />}
      {prices.error && <ErrorBox error={prices.error} onRetry={prices.reload} />}

      {prices.data && (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">#</th>
                <th className="px-4 py-3 font-medium">Ativo</th>
                <th className="px-4 py-3 text-right font-medium">Preço</th>
                <th className="px-4 py-3 text-right font-medium">24h</th>
                <th className="px-4 py-3 text-right font-medium">7d</th>
                <th className="px-4 py-3 text-right font-medium">Volume 24h</th>
                <th className="px-4 py-3 text-right font-medium">Market cap</th>
              </tr>
            </thead>
            <tbody>
              {prices.data.data.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                  <td className="px-4 py-3 text-muted">{a.marketCapRank ?? '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {a.image && <img src={a.image} alt="" className="h-6 w-6 rounded-full" loading="lazy" />}
                      <span className="font-medium">{a.name}</span>
                      <span className="text-xs uppercase text-muted">{a.symbol}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-medium">{formatUsd(a.priceUsd)}</td>
                  <td className="px-4 py-3 text-right"><Change value={a.change24hPct} /></td>
                  <td className="px-4 py-3 text-right"><Change value={a.change7dPct} /></td>
                  <td className="px-4 py-3 text-right text-muted">{formatCompactUsd(a.volume24hUsd)}</td>
                  <td className="px-4 py-3 text-right text-muted">{formatCompactUsd(a.marketCapUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {prices.data && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {[['change24hPct', 'Variação em 24h'], ['change7dPct', 'Variação em 7 dias']].map(([key, title]) => (
            <Card key={key} className="p-5">
              <h2 className="mb-4 text-sm font-semibold">{title}</h2>
              <ChangeBars title={title} items={[...prices.data.data].sort((a, b) => (b[key] ?? -Infinity) - (a[key] ?? -Infinity)).map((a) => ({ label: a.symbol, value: a[key] }))} />
            </Card>
          ))}
        </div>
      )}
      {prices.data?.notFound?.length > 0 && (
        <p className="mt-2 text-xs text-muted">Não encontrados na CoinGecko: {prices.data.notFound.join(', ')}.</p>
      )}

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Riscos de mercado</h2>
          {risks.data && risks.data.summary.level !== 'none' && <SeverityBadge severity={risks.data.summary.level} />}
        </div>
        {risks.loading && !risks.data && <Loading label="Calculando riscos…" />}
        {risks.error && <ErrorBox error={risks.error} onRetry={risks.reload} />}
        {risks.data && risks.data.alerts.length === 0 && (
          <Notice tone="info">Nenhum alerta pelos critérios atuais para estes ativos nas últimas 24h e 7 dias.</Notice>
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

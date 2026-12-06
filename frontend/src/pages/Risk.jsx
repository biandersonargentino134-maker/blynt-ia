import { useWallet } from '../context/WalletContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getWalletRisks } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Notice, RefreshButton } from '../components/ui.jsx';
import AddressBar from '../components/AddressBar.jsx';
import AlertCard from '../components/AlertCard.jsx';
import { formatUsd, shortAddress, formatTime } from '../utils/format.js';

const LEVEL = {
  high: { label: 'Risco alto', cls: 'text-down', stripe: 'bg-down' },
  medium: { label: 'Risco médio', cls: 'text-warn', stripe: 'bg-warn' },
  low: { label: 'Risco baixo', cls: 'text-info', stripe: 'bg-info' },
  none: { label: 'Nenhum alerta', cls: 'text-up', stripe: 'bg-up' },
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
  const { address } = useWallet();
  const { data, error, loading, reload } = useAsync(address ? (signal) => getWalletRisks(address, { signal }) : null, [address]);
  const level = data ? LEVEL[data.summary.level] : null;

  return (
    <section className="mx-auto max-w-4xl">
      <PageHeader
        module="Módulo 03"
        title="Riscos"
        description="O que pode dar errado nesta carteira, calculado por regras fixas sobre dados reais. Cada alerta mostra o valor medido, o período e o critério usado."
        actions={address && <RefreshButton onClick={reload} loading={loading} />}
      />
      <AddressBar />

      {!address && <Notice tone="info">Informe um endereço público ou conecte a Phantom para analisar os riscos.</Notice>}
      {address && loading && !data && <Loading label="Analisando a carteira…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <Card className="relative overflow-hidden p-6 md:p-8">
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${level.stripe}`} />
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="min-w-0">
                <p className="text-sm text-muted">Nível geral da carteira</p>
                <p className={`font-display mt-2 text-4xl font-semibold leading-none md:text-5xl ${level.cls}`}>{level.label}</p>
                <p className="mt-3 text-sm text-muted">
                  Carteira <span className="font-mono text-fg">{shortAddress(data.address)}</span>, {formatUsd(data.portfolio.valueUsd)} em {data.portfolio.pricedAssets} ativo(s) com preço. Calculado às {formatTime(data.fetchedAt)}.
                </p>
              </div>
              <div className="flex gap-8">
                <Count label="Altos" value={data.summary.high} cls="text-down" />
                <Count label="Médios" value={data.summary.medium} cls="text-warn" />
                <Count label="Baixos" value={data.summary.low} cls="text-info" />
                <Count label="Informativos" value={data.summary.info} cls="text-fg" />
              </div>
            </div>
          </Card>

          {data.warnings.length > 0 && (
            <div className="mt-4 space-y-2">{data.warnings.map((w) => <Notice key={w}>{w}</Notice>)}</div>
          )}

          <div className="mt-6 space-y-3">
            {data.alerts.length === 0 && (
              <Notice tone="info">Nenhum alerta pelos critérios atuais. Isso não garante ausência de risco.</Notice>
            )}
            {data.alerts.map((a) => <AlertCard key={a.id} alert={a} />)}
          </div>

          {data.coverage.relevantAssetsWithoutLiquidityData > 0 && (
            <p className="mt-4 text-xs text-muted">
              {data.coverage.relevantAssetsWithoutLiquidityData} ativo(s) relevante(s) sem dado de volume: a regra de liquidez não pôde ser avaliada para eles.
            </p>
          )}
          <p className="mt-4 text-xs text-muted">{data.disclaimer}</p>
        </>
      )}
    </section>
  );
}

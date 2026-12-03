import { useWallet } from '../context/WalletContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getWalletRisks } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Notice, RefreshButton } from '../components/ui.jsx';
import AddressBar from '../components/AddressBar.jsx';
import AlertCard from '../components/AlertCard.jsx';
import { formatUsd, shortAddress, formatTime } from '../utils/format.js';

const LEVEL = {
  high: { label: 'Risco alto', cls: 'text-red-300' },
  medium: { label: 'Risco médio', cls: 'text-yellow-200' },
  low: { label: 'Risco baixo', cls: 'text-sky-300' },
  none: { label: 'Nenhum alerta', cls: 'text-neon' },
};

function Count({ label, value, cls }) {
  return (
    <div className="text-center">
      <p className={`text-xl font-semibold ${cls}`}>{value}</p>
      <p className="text-xs text-muted">{label}</p>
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
        description="Alertas calculados por regras sobre dados reais da carteira, cada um com indicador, valor, período e critério."
        actions={address && <RefreshButton onClick={reload} loading={loading} />}
      />
      <AddressBar />

      {!address && <Notice tone="info">Informe um endereço público ou conecte a Phantom para analisar os riscos.</Notice>}
      {address && loading && !data && <Loading label="Analisando a carteira…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted">Nível geral</p>
                <p className={`text-2xl font-semibold ${level.cls}`}>{level.label}</p>
                <p className="mt-1 text-xs text-muted">
                  Carteira <span className="font-mono">{shortAddress(data.address)}</span> · {formatUsd(data.portfolio.valueUsd)} em {data.portfolio.pricedAssets} ativo(s) com preço · {formatTime(data.fetchedAt)}
                </p>
              </div>
              <div className="flex gap-5">
                <Count label="Altos" value={data.summary.high} cls="text-red-300" />
                <Count label="Médios" value={data.summary.medium} cls="text-yellow-200" />
                <Count label="Baixos" value={data.summary.low} cls="text-sky-300" />
                <Count label="Info" value={data.summary.info} cls="text-muted" />
              </div>
            </div>
          </Card>

          {data.warnings.length > 0 && (
            <div className="mt-4 space-y-2">{data.warnings.map((w) => <Notice key={w}>{w}</Notice>)}</div>
          )}

          <div className="mt-4 space-y-3">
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

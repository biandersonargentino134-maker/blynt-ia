import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useWallet } from '../context/WalletContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getPortfolio } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Notice, Change, RefreshButton, CopyButton } from '../components/ui.jsx';
import { DonutChart, groupForChart } from '../components/charts.jsx';
import SimulatorCard from '../components/SimulatorCard.jsx';
import AddressBar from '../components/AddressBar.jsx';
import { formatUsd, formatPct, formatAmount, shortAddress, formatTime } from '../utils/format.js';

const INITIAL_ROWS = 15;

function PositionName({ p }) {
  if (p.type === 'SOL') return <span className="font-semibold">SOL <span className="ml-1 text-sm font-normal text-muted">Solana</span></span>;
  if (p.symbol) return <span className="font-semibold">{p.symbol} <span className="ml-1 text-sm font-normal text-muted">{p.name}</span></span>;
  return (
    <a
      href={`https://solscan.io/token/${p.mint}`}
      target="_blank"
      rel="noopener noreferrer"
      className="font-mono text-xs text-muted underline decoration-dotted hover:text-brand"
      title="Ver token no Solscan"
    >
      Token {shortAddress(p.mint)}
    </a>
  );
}

export default function Wallet() {
  const { address } = useWallet();
  const [showAll, setShowAll] = useState(false);
  const { data, error, loading, reload } = useAsync(address ? (signal) => getPortfolio(address, { signal }) : null, [address]);

  const positions = data?.positions ?? [];
  const visible = showAll ? positions : positions.slice(0, INITIAL_ROWS);

  return (
    <section className="mx-auto max-w-6xl">
      <PageHeader
        module="Módulo 02"
        title="Carteira"
        description="Quanto vale uma carteira Solana, como o dinheiro está distribuído e quanto depende de um só ativo. Preços da CoinGecko."
        actions={address && <RefreshButton onClick={reload} loading={loading} />}
      />
      <AddressBar />

      {!address && <Notice tone="info">Informe um endereço público ou conecte a Phantom para ver o portfólio.</Notice>}
      {address && loading && !data && <Loading label="Lendo a carteira na Solana e consultando preços…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <Card className="relative overflow-hidden p-6 md:p-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
                  Carteira <span className="font-mono text-fg">{shortAddress(data.address)}</span>
                  <CopyButton text={data.address} label="Copiar endereço" />
                </p>
                <p className="font-display mt-3 text-4xl font-semibold leading-none md:text-6xl">{formatUsd(data.totals.valueUsd)}</p>
                <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <Change value={data.totals.change24hPct} />
                  <span className="text-muted">em 24h (estimativa), só ativos com preço. Atualizado às {formatTime(data.fetchedAt)}.</span>
                </p>
              </div>
              <dl className="grid grid-cols-3 gap-6 text-sm md:gap-10">
                <div>
                  <dt className="text-muted">Ativos com preço</dt>
                  <dd className="font-display mt-1 text-2xl font-semibold">{data.totals.pricedAssets}</dd>
                  <dd className="text-xs text-muted">de {data.totals.tokensInWallet} tokens</dd>
                </div>
                <div>
                  <dt className="text-muted">Maior posição</dt>
                  <dd className="font-display mt-1 text-2xl font-semibold">{data.concentration ? formatPct(data.concentration.top1Pct, 1) : '—'}</dd>
                  <dd className="text-xs text-muted">do valor total</dd>
                </div>
                <div>
                  <dt className="text-muted">Concentração (HHI)</dt>
                  <dd className="font-display mt-1 text-2xl font-semibold">{data.concentration ? data.concentration.hhi.toLocaleString('pt-BR') : '—'}</dd>
                  <dd className="text-xs text-muted">0 a 10.000</dd>
                </div>
              </dl>
            </div>
          </Card>

          {data.warnings.length > 0 && (
            <div className="mt-4 space-y-2">
              {data.warnings.map((w) => <Notice key={w}>{w}</Notice>)}
            </div>
          )}

          {positions.length > 0 && (
            <Card className="mt-6 p-6">
              <h2 className="mb-5 text-xl font-semibold">Distribuição por ativo</h2>
              <DonutChart slices={groupForChart(positions)} centerLabel="Valor total" centerValue={formatUsd(data.totals.valueUsd)} />
            </Card>
          )}

          {positions.length === 0 ? (
            <div className="mt-6">
              <Notice tone="info">Esta carteira não tem ativos com preço na CoinGecko (ou está vazia).</Notice>
            </div>
          ) : (
            <div className="mt-10">
              <h2 className="mb-2 text-xl font-semibold">Posições</h2>
              <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                <table className="w-full min-w-[700px] text-[0.95rem]">
                  <thead>
                    <tr className="border-b border-line text-left text-sm text-muted">
                      <th className="py-3 pr-4 font-normal">Ativo</th>
                      <th className="py-3 pl-4 text-right font-normal">Quantidade</th>
                      <th className="py-3 pl-4 text-right font-normal">Preço</th>
                      <th className="py-3 pl-4 text-right font-normal">24h</th>
                      <th className="py-3 pl-4 text-right font-normal">Valor</th>
                      <th className="w-52 py-3 pl-6 font-normal">Peso na carteira</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((p) => (
                      <tr key={p.mint ?? 'SOL'} className="border-b border-line transition-colors hover:bg-surface">
                        <td className="py-4 pr-4"><PositionName p={p} /></td>
                        <td className="py-4 pl-4 text-right text-muted">{formatAmount(p.amount)}</td>
                        <td className="py-4 pl-4 text-right">{formatUsd(p.priceUsd)}</td>
                        <td className="py-4 pl-4 text-right"><Change value={p.change24hPct} /></td>
                        <td className="py-4 pl-4 text-right font-semibold">{formatUsd(p.valueUsd)}</td>
                        <td className="py-4 pl-6">
                          <div className="flex items-center gap-3">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                              <div className="h-full rounded-full bg-brand-fill" style={{ width: `${Math.min(100, p.sharePct)}%` }} />
                            </div>
                            <span className="w-14 text-right text-sm text-muted">{formatPct(p.sharePct, 1)}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {positions.length > INITIAL_ROWS && (
                <button
                  onClick={() => setShowAll((v) => !v)}
                  className="mt-3 text-sm font-medium text-brand hover:underline"
                >
                  {showAll ? 'Mostrar menos' : `Mostrar todas as ${positions.length} posições`}
                </button>
              )}
            </div>
          )}

          <p className="mt-4 text-xs text-muted">
            {data.totals.tokensWithoutPrice > 0 && `${data.totals.tokensWithoutPrice} token(s) sem preço na CoinGecko ficaram fora do valor total. `}
            {data.totals.nftLikeIgnored > 0 && `${data.totals.nftLikeIgnored} item(ns) tipo NFT ignorado(s). `}
            SOL e wSOL aparecem separados aqui; na análise de riscos são somados.
          </p>
          <div className="mt-4">
            <Link to="/risk" className="text-sm font-medium text-brand hover:underline">Ver os riscos desta carteira</Link>
          </div>

          {positions.length > 0 && <SimulatorCard address={data.address} positions={positions} />}
        </>
      )}
    </section>
  );
}

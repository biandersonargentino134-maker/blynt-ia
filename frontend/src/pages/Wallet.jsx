import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useWallet } from '../context/WalletContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { getPortfolio } from '../services/api.js';
import { PageHeader, Card, Stat, Loading, ErrorBox, Notice, Change, RefreshButton, CopyButton } from '../components/ui.jsx';
import { DonutChart, groupForChart } from '../components/charts.jsx';
import SimulatorCard from '../components/SimulatorCard.jsx';
import AddressBar from '../components/AddressBar.jsx';
import { formatUsd, formatPct, formatAmount, shortAddress, formatTime } from '../utils/format.js';

const INITIAL_ROWS = 15;

function PositionName({ p }) {
  if (p.type === 'SOL') return <span className="font-medium">SOL <span className="text-xs text-muted">Solana</span></span>;
  if (p.symbol) return <span className="font-medium">{p.symbol} <span className="text-xs text-muted">{p.name}</span></span>;
  return (
    <a
      href={`https://solscan.io/token/${p.mint}`}
      target="_blank"
      rel="noopener noreferrer"
      className="font-mono text-xs text-muted underline decoration-dotted hover:text-neon"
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
        description="Portfólio de uma carteira Solana: valor, distribuição e concentração, com preços da CoinGecko."
        actions={address && <RefreshButton onClick={reload} loading={loading} />}
      />
      <AddressBar />

      {!address && <Notice tone="info">Informe um endereço público ou conecte a Phantom para ver o portfólio.</Notice>}
      {address && loading && !data && <Loading label="Lendo a carteira na Solana e consultando preços…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <p className="mb-3 flex items-center gap-2 text-xs text-muted">
            <span>Carteira <span className="font-mono">{shortAddress(data.address)}</span> · atualizado às {formatTime(data.fetchedAt)}</span>
            <CopyButton text={data.address} label="Copiar endereço" />
          </p>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Valor total" value={formatUsd(data.totals.valueUsd)} hint="Apenas ativos com preço" />
            <Stat
              label="Variação 24h"
              value={formatPct(data.totals.change24hPct, 2, { sign: true })}
              tone={data.totals.change24hPct > 0 ? 'up' : data.totals.change24hPct < 0 ? 'down' : undefined}
              hint="Estimada"
            />
            <Stat label="Ativos com preço" value={data.totals.pricedAssets} hint={`${data.totals.tokensInWallet} tokens na carteira`} />
            <Stat
              label="Maior posição"
              value={data.concentration ? formatPct(data.concentration.top1Pct, 1) : '—'}
              hint={data.concentration ? `HHI ${data.concentration.hhi.toLocaleString('pt-BR')}` : 'Sem valor'}
            />
          </div>

          {data.warnings.length > 0 && (
            <div className="mt-4 space-y-2">
              {data.warnings.map((w) => <Notice key={w}>{w}</Notice>)}
            </div>
          )}

          {positions.length > 0 && (
            <Card className="mt-6 p-5">
              <h2 className="mb-4 text-sm font-semibold">Distribuição por ativo</h2>
              <DonutChart slices={groupForChart(positions)} centerLabel="Valor total" centerValue={formatUsd(data.totals.valueUsd)} />
            </Card>
          )}

          {positions.length === 0 ? (
            <div className="mt-6">
              <Notice tone="info">Esta carteira não tem ativos com preço na CoinGecko (ou está vazia).</Notice>
            </div>
          ) : (
            <Card className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                    <th className="px-4 py-3 font-medium">Ativo</th>
                    <th className="px-4 py-3 text-right font-medium">Quantidade</th>
                    <th className="px-4 py-3 text-right font-medium">Preço</th>
                    <th className="px-4 py-3 text-right font-medium">24h</th>
                    <th className="px-4 py-3 text-right font-medium">Valor</th>
                    <th className="w-48 px-4 py-3 font-medium">Participação</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p) => (
                    <tr key={p.mint ?? 'SOL'} className="border-b border-line last:border-0 hover:bg-surface-2">
                      <td className="px-4 py-3"><PositionName p={p} /></td>
                      <td className="px-4 py-3 text-right text-muted">{formatAmount(p.amount)}</td>
                      <td className="px-4 py-3 text-right">{formatUsd(p.priceUsd)}</td>
                      <td className="px-4 py-3 text-right"><Change value={p.change24hPct} /></td>
                      <td className="px-4 py-3 text-right font-medium">{formatUsd(p.valueUsd)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                            <div className="h-full rounded-full bg-neon" style={{ width: `${Math.min(100, p.sharePct)}%` }} />
                          </div>
                          <span className="w-14 text-right text-xs text-muted">{formatPct(p.sharePct, 1)}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {positions.length > INITIAL_ROWS && (
                <button
                  onClick={() => setShowAll((v) => !v)}
                  className="w-full border-t border-line px-4 py-3 text-sm text-muted hover:text-neon"
                >
                  {showAll ? 'Mostrar menos' : `Mostrar todas as ${positions.length} posições`}
                </button>
              )}
            </Card>
          )}

          <p className="mt-4 text-xs text-muted">
            {data.totals.tokensWithoutPrice > 0 && `${data.totals.tokensWithoutPrice} token(s) sem preço na CoinGecko ficaram fora do valor total. `}
            {data.totals.nftLikeIgnored > 0 && `${data.totals.nftLikeIgnored} item(ns) tipo NFT ignorado(s). `}
            SOL e wSOL aparecem separados aqui; na análise de riscos são somados.
          </p>
          <div className="mt-4">
            <Link to="/risk" className="text-sm text-neon hover:underline">Ver análise de riscos desta carteira →</Link>
          </div>

          {positions.length > 0 && <SimulatorCard address={data.address} positions={positions} />}
        </>
      )}
    </section>
  );
}

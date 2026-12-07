import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, ScanSearch } from 'lucide-react';
import { useAsync } from '../hooks/useAsync.js';
import { getSolanaRadar } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Notice, Change } from '../components/ui.jsx';
import { formatCompactUsd, formatPct, formatTime } from '../utils/format.js';

const KIND_TABS = [
  { kind: 'trending', label: 'Em alta' },
  { kind: 'new', label: 'Novas' },
];
const DURATIONS = [
  { value: '5m', label: '5 min' },
  { value: '1h', label: '1 hora' },
  { value: '6h', label: '6 horas' },
  { value: '24h', label: '24 horas' },
];

function LiquidityTag({ level }) {
  if (!level) return null;
  const cls = level === 'high' ? 'bg-down/15 text-down' : 'bg-warn/15 text-warn';
  const label = level === 'high' ? 'Liquidez muito baixa' : 'Liquidez baixa';
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

function PoolCard({ pool }) {
  const t = pool.baseToken;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {t?.imageUrl && <img src={t.imageUrl} alt="" className="h-9 w-9 flex-none rounded-full border border-line" />}
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {t?.symbol ?? 'Token'} <span className="font-normal text-muted">/ {pool.quoteToken?.symbol ?? '?'}</span>
            </p>
            <p className="text-xs text-muted">{pool.dexName ?? 'DEX desconhecida'}</p>
          </div>
        </div>
        <LiquidityTag level={pool.liquidityLevel} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm md:grid-cols-4">
        <div><dt className="text-xs text-muted">Preço</dt><dd className="mt-0.5 font-semibold">US$ {pool.priceUsd ?? '—'}</dd></div>
        <div><dt className="text-xs text-muted">Variação 24h</dt><dd className="mt-0.5"><Change value={pool.priceChange24hPct} /></dd></div>
        <div><dt className="text-xs text-muted">Liquidez</dt><dd className="mt-0.5 font-semibold">{formatCompactUsd(pool.liquidityUsd)}</dd></div>
        <div><dt className="text-xs text-muted">Volume 24h</dt><dd className="mt-0.5 font-semibold">{formatCompactUsd(pool.volume24hUsd)}</dd></div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-3 text-sm">
        {t?.mint && (
          <Link to={`/token?mint=${t.mint}`} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
            <ScanSearch size={14} /> Analisar no Raio-X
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
  const [kind, setKind] = useState('trending');
  const [duration, setDuration] = useState('24h');
  const { data, error, loading, reload } = useAsync((signal) => getSolanaRadar({ kind, duration }, { signal }), [kind, duration]);

  return (
    <section className="mx-auto max-w-4xl">
      <PageHeader
        module="Módulo 07"
        title="Radar Solana"
        description="Pools de liquidez em alta ou recém-criadas na Solana, direto do GeckoTerminal/CoinGecko — um ponto de partida pra descobrir o que está sendo negociado agora, antes de abrir o Raio-X num token específico."
      />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-1 rounded-lg border border-line p-1">
          {KIND_TABS.map((t) => (
            <button
              key={t.kind}
              onClick={() => setKind(t.kind)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${kind === t.kind ? 'bg-brand-fill text-brand-ink' : 'text-muted hover:text-fg'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {kind === 'trending' && (
          <select
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            className="rounded-lg border border-line bg-bg px-3 py-1.5 text-sm outline-none focus:border-brand"
            aria-label="Janela de tempo do ranking"
          >
            {DURATIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        )}
      </div>

      {loading && !data && <Loading label="Consultando pools na Solana…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          {kind === 'new' && (
            <Notice tone="info">
              Pools criadas nas últimas ~48h tendem a ter pouquíssima liquidez e poucos (ou nenhum) holders — isso é esperado, não é necessariamente um problema, mas peça redobrada atenção antes de negociar.
            </Notice>
          )}
          <div className="mt-4 space-y-4">
            {data.pools.length === 0 && <Notice tone="info">Nenhuma pool encontrada agora.</Notice>}
            {data.pools.map((p) => <PoolCard key={p.poolAddress} pool={p} />)}
          </div>
          <p className="mt-4 text-xs text-muted">Atualizado às {formatTime(data.fetchedAt)}. {data.disclaimer}</p>
        </>
      )}
    </section>
  );
}

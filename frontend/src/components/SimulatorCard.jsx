import { useMemo, useState } from 'react';
import { Card, Notice, BUTTON_PRIMARY } from './ui.jsx';
import { SeverityBadge } from './AlertCard.jsx';
import { simulateSwap, ApiError } from '../services/api.js';
import { formatUsd, formatPct, shortAddress } from '../utils/format.js';

// IDs da CoinGecko sugeridos para simular entrar num ativo que a carteira ainda não tem.
const NEW_ASSET_PRESETS = [
  { id: 'usd-coin', label: 'USDC' },
  { id: 'tether', label: 'USDT' },
  { id: 'bonk', label: 'BONK' },
  { id: 'jupiter-exchange-solana', label: 'JUP' },
  { id: 'raydium', label: 'RAY' },
  { id: 'bitcoin', label: 'Bitcoin' },
];

function assetKey(p) {
  return p.type === 'SOL' ? 'SOL' : p.mint;
}
function assetLabel(p) {
  if (p.type === 'SOL') return 'SOL';
  return p.symbol ?? `Token ${shortAddress(p.mint)}`;
}

function ConcentrationRow({ data }) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-4">
      <div>
        <dt className="text-sm text-muted">Maior posição{data.concentration ? ` (${data.concentration.symbol})` : ''}</dt>
        <dd className="font-display mt-1 text-3xl font-semibold leading-none">{data.concentration ? formatPct(data.concentration.pct, 1) : '—'}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted">Concentração (HHI)</dt>
        <dd className="font-display mt-1 text-3xl font-semibold leading-none">{data.hhi.toLocaleString('pt-BR')}</dd>
      </div>
    </dl>
  );
}

const REAL_QUOTE_REASONS = {
  NO_MINT_FOR_FROM: 'Não foi possível identificar o token de origem on-chain.',
  NO_MINT_FOR_TO: 'O ativo de destino não tem um mint Solana conhecido (só existe como ID da CoinGecko), então não dá pra cotar na Jupiter.',
  SAME_MINT: 'Origem e destino são o mesmo token on-chain.',
  ZERO_AMOUNT: 'O valor a trocar ficou zerado.',
  DECIMALS_UNAVAILABLE: 'Não foi possível ler as casas decimais do token na blockchain agora.',
  PRICE_UNAVAILABLE: 'Não foi possível obter um preço atual para calcular a quantidade de tokens.',
  TIMEOUT: 'A Jupiter demorou demais para responder.',
  NETWORK: 'Não foi possível conectar à Jupiter agora.',
  RATE_LIMITED: 'Limite de requisições da Jupiter atingido. Tente de novo em instantes.',
  NO_ROUTE: 'Não há rota de swap entre esses dois ativos na Jupiter agora (pode ser falta de liquidez).',
  UPSTREAM_STATUS: 'A Jupiter respondeu com erro.',
  BAD_RESPONSE: 'Resposta inesperada da Jupiter.',
  UPSTREAM_ERROR: 'Erro inesperado ao consultar a Jupiter.',
};

function tokenAmountFmt(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 6 });
}

function RealQuoteBlock({ realQuote, fromSymbol, toSymbol }) {
  if (!realQuote) return null;
  if (!realQuote.available) {
    return (
      <div className="mt-4 rounded-xl border border-line bg-surface-2 p-4 text-sm text-muted">
        <span className="font-medium text-fg">Cotação real (Jupiter): </span>
        {REAL_QUOTE_REASONS[realQuote.reason] ?? 'Indisponível agora.'}
      </div>
    );
  }
  const q = realQuote.quote;
  return (
    <div className="mt-4 rounded-xl border border-brand/40 bg-brand/5 p-4">
      <h3 className="text-sm font-semibold">Cotação real agora (Jupiter)</h3>
      <p className="mt-1 text-sm">
        {tokenAmountFmt(q.inAmountTokens)} {fromSymbol} → <span className="font-medium">{tokenAmountFmt(q.outAmountTokens)} {toSymbol}</span>
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-3">
        <div><dt>Impacto no preço</dt><dd className="text-fg">{q.priceImpactPct !== null ? formatPct(q.priceImpactPct * 100, 2) : '—'}</dd></div>
        <div><dt>Slippage máx.</dt><dd className="text-fg">{(q.slippageBps / 100).toFixed(2)}%</dd></div>
        <div><dt>Rota</dt><dd className="text-fg">{q.route?.length ? q.route.map((s) => s.dex).filter(Boolean).join(' + ') : '—'}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-muted">Preço de referência agregando DEXes da Solana no momento da consulta. Não é uma transação nem uma garantia de execução.</p>
    </div>
  );
}

function AlertsMini({ alerts }) {
  if (alerts.length === 0) return <p className="mt-4 text-sm text-muted">Nenhum alerta pelos critérios atuais.</p>;
  return (
    <ul className="mt-4 space-y-2">
      {alerts.map((a) => (
        <li key={a.id} className="rounded-lg bg-surface-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">{a.title}</span>
            <SeverityBadge severity={a.severity} />
          </div>
          <p className="mt-1 text-xs text-muted">{a.description}</p>
        </li>
      ))}
    </ul>
  );
}

export default function SimulatorCard({ address, positions }) {
  const sorted = useMemo(() => [...positions].sort((a, b) => b.valueUsd - a.valueUsd), [positions]);
  const [fromKey, setFromKey] = useState(sorted[0] ? assetKey(sorted[0]) : '');
  const [toMode, setToMode] = useState('new'); // 'wallet' | 'new'
  const [toWalletKey, setToWalletKey] = useState('');
  const [toCustomId, setToCustomId] = useState('usd-coin');
  const [percent, setPercent] = useState(30);
  const [realQuote, setRealQuote] = useState(false);
  const [state, setState] = useState({ loading: false, error: null, data: null });

  const toWalletOptions = sorted.filter((p) => assetKey(p) !== fromKey);
  const to = toMode === 'wallet' ? toWalletKey || (toWalletOptions[0] ? assetKey(toWalletOptions[0]) : '') : toCustomId.trim().toLowerCase();

  async function onSubmit(e) {
    e.preventDefault();
    if (!fromKey || !to) return;
    setState({ loading: true, error: null, data: null });
    try {
      const data = await simulateSwap(address, { from: fromKey, to, percent, realQuote });
      setState({ loading: false, error: null, data });
    } catch (err) {
      setState({ loading: false, error: err instanceof ApiError ? err : new ApiError('Falha inesperada ao simular.'), data: null });
    }
  }

  if (sorted.length === 0) return null;

  return (
    <Card className="mt-10 p-6">
      <h2 className="text-xl font-semibold">E se eu trocasse?</h2>
      <p className="mt-1 max-w-[62ch] text-sm text-muted">
        Simule trocar parte de um ativo por outro e veja como mudariam a concentração e os alertas de risco. Nada é executado: nenhuma transação é feita.
      </p>

      <form onSubmit={onSubmit} className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_auto]">
        <label className="text-sm">
          <span className="mb-1 block text-sm text-muted">Reduzir</span>
          <select
            value={fromKey}
            onChange={(e) => setFromKey(e.target.value)}
            className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-brand"
          >
            {sorted.map((p) => (
              <option key={assetKey(p)} value={assetKey(p)}>{assetLabel(p)} ({formatUsd(p.valueUsd)})</option>
            ))}
          </select>
        </label>

        <div className="text-sm">
          <span className="mb-1 flex items-center gap-3 text-sm text-muted">
            Aumentar
            <span className="flex gap-0.5 rounded-lg border border-line p-0.5 text-xs">
              <button type="button" onClick={() => setToMode('wallet')} className={`rounded-md px-2 py-0.5 ${toMode === 'wallet' ? 'bg-brand-fill text-brand-ink' : 'hover:text-fg'}`} disabled={toWalletOptions.length === 0}>
                Já tenho
              </button>
              <button type="button" onClick={() => setToMode('new')} className={`rounded-md px-2 py-0.5 ${toMode === 'new' ? 'bg-brand-fill text-brand-ink' : 'hover:text-fg'}`}>
                Novo ativo
              </button>
            </span>
          </span>
          {toMode === 'wallet' ? (
            <select
              value={toWalletKey || (toWalletOptions[0] ? assetKey(toWalletOptions[0]) : '')}
              onChange={(e) => setToWalletKey(e.target.value)}
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-brand"
            >
              {toWalletOptions.map((p) => (
                <option key={assetKey(p)} value={assetKey(p)}>{assetLabel(p)} ({formatUsd(p.valueUsd)})</option>
              ))}
            </select>
          ) : (
            <>
              <input
                value={toCustomId}
                onChange={(e) => setToCustomId(e.target.value)}
                placeholder='ID da CoinGecko, ex.: "usd-coin"'
                className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-brand"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {NEW_ASSET_PRESETS.map((p) => (
                  <button
                    key={p.id} type="button" onClick={() => setToCustomId(p.id)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs ${toCustomId === p.id ? 'border-brand bg-brand/15 text-fg' : 'border-line text-muted hover:text-fg'}`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="text-sm md:w-36">
          <span className="mb-1 block text-sm text-muted">Quanto: <span className="font-semibold text-fg">{percent}%</span></span>
          <input
            type="range" min="1" max="100" value={percent}
            onChange={(e) => setPercent(Number(e.target.value))}
            className="w-full accent-brand"
          />
          <button
            type="submit" disabled={state.loading || !fromKey || !to || fromKey === to}
            className={`${BUTTON_PRIMARY} mt-3 w-full disabled:cursor-not-allowed`}
          >
            {state.loading ? 'Simulando…' : 'Simular'}
          </button>
        </div>
      </form>

      <label className="mt-3 flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" checked={realQuote} onChange={(e) => setRealQuote(e.target.checked)} className="accent-brand" />
        Também buscar a cotação real desse swap agora (via Jupiter, agregando DEXes da Solana)
      </label>

      {fromKey === to && <p className="mt-2 text-sm text-warn">O ativo de origem e o de destino não podem ser o mesmo.</p>}
      {state.error && <div className="mt-4"><Notice>{state.error.message}</Notice></div>}

      {state.data && (
        <div className="mt-6 border-t border-line pt-5">
          <p>
            Trocar <span className="font-medium">{formatPct(state.data.swap.percent, 0)}</span> de{' '}
            <span className="font-medium">{state.data.swap.from.symbol}</span> ({formatUsd(state.data.swap.amountUsd)}) por{' '}
            <span className="font-medium">{state.data.swap.to.symbol}</span>
            {state.data.swap.to.isNew && <span className="text-xs text-muted"> (ativo novo na carteira)</span>}
          </p>

          <RealQuoteBlock realQuote={state.data.realQuote} fromSymbol={state.data.swap.from.symbol} toSymbol={state.data.swap.to.symbol} />

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-4">
              <h3 className="text-base font-semibold text-muted">Hoje</h3>
              <ConcentrationRow data={state.data.before} />
              <AlertsMini alerts={state.data.before.alerts} />
            </div>
            <div className="rounded-xl border-2 border-brand/60 bg-brand/5 p-4">
              <h3 className="text-base font-semibold">Depois da troca (simulado)</h3>
              <ConcentrationRow data={state.data.after} />
              <AlertsMini alerts={state.data.after.alerts} />
            </div>
          </div>

          <p className="mt-4 text-xs text-muted">{state.data.disclaimer}</p>
        </div>
      )}
    </Card>
  );
}

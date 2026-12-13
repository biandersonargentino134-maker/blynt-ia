import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../hooks/useAsync.js';
import { getPrices } from '../services/api.js';
import { formatPct } from '../utils/format.js';

const CAP_PCT = 8; // variação a partir da qual a cor fica no máximo
const MAX_MIX = 82; // intensidade máxima da cor
const INK_FROM = 38; // a partir dessa intensidade o texto troca para a cor de contraste do tom
const REFRESH_MS = 120000;

// Cor do segmento: escala divergente (queda ← neutro → alta), calculada com color-mix sobre os
// tokens do tema, então funciona no claro e no escuro sem cores fixas.
function styleFor(change) {
  if (change === null || change === undefined) return { background: 'var(--color-surface-2)' };
  const strength = Math.round((Math.min(Math.abs(change), CAP_PCT) / CAP_PCT) * MAX_MIX);
  const up = change >= 0;
  const tone = up ? 'var(--color-up)' : 'var(--color-down)';
  return {
    background: `color-mix(in oklab, ${tone} ${strength}%, var(--color-surface-2))`,
    color: strength >= INK_FROM ? (up ? 'var(--color-on-up)' : 'var(--color-on-down)') : undefined,
  };
}

// Largura proporcional à raiz do market cap: o Bitcoin aparece maior sem esmagar os outros.
function weightFor(asset) {
  return asset.marketCapUsd ? Math.sqrt(asset.marketCapUsd) : 1;
}

export default function MarketSpectrum() {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useAsync((signal) => getPrices(null, { signal }), []);

  useEffect(() => {
    const id = setInterval(reload, REFRESH_MS);
    return () => clearInterval(id);
  }, [reload]);

  if (error) return null; // a página Mercado já mostra o erro em detalhe; aqui só some

  const assets = data?.data ?? [];
  const total = assets.reduce((s, a) => s + weightFor(a), 0) || 1;

  return (
    <div className="border-b border-line bg-surface/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-stretch gap-3 px-4 md:px-8">
        <Link
          to="/"
          className="flex shrink-0 flex-col justify-center py-2 pr-1 text-xs leading-tight text-muted transition-colors hover:text-fg"
          title={t('marketSpectrum.viewFull')}
        >
          <span className="font-display text-sm font-semibold text-fg">{t('nav.market.label')}</span>
          <span>{t('marketSpectrum.change24h')}</span>
        </Link>
        <ul className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-2.5" aria-label={t('marketSpectrum.listAria')}>
          {loading && assets.length === 0 &&
            Array.from({ length: 8 }, (_, i) => (
              <li key={i} className="h-14 min-w-24 flex-1 animate-pulse rounded-lg bg-surface-2" />
            ))}
          {assets.map((a) => {
            const up = (a.change24hPct ?? 0) >= 0;
            const flat = a.change24hPct !== null && Math.abs(a.change24hPct) < 0.05; // arredonda para 0,0%
            return (
              <li
                key={a.id}
                className="flex h-14 min-w-24 flex-col justify-center rounded-lg px-3 transition-[transform,background-color,color] duration-300 ease-out hover:z-10 hover:scale-[1.05] hover:shadow-[0_6px_18px_-8px_rgba(0,0,0,0.5)]"
                style={{ flexGrow: weightFor(a) / total, flexBasis: 0, ...styleFor(a.change24hPct) }}
                aria-label={
                  a.change24hPct === null
                    ? t('marketSpectrum.pillAriaNoData', { name: a.name })
                    : t('marketSpectrum.pillAria', { name: a.name, value: formatPct(a.change24hPct, 2, { sign: true }) })
                }
              >
                <span className="text-[11px] font-semibold uppercase leading-none tracking-wide opacity-80">{a.symbol}</span>
                <span className="font-display mt-1 whitespace-nowrap text-lg font-semibold leading-none">
                  {a.change24hPct === null ? '—' : (
                    <>{!flat && <span aria-hidden="true" className="mr-1 text-[0.6em] align-middle">{up ? '▲' : '▼'}</span>}{formatPct(Math.abs(a.change24hPct), 1)}</>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

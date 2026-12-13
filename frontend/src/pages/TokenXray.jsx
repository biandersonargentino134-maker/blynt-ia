import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAsync } from '../hooks/useAsync.js';
import { getTokenXray } from '../services/api.js';
import { PageHeader, Card, Loading, ErrorBox, Notice, BUTTON_PRIMARY, CopyButton } from '../components/ui.jsx';
import AlertCard from '../components/AlertCard.jsx';
import { formatUsd, formatCompactUsd, formatPct, formatAmount, shortAddress, looksLikeSolanaAddress } from '../utils/format.js';

function MintForm({ onSubmit, loading, initialValue }) {
  const { t } = useTranslation();
  const [input, setInput] = useState(initialValue ?? '');
  const [error, setError] = useState('');

  function submit(e) {
    e.preventDefault();
    const value = input.trim();
    if (!looksLikeSolanaAddress(value)) {
      setError(t('tokenXray.invalidAddress'));
      return;
    }
    setError('');
    onSubmit(value);
  }

  return (
    <Card className="mb-6 p-4">
      <form onSubmit={submit} className="flex flex-col gap-3 md:flex-row">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('tokenXray.inputPlaceholder')}
          aria-label={t('tokenXray.inputAria')}
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 font-mono text-sm outline-none placeholder:font-sans placeholder:text-muted focus:border-brand"
        />
        <button type="submit" disabled={loading} className={BUTTON_PRIMARY}>
          {loading ? t('tokenXray.analyzing') : t('tokenXray.analyze')}
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-down" role="alert">{error}</p>}
      <p className="mt-2 text-xs text-muted">{t('tokenXray.formHint')}</p>
    </Card>
  );
}

function SecurityRow({ label, ok, okLabel, badLabel, unknownLabel }) {
  const { t } = useTranslation();
  const cls = ok === null ? 'text-muted' : ok ? 'text-up' : 'text-down';
  const text = ok === null ? (unknownLabel ?? t('tokenXray.notVerified')) : ok ? okLabel : badLabel;
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="text-sm text-muted">{label}</span>
      <span className={`text-sm font-semibold ${cls}`}>{text}</span>
    </div>
  );
}

function HolderRow({ h }) {
  return (
    <tr className="border-b border-line">
      <td className="py-2 pr-4 text-muted">#{h.rank}</td>
      <td className="py-2 pr-4">
        {h.explorerUrl ? (
          <a href={h.explorerUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-xs underline decoration-dotted hover:text-brand">
            {h.label ?? shortAddress(h.address)}
            <ExternalLink size={12} />
          </a>
        ) : (
          <span className="font-mono text-xs">{h.label ?? shortAddress(h.address)}</span>
        )}
      </td>
      <td className="py-2 pr-4 text-right">{formatPct(h.pct, 2)}</td>
      <td className="py-2 text-right text-muted">{h.valueUsd !== null ? formatCompactUsd(h.valueUsd) : '—'}</td>
    </tr>
  );
}

export default function TokenXray() {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();
  const fromUrl = searchParams.get('mint') ?? '';
  const [mint, setMint] = useState(looksLikeSolanaAddress(fromUrl) ? fromUrl : '');
  // Os textos dos alertas vêm prontos do backend no idioma atual: recarrega ao trocar o idioma.
  const { data, error, loading, reload } = useAsync(mint ? (signal) => getTokenXray(mint, { signal }) : null, [mint, i18n.language]);

  // Se o link mudar o mint (ex.: vindo do Radar), analisa o novo token automaticamente.
  useEffect(() => {
    if (looksLikeSolanaAddress(fromUrl) && fromUrl !== mint) setMint(fromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromUrl]);

  function onSubmit(value) {
    if (value === mint) reload();
    else setMint(value);
  }

  const id = data?.identity;
  const sec = data?.security;
  const hold = data?.holders;
  const mkt = data?.market;
  const mintChecked = data?.dataAvailability?.mintCheck ?? false;

  return (
    <section className="mx-auto max-w-4xl">
      <PageHeader
        title={t('tokenXray.title')}
        description={t('tokenXray.description')}
      />
      <MintForm key={mint} onSubmit={onSubmit} loading={loading} initialValue={mint} />

      {!mint && <Notice tone="info">{t('tokenXray.pasteToStart')}</Notice>}
      {mint && loading && !data && <Loading label={t('tokenXray.loadingLabel')} />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <>
          <Card className="p-6 md:p-8">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="flex min-w-0 items-center gap-4">
                {id?.imageUrl && (
                  <img src={id.imageUrl} alt="" className="h-12 w-12 flex-none rounded-full border border-line" />
                )}
                <div className="min-w-0">
                  <p className="font-display truncate text-2xl font-semibold">
                    {id?.symbol ?? t('tokenXray.genericToken')} {id?.name && <span className="text-base font-normal text-muted">{id.name}</span>}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                    <span className="font-mono text-fg">{shortAddress(data.mint)}</span>
                    <CopyButton text={data.mint} label={t('tokenXray.copyMint')} />
                    <a href={`https://solscan.io/token/${data.mint}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline decoration-dotted hover:text-brand">
                      Solscan <ExternalLink size={12} />
                    </a>
                  </p>
                </div>
              </div>
              {sec?.gtScore !== null && sec?.gtScore !== undefined && (
                <div className="text-right">
                  <p className="text-xs text-muted">{t('tokenXray.gtScore')}</p>
                  <p className="font-display text-2xl font-semibold">{sec.gtScore}/100</p>
                </div>
              )}
            </div>
            {id?.description && <p className="mt-4 text-sm text-muted">{id.description}</p>}
          </Card>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <Card className="p-6">
              <h2 className="mb-2 text-lg font-semibold">{t('tokenXray.onchainSecurity')}</h2>
              <div className="divide-y divide-line">
                <SecurityRow label={t('tokenXray.mintAuthority')} ok={!mintChecked ? null : !sec?.mintAuthority} okLabel={t('tokenXray.revoked')} badLabel={t('tokenXray.active')} />
                <SecurityRow label={t('tokenXray.freezeAuthority')} ok={!mintChecked ? null : !sec?.freezeAuthority} okLabel={t('tokenXray.revoked')} badLabel={t('tokenXray.active')} />
                <SecurityRow label={t('tokenXray.possibleHoneypot')} ok={sec?.isHoneypot === null ? null : !sec?.isHoneypot} okLabel={t('tokenXray.noSign')} badLabel={t('tokenXray.suspicious')} unknownLabel={t('tokenXray.unknown')} />
                <SecurityRow label={t('tokenXray.verifiedByCoinGecko')} ok={sec?.gtVerified ?? null} okLabel={t('common.yes')} badLabel={t('common.no')} unknownLabel={t('tokenXray.notReported')} />
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="mb-2 text-lg font-semibold">{t('tokenXray.market')}</h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                <div><dt className="text-muted">{t('tokenXray.price')}</dt><dd className="mt-0.5 font-semibold">{formatUsd(mkt?.priceUsd)}</dd></div>
                <div><dt className="text-muted">{t('tokenXray.marketCap')}</dt><dd className="mt-0.5 font-semibold">{mkt?.marketCapUsd !== null ? formatCompactUsd(mkt?.marketCapUsd) : '—'}</dd></div>
                <div><dt className="text-muted">{t('tokenXray.fdv')}</dt><dd className="mt-0.5 font-semibold">{formatCompactUsd(mkt?.fdvUsd)}</dd></div>
                <div><dt className="text-muted">{t('tokenXray.volume24h')}</dt><dd className="mt-0.5 font-semibold">{formatCompactUsd(mkt?.volume24hUsd)}</dd></div>
                <div><dt className="text-muted">{t('tokenXray.liquidity')}</dt><dd className="mt-0.5 font-semibold">{formatCompactUsd(mkt?.totalReserveUsd)}</dd></div>
                <div><dt className="text-muted">{t('tokenXray.totalSupply')}</dt><dd className="mt-0.5 font-semibold">{mkt?.totalSupply ? formatAmount(mkt.totalSupply) : '—'}</dd></div>
              </dl>
            </Card>
          </div>

          <Card className="mt-6 p-6">
            <h2 className="mb-4 text-lg font-semibold">{t('tokenXray.holderDistribution')}</h2>
            {hold?.top10Pct !== null && hold?.top10Pct !== undefined ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-brand-fill" style={{ width: `${Math.min(100, hold.top10Pct)}%` }} />
                  </div>
                  <span className="w-32 text-right text-sm text-muted">{t('tokenXray.top10Pct', { pct: formatPct(hold.top10Pct, 1) })}</span>
                </div>
                <p className="mt-2 text-xs text-muted">
                  {hold.count ? t('tokenXray.holderCount', { count: hold.count.toLocaleString('pt-BR') }) + ' ' : ''}
                  {hold.developerHoldingPct !== null && t('tokenXray.developerHolding', { pct: formatPct(hold.developerHoldingPct, 1) })}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted">{t('tokenXray.holderDataUnavailable')}</p>
            )}

            {hold?.list?.length > 0 && (
              <div className="mt-5 -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
                <table className="w-full min-w-[480px] text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="py-2 pr-4 font-normal">#</th>
                      <th className="py-2 pr-4 font-normal">{t('tokenXray.address')}</th>
                      <th className="py-2 pr-4 text-right font-normal">{t('tokenXray.pctOfSupply')}</th>
                      <th className="py-2 text-right font-normal">{t('tokenXray.value')}</th>
                    </tr>
                  </thead>
                  <tbody>{hold.list.map((h) => <HolderRow key={h.rank ?? h.address} h={h} />)}</tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="mt-8 space-y-3">
            <h2 className="text-lg font-semibold">{t('tokenXray.alerts')}</h2>
            {data.alerts.length === 0 && <Notice tone="info">{t('risk.noAlerts')}</Notice>}
            {data.alerts.map((a) => <AlertCard key={a.id} alert={a} />)}
          </div>

          <p className="mt-4 text-xs text-muted">{data.disclaimer}</p>
        </>
      )}
    </section>
  );
}

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatPct } from '../utils/format.js';
import { translateApiError } from '../utils/errors.js';

export function Card({ children, className = '' }) {
  return <div className={`rounded-2xl border border-line bg-surface ${className}`}>{children}</div>;
}

// "module" continua aceito por compatibilidade, mas não é mais exibido (sem rótulo "MÓDULO 0X").
// eslint-disable-next-line no-unused-vars
export function PageHeader({ module, title, description, actions }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold md:text-[2.5rem] md:leading-[1.1]">{title}</h1>
        {description && <p className="mt-2 max-w-[62ch] text-[0.95rem] text-muted">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Stat({ label, value, hint, tone }) {
  const toneClass = tone === 'up' ? 'text-up' : tone === 'down' ? 'text-down' : '';
  return (
    <Card className="p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`font-display mt-1 whitespace-nowrap text-2xl font-semibold md:text-[1.7rem] ${toneClass}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

export function Loading({ label }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-6 text-sm text-muted" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-brand" />
      {label ?? t('common.loading')}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-2xl border border-down/40 bg-down/5 p-5" role="alert">
      <p className="font-medium text-down">{t('common.loadErrorTitle')}</p>
      <p className="mt-1 text-sm text-muted">{error ? translateApiError(t, error) : t('errors.UNKNOWN')}</p>
      {onRetry && (
        <button onClick={onRetry} className={`${BUTTON_SECONDARY} mt-3`}>
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}

export function Notice({ children, tone = 'warn' }) {
  const styles = tone === 'warn' ? 'border-warn/40 bg-warn/10' : 'border-line bg-surface text-muted';
  return <div className={`rounded-xl border p-4 text-sm ${styles}`}>{children}</div>;
}

// Variação: seta + valor absoluto, colorido. A seta garante leitura sem depender da cor.
export function Change({ value, digits = 2 }) {
  const { t } = useTranslation();
  if (value === null || value === undefined) return <span className="text-muted">—</span>;
  if (value === 0) return <span className="text-muted">{formatPct(0, digits)}</span>;
  const up = value > 0;
  return (
    <span className={`whitespace-nowrap ${up ? 'text-up' : 'text-down'}`}>
      <span aria-hidden="true" className="mr-1 text-[0.7em]">{up ? '▲' : '▼'}</span>
      <span className="sr-only">{up ? t('common.upBy') : t('common.downBy')}</span>
      {formatPct(Math.abs(value), digits)}
    </span>
  );
}

// Transição + microinteração compartilhadas por todos os botões: leve "levantada" com glow no
// hover, "afundada" no clique (active) — dá sensação tátil sem exagerar. disabled nunca reage.
const BUTTON_BASE =
  'transition-all duration-200 ease-out disabled:pointer-events-none disabled:opacity-50 disabled:hover:translate-y-0 disabled:hover:shadow-none';

export const BUTTON_SECONDARY =
  `${BUTTON_BASE} rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:-translate-y-0.5 hover:border-brand hover:text-fg hover:shadow-[0_0_14px_-6px_var(--color-brand)] active:translate-y-0 active:scale-[0.97]`;
export const BUTTON_PRIMARY =
  `${BUTTON_BASE} rounded-lg bg-brand-fill px-4 py-2 text-sm font-semibold text-brand-ink hover:-translate-y-0.5 hover:shadow-[0_0_22px_-4px_var(--color-brand)] hover:brightness-110 active:translate-y-0 active:scale-[0.98] active:shadow-none`;

export function RefreshButton({ onClick, loading }) {
  const { t } = useTranslation();
  return (
    <button onClick={onClick} disabled={loading} className={BUTTON_SECONDARY}>
      {loading ? t('common.refreshing') : t('common.refresh')}
    </button>
  );
}

export function CopyButton({ text, label }) {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      // área de transferência indisponível
    }
  }
  return (
    <button
      onClick={copy}
      className="rounded-md border border-line px-2 py-0.5 text-xs text-muted transition-all duration-200 ease-out hover:border-brand hover:text-fg hover:shadow-[0_0_10px_-5px_var(--color-brand)] active:scale-95"
    >
      {done ? t('common.copied') : (label ?? t('common.copy'))}
    </button>
  );
}

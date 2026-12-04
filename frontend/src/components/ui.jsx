import { useState } from 'react';
import { formatPct } from '../utils/format.js';

export function Card({ children, className = '' }) {
  return <div className={`rounded-xl border border-line bg-surface ${className}`}>{children}</div>;
}

export function PageHeader({ module, title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="mb-1 text-xs uppercase tracking-widest text-neon">{module}</p>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Stat({ label, value, hint, tone }) {
  const toneClass = tone === 'up' ? 'text-neon' : tone === 'down' ? 'text-red-400' : '';
  return (
    <Card className="p-4">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-1 whitespace-nowrap text-xl font-semibold md:text-2xl ${toneClass}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

export function Loading({ label = 'Carregando dados reais…' }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-6 text-sm text-muted" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-neon" />
      {label}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="rounded-xl border border-red-500/40 bg-red-500/5 p-5" role="alert">
      <p className="font-medium text-red-300">Não foi possível carregar os dados</p>
      <p className="mt-1 text-sm text-muted">{error?.message ?? 'Erro desconhecido.'}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-3 rounded-lg border border-line px-3 py-1.5 text-sm hover:border-neon hover:text-neon">
          Tentar novamente
        </button>
      )}
    </div>
  );
}

export function Notice({ children, tone = 'warn' }) {
  const styles = tone === 'warn' ? 'border-yellow-500/40 bg-yellow-500/5 text-yellow-200' : 'border-line bg-surface text-muted';
  return <div className={`rounded-xl border p-4 text-sm ${styles}`}>{children}</div>;
}

export function Change({ value, digits = 2 }) {
  if (value === null || value === undefined) return <span className="text-muted">—</span>;
  const cls = value > 0 ? 'text-neon' : value < 0 ? 'text-red-400' : 'text-muted';
  return <span className={cls}>{formatPct(value, digits, { sign: true })}</span>;
}

export function RefreshButton({ onClick, loading }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:border-neon hover:text-neon disabled:opacity-50"
    >
      {loading ? 'Atualizando…' : 'Atualizar'}
    </button>
  );
}

export function CopyButton({ text, label = 'Copiar' }) {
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
    <button onClick={copy} className="rounded border border-line px-2 py-0.5 text-xs text-muted hover:border-neon hover:text-neon">
      {done ? 'Copiado' : label}
    </button>
  );
}

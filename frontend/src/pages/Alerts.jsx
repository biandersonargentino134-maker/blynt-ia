import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMonitor } from '../context/MonitorContext.jsx';
import { useWallet } from '../context/WalletContext.jsx';
import { PageHeader, Card, Notice } from '../components/ui.jsx';
import { SeverityBadge } from '../components/AlertCard.jsx';
import { INTERVAL_OPTIONS } from '../utils/monitorStorage.js';
import { formatDateTime, formatTime, shortAddress } from '../utils/format.js';
import { explainAlert, ApiError } from '../services/api.js';

const SEVERITY_OPTIONS = [
  { value: 'high', label: 'Somente altos' },
  { value: 'medium', label: 'Médios e altos' },
  { value: 'low', label: 'Baixos, médios e altos' },
  { value: 'info', label: 'Todos (inclui informativos)' },
];

const EVENT = {
  NEW: { label: 'Novo alerta', cls: 'border-red-500/40 text-red-300' },
  SEVERITY_UP: { label: 'Agravou', cls: 'border-red-500/40 text-red-300' },
  SEVERITY_DOWN: { label: 'Melhorou', cls: 'border-sky-500/40 text-sky-300' },
  RESOLVED: { label: 'Resolvido', cls: 'border-neon/40 text-neon' },
  BASELINE: { label: 'Início', cls: 'border-line text-muted' },
};
const SEV_LABEL = { high: 'alta', medium: 'média', low: 'baixa', info: 'informativa' };

function Toggle({ checked, onChange, label, id }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-3 text-sm">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-6 w-11 rounded-full border border-line bg-surface-2 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-muted after:transition-all peer-checked:border-neon peer-checked:bg-neon/20 peer-checked:after:translate-x-5 peer-checked:after:bg-neon peer-focus-visible:ring-2 peer-focus-visible:ring-neon" />
      {label}
    </label>
  );
}

// Explicável só quando dá pra montar um alerta estruturado completo (indicator/threshold/criterion
// vieram junto no snapshot) e o evento é um alerta novo ou que piorou — não faz sentido "explicar"
// um alerta resolvido ou a linha de base inicial.
function canExplain(entry) {
  return (entry.type === 'NEW' || entry.type === 'SEVERITY_UP') && entry.indicator && entry.threshold && entry.criterion;
}

function ExplainButton({ entry }) {
  const [state, setState] = useState({ status: 'idle', text: '', error: '' });

  async function handleExplain() {
    setState({ status: 'loading', text: '', error: '' });
    try {
      const alert = {
        title: entry.title, description: entry.description, severity: entry.severity,
        indicator: entry.indicator, value: entry.value, unit: entry.unit, threshold: entry.threshold,
        period: entry.period, criterion: entry.criterion, rule: entry.rule, subject: entry.subject,
        exposurePct: entry.exposurePct,
      };
      const res = await explainAlert(alert);
      setState({ status: 'done', text: res.explanation, error: '' });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Não foi possível explicar este alerta agora.';
      setState({ status: 'error', text: '', error: msg });
    }
  }

  if (state.status === 'idle') {
    return (
      <button
        onClick={handleExplain}
        className="mt-2 rounded-lg border border-line px-2.5 py-1 text-xs text-muted hover:border-neon hover:text-neon"
      >
        Explicar
      </button>
    );
  }
  if (state.status === 'loading') {
    return <p className="mt-2 text-xs text-muted">Pedindo explicação à IA…</p>;
  }
  if (state.status === 'error') {
    return (
      <div className="mt-2">
        <Notice tone="warn">{state.error}</Notice>
        <button onClick={handleExplain} className="mt-1 text-xs text-muted hover:text-neon">Tentar de novo</button>
      </div>
    );
  }
  return (
    <div className="mt-2 rounded-lg border border-line bg-surface-2 p-3 text-sm">
      <p className="mb-1 text-xs uppercase tracking-wide text-muted">Explicação da IA</p>
      <p>{state.text}</p>
    </div>
  );
}

function HistoryItem({ entry }) {
  const ev = EVENT[entry.type] ?? EVENT.BASELINE;
  const detail = entry.type === 'SEVERITY_UP' || entry.type === 'SEVERITY_DOWN'
    ? ` (de ${SEV_LABEL[entry.previousSeverity] ?? entry.previousSeverity} para ${SEV_LABEL[entry.severity] ?? entry.severity})`
    : '';
  return (
    <li className="flex gap-4 border-b border-line px-4 py-3 last:border-0">
      <div className="w-24 shrink-0 text-xs text-muted">{formatDateTime(entry.at)}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full border px-2 py-0.5 text-xs ${ev.cls}`}>{ev.label}{detail}</span>
          <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">{entry.sourceLabel}</span>
          <span className="text-sm font-medium">{entry.title}</span>
        </div>
        <p className="mt-1 text-sm text-muted">{entry.description}</p>
        {canExplain(entry) && <ExplainButton entry={entry} />}
      </div>
      {entry.type !== 'BASELINE' && <div className="shrink-0"><SeverityBadge severity={entry.severity} /></div>}
    </li>
  );
}

export default function Alerts() {
  const { settings, updateSettings, history, clearHistory, status, runCheck } = useMonitor();
  const { address } = useWallet();

  async function toggleNotify(on) {
    if (!on) return updateSettings({ notify: false });
    if (typeof Notification === 'undefined') return;
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    updateSettings({ notify: permission === 'granted' });
  }

  const notifySupported = typeof Notification !== 'undefined';
  const notifyBlocked = notifySupported && Notification.permission === 'denied';

  return (
    <section className="mx-auto max-w-4xl">
      <PageHeader
        module="Módulo 05"
        title="Alertas"
        description="Monitora mercado e carteira com as mesmas regras de risco e registra o que muda: novos alertas, agravamentos e alertas resolvidos."
      />

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Toggle id="monitor-enabled" checked={settings.enabled} onChange={(v) => updateSettings({ enabled: v })} label="Monitoramento automático" />
          <button
            onClick={runCheck}
            disabled={status.checking}
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:border-neon hover:text-neon disabled:opacity-50"
          >
            {status.checking ? 'Verificando…' : 'Verificar agora'}
          </button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-xs uppercase tracking-wide text-muted">Verificar a cada</span>
            <select
              value={settings.intervalMin}
              onChange={(e) => updateSettings({ intervalMin: Number(e.target.value) })}
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-neon"
            >
              {INTERVAL_OPTIONS.map((m) => <option key={m} value={m}>{m} minuto{m > 1 ? 's' : ''}</option>)}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs uppercase tracking-wide text-muted">Registrar alertas</span>
            <select
              value={settings.minSeverity}
              onChange={(e) => updateSettings({ minSeverity: e.target.value })}
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-neon"
            >
              {SEVERITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-5 space-y-3">
          <Toggle id="src-market" checked={settings.market} onChange={(v) => updateSettings({ market: v })} label="Mercado (8 ativos padrão)" />
          <div>
            <Toggle
              id="src-wallet"
              checked={settings.wallet}
              onChange={(v) => updateSettings({ wallet: v })}
              label={address ? <>Minha carteira <span className="font-mono text-xs text-muted">{shortAddress(address)}</span></> : 'Minha carteira'}
            />
            {!address && settings.wallet && (
              <p className="mt-1 pl-14 text-xs text-muted">
                Informe um endereço em <Link to="/wallet" className="text-neon hover:underline">Carteira</Link> para monitorá-la.
              </p>
            )}
          </div>
          {notifySupported && (
            <div>
              <Toggle id="notify" checked={settings.notify} onChange={toggleNotify} label="Notificações do navegador (alertas novos ou agravados)" />
              {notifyBlocked && <p className="mt-1 pl-14 text-xs text-muted">As notificações estão bloqueadas nas configurações do navegador para este site.</p>}
            </div>
          )}
        </div>

        <div className="mt-5 border-t border-line pt-4 text-xs text-muted">
          {status.lastCheck ? <>Última verificação às {formatTime(status.lastCheck)}</> : 'Nenhuma verificação feita ainda'}
          {status.nextCheck && <> · próxima às {formatTime(status.nextCheck)}</>}
          <p className="mt-1">O monitoramento só roda enquanto uma aba do Blynt IA estiver aberta neste navegador. O histórico fica salvo neste navegador.</p>
        </div>
        {status.errors.length > 0 && (
          <div className="mt-3 space-y-2">
            {status.errors.map((e) => <Notice key={e}>{e}</Notice>)}
          </div>
        )}
      </Card>

      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Histórico</h2>
        {history.length > 0 && (
          <button onClick={clearHistory} className="text-sm text-muted hover:text-red-300">Limpar histórico</button>
        )}
      </div>
      {history.length === 0 ? (
        <Notice tone="info">
          Nenhum registro ainda. Ative o monitoramento ou clique em “Verificar agora”: a primeira verificação define a linha de base e, a partir daí, cada mudança aparece aqui.
        </Notice>
      ) : (
        <Card><ul>{history.map((h) => <HistoryItem key={h.id} entry={h} />)}</ul></Card>
      )}
      <p className="mt-4 text-xs text-muted">Alertas calculados por regras simples; não são recomendação financeira nem previsão de preços.</p>
    </section>
  );
}

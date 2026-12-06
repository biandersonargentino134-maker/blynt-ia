import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMonitor } from '../context/MonitorContext.jsx';
import { useWallet } from '../context/WalletContext.jsx';
import { PageHeader, Card, Notice, BUTTON_SECONDARY } from '../components/ui.jsx';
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
  NEW: { label: 'Novo alerta', cls: 'bg-down/15 text-down', dot: 'bg-down' },
  SEVERITY_UP: { label: 'Piorou', cls: 'bg-down/15 text-down', dot: 'bg-down' },
  SEVERITY_DOWN: { label: 'Melhorou', cls: 'bg-info/15 text-info', dot: 'bg-info' },
  RESOLVED: { label: 'Resolvido', cls: 'bg-up/15 text-up', dot: 'bg-up' },
  BASELINE: { label: 'Início', cls: 'bg-surface-2 text-muted', dot: 'bg-line' },
};
const SEV_LABEL = { high: 'alta', medium: 'média', low: 'baixa', info: 'informativa' };

function Toggle({ checked, onChange, label, id }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-3 text-sm">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-6 w-11 shrink-0 rounded-full border border-line bg-surface-2 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-[18px] after:w-[18px] after:rounded-full after:bg-muted after:transition-all peer-checked:border-brand peer-checked:bg-brand-fill peer-checked:after:translate-x-5 peer-checked:after:bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand" />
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
        className="mt-3 rounded-lg bg-brand/15 px-3 py-1 text-xs font-semibold text-brand hover:bg-brand/25"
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
        <button onClick={handleExplain} className="mt-1 text-xs text-muted hover:text-brand">Tentar de novo</button>
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-xl border-l-2 border-brand bg-brand/5 py-3 pl-4 pr-3 text-sm">
      <p className="mb-1 text-xs font-semibold text-brand">Explicação da IA</p>
      <p className="leading-relaxed">{state.text}</p>
    </div>
  );
}

function HistoryItem({ entry }) {
  const ev = EVENT[entry.type] ?? EVENT.BASELINE;
  const detail = entry.type === 'SEVERITY_UP' || entry.type === 'SEVERITY_DOWN'
    ? ` (de ${SEV_LABEL[entry.previousSeverity] ?? entry.previousSeverity} para ${SEV_LABEL[entry.severity] ?? entry.severity})`
    : '';
  return (
    <li className="relative flex gap-4 py-4 pl-6">
      <span aria-hidden="true" className={`absolute left-0 top-[1.4rem] h-2.5 w-2.5 rounded-full ring-4 ring-bg ${ev.dot}`} />
      <div className="w-24 shrink-0 pt-0.5 text-xs text-muted">{formatDateTime(entry.at)}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ev.cls}`}>{ev.label}{detail}</span>
          <span className="text-xs text-muted">{entry.sourceLabel}</span>
        </div>
        <p className="mt-1.5 font-semibold">{entry.title}</p>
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
        description="Acompanha o mercado e a sua carteira com as mesmas regras de risco e anota o que muda: alertas novos, que pioraram ou que foram resolvidos."
      />

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Toggle id="monitor-enabled" checked={settings.enabled} onChange={(v) => updateSettings({ enabled: v })} label="Monitoramento automático" />
          <button onClick={runCheck} disabled={status.checking} className={BUTTON_SECONDARY}>
            {status.checking ? 'Verificando…' : 'Verificar agora'}
          </button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-sm text-muted">Verificar a cada</span>
            <select
              value={settings.intervalMin}
              onChange={(e) => updateSettings({ intervalMin: Number(e.target.value) })}
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-brand"
            >
              {INTERVAL_OPTIONS.map((m) => <option key={m} value={m}>{m} minuto{m > 1 ? 's' : ''}</option>)}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-sm text-muted">Registrar alertas</span>
            <select
              value={settings.minSeverity}
              onChange={(e) => updateSettings({ minSeverity: e.target.value })}
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-brand"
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
                Informe um endereço em <Link to="/wallet" className="text-brand hover:underline">Carteira</Link> para monitorá-la.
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
          {status.nextCheck && <>, próxima às {formatTime(status.nextCheck)}</>}.
          <p className="mt-1">O monitoramento só roda enquanto uma aba do Blynt IA estiver aberta neste navegador. O histórico fica salvo neste navegador.</p>
        </div>
        {status.errors.length > 0 && (
          <div className="mt-3 space-y-2">
            {status.errors.map((e) => <Notice key={e}>{e}</Notice>)}
          </div>
        )}
      </Card>

      <div className="mb-2 mt-10 flex items-center justify-between">
        <h2 className="text-2xl font-semibold">Histórico</h2>
        {history.length > 0 && (
          <button onClick={clearHistory} className="text-sm text-muted hover:text-down">Limpar histórico</button>
        )}
      </div>
      {history.length === 0 ? (
        <Notice tone="info">
          Nenhum registro ainda. Ative o monitoramento ou clique em “Verificar agora”: a primeira verificação define a linha de base e, a partir daí, cada mudança aparece aqui.
        </Notice>
      ) : (
        <ul className="relative ml-1 before:absolute before:bottom-4 before:left-[4px] before:top-6 before:w-px before:bg-line">
          {history.map((h) => <HistoryItem key={h.id} entry={h} />)}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">Alertas calculados por regras simples; não são recomendação financeira nem previsão de preços.</p>
    </section>
  );
}

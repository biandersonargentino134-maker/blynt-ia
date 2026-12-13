import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMonitor } from '../context/MonitorContext.jsx';
import { useWallet } from '../context/WalletContext.jsx';
import { PageHeader, Card, Notice, BUTTON_SECONDARY } from '../components/ui.jsx';
import { SeverityBadge } from '../components/AlertCard.jsx';
import { INTERVAL_OPTIONS } from '../utils/monitorStorage.js';
import { formatDateTime, formatTime, shortAddress } from '../utils/format.js';
import { explainAlert, ApiError } from '../services/api.js';
import { translateApiError } from '../utils/errors.js';

const EVENT_STYLE = {
  NEW: { cls: 'bg-down/15 text-down', dot: 'bg-down' },
  SEVERITY_UP: { cls: 'bg-down/15 text-down', dot: 'bg-down' },
  SEVERITY_DOWN: { cls: 'bg-info/15 text-info', dot: 'bg-info' },
  RESOLVED: { cls: 'bg-up/15 text-up', dot: 'bg-up' },
  BASELINE: { cls: 'bg-surface-2 text-muted', dot: 'bg-line' },
};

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
  const { t } = useTranslation();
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
      const msg = err instanceof ApiError ? translateApiError(t, err) : t('alerts.explainFailed');
      setState({ status: 'error', text: '', error: msg });
    }
  }

  if (state.status === 'idle') {
    return (
      <button
        onClick={handleExplain}
        className="mt-3 rounded-lg bg-brand/15 px-3 py-1 text-xs font-semibold text-brand hover:bg-brand/25"
      >
        {t('alerts.explain')}
      </button>
    );
  }
  if (state.status === 'loading') {
    return <p className="mt-2 text-xs text-muted">{t('alerts.askingAiExplanation')}</p>;
  }
  if (state.status === 'error') {
    return (
      <div className="mt-2">
        <Notice tone="warn">{state.error}</Notice>
        <button onClick={handleExplain} className="mt-1 text-xs text-muted hover:text-brand">{t('common.retry')}</button>
      </div>
    );
  }
  return (
    <div className="mt-3 rounded-xl border-l-2 border-brand bg-brand/5 py-3 pl-4 pr-3 text-sm">
      <p className="mb-1 text-xs font-semibold text-brand">{t('alerts.aiExplanation')}</p>
      <p className="leading-relaxed">{state.text}</p>
    </div>
  );
}

function HistoryItem({ entry }) {
  const { t } = useTranslation();
  const ev = EVENT_STYLE[entry.type] ?? EVENT_STYLE.BASELINE;
  const eventLabel = t(`alerts.event.${EVENT_STYLE[entry.type] ? entry.type : 'BASELINE'}`);
  const detail = entry.type === 'SEVERITY_UP' || entry.type === 'SEVERITY_DOWN'
    ? ` (${t('alerts.severityChange', {
        from: t(`alerts.severityShort.${entry.previousSeverity}`, { defaultValue: entry.previousSeverity }),
        to: t(`alerts.severityShort.${entry.severity}`, { defaultValue: entry.severity }),
      })})`
    : '';
  return (
    <li className="relative flex gap-4 py-4 pl-6">
      <span aria-hidden="true" className={`absolute left-0 top-[1.4rem] h-2.5 w-2.5 rounded-full ring-4 ring-bg ${ev.dot}`} />
      <div className="w-24 shrink-0 pt-0.5 text-xs text-muted">{formatDateTime(entry.at)}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ev.cls}`}>{eventLabel}{detail}</span>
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
  const { t } = useTranslation();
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

  const SEVERITY_OPTIONS = [
    { value: 'high', label: t('alerts.severityOption.high') },
    { value: 'medium', label: t('alerts.severityOption.medium') },
    { value: 'low', label: t('alerts.severityOption.low') },
    { value: 'info', label: t('alerts.severityOption.info') },
  ];

  return (
    <section className="mx-auto max-w-4xl">
      <PageHeader
        title={t('alerts.title')}
        description={t('alerts.description')}
      />

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Toggle id="monitor-enabled" checked={settings.enabled} onChange={(v) => updateSettings({ enabled: v })} label={t('alerts.autoMonitoring')} />
          <button onClick={runCheck} disabled={status.checking} className={BUTTON_SECONDARY}>
            {status.checking ? t('alerts.checking') : t('alerts.checkNow')}
          </button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-sm text-muted">{t('alerts.checkEvery')}</span>
            <select
              value={settings.intervalMin}
              onChange={(e) => updateSettings({ intervalMin: Number(e.target.value) })}
              className="w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-brand"
            >
              {INTERVAL_OPTIONS.map((m) => <option key={m} value={m}>{t('alerts.minutes', { count: m })}</option>)}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-sm text-muted">{t('alerts.recordAlerts')}</span>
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
          <Toggle id="src-market" checked={settings.market} onChange={(v) => updateSettings({ market: v })} label={t('alerts.marketSource')} />
          <div>
            <Toggle
              id="src-wallet"
              checked={settings.wallet}
              onChange={(v) => updateSettings({ wallet: v })}
              label={address ? <>{t('alerts.myWallet')} <span className="font-mono text-xs text-muted">{shortAddress(address)}</span></> : t('alerts.myWallet')}
            />
            {!address && settings.wallet && (
              <p className="mt-1 pl-14 text-xs text-muted">
                {t('alerts.enterAddressPrefix')} <Link to="/wallet" className="text-brand hover:underline">{t('nav.wallet.label')}</Link> {t('alerts.toMonitorIt')}
              </p>
            )}
          </div>
          {notifySupported && (
            <div>
              <Toggle id="notify" checked={settings.notify} onChange={toggleNotify} label={t('alerts.browserNotifications')} />
              {notifyBlocked && <p className="mt-1 pl-14 text-xs text-muted">{t('alerts.notificationsBlocked')}</p>}
            </div>
          )}
        </div>

        <div className="mt-5 border-t border-line pt-4 text-xs text-muted">
          {status.lastCheck ? t('alerts.lastCheckAt', { time: formatTime(status.lastCheck) }) : t('alerts.noCheckYet')}
          {status.nextCheck && t('alerts.nextCheckAt', { time: formatTime(status.nextCheck) })}.
          <p className="mt-1">{t('alerts.monitoringHint')}</p>
        </div>
        {status.errors.length > 0 && (
          <div className="mt-3 space-y-2">
            {status.errors.map((e) => <Notice key={e}>{e}</Notice>)}
          </div>
        )}
      </Card>

      <div className="mb-2 mt-10 flex items-center justify-between">
        <h2 className="text-2xl font-semibold">{t('alerts.history')}</h2>
        {history.length > 0 && (
          <button onClick={clearHistory} className="text-sm text-muted hover:text-down">{t('alerts.clearHistory')}</button>
        )}
      </div>
      {history.length === 0 ? (
        <Notice tone="info">{t('alerts.noHistory')}</Notice>
      ) : (
        <ul className="relative ml-1 before:absolute before:bottom-4 before:left-[4px] before:top-6 before:w-px before:bg-line">
          {history.map((h) => <HistoryItem key={h.id} entry={h} />)}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">{t('alerts.disclaimer')}</p>
    </section>
  );
}

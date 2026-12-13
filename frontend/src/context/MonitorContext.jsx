import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useWallet } from './WalletContext.jsx';
import { getMarketRisks, getWalletRisks } from '../services/api.js';
import { diffAlerts, toSnapshot, rank } from '../utils/alertDiff.js';
import {
  loadSettings, saveSettings, loadHistory, saveHistory, loadSnapshots, saveSnapshots, MAX_HISTORY,
} from '../utils/monitorStorage.js';
import { shortAddress } from '../utils/format.js';
// Contexto roda fora do ciclo de render (callbacks assíncronos, intervalos), então usa a instância
// i18next diretamente em vez do hook useTranslation, como em hooks/usePhantom.js e utils/chat.js.
import i18n from '../i18n/index.js';
import { translateApiError } from '../utils/errors.js';

const MonitorContext = createContext(null);
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function notify(events) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const relevant = events.filter((e) => e.type === 'NEW' || e.type === 'SEVERITY_UP');
  if (relevant.length === 0) return;
  const first = relevant[0];
  const extra = relevant.length > 1 ? ` (+${relevant.length - 1})` : '';
  try {
    new Notification(i18n.t('monitor.notificationTitle', { count: relevant.length }), { body: `${first.title}: ${first.description}${extra}` });
  } catch {
    // notificações indisponíveis neste contexto
  }
}

export function MonitorProvider({ children }) {
  const { address } = useWallet();
  const [settings, setSettingsState] = useState(loadSettings);
  const [history, setHistory] = useState(loadHistory);
  const [snapshots, setSnapshotsState] = useState(loadSnapshots);
  const [status, setStatus] = useState({ checking: false, lastCheck: null, nextCheck: null, errors: [] });

  const cfg = useRef({ settings, address });
  cfg.current = { settings, address };
  const snapRef = useRef(snapshots);
  const running = useRef(false);

  const updateSettings = useCallback((patch) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
  }, []);

  const runCheck = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setStatus((s) => ({ ...s, checking: true }));

    const { settings: st, address: addr } = cfg.current;
    const sources = [];
    if (st.market) sources.push({ key: 'market', source: 'market', label: i18n.t('nav.market.label'), fetch: () => getMarketRisks(null) });
    if (st.wallet && addr) {
      sources.push({ key: `wallet:${addr}`, source: 'wallet', label: `${i18n.t('alerts.myWallet')} ${shortAddress(addr)}`, fetch: () => getWalletRisks(addr) });
    }

    const errors = [];
    const newEntries = [];
    const nextSnaps = { ...snapRef.current };

    if (sources.length === 0) errors.push(i18n.t('monitor.selectSource'));

    for (const src of sources) {
      try {
        const data = await src.fetch();
        const at = new Date().toISOString();
        const prev = nextSnaps[src.key];
        if (!prev) {
          // Primeira verificação desta fonte: define a linha de base sem inundar o histórico.
          nextSnaps[src.key] = toSnapshot(data.alerts);
          const active = data.alerts.filter((a) => rank(a.severity) >= rank(st.minSeverity)).length;
          newEntries.push({
            id: newId(), at, type: 'BASELINE', source: src.source, sourceLabel: src.label, alertId: null, severity: 'info',
            title: i18n.t('monitor.started'),
            description: i18n.t('monitor.baselineDescription', { count: active }),
          });
        } else {
          const { events, snapshot } = diffAlerts(prev, data.alerts, st.minSeverity);
          nextSnaps[src.key] = snapshot;
          for (const e of events) newEntries.push({ id: newId(), at, source: src.source, sourceLabel: src.label, ...e });
        }
      } catch (err) {
        // Falha de rede/API: mantém o snapshot anterior (não marca nada como resolvido).
        errors.push(`${src.label}: ${translateApiError(i18n.t, err)}`);
      }
    }

    snapRef.current = nextSnaps;
    setSnapshotsState(nextSnaps);
    saveSnapshots(nextSnaps);

    if (newEntries.length > 0) {
      setHistory((prev) => {
        const merged = [...newEntries, ...prev].slice(0, MAX_HISTORY);
        saveHistory(merged);
        return merged;
      });
      if (st.notify) notify(newEntries);
    }

    const now = Date.now();
    setStatus({
      checking: false,
      lastCheck: new Date(now).toISOString(),
      nextCheck: cfg.current.settings.enabled ? new Date(now + cfg.current.settings.intervalMin * 60000).toISOString() : null,
      errors,
    });
    running.current = false;
  }, []);

  useEffect(() => {
    if (!settings.enabled) {
      setStatus((s) => ({ ...s, nextCheck: null }));
      return undefined;
    }
    runCheck();
    const id = setInterval(runCheck, settings.intervalMin * 60000);
    return () => clearInterval(id);
  }, [settings.enabled, settings.intervalMin, settings.market, settings.wallet, address, runCheck]);

  const value = useMemo(
    () => ({ settings, updateSettings, history, clearHistory, snapshots, status, runCheck }),
    [settings, updateSettings, history, clearHistory, snapshots, status, runCheck]
  );
  return <MonitorContext.Provider value={value}>{children}</MonitorContext.Provider>;
}

export function useMonitor() {
  const ctx = useContext(MonitorContext);
  if (!ctx) throw new Error('useMonitor deve ser usado dentro de MonitorProvider');
  return ctx;
}

const KEYS = {
  settings: 'blynt:monitor-settings',
  history: 'blynt:alert-history',
  snapshots: 'blynt:alert-snapshots',
};

export const DEFAULT_SETTINGS = {
  enabled: false,
  intervalMin: 5,
  market: true,
  wallet: true,
  minSeverity: 'medium',
  notify: false,
};
export const INTERVAL_OPTIONS = [1, 5, 15];
export const MAX_HISTORY = 200;

function read(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // armazenamento indisponível: segue só em memória
  }
}

export function loadSettings() {
  const stored = read(KEYS.settings, {});
  const s = { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
  if (!INTERVAL_OPTIONS.includes(s.intervalMin)) s.intervalMin = DEFAULT_SETTINGS.intervalMin;
  if (!['info', 'low', 'medium', 'high'].includes(s.minSeverity)) s.minSeverity = DEFAULT_SETTINGS.minSeverity;
  return s;
}
export const saveSettings = (s) => write(KEYS.settings, s);

export function loadHistory() {
  const h = read(KEYS.history, []);
  return Array.isArray(h) ? h.slice(0, MAX_HISTORY) : [];
}
export const saveHistory = (h) => write(KEYS.history, h.slice(0, MAX_HISTORY));

export function loadSnapshots() {
  const s = read(KEYS.snapshots, {});
  return s && typeof s === 'object' && !Array.isArray(s) ? s : {};
}
export const saveSnapshots = (s) => write(KEYS.snapshots, s);

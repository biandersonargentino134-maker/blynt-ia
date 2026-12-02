import { useApiHealth } from '../hooks/useApiHealth.js';

const STATES = {
  checking: { label: 'Verificando API', dot: 'bg-yellow-400 animate-pulse' },
  online: { label: 'API online', dot: 'bg-neon shadow-[0_0_8px_var(--color-neon)]' },
  offline: { label: 'API offline', dot: 'bg-red-500' },
};

export default function ApiStatus() {
  const status = useApiHealth();
  const { label, dot } = STATES[status];
  return (
    <div className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </div>
  );
}

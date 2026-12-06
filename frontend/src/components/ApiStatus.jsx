import { useApiHealth } from '../hooks/useApiHealth.js';

const STATES = {
  checking: { label: 'Conectando', dot: 'bg-warn animate-pulse' },
  online: { label: 'Dados ao vivo', dot: 'bg-up' },
  offline: { label: 'Servidor fora do ar', dot: 'bg-down' },
};

export default function ApiStatus() {
  const status = useApiHealth();
  const { label, dot } = STATES[status];
  return (
    <div className="flex items-center gap-2 px-1 text-xs text-muted" role="status" title={label}>
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      <span className="hidden lg:inline">{label}</span>
    </div>
  );
}

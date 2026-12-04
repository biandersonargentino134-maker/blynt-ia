import { Link } from 'react-router-dom';
import { useMonitor } from '../context/MonitorContext.jsx';

export default function MonitorBadge() {
  const { settings } = useMonitor();
  if (!settings.enabled) return null;
  return (
    <Link
      to="/alerts"
      className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted hover:border-neon hover:text-neon"
      title="Monitoramento de alertas ativo"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-neon" />
      Monitor ativo · {settings.intervalMin} min
    </Link>
  );
}

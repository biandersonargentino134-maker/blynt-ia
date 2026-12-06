import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useMonitor } from '../context/MonitorContext.jsx';

export default function MonitorBadge() {
  const { settings } = useMonitor();
  if (!settings.enabled) return null;
  return (
    <Link
      to="/alerts"
      className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-fg"
      title={`Monitorando alertas a cada ${settings.intervalMin} min`}
    >
      <Bell size={14} className="text-brand" />
      <span className="hidden lg:inline">A cada {settings.intervalMin} min</span>
    </Link>
  );
}

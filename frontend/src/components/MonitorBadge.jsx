import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMonitor } from '../context/MonitorContext.jsx';

export default function MonitorBadge() {
  const { t } = useTranslation();
  const { settings } = useMonitor();
  if (!settings.enabled) return null;
  return (
    <Link
      to="/alerts"
      className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-fg"
      title={t('monitorBadge.title', { min: settings.intervalMin })}
    >
      <Bell size={14} className="text-brand" />
      <span className="hidden lg:inline">{t('monitorBadge.everyMin', { min: settings.intervalMin })}</span>
    </Link>
  );
}

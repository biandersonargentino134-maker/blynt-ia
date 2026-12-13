import { useTranslation } from 'react-i18next';
import { useApiHealth } from '../hooks/useApiHealth.js';

const STATE_DOT = {
  checking: 'bg-warn animate-pulse',
  online: 'bg-up',
  offline: 'bg-down',
};

export default function ApiStatus() {
  const { t } = useTranslation();
  const status = useApiHealth();
  const label = t(`apiStatus.${status}`);
  const dot = STATE_DOT[status];
  return (
    <div className="flex items-center gap-2 px-1 text-xs text-muted" role="status" title={label}>
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      <span className="hidden lg:inline">{label}</span>
    </div>
  );
}

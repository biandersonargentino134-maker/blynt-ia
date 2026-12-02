import { useEffect, useState } from 'react';
import { getHealth } from '../services/api.js';

const POLL_MS = 30000;
const TIMEOUT_MS = 5000;

// status: 'checking' | 'online' | 'offline'
export function useApiHealth() {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    let active = true;

    async function check() {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const data = await getHealth({ signal: controller.signal });
        if (active) setStatus(data?.status === 'ok' ? 'online' : 'offline');
      } catch {
        if (active) setStatus('offline');
      } finally {
        clearTimeout(timer);
      }
    }

    check();
    const id = setInterval(check, POLL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  return status;
}

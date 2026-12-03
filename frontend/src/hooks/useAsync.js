import { useCallback, useEffect, useState } from 'react';

// Executa fn(signal) ao montar e quando deps mudam. Se fn for null, não faz nada.
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(fn) });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!fn) {
      setState({ data: null, error: null, loading: false });
      return undefined;
    }
    let active = true;
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    fn(controller.signal)
      .then((data) => active && setState({ data, error: null, loading: false }))
      .catch((error) => {
        if (!active || error.name === 'AbortError') return;
        setState({ data: null, error, loading: false });
      });
    return () => {
      active = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  return { ...state, reload };
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const KEY = 'blynt:theme';
const ThemeContext = createContext(null);

function initialTheme() {
  // O index.html já aplicou o tema antes da primeira pintura; aqui só lemos o resultado.
  const t = typeof document !== 'undefined' ? document.documentElement.dataset.theme : null;
  return t === 'light' ? 'light' : 'dark';
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(KEY, next);
      } catch {
        // armazenamento indisponível: o tema vale só nesta aba
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ theme, toggle }), [theme, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme deve ser usado dentro de ThemeProvider');
  return ctx;
}

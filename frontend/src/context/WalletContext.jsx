import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const STORAGE_KEY = 'blynt:wallet-address';
const WalletContext = createContext(null);

function readStored() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function WalletProvider({ children }) {
  const [address, setAddressState] = useState(readStored);

  const setAddress = useCallback((value) => {
    setAddressState(value);
    try {
      if (value) window.localStorage.setItem(STORAGE_KEY, value);
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // armazenamento indisponível: segue só em memória
    }
  }, []);

  const value = useMemo(() => ({ address, setAddress }), [address, setAddress]);
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet deve ser usado dentro de WalletProvider');
  return ctx;
}

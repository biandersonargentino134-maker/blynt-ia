import { useState } from 'react';
import { Wallet as WalletIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useWallet } from '../context/WalletContext.jsx';
import { connectPhantom } from '../hooks/usePhantom.js';
import { looksLikeSolanaAddress } from '../utils/format.js';
import { Card, BUTTON_PRIMARY, BUTTON_SECONDARY } from './ui.jsx';

export default function AddressBar() {
  const { t } = useTranslation();
  const { address, setAddress } = useWallet();
  const [input, setInput] = useState(address);
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);

  function submit(e) {
    e.preventDefault();
    const value = input.trim();
    if (!looksLikeSolanaAddress(value)) {
      setError(t('addressBar.invalidAddress'));
      return;
    }
    setError('');
    setAddress(value);
  }

  async function onPhantom() {
    setError('');
    setConnecting(true);
    try {
      const pk = await connectPhantom();
      setInput(pk);
      setAddress(pk);
    } catch (err) {
      setError(err.message);
    } finally {
      setConnecting(false);
    }
  }

  function clear() {
    setInput('');
    setError('');
    setAddress('');
  }

  return (
    <Card className="mb-6 p-4">
      <form onSubmit={submit} className="flex flex-col gap-3 md:flex-row">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('addressBar.placeholder')}
          aria-label={t('addressBar.inputAria')}
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 font-mono text-sm outline-none placeholder:font-sans placeholder:text-muted focus:border-brand"
        />
        <div className="flex gap-2">
          <button type="submit" className={BUTTON_PRIMARY}>
            {t('addressBar.analyze')}
          </button>
          <button
            type="button"
            onClick={onPhantom}
            disabled={connecting}
            className={`${BUTTON_SECONDARY} flex items-center gap-2 py-2`}
          >
            <WalletIcon size={16} />
            {connecting ? t('addressBar.connecting') : 'Phantom'}
          </button>
          {address && (
            <button type="button" onClick={clear} className={`${BUTTON_SECONDARY} py-2`}>
              {t('addressBar.clear')}
            </button>
          )}
        </div>
      </form>
      {error && <p className="mt-2 text-sm text-down" role="alert">{error}</p>}
      <p className="mt-2 text-xs text-muted">{t('addressBar.readOnlyHint')}</p>
    </Card>
  );
}

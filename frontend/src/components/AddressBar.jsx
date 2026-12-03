import { useState } from 'react';
import { Wallet as WalletIcon } from 'lucide-react';
import { useWallet } from '../context/WalletContext.jsx';
import { connectPhantom } from '../hooks/usePhantom.js';
import { looksLikeSolanaAddress } from '../utils/format.js';
import { Card } from './ui.jsx';

export default function AddressBar() {
  const { address, setAddress } = useWallet();
  const [input, setInput] = useState(address);
  const [error, setError] = useState('');
  const [connecting, setConnecting] = useState(false);

  function submit(e) {
    e.preventDefault();
    const value = input.trim();
    if (!looksLikeSolanaAddress(value)) {
      setError('Endereço inválido. Um endereço Solana tem de 32 a 44 letras e números.');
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
          placeholder="Cole um endereço público da Solana"
          aria-label="Endereço da carteira Solana"
          spellCheck={false}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 font-mono text-sm outline-none placeholder:text-muted focus:border-neon"
        />
        <div className="flex gap-2">
          <button type="submit" className="rounded-lg bg-neon px-4 py-2 text-sm font-semibold text-black hover:opacity-90">
            Analisar
          </button>
          <button
            type="button"
            onClick={onPhantom}
            disabled={connecting}
            className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm hover:border-neon hover:text-neon disabled:opacity-50"
          >
            <WalletIcon size={16} />
            {connecting ? 'Conectando…' : 'Phantom'}
          </button>
          {address && (
            <button type="button" onClick={clear} className="rounded-lg border border-line px-3 py-2 text-sm text-muted hover:text-white">
              Limpar
            </button>
          )}
        </div>
      </form>
      {error && <p className="mt-2 text-sm text-red-300" role="alert">{error}</p>}
      <p className="mt-2 text-xs text-muted">
        Somente leitura: o Blynt IA usa apenas o endereço público. Nenhuma assinatura ou transação é solicitada.
      </p>
    </Card>
  );
}

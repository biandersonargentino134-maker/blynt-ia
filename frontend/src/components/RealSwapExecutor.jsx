import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { prepareRealSwap, ApiError } from '../services/api.js';
import { signAndSendRealSwap } from '../hooks/usePhantom.js';
import { formatUsd } from '../utils/format.js';
import { BUTTON_PRIMARY } from './ui.jsx';

function tokenAmountFmt(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 6 });
}

// Executa de verdade (mainnet) o swap que a cotação real já mostrou — nunca sozinho: sempre atrás
// de uma tela de confirmação explícita, com teto de valor e aviso de irreversibilidade. O backend só
// monta a transação; quem assina e envia é a Phantom do próprio usuário (precisa ser a mesma
// carteira que está sendo analisada).
export default function RealSwapExecutor({ address, from, to, percent, fromSymbol, toSymbol }) {
  // step: 'idle' | 'preparing' | 'confirm' | 'signing' | 'done'
  const [step, setStep] = useState('idle');
  const [prepared, setPrepared] = useState(null);
  const [ack, setAck] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  async function startPrepare() {
    setError(null);
    setStep('preparing');
    try {
      const data = await prepareRealSwap(address, { from, to, percent });
      setPrepared(data);
      setStep('confirm');
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('Falha inesperada ao preparar o swap real.'));
      setStep('idle');
    }
  }

  async function confirmAndSign() {
    if (!prepared || !ack) return;
    setError(null);
    setStep('signing');
    try {
      const signature = await signAndSendRealSwap({ address, swapTransactionBase64: prepared.swapTransactionBase64 });
      setResult(signature);
      setStep('done');
    } catch (err) {
      setError(err);
      setStep('confirm');
    }
  }

  function reset() {
    setStep('idle'); setPrepared(null); setAck(false); setError(null); setResult(null);
  }

  if (step === 'idle') {
    return (
      <div className="mt-3">
        <button type="button" onClick={startPrepare} className={`${BUTTON_PRIMARY} bg-down text-white hover:brightness-110`}>
          Executar esse swap de verdade (mainnet)
        </button>
        {error && <p className="mt-2 text-sm text-down">{error.message}</p>}
      </div>
    );
  }

  if (step === 'preparing') {
    return <p className="mt-3 text-sm text-muted">Montando a transação de swap real na Jupiter…</p>;
  }

  if (step === 'done') {
    return (
      <div className="mt-3 rounded-xl border border-up/40 bg-up/5 p-4">
        <p className="text-sm font-semibold text-up">Transação enviada</p>
        <p className="mt-1 break-all font-mono text-xs text-muted">{result}</p>
        <a
          href={`https://explorer.solana.com/tx/${result}`}
          target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-block text-sm font-medium text-brand hover:underline"
        >
          Ver no Solana Explorer
        </a>
        <button type="button" onClick={reset} className="mt-3 block text-xs text-muted hover:underline">Fazer outro swap real</button>
      </div>
    );
  }

  // step === 'confirm' | 'signing'
  return (
    <div className="mt-3 rounded-xl border-2 border-down/60 bg-down/5 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-down">
        <TriangleAlert size={16} /> Confirme antes de assinar — isso é IRREVERSÍVEL
      </p>
      <p className="mt-2 text-sm">
        Você vai trocar <span className="font-medium">{tokenAmountFmt(prepared.inAmountTokens)} {fromSymbol}</span>{' '}
        por aproximadamente <span className="font-medium">{tokenAmountFmt(prepared.outAmountTokens)} {toSymbol}</span>{' '}
        (≈ {formatUsd(prepared.amountUsd)}), na rede principal da Solana, de verdade.
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-3">
        <div><dt>Teto de segurança</dt><dd className="text-fg">{formatUsd(prepared.maxUsd)} por transação</dd></div>
        <div><dt>Impacto no preço</dt><dd className="text-fg">{prepared.priceImpactPct !== null ? `${(prepared.priceImpactPct * 100).toFixed(2)}%` : '—'}</dd></div>
        <div><dt>Rota</dt><dd className="text-fg">{prepared.route?.length ? prepared.route.map((s) => s.dex).filter(Boolean).join(' + ') : '—'}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-muted">{prepared.disclaimer}</p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 accent-down" disabled={step === 'signing'} />
        Entendo que isso usa fundos reais, é irreversível, e nenhuma transação é cancelável depois de assinada.
      </label>
      {error && <p className="mt-2 text-sm text-down">{error.message}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button" onClick={confirmAndSign} disabled={!ack || step === 'signing'}
          className={`${BUTTON_PRIMARY} bg-down text-white hover:brightness-110 disabled:cursor-not-allowed`}
        >
          {step === 'signing' ? 'Aguardando a Phantom…' : 'Assinar na Phantom e enviar'}
        </button>
        <button type="button" onClick={reset} disabled={step === 'signing'} className="text-sm text-muted hover:underline">Cancelar</button>
      </div>
    </div>
  );
}

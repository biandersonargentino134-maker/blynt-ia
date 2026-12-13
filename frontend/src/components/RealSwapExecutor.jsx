import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { prepareRealSwap, ApiError } from '../services/api.js';
import { signAndSendRealSwap } from '../hooks/usePhantom.js';
import { translateApiError } from '../utils/errors.js';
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
  const { t } = useTranslation();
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
      setError(err instanceof ApiError ? err : new ApiError(t('realSwap.prepareFailed')));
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
          {t('realSwap.executeForReal')}
        </button>
        {error && <p className="mt-2 text-sm text-down">{translateApiError(t, error)}</p>}
      </div>
    );
  }

  if (step === 'preparing') {
    return <p className="mt-3 text-sm text-muted">{t('realSwap.buildingTransaction')}</p>;
  }

  if (step === 'done') {
    return (
      <div className="mt-3 rounded-xl border border-up/40 bg-up/5 p-4">
        <p className="text-sm font-semibold text-up">{t('realSwap.txSent')}</p>
        <p className="mt-1 break-all font-mono text-xs text-muted">{result}</p>
        <a
          href={`https://explorer.solana.com/tx/${result}`}
          target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-block text-sm font-medium text-brand hover:underline"
        >
          {t('activity.viewOnExplorer')}
        </a>
        <button type="button" onClick={reset} className="mt-3 block text-xs text-muted hover:underline">{t('realSwap.doAnother')}</button>
      </div>
    );
  }

  // step === 'confirm' | 'signing'
  return (
    <div className="mt-3 rounded-xl border-2 border-down/60 bg-down/5 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-down">
        <TriangleAlert size={16} /> {t('realSwap.confirmBeforeSigning')}
      </p>
      <p className="mt-2 text-sm">
        {t('realSwap.youWillSwap')} <span className="font-medium">{tokenAmountFmt(prepared.inAmountTokens)} {fromSymbol}</span>{' '}
        {t('realSwap.forApproximately')} <span className="font-medium">{tokenAmountFmt(prepared.outAmountTokens)} {toSymbol}</span>{' '}
        {t('realSwap.onMainnet', { value: formatUsd(prepared.amountUsd) })}
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-3">
        <div><dt>{t('realSwap.safetyCap')}</dt><dd className="text-fg">{t('realSwap.perTransaction', { value: formatUsd(prepared.maxUsd) })}</dd></div>
        <div><dt>{t('simulator.priceImpact')}</dt><dd className="text-fg">{prepared.priceImpactPct !== null ? `${(prepared.priceImpactPct * 100).toFixed(2)}%` : '—'}</dd></div>
        <div><dt>{t('simulator.route')}</dt><dd className="text-fg">{prepared.route?.length ? prepared.route.map((s) => s.dex).filter(Boolean).join(' + ') : '—'}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-muted">{prepared.disclaimer}</p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 accent-down" disabled={step === 'signing'} />
        {t('realSwap.ackText')}
      </label>
      {error && <p className="mt-2 text-sm text-down">{translateApiError(t, error)}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="button" onClick={confirmAndSign} disabled={!ack || step === 'signing'}
          className={`${BUTTON_PRIMARY} bg-down text-white hover:brightness-110 disabled:cursor-not-allowed`}
        >
          {step === 'signing' ? t('realSwap.waitingPhantom') : t('realSwap.signAndSend')}
        </button>
        <button type="button" onClick={reset} disabled={step === 'signing'} className="text-sm text-muted hover:underline">{t('realSwap.cancel')}</button>
      </div>
    </div>
  );
}

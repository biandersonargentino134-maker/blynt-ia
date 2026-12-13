import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, BUTTON_SECONDARY } from './ui.jsx';
import { connectPhantom, requestDevnetAirdrop, runDevnetSignTest } from '../hooks/usePhantom.js';

// Testa, sem nenhum risco financeiro real, se a Phantom consegue assinar e enviar uma transação de
// verdade (na devnet, com SOL de teste). A Jupiter não tem liquidez na devnet, então isso não testa
// o swap em si — só o mecanismo de assinatura, que é o mesmo usado depois pelo swap real na mainnet.
export default function DevnetSignTest() {
  const { t } = useTranslation();
  const [airdrop, setAirdrop] = useState({ loading: false, error: null, result: null, address: null });
  const [sign, setSign] = useState({ loading: false, error: null, result: null });

  async function onAirdrop() {
    setAirdrop((s) => ({ ...s, loading: true, error: null, result: null }));
    // conecta primeiro só pra saber o endereço mesmo se o pedido de SOL falhar (a torneira pública é instável)
    const address = await connectPhantom().catch(() => null);
    try {
      const r = await requestDevnetAirdrop();
      setAirdrop({ loading: false, error: null, result: r, address: r.address });
    } catch (err) {
      setAirdrop({ loading: false, error: err, result: null, address });
    }
  }

  async function onSign() {
    setSign({ loading: true, error: null, result: null });
    try {
      const r = await runDevnetSignTest();
      setSign({ loading: false, error: null, result: r });
    } catch (err) {
      setSign({ loading: false, error: err, result: null });
    }
  }

  return (
    <Card className="mt-10 p-6">
      <h2 className="text-xl font-semibold">{t('devnetTest.title')}</h2>
      <p className="mt-1 max-w-[62ch] text-sm text-muted">{t('devnetTest.description')}</p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={onAirdrop} disabled={airdrop.loading} className={BUTTON_SECONDARY}>
          {airdrop.loading ? t('devnetTest.requesting') : t('devnetTest.step1')}
        </button>
        <button type="button" onClick={onSign} disabled={sign.loading} className={BUTTON_SECONDARY}>
          {sign.loading ? t('realSwap.waitingPhantom') : t('devnetTest.step2')}
        </button>
      </div>

      {airdrop.error && (
        <div className="mt-2 text-sm text-down">
          <p>{airdrop.error.message}</p>
          {airdrop.address && (
            <p className="mt-1 text-muted">
              {t('devnetTest.alternative')}{' '}
              <a
                href={`https://faucet.solana.com/?address=${airdrop.address}&amount=1`}
                target="_blank" rel="noopener noreferrer"
                className="font-medium text-brand hover:underline"
              >
                {t('devnetTest.officialFaucet')}
              </a>{' '}
              {t('devnetTest.faucetHint', { address: `${airdrop.address.slice(0, 4)}…${airdrop.address.slice(-4)}` })}
            </p>
          )}
        </div>
      )}
      {airdrop.result && (
        <p className="mt-2 text-sm text-up">
          {t('devnetTest.received', { address: `${airdrop.result.address.slice(0, 4)}…${airdrop.result.address.slice(-4)}`, balance: airdrop.result.solBalance })}
        </p>
      )}

      {sign.error && <p className="mt-2 text-sm text-down">{sign.error.message}</p>}
      {sign.result && (
        <div className="mt-2 text-sm text-up">
          <p>{t('devnetTest.signedAndConfirmed')}</p>
          <a href={sign.result.explorerUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">
            {t('devnetTest.viewOnExplorerDevnet')}
          </a>
        </div>
      )}
    </Card>
  );
}

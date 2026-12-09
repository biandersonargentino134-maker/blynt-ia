import { useState } from 'react';
import { Card, BUTTON_SECONDARY } from './ui.jsx';
import { connectPhantom, requestDevnetAirdrop, runDevnetSignTest } from '../hooks/usePhantom.js';

// Testa, sem nenhum risco financeiro real, se a Phantom consegue assinar e enviar uma transação de
// verdade (na devnet, com SOL de teste). A Jupiter não tem liquidez na devnet, então isso não testa
// o swap em si — só o mecanismo de assinatura, que é o mesmo usado depois pelo swap real na mainnet.
export default function DevnetSignTest() {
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
      <h2 className="text-xl font-semibold">Testar assinatura (devnet, sem risco)</h2>
      <p className="mt-1 max-w-[62ch] text-sm text-muted">
        Testa se a Phantom consegue assinar e enviar uma transação de verdade, usando a rede de teste da Solana (devnet) e SOL sem valor real. Não usa a carteira que você está analisando — conecta a Phantom separadamente.
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={onAirdrop} disabled={airdrop.loading} className={BUTTON_SECONDARY}>
          {airdrop.loading ? 'Pedindo…' : '1. Pedir 1 SOL de teste (devnet)'}
        </button>
        <button type="button" onClick={onSign} disabled={sign.loading} className={BUTTON_SECONDARY}>
          {sign.loading ? 'Aguardando a Phantom…' : '2. Assinar e enviar uma transação de teste'}
        </button>
      </div>

      {airdrop.error && (
        <div className="mt-2 text-sm text-down">
          <p>{airdrop.error.message}</p>
          {airdrop.address && (
            <p className="mt-1 text-muted">
              Alternativa: abra a{' '}
              <a
                href={`https://faucet.solana.com/?address=${airdrop.address}&amount=1`}
                target="_blank" rel="noopener noreferrer"
                className="font-medium text-brand hover:underline"
              >
                torneira oficial da devnet
              </a>{' '}
              e peça o SOL de teste lá direto pra {airdrop.address.slice(0, 4)}…{airdrop.address.slice(-4)}, depois volte e clique em "2".
            </p>
          )}
        </div>
      )}
      {airdrop.result && (
        <p className="mt-2 text-sm text-up">
          Recebido. Saldo na devnet de {airdrop.result.address.slice(0, 4)}…{airdrop.result.address.slice(-4)}: {airdrop.result.solBalance} SOL (teste).
        </p>
      )}

      {sign.error && <p className="mt-2 text-sm text-down">{sign.error.message}</p>}
      {sign.result && (
        <div className="mt-2 text-sm text-up">
          <p>Assinada e confirmada na devnet.</p>
          <a href={sign.result.explorerUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">
            Ver no Solana Explorer (devnet)
          </a>
        </div>
      )}
    </Card>
  );
}

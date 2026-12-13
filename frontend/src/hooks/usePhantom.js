// Integração com a Phantom. `connectPhantom` continua somente leitura (só pede a chave pública).
// Assinatura/envio de transação real só acontece nas funções abaixo, e só quando o próprio usuário
// aciona uma ação explícita na interface (teste na devnet, ou execução real de um swap na mainnet) —
// nunca automaticamente.
import { Connection, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction, clusterApiUrl } from '@solana/web3.js';
// Hook puro (sem componente React), então usa a instância i18next diretamente em vez do hook
// useTranslation — t() aqui reflete sempre o idioma selecionado no momento em que o erro ocorre.
import i18n from '../i18n/index.js';

export function getPhantomProvider() {
  if (typeof window === 'undefined') return null;
  const provider = window.phantom?.solana ?? window.solana;
  return provider?.isPhantom ? provider : null;
}

export async function connectPhantom() {
  const provider = getPhantomProvider();
  if (!provider) throw new Error(i18n.t('phantom.notDetected'));
  try {
    const resp = await provider.connect();
    return (resp?.publicKey ?? provider.publicKey).toString();
  } catch (err) {
    if (err?.code === 4001) throw new Error(i18n.t('phantom.connectionRefused'));
    throw new Error(i18n.t('phantom.couldNotConnect'));
  }
}

function explainSignError(err) {
  // eslint-disable-next-line no-console
  console.error('[Phantom] erro ao assinar/enviar:', err); // erro completo (com stack) pra depuração
  if (err?.code === 4001) return new Error(i18n.t('phantom.signatureCancelled'));
  if (err?.message) return new Error(err.message);
  return new Error(i18n.t('phantom.couldNotSign'));
}

// Conecta (ou confirma a conexão já ativa) e garante que a chave pública conectada é exatamente
// `expectedAddress` — a Jupiter monta a transação de swap real pro endereço exato que a carteira
// analisada tinha, então só essa mesma carteira (na Phantom) pode assiná-la.
async function connectAndCheckAddress(expectedAddress) {
  const provider = getPhantomProvider();
  if (!provider) throw new Error(i18n.t('phantom.notDetectedShort'));
  const pk = await connectPhantom();
  if (expectedAddress && pk !== expectedAddress) {
    throw new Error(i18n.t('phantom.differentWallet', {
      connected: `${pk.slice(0, 4)}…${pk.slice(-4)}`,
      expected: `${expectedAddress.slice(0, 4)}…${expectedAddress.slice(-4)}`,
    }));
  }
  return { provider, publicKey: pk };
}

// Assina e envia de verdade a transação de swap (montada pelo backend via Jupiter, em base64, não
// assinada) usando a Phantom. Devolve a assinatura (signature) já enviada à rede — isso é
// IRREVERSÍVEL assim que a Phantom confirma o envio.
export async function signAndSendRealSwap({ address, swapTransactionBase64 }) {
  const { provider } = await connectAndCheckAddress(address);
  const bytes = Uint8Array.from(atob(swapTransactionBase64), (c) => c.charCodeAt(0));
  const tx = VersionedTransaction.deserialize(bytes);
  try {
    const { signature } = await provider.signAndSendTransaction(tx);
    return signature;
  } catch (err) {
    throw explainSignError(err);
  }
}

// --- Teste de assinatura na devnet, sem nenhum risco financeiro real ---
// A Jupiter não tem liquidez real na devnet (só na mainnet), então não dá pra testar um swap de
// verdade lá. Isso testa só o mecanismo em si — a Phantom realmente assinando e enviando uma
// transação — com uma transferência mínima de SOL de teste (devnet) para o próprio endereço.
const DEVNET_EXPLORER = (sig) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;

export async function requestDevnetAirdrop() {
  const { publicKey } = await connectAndCheckAddress();
  const connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
  const owner = new PublicKey(publicKey);
  try {
    const sig = await connection.requestAirdrop(owner, 1_000_000_000); // 1 SOL de teste (devnet)
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
    const lamports = await connection.getBalance(owner);
    return { address: publicKey, solBalance: lamports / 1e9 };
  } catch {
    throw new Error(i18n.t('phantom.airdropFailed'));
  }
}

export async function runDevnetSignTest() {
  const { provider, publicKey } = await connectAndCheckAddress();
  const connection = new Connection(clusterApiUrl('devnet'), 'confirmed');
  const owner = new PublicKey(publicKey);
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  // VersionedTransaction (não a Transaction legada) — é o formato que a Phantom processa melhor
  // (e o mesmo formato que a Jupiter já devolve pro swap real, em signAndSendRealSwap).
  const message = new TransactionMessage({
    payerKey: owner,
    recentBlockhash: blockhash,
    instructions: [SystemProgram.transfer({ fromPubkey: owner, toPubkey: owner, lamports: 1000 })],
  }).compileToV0Message();
  const tx = new VersionedTransaction(message);
  let signature;
  try {
    ({ signature } = await provider.signAndSendTransaction(tx));
  } catch (err) {
    throw explainSignError(err);
  }
  try {
    await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, 'confirmed');
  } catch (err) {
    // "expirou" na confirmação não significa necessariamente que falhou (pode só ter demorado pra
    // confirmar o polling, ex.: o popup da Phantom levou um tempo pra ser aprovado) — confere o
    // status real da assinatura antes de desistir.
    // eslint-disable-next-line no-console
    console.error('[Phantom] confirmTransaction falhou, conferindo status real:', err);
    const status = await connection.getSignatureStatus(signature, { searchTransactionHistory: true });
    const landed = status?.value && !status.value.err && ['confirmed', 'finalized'].includes(status.value.confirmationStatus);
    if (!landed) {
      throw new Error(i18n.t('phantom.txExpired'));
    }
  }
  return { signature, explorerUrl: DEVNET_EXPLORER(signature) };
}

// Integração com a Phantom. `connectPhantom` continua somente leitura (só pede a chave pública).
// Assinatura/envio de transação real só acontece nas funções abaixo, e só quando o próprio usuário
// aciona uma ação explícita na interface (teste na devnet, ou execução real de um swap na mainnet) —
// nunca automaticamente.
import { Connection, PublicKey, SystemProgram, TransactionMessage, VersionedTransaction, clusterApiUrl } from '@solana/web3.js';

export function getPhantomProvider() {
  if (typeof window === 'undefined') return null;
  const provider = window.phantom?.solana ?? window.solana;
  return provider?.isPhantom ? provider : null;
}

export async function connectPhantom() {
  const provider = getPhantomProvider();
  if (!provider) throw new Error('Phantom não detectada neste navegador. Instale a extensão ou cole o endereço manualmente.');
  try {
    const resp = await provider.connect();
    return (resp?.publicKey ?? provider.publicKey).toString();
  } catch (err) {
    if (err?.code === 4001) throw new Error('Conexão recusada na Phantom.');
    throw new Error('Não foi possível conectar à Phantom.');
  }
}

function explainSignError(err) {
  // eslint-disable-next-line no-console
  console.error('[Phantom] erro ao assinar/enviar:', err); // erro completo (com stack) pra depuração
  if (err?.code === 4001) return new Error('Você cancelou a assinatura na Phantom.');
  if (err?.message) return new Error(err.message);
  return new Error('Não foi possível assinar/enviar a transação na Phantom.');
}

// Conecta (ou confirma a conexão já ativa) e garante que a chave pública conectada é exatamente
// `expectedAddress` — a Jupiter monta a transação de swap real pro endereço exato que a carteira
// analisada tinha, então só essa mesma carteira (na Phantom) pode assiná-la.
async function connectAndCheckAddress(expectedAddress) {
  const provider = getPhantomProvider();
  if (!provider) throw new Error('Phantom não detectada neste navegador.');
  const pk = await connectPhantom();
  if (expectedAddress && pk !== expectedAddress) {
    throw new Error(`A carteira conectada na Phantom (${pk.slice(0, 4)}…${pk.slice(-4)}) é diferente da carteira analisada (${expectedAddress.slice(0, 4)}…${expectedAddress.slice(-4)}). Conecte a Phantom com o mesmo endereço antes de assinar.`);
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
    throw new Error('Não foi possível pedir SOL de teste agora (a torneira da devnet tem limite de uso). Tente de novo em alguns minutos.');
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
      throw new Error('A transação expirou antes de confirmar (demorou demais pra aprovar na Phantom, ou a rede de teste está lenta). Tente de novo, aprovando assim que o popup abrir.');
    }
  }
  return { signature, explorerUrl: DEVNET_EXPLORER(signature) };
}

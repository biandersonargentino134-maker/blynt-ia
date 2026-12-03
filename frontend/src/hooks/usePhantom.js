// Integração somente leitura com a Phantom: lê apenas a chave pública (endereço).
// Nenhuma assinatura ou transação é solicitada.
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

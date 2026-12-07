const DEFAULT_RPC_URL = 'https://api.mainnet-beta.solana.com';
const TIMEOUT_MS = 10000;
const CACHE_TTL_MS = 15 * 1000;

// Programas de token SPL: o clássico e o Token-2022
const TOKEN_PROGRAMS = [
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
];

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const MINT_CACHE_TTL_MS = 5 * 60 * 1000;
const TX_CACHE_TTL_MS = 10 * 60 * 1000; // transação confirmada não muda; só evita refazer a mesma consulta em pouco tempo
const cache = new Map();
const mintCache = new Map();
const txCache = new Map();

export class SolanaError extends Error {
  constructor(message, { status = 502, code = 'UPSTREAM_ERROR' } = {}) {
    super(message);
    this.name = 'SolanaError';
    this.status = status;
    this.code = code;
  }
}

export function clearCache() {
  cache.clear();
  mintCache.clear();
  txCache.clear();
}

// Um endereço Solana é uma chave pública de 32 bytes codificada em base58.
export function isValidAddress(address) {
  if (typeof address !== 'string' || address.length < 32 || address.length > 44) return false;
  const bytes = [];
  let leadingZeros = 0;
  for (const ch of address) {
    const value = ALPHABET.indexOf(ch);
    if (value === -1) return false;
    let carry = value;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (const ch of address) {
    if (ch !== '1') break;
    leadingZeros++;
  }
  return bytes.length + leadingZeros === 32;
}

async function rpc(method, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(process.env.SOLANA_RPC_URL || DEFAULT_RPC_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: controller.signal,
    });
    if (res.status === 429) {
      throw new SolanaError('Limite de requisições do RPC da Solana atingido. Tente novamente em instantes.', {
        status: 429,
        code: 'RATE_LIMITED',
      });
    }
    if (!res.ok) {
      throw new SolanaError(`O RPC da Solana respondeu com erro ${res.status}.`, { code: 'UPSTREAM_STATUS' });
    }
    const json = await res.json();
    if (json.error) {
      throw new SolanaError('O RPC da Solana retornou um erro ao processar a consulta.', { code: 'RPC_ERROR' });
    }
    return json.result;
  } catch (err) {
    if (err instanceof SolanaError) throw err;
    if (err.name === 'AbortError') {
      throw new SolanaError('Tempo esgotado ao consultar o RPC da Solana.', { status: 504, code: 'TIMEOUT' });
    }
    throw new SolanaError('Não foi possível conectar ao RPC da Solana.', { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }
}

// Converte uma quantidade inteira (BigInt) em string decimal, ex.: 1500000n com 6 casas => "1.5"
export function formatUnits(raw, decimals) {
  const s = raw.toString().padStart(decimals + 1, '0');
  const whole = s.slice(0, s.length - decimals);
  const frac = s.slice(s.length - decimals).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

function aggregateTokens(accounts) {
  const byMint = new Map();
  for (const acc of accounts) {
    const info = acc?.account?.data?.parsed?.info;
    const amount = info?.tokenAmount;
    if (!info?.mint || !amount || typeof amount.amount !== 'string' || !Number.isInteger(amount.decimals)) continue;
    const raw = BigInt(amount.amount);
    const current = byMint.get(info.mint) || { mint: info.mint, raw: 0n, decimals: amount.decimals, accounts: 0 };
    current.raw += raw;
    current.accounts += 1;
    byMint.set(info.mint, current);
  }
  return [...byMint.values()]
    .filter((t) => t.raw > 0n)
    .sort((a, b) => a.mint.localeCompare(b.mint))
    .map((t) => {
      const amount = formatUnits(t.raw, t.decimals);
      return { mint: t.mint, amount, amountNumber: Number(amount), rawAmount: t.raw.toString(), decimals: t.decimals, accounts: t.accounts };
    });
}

// Saldos de SOL e tokens SPL de um endereço público (somente leitura).
export async function getWalletBalances(address) {
  const cached = cache.get(address);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return { ...cached.value, cached: true };
  }

  const [balance, ...tokenResults] = await Promise.all([
    rpc('getBalance', [address, { commitment: 'confirmed' }]),
    ...TOKEN_PROGRAMS.map((programId) =>
      rpc('getTokenAccountsByOwner', [address, { programId }, { encoding: 'jsonParsed', commitment: 'confirmed' }])
    ),
  ]);

  if (typeof balance?.value !== 'number' || tokenResults.some((r) => !Array.isArray(r?.value))) {
    throw new SolanaError('Resposta inesperada do RPC da Solana.', { code: 'BAD_RESPONSE' });
  }

  const lamports = BigInt(balance.value);
  const solString = formatUnits(lamports, 9);
  const value = {
    address,
    sol: { lamports: lamports.toString(), amount: solString, amountNumber: Number(solString) },
    tokens: aggregateTokens(tokenResults.flatMap((r) => r.value)),
    fetchedAt: new Date().toISOString(),
  };
  cache.set(address, { at: Date.now(), value });
  return { ...value, cached: false };
}

// Lê as autoridades de um mint (mintAuthority e freezeAuthority) direto da blockchain.
// Se alguma delas ainda existir (não for null), o criador do token ainda pode
// emitir novos tokens ou congelar contas — um sinal de risco/golpe.
export async function getTokenMintInfo(mintAddress) {
  const cached = mintCache.get(mintAddress);
  if (cached && Date.now() - cached.at < MINT_CACHE_TTL_MS) {
    return { ...cached.value, cached: true };
  }

  const result = await rpc('getAccountInfo', [mintAddress, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
  const parsed = result?.value?.data?.parsed;

  if (!parsed || parsed.type !== 'mint' || !parsed.info) {
    throw new SolanaError(`Conta de mint inválida ou não encontrada: ${mintAddress}`, {
      status: 404,
      code: 'MINT_NOT_FOUND',
    });
  }

  const info = parsed.info;
  const value = {
    mint: mintAddress,
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    supply: info.supply ?? null,
    decimals: typeof info.decimals === 'number' ? info.decimals : null,
    fetchedAt: new Date().toISOString(),
  };
  mintCache.set(mintAddress, { at: Date.now(), value });
  return { ...value, cached: false };
}

// true se o token ainda tiver mintAuthority ou freezeAuthority ativas (sinal de risco).
export function isMintRisky(mintInfo) {
  return Boolean(mintInfo?.mintAuthority) || Boolean(mintInfo?.freezeAuthority);
}

// Últimas assinaturas (transações) de um endereço, mais recente primeiro. Cada item já traz
// slot, horário, sucesso/falha (campo "err") e memo, sem precisar buscar a transação inteira.
export async function getRecentSignatures(address, limit) {
  const result = await rpc('getSignaturesForAddress', [address, { limit, commitment: 'confirmed' }]);
  return Array.isArray(result) ? result : [];
}

// Transação completa (decodificada), usada pra extrair o que de fato mudou de saldo.
// Pode retornar null se a transação não for mais encontrada (raro, mas acontece em RPCs públicos).
export async function getParsedTransaction(signature) {
  const cached = txCache.get(signature);
  if (cached && Date.now() - cached.at < TX_CACHE_TTL_MS) return cached.value;

  const result = await rpc('getTransaction', [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]);
  txCache.set(signature, { at: Date.now(), value: result });
  return result;
}

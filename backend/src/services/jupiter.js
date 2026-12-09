// Integração com a Jupiter (preço real de swap, agregando DEXes da Solana).
// `getJupiterQuote` só cota (usado pra enriquecer o simulador hipotético de `simulate.js` com
// "o que a Jupiter cotaria agora"). `getJupiterSwapTransaction` monta uma transação de swap REAL,
// mas devolve ela sem assinar — quem assina e envia é sempre a carteira do usuário (Phantom), via
// `services/swapExecution.js`; este backend nunca guarda chave nem assina nada.
const BASE_URL = process.env.JUPITER_BASE_URL || 'https://lite-api.jup.ag/swap/v1';
const TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 10 * 1000; // cotação muda rápido; cache curto só evita duplicar chamadas idênticas em sequência

export const SOL_MINT = 'So11111111111111111111111111111111111111112';

const cache = new Map();

export class JupiterError extends Error {
  constructor(message, { status = 502, code = 'UPSTREAM_ERROR' } = {}) {
    super(message);
    this.name = 'JupiterError';
    this.status = status;
    this.code = code;
  }
}

export function clearCache() {
  cache.clear();
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// amount: inteiro (string ou number) em unidades mínimas (raw) do inputMint, modo ExactIn.
export async function getJupiterQuote({ inputMint, outputMint, amount, slippageBps = 50 }) {
  const key = `quote:${inputMint}:${outputMint}:${amount}:${slippageBps}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { ...cached.value, cached: true };

  const url = new URL(`${BASE_URL}/quote`);
  url.searchParams.set('inputMint', inputMint);
  url.searchParams.set('outputMint', outputMint);
  url.searchParams.set('amount', String(amount));
  url.searchParams.set('slippageBps', String(slippageBps));
  url.searchParams.set('restrictIntermediateTokens', 'true');

  const headers = {};
  if (process.env.JUPITER_API_KEY) headers['x-api-key'] = process.env.JUPITER_API_KEY;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, { headers, signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') throw new JupiterError('A Jupiter demorou demais para responder.', { code: 'TIMEOUT' });
    throw new JupiterError('Não foi possível conectar à API da Jupiter.', { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 429) throw new JupiterError('Limite de requisições da Jupiter atingido. Tente novamente em instantes.', { status: 429, code: 'RATE_LIMITED' });
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 300); } catch { /* ignora */ }
    // A Jupiter responde 400/404 quando não existe rota de swap entre os dois tokens (ex.: sem liquidez).
    if (res.status === 400 || res.status === 404) {
      throw new JupiterError('Não há rota de swap disponível entre esses dois ativos na Jupiter agora (pode ser falta de liquidez).', { status: 404, code: 'NO_ROUTE' });
    }
    throw new JupiterError(`A Jupiter respondeu com erro ${res.status}.`, { code: 'UPSTREAM_STATUS', detail });
  }

  const data = await res.json();
  if (!data || typeof data.outAmount !== 'string') {
    throw new JupiterError('Resposta inesperada da Jupiter.', { code: 'BAD_RESPONSE' });
  }

  const value = {
    inputMint: data.inputMint, outputMint: data.outputMint,
    inAmount: data.inAmount, outAmount: data.outAmount,
    otherAmountThreshold: data.otherAmountThreshold ?? null,
    priceImpactPct: num(Number(data.priceImpactPct)),
    slippageBps: data.slippageBps ?? slippageBps,
    route: Array.isArray(data.routePlan)
      ? data.routePlan.map((s) => ({ dex: s.swapInfo?.label ?? null, pct: s.percent ?? null }))
      : [],
    contextSlot: data.contextSlot ?? null,
    fetchedAt: new Date().toISOString(),
    raw: data, // resposta completa e crua da Jupiter — exigida (inteira, sem normalizar) por getJupiterSwapTransaction
  };
  cache.set(key, { at: Date.now(), value });
  return { ...value, cached: false };
}

// Monta (mas NÃO assina) a transação de swap real pra uma cotação já obtida. `quoteResponse` deve
// ser o campo `raw` de uma chamada recente a getJupiterQuote (a Jupiter exige a cotação exata, não
// um resumo). Devolve a transação serializada em base64, pronta pra ser assinada pela carteira do
// próprio usuário (nunca por este backend).
export async function getJupiterSwapTransaction({ quoteResponse, userPublicKey, priorityFeeLamports }) {
  const url = `${BASE_URL}/swap`;
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.JUPITER_API_KEY) headers['x-api-key'] = process.env.JUPITER_API_KEY;

  const body = {
    quoteResponse, userPublicKey,
    wrapAndUnwrapSol: true,
    dynamicComputeUnitLimit: true,
    prioritizationFeeLamports: priorityFeeLamports ?? 'auto',
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') throw new JupiterError('A Jupiter demorou demais para responder.', { code: 'TIMEOUT' });
    throw new JupiterError('Não foi possível conectar à API da Jupiter.', { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 429) throw new JupiterError('Limite de requisições da Jupiter atingido. Tente novamente em instantes.', { status: 429, code: 'RATE_LIMITED' });
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.text()).slice(0, 300); } catch { /* ignora */ }
    throw new JupiterError(`A Jupiter não conseguiu montar a transação de swap (erro ${res.status}).`, { code: 'UPSTREAM_STATUS', detail });
  }

  const data = await res.json();
  if (!data || typeof data.swapTransaction !== 'string') {
    throw new JupiterError('Resposta inesperada da Jupiter ao montar a transação.', { code: 'BAD_RESPONSE' });
  }

  return {
    swapTransactionBase64: data.swapTransaction,
    lastValidBlockHeight: data.lastValidBlockHeight ?? null,
    prioritizationFeeLamports: data.prioritizationFeeLamports ?? null,
  };
}

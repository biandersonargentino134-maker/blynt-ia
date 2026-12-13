import i18n from '../i18n/index.js';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export class ApiError extends Error {
  constructor(message, { status = null, code = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function apiGet(path, { signal } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, { signal });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Não foi possível conectar ao servidor. Verifique se o backend está rodando.', { code: 'NETWORK' });
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    // resposta sem JSON
  }
  if (!res.ok) {
    throw new ApiError(body?.error ?? `Erro ${res.status} ao consultar o servidor.`, { status: res.status, code: body?.code ?? null });
  }
  return body;
}

export const getHealth = (options) => apiGet('/api/health', options);
export const getPrices = (ids, options) =>
  apiGet(`/api/market/prices${ids ? `?ids=${encodeURIComponent(ids.join(','))}` : ''}`, options);
// Os textos dos alertas (título/descrição/critério) são gerados no backend no idioma pedido.
export const getMarketRisks = (ids, options) =>
  apiGet(`/api/market/risks?language=${i18n.language}${ids ? `&ids=${encodeURIComponent(ids.join(','))}` : ''}`, options);
export const getPortfolio = (address, options) => apiGet(`/api/wallet/${address}/portfolio`, options);
export const getWalletRisks = (address, options) => apiGet(`/api/wallet/${address}/risks?language=${i18n.language}`, options);
export const getWalletActivity = (address, { limit } = {}, options) =>
  apiGet(`/api/wallet/${address}/activity${limit ? `?limit=${limit}` : ''}`, options);
export const getTokenXray = (mint, options) => apiGet(`/api/token/${mint}/xray?language=${i18n.language}`, options);
export const getSolanaRadar = ({ kind = 'trending', duration = '24h' } = {}, options) =>
  apiGet(`/api/token/radar?kind=${kind}${kind === 'trending' ? `&duration=${duration}` : ''}`, options);

export async function apiPost(path, body, { signal } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Não foi possível conectar ao servidor. Verifique se o backend está rodando.', { code: 'NETWORK' });
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // resposta sem JSON
  }
  if (!res.ok) {
    throw new ApiError(data?.error ?? `Erro ${res.status} ao consultar o servidor.`, { status: res.status, code: data?.code ?? null });
  }
  return data;
}

// message: texto da pergunta; address: carteira pública opcional; history: [{ role: 'user'|'assistant', text }]
// A IA responde no idioma selecionado na interface (i18n.language), não no idioma da pergunta em si.
export const askAgent = ({ message, address, history }, options) =>
  apiPost('/api/ai/agent', { message, language: i18n.language, ...(address ? { address } : {}), ...(history?.length ? { history } : {}) }, options);

// from/to: "SOL", o mint de um token da carteira, ou (só "to") um ID da CoinGecko. percent: 1 a 100.
export const simulateSwap = (address, { from, to, percent, realQuote }, options) =>
  apiPost(`/api/wallet/${address}/simulate-swap`, { from, to, percent, realQuote }, options);

// Monta (não assina) a transação de um swap REAL via Jupiter — quem assina é a Phantom, no frontend.
export const prepareRealSwap = (address, { from, to, percent }, options) =>
  apiPost(`/api/wallet/${address}/prepare-real-swap`, { from, to, percent }, options);

// alert: o alerta estruturado (título, descrição, indicador, valor, limiar, critério etc.).
export const explainAlert = (alert, options) =>
  apiPost('/api/ai/explain-alert', { alert, language: i18n.language }, options);

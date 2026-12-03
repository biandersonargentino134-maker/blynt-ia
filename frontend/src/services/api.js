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
export const getMarketRisks = (ids, options) =>
  apiGet(`/api/market/risks${ids ? `?ids=${encodeURIComponent(ids.join(','))}` : ''}`, options);
export const getPortfolio = (address, options) => apiGet(`/api/wallet/${address}/portfolio`, options);
export const getWalletRisks = (address, options) => apiGet(`/api/wallet/${address}/risks`, options);

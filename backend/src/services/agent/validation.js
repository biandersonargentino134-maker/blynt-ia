import { DEFAULT_ASSET_IDS, MAX_IDS_PER_REQUEST } from '../../config/assets.js';
import { isValidAddress } from '../solana.js';

const ID_PATTERN = /^[a-z0-9-]{1,64}$/;

export class ToolArgError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ToolArgError';
  }
}

// ids: array de IDs da CoinGecko (ou string separada por vírgula). Ausente => ativos padrão.
export function parseAssetIds(value) {
  if (value === undefined || value === null) return DEFAULT_ASSET_IDS;
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : null;
  if (!list || !list.every((v) => typeof v === 'string')) {
    throw new ToolArgError('"ids" deve ser uma lista de IDs da CoinGecko (ex.: ["bitcoin","solana"]).');
  }
  const ids = [...new Set(list.map((s) => s.trim().toLowerCase()).filter(Boolean))];
  if (ids.length === 0) return DEFAULT_ASSET_IDS;
  if (ids.length > MAX_IDS_PER_REQUEST || !ids.every((id) => ID_PATTERN.test(id))) {
    throw new ToolArgError(`Informe de 1 a ${MAX_IDS_PER_REQUEST} IDs da CoinGecko (minúsculas, números e hífen).`);
  }
  return ids;
}

export function parseAddress(value) {
  if (typeof value !== 'string' || !isValidAddress(value.trim())) {
    throw new ToolArgError('"address" deve ser um endereço público Solana válido (base58, 32 bytes).');
  }
  return value.trim();
}

export function parseMint(value) {
  if (typeof value !== 'string' || !isValidAddress(value.trim())) {
    throw new ToolArgError('"mint" deve ser o endereço do mint de um token Solana (base58, 32 bytes).');
  }
  return value.trim();
}

// id: um único ID da CoinGecko (ex.: "solana").
export function parseAssetId(value) {
  const id = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!id || !ID_PATTERN.test(id)) {
    throw new ToolArgError('"id" deve ser um único ID da CoinGecko (ex.: "solana", "bitcoin").');
  }
  return id;
}

const ALLOWED_DAYS = [7, 30, 90];
export function parseDays(value) {
  if (value === undefined || value === null) return 7;
  const n = Number(value);
  if (!ALLOWED_DAYS.includes(n)) {
    throw new ToolArgError(`"days" deve ser um destes valores: ${ALLOWED_DAYS.join(', ')}.`);
  }
  return n;
}

// query: nome ou ID de uma categoria da CoinGecko (ex.: "solana-ecosystem", "meme").
export function parseCategoryQuery(value) {
  const q = typeof value === 'string' ? value.trim() : '';
  if (!q || q.length > 60) {
    throw new ToolArgError('"category" deve ser o nome ou ID de uma categoria da CoinGecko (ex.: "solana-ecosystem").');
  }
  return q;
}

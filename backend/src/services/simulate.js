import { groupPositions, evaluateWalletRisks } from './risk.js';
import { getMarkets, getSolanaTokenPrices } from './coingecko.js';
import { getTokenMintInfo } from './solana.js';
import { getJupiterQuote, JupiterError, SOL_MINT as JUPITER_SOL_MINT } from './jupiter.js';

export class SimulationError extends Error {
  constructor(message, { status = 400, code = 'SIMULATION_ERROR' } = {}) {
    super(message);
    this.name = 'SimulationError';
    this.status = status;
    this.code = code;
  }
}

// Mint resolvido do grupo: SOL (wrapped) para o grupo "SOL" nativo, ou o mint do token.
// Exportado: services/swapExecution.js usa a mesma resolução pro swap real.
export function resolveMint(group) {
  return group.key === 'SOL' ? JUPITER_SOL_MINT : group.mint;
}

// Preço USD "fresco" de um mint, só pra converter o valor simulado (em USD) em quantidade de
// tokens — a cotação real da Jupiter trabalha em unidades do token, não em dólares.
export async function freshPriceUsd(mint, svc) {
  if (mint === JUPITER_SOL_MINT) {
    const { assets } = await svc.getMarkets(['solana']);
    return assets[0]?.priceUsd ?? null;
  }
  const { prices } = await svc.getSolanaTokenPrices([mint]);
  return prices.get(mint)?.priceUsd ?? null;
}

export function mintDecimals(mint, svc) {
  return mint === JUPITER_SOL_MINT ? Promise.resolve(9) : svc.getTokenMintInfo(mint).then((i) => i.decimals);
}

// Tenta buscar uma cotação real da Jupiter (preço de mercado agregando DEXes) pro mesmo swap
// simulado. É só um complemento informativo: nunca falha a simulação, nunca assina ou envia nada.
// Precisa que os dois lados tenham mint resolvível (ambos na carteira, ou um deles SOL).
async function tryRealQuote({ fromGroup, toGroup, amountUsd }, svc) {
  const inputMint = resolveMint(fromGroup);
  const outputMint = resolveMint(toGroup);
  if (!inputMint) return { available: false, reason: 'NO_MINT_FOR_FROM' };
  if (!outputMint) return { available: false, reason: 'NO_MINT_FOR_TO' };
  if (inputMint === outputMint) return { available: false, reason: 'SAME_MINT' };
  if (amountUsd <= 0) return { available: false, reason: 'ZERO_AMOUNT' };

  const [inDecimalsRes, outDecimalsRes, priceRes] = await Promise.allSettled([
    mintDecimals(inputMint, svc),
    mintDecimals(outputMint, svc),
    freshPriceUsd(inputMint, svc),
  ]);
  const inDecimals = inDecimalsRes.status === 'fulfilled' ? inDecimalsRes.value : null;
  const outDecimals = outDecimalsRes.status === 'fulfilled' ? outDecimalsRes.value : null;
  const priceUsd = priceRes.status === 'fulfilled' ? priceRes.value : null;
  if (!Number.isInteger(inDecimals)) return { available: false, reason: 'DECIMALS_UNAVAILABLE' };
  if (!(typeof priceUsd === 'number' && priceUsd > 0)) return { available: false, reason: 'PRICE_UNAVAILABLE' };

  const tokenAmount = amountUsd / priceUsd;
  const rawAmount = Math.round(tokenAmount * 10 ** inDecimals);
  if (!(rawAmount > 0)) return { available: false, reason: 'ZERO_AMOUNT' };

  try {
    const quote = await svc.getJupiterQuote({ inputMint, outputMint, amount: rawAmount });
    const inAmountTokens = Number(quote.inAmount) / 10 ** inDecimals;
    const outAmountTokens = Number.isInteger(outDecimals) ? Number(quote.outAmount) / 10 ** outDecimals : null;
    const { raw, ...displayQuote } = quote; // "raw" é interno (só pro swap real); não vai na cotação exibida
    return { available: true, quote: { ...displayQuote, inAmountTokens, outAmountTokens } };
  } catch (err) {
    if (err instanceof JupiterError) return { available: false, reason: err.code };
    return { available: false, reason: 'UPSTREAM_ERROR' };
  }
}

const round = (n, d = 2) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};

function findGroup(groups, key) {
  const k = typeof key === 'string' ? key.trim() : '';
  if (!k) return null;
  if (k.toUpperCase() === 'SOL') return groups.find((g) => g.key === 'SOL') ?? null;
  return groups.find((g) => g.mint === k) ?? null;
}

// Converte uma lista de grupos (mesmo formato de groupPositions) num "portfólio" simplificado
// que evaluateWalletRisks sabe processar, recalculando a variação 24h ponderada pelo novo valor.
function groupsToPortfolioLike(groups) {
  const positions = groups.map((g) => ({
    type: g.key === 'SOL' ? 'SOL' : 'TOKEN',
    mint: g.mint, symbol: g.symbol, name: g.name,
    change24hPct: g.change24hPct, volume24hUsd: g.volume24hUsd, marketCapUsd: g.marketCapUsd,
    valueUsd: g.valueUsd,
  }));
  const total = positions.reduce((a, p) => a + p.valueUsd, 0);
  const withChange = positions.filter((p) => p.change24hPct !== null && p.change24hPct !== undefined && p.change24hPct > -100);
  let change24hPct = null;
  if (withChange.length > 0 && total > 0) {
    const now = withChange.reduce((a, p) => a + p.valueUsd, 0);
    const before = withChange.reduce((a, p) => a + p.valueUsd / (1 + p.change24hPct / 100), 0);
    change24hPct = before > 0 ? round(((now - before) / before) * 100) : null;
  }
  return { totals: { valueUsd: round(total), change24hPct, pricedAssets: positions.length, tokensWithoutPrice: 0, tokensSkippedByLimit: 0 }, positions };
}

function hhiOf(groups) {
  const total = groups.reduce((a, g) => a + g.valueUsd, 0);
  if (total <= 0) return 0;
  const shares = groups.map((g) => (g.valueUsd / total) * 100);
  return round(shares.reduce((a, s) => a + s * s, 0), 0);
}

function topConcentration(groups) {
  const total = groups.reduce((a, g) => a + g.valueUsd, 0);
  if (total <= 0 || groups.length === 0) return null;
  const sorted = [...groups].sort((a, b) => b.valueUsd - a.valueUsd);
  return { key: sorted[0].key, symbol: sorted[0].symbol, pct: round((sorted[0].valueUsd / total) * 100, 2) };
}

export function validateSwapArgs({ from, to, percent }) {
  if (typeof from !== 'string' || !from.trim()) {
    throw new SimulationError('"from" é obrigatório (use "SOL" ou o endereço de um mint da carteira).', { code: 'INVALID_FROM' });
  }
  if (typeof to !== 'string' || !to.trim()) {
    throw new SimulationError('"to" é obrigatório (use "SOL", o mint de um token da carteira ou um ID da CoinGecko).', { code: 'INVALID_TO' });
  }
  if (!(typeof percent === 'number' && Number.isFinite(percent) && percent > 0 && percent <= 100)) {
    throw new SimulationError('"percent" deve ser um número entre 1 e 100.', { code: 'INVALID_PERCENT' });
  }
}

// Resolve os grupos de origem/destino e o valor em USD da troca — usado tanto pela simulação
// hipotética quanto pela preparação do swap real (services/swapExecution.js), pra garantir que os
// dois concordem exatamente sobre "o que está sendo trocado".
export async function resolveSwapGroups(portfolio, { from, to, percent }, svc) {
  const beforeGroups = groupPositions(portfolio.positions);
  const fromGroup = findGroup(beforeGroups, from);
  if (!fromGroup) {
    throw new SimulationError(`Ativo de origem "${from}" não encontrado entre os ativos precificados da carteira.`, { code: 'FROM_NOT_FOUND' });
  }

  let toGroup = findGroup(beforeGroups, to);
  let toIsNew = false;
  if (!toGroup) {
    const { assets, notFound } = await svc.getMarkets([to.trim().toLowerCase()]);
    const asset = assets[0];
    if (!asset || notFound.includes(to.trim().toLowerCase())) {
      throw new SimulationError(`Ativo de destino "${to}" não está na carteira nem é um ID válido da CoinGecko.`, { code: 'TO_NOT_FOUND' });
    }
    toGroup = {
      key: asset.id, symbol: asset.symbol?.toUpperCase() ?? null, name: asset.name, mint: null,
      valueUsd: 0, change24hPct: asset.change24hPct, volume24hUsd: asset.volume24hUsd, marketCapUsd: asset.marketCapUsd,
    };
    toIsNew = true;
  }

  if (fromGroup.key === toGroup.key) {
    throw new SimulationError('O ativo de origem e o de destino não podem ser o mesmo.', { code: 'SAME_ASSET' });
  }

  const amountUsd = round((fromGroup.valueUsd * percent) / 100, 4);
  return { beforeGroups, fromGroup, toGroup, toIsNew, amountUsd };
}

// Simula trocar `percent`% do valor do ativo `from` pelo ativo `to`, sem nenhuma transação real,
// e recalcula concentração, HHI e alertas de risco antes e depois.
// `from`/`to`: 'SOL' ou o mint de um token já presente na carteira. `to` também pode ser um ID
// da CoinGecko (ex.: "usd-coin") para simular entrar num ativo que a carteira ainda não tem —
// nesse caso buscamos os dados de mercado dele para a comparação de risco ficar completa.
export async function simulateSwap(portfolio, { from, to, percent, realQuote = false }, deps = {}) {
  const svc = { getMarkets, getSolanaTokenPrices, getTokenMintInfo, getJupiterQuote, ...deps };

  validateSwapArgs({ from, to, percent });
  const { beforeGroups, fromGroup, toGroup, toIsNew, amountUsd } = await resolveSwapGroups(portfolio, { from, to, percent }, svc);
  const afterGroups = beforeGroups
    .map((g) => (g.key === fromGroup.key ? { ...g, valueUsd: round(g.valueUsd - amountUsd, 4) } : g))
    .filter((g) => g.key !== fromGroup.key || g.valueUsd > 1e-6);

  const existingToIndex = afterGroups.findIndex((g) => g.key === toGroup.key);
  if (existingToIndex >= 0) {
    afterGroups[existingToIndex] = { ...afterGroups[existingToIndex], valueUsd: round(afterGroups[existingToIndex].valueUsd + amountUsd, 4) };
  } else {
    afterGroups.push({ ...toGroup, valueUsd: amountUsd });
  }

  const beforeRisk = evaluateWalletRisks(groupsToPortfolioLike(beforeGroups));
  const afterRisk = evaluateWalletRisks(groupsToPortfolioLike(afterGroups));
  const totalValueUsd = round(beforeGroups.reduce((a, g) => a + g.valueUsd, 0));

  // Cotação real (opcional, via Jupiter): nunca derruba a simulação se falhar.
  let realQuoteResult = null;
  if (realQuote) {
    try {
      realQuoteResult = await tryRealQuote({ fromGroup, toGroup, amountUsd }, svc);
    } catch {
      realQuoteResult = { available: false, reason: 'UPSTREAM_ERROR' };
    }
  }

  return {
    swap: {
      from: { key: fromGroup.key, symbol: fromGroup.symbol, mint: fromGroup.mint },
      to: { key: toGroup.key, symbol: toGroup.symbol, mint: toGroup.mint, isNew: toIsNew },
      percent, amountUsd, totalValueUsd,
    },
    before: { concentration: topConcentration(beforeGroups), hhi: hhiOf(beforeGroups), summary: beforeRisk.summary, alerts: beforeRisk.alerts },
    after: { concentration: topConcentration(afterGroups), hhi: hhiOf(afterGroups), summary: afterRisk.summary, alerts: afterRisk.alerts },
    realQuote: realQuoteResult,
    disclaimer: 'Simulação hipotética, sem nenhuma transação real. Não considera taxas, impostos, slippage nem mudança de preço durante a troca; usa os dados de mercado mais recentes disponíveis (ou, quando pedida, uma cotação real da Jupiter agregando DEXes — que também não é uma transação, só um preço de referência do momento). Não é recomendação financeira.',
  };
}

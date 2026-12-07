import { getOnchainTrendingPools, getOnchainNewPools } from './coingecko.js';
import { RISK_RULES, RISK_DISCLAIMER } from '../config/riskRules.js';
import { levelAtMost } from './risk.js';

// Solana Radar: pools novas ou em alta na rede Solana (GeckoTerminal/CoinGecko), para descoberta —
// "o que está sendo negociado agora", sem precisar de um mint específico (isso é o Raio-X).
export async function getSolanaRadar({ kind = 'trending', duration = '24h', page = 1 } = {}) {
  const network = 'solana';
  const { pools, fetchedAt } = kind === 'new'
    ? await getOnchainNewPools(network, { page })
    : await getOnchainTrendingPools(network, { duration });

  return {
    network,
    duration: kind === 'trending' ? duration : undefined,
    page: kind === 'new' ? page : undefined,
    fetchedAt,
    pools: pools.map((p) => ({
      ...p,
      // Mesmo limiar de liquidez do Raio-X, só pra dar um sinal visual rápido na lista (não é um alerta completo).
      liquidityLevel: p.liquidityUsd !== null ? levelAtMost(p.liquidityUsd, RISK_RULES.tokenLowLiquidityUsd) : null,
    })),
    disclaimer: `${RISK_DISCLAIMER} "Em alta"/"novas" refletem atividade e engajamento no GeckoTerminal, não qualidade, segurança ou recomendação do token.`,
  };
}

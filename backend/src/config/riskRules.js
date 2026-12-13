// Limiares iniciais das regras de risco. São heurísticas simples e ajustáveis, não padrões de mercado.
// Em regras "min" (quedas), o valor é negativo: -10 significa queda de 10% ou mais.
export const RISK_RULES = {
  // Carteira
  concentration: { medium: 50, high: 70 },        // % do maior ativo (SOL e wSOL agrupados)
  hhi: { medium: 2500, high: 5000 },              // índice Herfindahl-Hirschman (0–10000) dos ativos agrupados
  positionDrop24h: { medium: -10, high: -20, minSharePct: 1 },
  portfolioDrop24h: { medium: -5, high: -10 },
  lowVolume24hUsd: { medium: 50000, high: 10000, minSharePct: 1 }, // volume 24h abaixo do valor
  // Mercado (ativos individuais)
  assetDrop24h: { medium: -10, high: -20 },
  assetDrop7d: { medium: -20, high: -35 },
  volatility24h: { medium: 15, high: 30 },        // (máxima - mínima) / mínima, em %
  turnover: { medium: 0.5, high: 1 },             // volume 24h / market cap
  // Raio-X de token (dados on-chain da CoinGecko/GeckoTerminal)
  tokenTop10Concentration: { medium: 50, high: 70 },  // % do supply nos 10 maiores holders
  tokenDeveloperHolding: { medium: 10, high: 25 },    // % do supply na carteira do desenvolvedor
  tokenLowLiquidityUsd: { medium: 20000, high: 5000 }, // reserva total das pools em USD (quanto MENOR, pior)
};

export const RISK_DISCLAIMER =
  'Indicadores calculados por regras simples sobre dados da CoinGecko e da Solana. Não é recomendação financeira nem previsão de preços.';

export const RISK_DISCLAIMER_EN =
  'Indicators calculated by simple rules over CoinGecko and Solana data. Not financial advice or a price forecast.';

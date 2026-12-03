// Tokens SPL conhecidos (mint -> metadados). Servem para dar nome ao ativo e para
// serem consultados primeiro quando a carteira tem tokens demais para precificar todos.
export const KNOWN_TOKENS = {
  So11111111111111111111111111111111111111112: { symbol: 'wSOL', name: 'Wrapped SOL' },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { symbol: 'USDC', name: 'USD Coin' },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenEiAs: { symbol: 'USDT', name: 'Tether USD' },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: { symbol: 'JUP', name: 'Jupiter' },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: { symbol: 'BONK', name: 'Bonk' },
};

// Limite de tokens consultados na CoinGecko por análise (protege contra carteiras com milhares de tokens).
export const MAX_PRICED_TOKENS = 300;
export const TOKEN_PRICE_BATCH_SIZE = 100;

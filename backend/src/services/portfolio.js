import { getWalletBalances } from './solana.js';
import { getMarkets, getSolanaTokenPrices, CoinGeckoError } from './coingecko.js';
import { KNOWN_TOKENS, MAX_PRICED_TOKENS, TOKEN_PRICE_BATCH_SIZE } from '../config/tokens.js';

const round = (n, d) => {
  const f = 10 ** d;
  return Math.round(n * f) / f;
};

// NFTs e itens colecionáveis costumam ter 0 casas decimais e quantidade 1.
export function isNftLike(token) {
  return token.decimals === 0 && token.rawAmount === '1';
}

// Escolhe quais tokens consultar: conhecidos primeiro, depois os demais, até o limite.
export function selectTokensToPrice(tokens, max = MAX_PRICED_TOKENS) {
  const candidates = tokens.filter((t) => !isNftLike(t));
  const known = candidates.filter((t) => KNOWN_TOKENS[t.mint]);
  const others = candidates.filter((t) => !KNOWN_TOKENS[t.mint]);
  const ordered = [...known, ...others];
  return {
    selected: ordered.slice(0, max),
    candidates: candidates.length,
    skippedByLimit: Math.max(0, ordered.length - max),
    nftLike: tokens.length - candidates.length,
  };
}

// Função pura: monta o portfólio a partir de dados já obtidos. Não faz nenhuma requisição.
export function buildPortfolio({ sol, solPrice, tokens, tokenPrices, counts }) {
  const raw = [];

  if (solPrice && sol.amountNumber > 0) {
    raw.push({
      type: 'SOL', mint: null, symbol: 'SOL', name: 'Solana',
      amount: sol.amount, priceUsd: solPrice.priceUsd, change24hPct: solPrice.change24hPct,
      volume24hUsd: solPrice.volume24hUsd ?? null, marketCapUsd: solPrice.marketCapUsd ?? null,
      valueUsd: sol.amountNumber * solPrice.priceUsd,
    });
  }
  for (const t of tokens) {
    const p = tokenPrices.get(t.mint);
    if (!p) continue;
    const known = KNOWN_TOKENS[t.mint];
    raw.push({
      type: 'TOKEN', mint: t.mint, symbol: known?.symbol ?? null, name: known?.name ?? null,
      amount: t.amount, priceUsd: p.priceUsd, change24hPct: p.change24hPct,
      volume24hUsd: p.volume24hUsd ?? null, marketCapUsd: p.marketCapUsd ?? null,
      valueUsd: t.amountNumber * p.priceUsd,
    });
  }

  const priced = raw.filter((x) => Number.isFinite(x.valueUsd) && x.valueUsd > 0).sort((a, b) => b.valueUsd - a.valueUsd);
  const total = priced.reduce((acc, x) => acc + x.valueUsd, 0);

  const positions = priced.map((x) => ({
    ...x,
    valueUsd: round(x.valueUsd, 4),
    sharePct: round((x.valueUsd / total) * 100, 2),
  }));

  let concentration = null;
  let change24hPct = null;
  if (total > 0) {
    const shares = priced.map((x) => (x.valueUsd / total) * 100);
    concentration = {
      top1Pct: round(shares[0], 2),
      top3Pct: round(shares.slice(0, 3).reduce((a, b) => a + b, 0), 2),
      // Índice Herfindahl-Hirschman: 10000 = tudo em um ativo; valores baixos = carteira diversificada.
      hhi: round(shares.reduce((a, s) => a + s * s, 0), 0),
      assetsCount: priced.length,
    };
    // Variação 24h estimada, só sobre posições que têm dado de variação.
    const withChange = priced.filter((x) => x.change24hPct !== null && x.change24hPct > -100);
    if (withChange.length > 0) {
      const now = withChange.reduce((a, x) => a + x.valueUsd, 0);
      const before = withChange.reduce((a, x) => a + x.valueUsd / (1 + x.change24hPct / 100), 0);
      change24hPct = before > 0 ? round(((now - before) / before) * 100, 2) : null;
    }
  }

  const pricedTokens = positions.filter((p) => p.type === 'TOKEN').length;
  return {
    totals: {
      valueUsd: round(total, 2),
      pricedAssets: positions.length,
      change24hPct,
      tokensInWallet: counts.tokensInWallet,
      tokensPriced: pricedTokens,
      tokensWithoutPrice: Math.max(0, counts.candidates - pricedTokens),
      tokensSkippedByLimit: counts.skippedByLimit,
      nftLikeIgnored: counts.nftLike,
    },
    positions,
    concentration,
  };
}

export async function getPortfolio(address) {
  const wallet = await getWalletBalances(address);
  const sel = selectTokensToPrice(wallet.tokens);
  const warnings = [];

  // Preço do SOL é essencial: se falhar, o erro da CoinGecko segue para o tratador central.
  const markets = await getMarkets(['solana']);
  const solAsset = markets.assets.find((a) => a.id === 'solana');
  if (!solAsset || solAsset.priceUsd === null) {
    throw new CoinGeckoError('A CoinGecko não retornou o preço do SOL.', { code: 'BAD_RESPONSE' });
  }
  const solPrice = {
    priceUsd: solAsset.priceUsd,
    change24hPct: solAsset.change24hPct,
    volume24hUsd: solAsset.volume24hUsd,
    marketCapUsd: solAsset.marketCapUsd,
  };

  // Preço dos tokens é degradável: falha vira aviso e os tokens ficam "sem preço".
  let tokenPrices = new Map();
  if (sel.selected.length > 0) {
    const result = await getSolanaTokenPrices(sel.selected.map((t) => t.mint), TOKEN_PRICE_BATCH_SIZE);
    tokenPrices = result.prices;
    if (result.errors.length > 0) {
      warnings.push(`Parte dos preços de tokens não pôde ser obtida na CoinGecko (${[...new Set(result.errors)].join(', ')}). Esses tokens aparecem como sem preço.${process.env.COINGECKO_API_KEY ? '' : ' Dica: sem chave a CoinGecko limita bastante as consultas; configure COINGECKO_API_KEY (chave Demo gratuita) no .env do backend.'}`);
    }
  }
  if (sel.skippedByLimit > 0) {
    warnings.push(`Carteira com muitos tokens: ${sel.skippedByLimit} não foram consultados na CoinGecko (limite de ${MAX_PRICED_TOKENS}). O valor total pode estar subestimado.`);
  }

  const portfolio = buildPortfolio({
    sol: wallet.sol,
    solPrice,
    tokens: sel.selected,
    tokenPrices,
    counts: { tokensInWallet: wallet.tokens.length, candidates: sel.candidates, skippedByLimit: sel.skippedByLimit, nftLike: sel.nftLike },
  });

  return {
    address,
    network: 'mainnet-beta',
    currency: 'usd',
    fetchedAt: new Date().toISOString(),
    balancesFetchedAt: wallet.fetchedAt,
    pricesFetchedAt: markets.fetchedAt,
    ...portfolio,
    warnings,
  };
}

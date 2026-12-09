// Prepara (mas NUNCA assina nem envia) uma transação de swap REAL via Jupiter. Quem assina e
// manda pra rede é sempre a carteira do próprio usuário (Phantom, no frontend) — este backend só
// monta a transação e devolve em base64. É a única rotina de todo o backend que lida com dinheiro
// de verdade; por isso tem um teto de valor (MAX_REAL_SWAP_USD) e nunca é exposta como ferramenta
// do agente de IA — só o usuário, por uma ação explícita na interface, pode chamar isso.
import { groupPositions } from './risk.js';
import { getMarkets, getSolanaTokenPrices } from './coingecko.js';
import { getTokenMintInfo } from './solana.js';
import { getJupiterQuote, getJupiterSwapTransaction, JupiterError } from './jupiter.js';
import { validateSwapArgs, resolveSwapGroups, resolveMint, mintDecimals, freshPriceUsd } from './simulate.js';
import { isValidAddress } from './solana.js';

export const MAX_REAL_SWAP_USD = Number(process.env.MAX_REAL_SWAP_USD) > 0 ? Number(process.env.MAX_REAL_SWAP_USD) : 50;

export class SwapExecutionError extends Error {
  constructor(message, { status = 400, code = 'SWAP_EXECUTION_ERROR' } = {}) {
    super(message);
    this.name = 'SwapExecutionError';
    this.status = status;
    this.code = code;
  }
}

// Monta a transação (não assinada) de um swap real: resolve os mesmos grupos/valor que a
// simulação hipotética usaria, mas aqui EXIGE que os dois lados tenham mint resolvível (sem isso
// não existe transação possível) e aplica o teto de valor.
export async function prepareRealSwap(portfolio, { address, from, to, percent }, deps = {}) {
  const svc = { getMarkets, getSolanaTokenPrices, getTokenMintInfo, getJupiterQuote, getJupiterSwapTransaction, ...deps };

  if (!isValidAddress(address)) {
    throw new SwapExecutionError('Endereço Solana inválido.', { code: 'INVALID_ADDRESS' });
  }
  validateSwapArgs({ from, to, percent });
  const { fromGroup, toGroup, amountUsd } = await resolveSwapGroups(portfolio, { from, to, percent }, svc);

  const inputMint = resolveMint(fromGroup);
  const outputMint = resolveMint(toGroup);
  if (!inputMint) throw new SwapExecutionError('Não foi possível identificar o token de origem on-chain.', { code: 'NO_MINT_FOR_FROM' });
  if (!outputMint) {
    throw new SwapExecutionError('O ativo de destino não tem um mint Solana conhecido (só existe como ID da CoinGecko) — não é possível montar um swap real para ele.', { code: 'NO_MINT_FOR_TO' });
  }
  if (inputMint === outputMint) throw new SwapExecutionError('Origem e destino são o mesmo token on-chain.', { code: 'SAME_MINT' });

  if (amountUsd > MAX_REAL_SWAP_USD) {
    throw new SwapExecutionError(
      `Este swap real moveria aproximadamente US$ ${amountUsd.toFixed(2)}, acima do limite de segurança de US$ ${MAX_REAL_SWAP_USD.toFixed(2)} por transação. Reduza o percentual ou o valor.`,
      { code: 'AMOUNT_OVER_LIMIT' },
    );
  }
  if (amountUsd <= 0) throw new SwapExecutionError('O valor a trocar ficou zerado.', { code: 'ZERO_AMOUNT' });

  const [inDecimals, priceUsd] = await Promise.all([mintDecimals(inputMint, svc), freshPriceUsd(inputMint, svc)]);
  if (!Number.isInteger(inDecimals)) {
    throw new SwapExecutionError('Não foi possível ler as casas decimais do token de origem na blockchain agora. Tente de novo em instantes.', { code: 'DECIMALS_UNAVAILABLE' });
  }
  if (!(typeof priceUsd === 'number' && priceUsd > 0)) {
    throw new SwapExecutionError('Não foi possível obter um preço atual para calcular a quantidade de tokens. Tente de novo em instantes.', { code: 'PRICE_UNAVAILABLE' });
  }

  const tokenAmount = amountUsd / priceUsd;
  const rawAmount = Math.round(tokenAmount * 10 ** inDecimals);
  if (!(rawAmount > 0)) throw new SwapExecutionError('O valor a trocar ficou zerado.', { code: 'ZERO_AMOUNT' });

  let quote;
  try {
    quote = await svc.getJupiterQuote({ inputMint, outputMint, amount: rawAmount });
  } catch (err) {
    if (err instanceof JupiterError) throw new SwapExecutionError(err.message, { status: err.status, code: err.code });
    throw new SwapExecutionError('Erro inesperado ao consultar a Jupiter.', { code: 'UPSTREAM_ERROR' });
  }

  let built;
  try {
    built = await svc.getJupiterSwapTransaction({ quoteResponse: quote.raw, userPublicKey: address });
  } catch (err) {
    if (err instanceof JupiterError) throw new SwapExecutionError(err.message, { status: err.status, code: err.code });
    throw new SwapExecutionError('Erro inesperado ao montar a transação de swap.', { code: 'UPSTREAM_ERROR' });
  }

  const outDecimalsResult = await mintDecimals(outputMint, svc).catch(() => null);
  const outAmountTokens = Number.isInteger(outDecimalsResult) ? Number(quote.outAmount) / 10 ** outDecimalsResult : null;

  return {
    from: { key: fromGroup.key, symbol: fromGroup.symbol, mint: inputMint },
    to: { key: toGroup.key, symbol: toGroup.symbol, mint: outputMint },
    amountUsd,
    inAmountTokens: tokenAmount,
    outAmountTokens,
    priceImpactPct: quote.priceImpactPct,
    route: quote.route,
    maxUsd: MAX_REAL_SWAP_USD,
    swapTransactionBase64: built.swapTransactionBase64,
    lastValidBlockHeight: built.lastValidBlockHeight,
    disclaimer: 'Isto monta uma transação de swap REAL, mas não a envia: ela só é assinada e enviada pela sua própria carteira (Phantom), fora deste servidor. Depois de assinada e confirmada na rede, é IRREVERSÍVEL — não há como desfazer, cancelar ou estornar. Confira os valores com atenção antes de assinar.',
  };
}

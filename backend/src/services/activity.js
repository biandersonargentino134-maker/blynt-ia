import { getRecentSignatures, getParsedTransaction } from './solana.js';
import { KNOWN_TOKENS } from '../config/tokens.js';
import { PROGRAM_NAMES } from '../config/programs.js';

const DEFAULT_LIMIT = 15;
const MAX_LIMIT = 25;
const DUST = 1e-9;

function shortId(id) {
  return `${id.slice(0, 4)}…${id.slice(-4)}`;
}

function programLabel(programId, parsedName) {
  if (PROGRAM_NAMES[programId]) return PROGRAM_NAMES[programId];
  if (parsedName && parsedName !== 'unknown') return parsedName;
  return `programa ${shortId(programId)}`;
}

// Extrai o que mudou de saldo (SOL e tokens SPL) pro endereço dentro de UMA transação já
// decodificada (jsonParsed), e classifica o tipo pelo padrão das mudanças — é uma estimativa
// do Blynt IA, não um dado oficial da transação.
function extractDetails(tx, address) {
  if (!tx || !tx.meta || !tx.transaction?.message) return null;
  const meta = tx.meta;
  const keys = tx.transaction.message.accountKeys ?? [];
  const idx = keys.findIndex((k) => (typeof k === 'string' ? k : k.pubkey) === address);
  if (idx === -1) return null;

  const pre = meta.preBalances?.[idx];
  const post = meta.postBalances?.[idx];
  const lamportsDelta = typeof post === 'number' && typeof pre === 'number' ? post - pre : 0;
  const isFeePayer = idx === 0;
  const feeSol = isFeePayer && typeof meta.fee === 'number' ? meta.fee / 1e9 : null;
  const netSolChange = lamportsDelta / 1e9;
  const netSolChangeExclFee = netSolChange + (feeSol ?? 0);

  const byIndex = new Map();
  for (const b of meta.preTokenBalances ?? []) {
    if (b.owner !== address) continue;
    byIndex.set(b.accountIndex, { ...byIndex.get(b.accountIndex), pre: b });
  }
  for (const b of meta.postTokenBalances ?? []) {
    if (b.owner !== address) continue;
    byIndex.set(b.accountIndex, { ...byIndex.get(b.accountIndex), post: b });
  }
  const tokenChanges = [];
  for (const { pre: preB, post: postB } of byIndex.values()) {
    const mint = postB?.mint ?? preB?.mint;
    if (!mint) continue;
    const decimals = postB?.uiTokenAmount?.decimals ?? preB?.uiTokenAmount?.decimals ?? null;
    const preUi = preB?.uiTokenAmount?.uiAmount ?? 0;
    const postUi = postB?.uiTokenAmount?.uiAmount ?? 0;
    const delta = postUi - preUi;
    if (Math.abs(delta) < DUST) continue;
    tokenChanges.push({
      mint, symbol: KNOWN_TOKENS[mint]?.symbol ?? null, decimals,
      amount: Math.abs(delta), direction: delta > 0 ? 'in' : 'out',
    });
  }

  const programs = [];
  const seen = new Set();
  for (const instr of tx.transaction.message.instructions ?? []) {
    const programId = instr.programId;
    if (!programId || seen.has(programId)) continue;
    seen.add(programId);
    programs.push(programLabel(programId, instr.program));
  }

  const hasToken = tokenChanges.length > 0;
  const hasSolMove = Math.abs(netSolChangeExclFee) > 1e-6;
  const tokenIn = tokenChanges.some((c) => c.direction === 'in');
  const tokenOut = tokenChanges.some((c) => c.direction === 'out');

  let type = 'other';
  if ((tokenIn && tokenOut) || (hasToken && hasSolMove)) type = 'swap_like';
  else if (hasToken) type = 'token_transfer';
  else if (hasSolMove) type = 'sol_transfer';

  const hasIn = tokenIn || netSolChangeExclFee > 1e-6;
  const hasOut = tokenOut || netSolChangeExclFee < -1e-6;
  const direction = type === 'swap_like' ? null : hasIn && !hasOut ? 'in' : hasOut && !hasIn ? 'out' : null;

  return {
    success: meta.err === null || meta.err === undefined,
    type, direction,
    solChange: Math.abs(netSolChangeExclFee) > DUST ? Number(netSolChangeExclFee.toFixed(9)) : 0,
    feeSol,
    tokenChanges,
    programs,
  };
}

// Atividade recente de uma carteira: últimas assinaturas + o que mudou em cada uma.
// Somente leitura. Se a transação detalhada não puder ser buscada (RPC público instável,
// transação muito antiga etc.), a linha ainda aparece com sucesso/falha e horário, só sem o
// detalhamento de saldo — nunca derruba a lista inteira por causa de uma falha isolada.
export async function getWalletActivity(address, { limit = DEFAULT_LIMIT } = {}) {
  const effectiveLimit = Math.min(Math.max(1, limit), MAX_LIMIT);
  const signatures = await getRecentSignatures(address, effectiveLimit);

  const txResults = await Promise.allSettled(signatures.map((s) => getParsedTransaction(s.signature)));

  const activity = signatures.map((sig, i) => {
    const r = txResults[i];
    const tx = r.status === 'fulfilled' ? r.value : null;
    const details = tx ? extractDetails(tx, address) : null;
    return {
      signature: sig.signature,
      blockTime: sig.blockTime ?? null,
      timestamp: sig.blockTime ? new Date(sig.blockTime * 1000).toISOString() : null,
      success: details ? details.success : sig.err === null || sig.err === undefined,
      detailsAvailable: Boolean(details),
      type: details?.type ?? 'unknown',
      direction: details?.direction ?? null,
      solChange: details?.solChange ?? null,
      feeSol: details?.feeSol ?? null,
      tokenChanges: details?.tokenChanges ?? [],
      programs: details?.programs ?? [],
      explorerUrl: `https://explorer.solana.com/tx/${sig.signature}`,
    };
  });

  return {
    address,
    limit: effectiveLimit,
    activity,
    fetchedAt: new Date().toISOString(),
    disclaimer: 'Últimas transações assinadas por este endereço, lidas direto da blockchain (somente leitura). O tipo (transferência, troca, outro) é uma estimativa do Blynt IA a partir das mudanças de saldo, não um dado oficial da transação; "programas envolvidos" reconhece só alguns programas conhecidos (outros aparecem com o endereço abreviado).',
  };
}

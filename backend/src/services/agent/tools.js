import { getMarkets, getMarketChart, getTrending, getCategoryMarket, getSolanaTokenPrices, CoinGeckoError } from '../coingecko.js';
import { getPortfolio } from '../portfolio.js';
import { getMarketRisks, getWalletRisks } from '../risk.js';
import { getTokenMintInfo, isMintRisky, SolanaError } from '../solana.js';
import { getTokenXray } from '../tokenXray.js';
import { getSolanaRadar } from '../radar.js';
import { simulateSwap, SimulationError } from '../simulate.js';
import { getJupiterQuote } from '../jupiter.js';
import { getWalletActivity } from '../activity.js';
import { parseAssetIds, parseAddress, parseMint, parseAssetId, parseDays, parseCategoryQuery, parseRadarArgs, parseActivityLimit, ToolArgError } from './validation.js';

const MAX_POSITIONS = 10;
const MAX_ALERTS = 30;
const MAX_POOLS = 10;

const IDS_PARAM = {
  type: 'array',
  items: { type: 'string' },
  description: 'IDs da CoinGecko (ex.: ["bitcoin","solana"]). Se omitido, usa os 8 ativos padrão do Blynt IA.',
};
const ADDRESS_PARAM = { type: 'string', description: 'Endereço público (somente leitura) de uma carteira Solana.' };
const MINT_PARAM = { type: 'string', description: 'Endereço do mint (contrato) de um token Solana, ex.: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" (USDC).' };

// Reduz alertas ao essencial para economizar tokens do modelo.
function compactAlerts(alerts) {
  return alerts.slice(0, MAX_ALERTS).map((a) => ({
    id: a.id, severity: a.severity, title: a.title, description: a.description, subject: a.subject,
    indicator: a.indicator, value: a.value, unit: a.unit, threshold: a.threshold, period: a.period, criterion: a.criterion,
  }));
}

function compactRisks(risks) {
  return {
    fetchedAt: risks.fetchedAt,
    summary: risks.summary,
    alerts: compactAlerts(risks.alerts),
    alertsOmitted: Math.max(0, risks.alerts.length - MAX_ALERTS),
    coverage: risks.coverage,
    warnings: risks.warnings ?? [],
    notFound: risks.notFound ?? [],
    disclaimer: risks.disclaimer,
  };
}

// Cada ferramenta: declaração neutra (nome, descrição, parâmetros) + execução com argumentos validados.
// `deps` permite trocar os serviços nos testes.
export function createTools(deps = {}) {
  const svc = { getMarkets, getPortfolio, getMarketRisks, getWalletRisks, getTokenMintInfo, getTokenXray, getSolanaRadar, simulateSwap, getMarketChart, getTrending, getCategoryMarket, getSolanaTokenPrices, getJupiterQuote, getWalletActivity, ...deps };
  return [
    {
      name: 'get_market_prices',
      description: 'Preço em USD, variação em 24h e 7 dias, volume e market cap de criptoativos (dados da CoinGecko).',
      parameters: { type: 'object', properties: { ids: IDS_PARAM } },
      async execute(args) {
        const ids = parseAssetIds(args.ids);
        const { assets, notFound, fetchedAt } = await svc.getMarkets(ids);
        return {
          fetchedAt, notFound,
          assets: assets.map((a) => ({
            id: a.id, symbol: a.symbol, name: a.name, marketCapRank: a.marketCapRank, priceUsd: a.priceUsd,
            change24hPct: a.change24hPct, change7dPct: a.change7dPct, volume24hUsd: a.volume24hUsd, marketCapUsd: a.marketCapUsd,
          })),
        };
      },
    },
    {
      name: 'get_market_risks',
      description: 'Alertas de risco de mercado calculados por regras (queda de preço, volatilidade, giro de volume) para criptoativos. Cada alerta traz indicador, valor, limiar, período e critério.',
      parameters: { type: 'object', properties: { ids: IDS_PARAM } },
      async execute(args) {
        return compactRisks(await svc.getMarketRisks(parseAssetIds(args.ids)));
      },
    },
    {
      name: 'get_wallet_portfolio',
      description: 'Portfólio de uma carteira Solana: valor total em USD, variação 24h, concentração e as maiores posições (SOL e tokens SPL com preço na CoinGecko).',
      parameters: { type: 'object', properties: { address: ADDRESS_PARAM }, required: ['address'] },
      async execute(args) {
        const address = parseAddress(args.address);
        const p = await svc.getPortfolio(address);
        return {
          address: p.address, fetchedAt: p.fetchedAt, totals: p.totals, concentration: p.concentration,
          positions: p.positions.slice(0, MAX_POSITIONS).map((x) => ({
            type: x.type, symbol: x.symbol, name: x.name, mint: x.mint, amount: x.amount, priceUsd: x.priceUsd,
            change24hPct: x.change24hPct, valueUsd: x.valueUsd, sharePct: x.sharePct,
          })),
          positionsOmitted: Math.max(0, p.positions.length - MAX_POSITIONS),
          warnings: p.warnings,
        };
      },
    },
    {
      name: 'check_token_safety',
      description: 'Verifica direto na blockchain Solana se um token (pelo endereço do mint) ainda tem autoridade de emissão (mint authority) ou de congelamento (freeze authority) ativas. Isso é um sinal real de risco centralizado/possível golpe, mas também aparece em stablecoins centralizadas legítimas (ex.: USDC) — não é, sozinho, prova de golpe.',
      parameters: { type: 'object', properties: { mint: MINT_PARAM }, required: ['mint'] },
      async execute(args) {
        const mint = parseMint(args.mint);
        const info = await svc.getTokenMintInfo(mint);
        return {
          mint: info.mint,
          mintAuthority: info.mintAuthority,
          freezeAuthority: info.freezeAuthority,
          decimals: info.decimals,
          risky: isMintRisky(info),
          fetchedAt: info.fetchedAt,
        };
      },
    },
    {
      name: 'get_token_xray',
      description: 'Raio-X completo de um token Solana pelo endereço do mint: metadados (nome, descrição, redes sociais), autoridades de emissão/congelamento (direto da blockchain), possível honeypot, concentração nos maiores holders, participação do desenvolvedor, liquidez e dados de mercado on-chain (preço, FDV, market cap). Útil pra avaliar um token específico além do que a ferramenta de segurança simples cobre, inclusive tokens muito novos sem página própria na CoinGecko.',
      parameters: { type: 'object', properties: { mint: MINT_PARAM }, required: ['mint'] },
      async execute(args) {
        const mint = parseMint(args.mint);
        const x = await svc.getTokenXray(mint);
        return {
          mint: x.mint, fetchedAt: x.fetchedAt, identity: x.identity, socials: x.socials, security: x.security,
          holders: { ...x.holders, list: x.holders.list.slice(0, 5) },
          market: x.market, dataAvailability: x.dataAvailability,
          summary: x.summary, alerts: compactAlerts(x.alerts), disclaimer: x.disclaimer,
        };
      },
    },
    {
      name: 'get_solana_radar',
      description: 'Lista pools de liquidez em alta ou recém-criadas na rede Solana (dados do GeckoTerminal/CoinGecko), para descobrir o que está sendo negociado agora, sem precisar informar um mint específico. "trending" ranqueia por atividade/engajamento recente; "new" lista pools criadas nas últimas ~48h. Útil como ponto de partida antes de usar o raio-X num token específico.',
      parameters: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['trending', 'new'], description: 'Tipo de lista: "trending" (padrão, em alta) ou "new" (recém-criadas).' },
          duration: { type: 'string', enum: ['5m', '1h', '6h', '24h'], description: 'Só usado com kind="trending": janela de tempo do ranking (padrão "24h").' },
        },
      },
      async execute(args) {
        const { kind, duration } = parseRadarArgs(args);
        const r = await svc.getSolanaRadar({ kind, duration });
        return {
          network: r.network, duration: r.duration, fetchedAt: r.fetchedAt,
          pools: r.pools.slice(0, MAX_POOLS),
          poolsOmitted: Math.max(0, r.pools.length - MAX_POOLS),
          disclaimer: r.disclaimer,
        };
      },
    },
    {
      name: 'get_wallet_risks',
      description: 'Alertas de risco de uma carteira Solana calculados por regras (concentração, HHI, quedas, baixa liquidez). Cada alerta traz indicador, valor, limiar, período e critério.',
      parameters: { type: 'object', properties: { address: ADDRESS_PARAM }, required: ['address'] },
      async execute(args) {
        const address = parseAddress(args.address);
        const r = await svc.getWalletRisks(address);
        return { address: r.address, portfolio: r.portfolio, ...compactRisks(r) };
      },
    },
    {
      name: 'simulate_wallet_swap',
      description: 'Simula hipoteticamente trocar uma parte do valor de um ativo por outro na carteira (ex.: "e se eu trocasse 30% do SOL por USDC?"), SEM executar nenhuma transação real. Recalcula concentração, índice HHI e alertas de risco antes/depois para comparação. "from" e "to" podem ser "SOL" ou o mint de um token já presente na carteira; "to" também pode ser um ID da CoinGecko (ex.: "usd-coin") para simular entrar num ativo que a carteira ainda não tem. Se "realQuote" for true, busca também o preço real desse swap agregando DEXes via Jupiter (quando os dois ativos tiverem mint resolvível), além da simulação hipotética.',
      parameters: {
        type: 'object',
        properties: {
          address: ADDRESS_PARAM,
          from: { type: 'string', description: '"SOL" ou o mint de um token já presente na carteira, a ser reduzido.' },
          to: { type: 'string', description: '"SOL", o mint de um token já presente na carteira, ou um ID da CoinGecko (ex.: "usd-coin"), a ser aumentado.' },
          percent: { type: 'number', description: 'Percentual (1 a 100) do valor do ativo "from" a ser trocado.' },
          realQuote: { type: 'boolean', description: 'Se true, também busca a cotação real de mercado (Jupiter) para esse swap. Padrão: false.' },
        },
        required: ['address', 'from', 'to', 'percent'],
      },
      async execute(args) {
        const address = parseAddress(args.address);
        const portfolio = await svc.getPortfolio(address);
        const result = await svc.simulateSwap(
          portfolio,
          { from: args.from, to: args.to, percent: args.percent, realQuote: args.realQuote === true },
          { getMarkets: svc.getMarkets, getSolanaTokenPrices: svc.getSolanaTokenPrices, getTokenMintInfo: svc.getTokenMintInfo, getJupiterQuote: svc.getJupiterQuote },
        );
        return {
          address,
          swap: result.swap,
          before: { ...result.before, alerts: compactAlerts(result.before.alerts) },
          after: { ...result.after, alerts: compactAlerts(result.after.alerts) },
          realQuote: result.realQuote,
          disclaimer: result.disclaimer,
        };
      },
    },
    {
      name: 'get_wallet_activity',
      description: 'Atividade recente de uma carteira Solana: últimas transações assinadas por ela, lidas direto da blockchain, com o tipo estimado (transferência de SOL, transferência de token, troca, outro), sucesso/falha, taxa e programas envolvidos (ex.: Jupiter, Raydium). Não é um dado oficial de categoria da transação, é uma estimativa do Blynt IA a partir das mudanças de saldo.',
      parameters: {
        type: 'object',
        properties: {
          address: ADDRESS_PARAM,
          limit: { type: 'number', description: 'Quantas transações recentes trazer (1 a 25). Padrão: 15.' },
        },
        required: ['address'],
      },
      async execute(args) {
        const address = parseAddress(args.address);
        const limit = parseActivityLimit(args.limit);
        const r = await svc.getWalletActivity(address, { limit });
        return {
          address: r.address, limit: r.limit, fetchedAt: r.fetchedAt, disclaimer: r.disclaimer,
          activity: r.activity.map((a) => ({
            signature: a.signature, timestamp: a.timestamp, success: a.success, detailsAvailable: a.detailsAvailable,
            type: a.type, direction: a.direction, solChange: a.solChange, feeSol: a.feeSol,
            tokenChanges: a.tokenChanges, programs: a.programs,
          })),
        };
      },
    },
    {
      name: 'get_price_history',
      description: 'Histórico de preço em USD de um criptoativo (1 ponto por dia) nos últimos 7, 30 ou 90 dias, com resumo (preço inicial/final, variação no período, mínima e máxima).',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'ID da CoinGecko do ativo, ex.: "solana", "bitcoin".' },
          days: { type: 'number', description: 'Período em dias: 7, 30 ou 90. Padrão: 7.' },
        },
        required: ['id'],
      },
      async execute(args) {
        const id = parseAssetId(args.id);
        const days = parseDays(args.days);
        return svc.getMarketChart(id, days);
      },
    },
    {
      name: 'get_trending',
      description: 'Moedas e categorias mais buscadas na CoinGecko nas últimas 24h (não é recomendação nem indica qualidade do ativo, só popularidade de busca).',
      parameters: { type: 'object', properties: {} },
      async execute() {
        return svc.getTrending();
      },
    },
    {
      name: 'get_category_market',
      description: 'Lista as maiores moedas (por valor de mercado) de uma categoria de criptoativos (ex.: "solana-ecosystem", "meme-token"), com preço, valor de mercado, volume e variação 24h de cada uma. Não é o total agregado da categoria inteira, só das moedas listadas.',
      parameters: {
        type: 'object',
        properties: { category: { type: 'string', description: 'Nome ou ID da categoria, ex.: "solana-ecosystem".' } },
        required: ['category'],
      },
      async execute(args) {
        const query = parseCategoryQuery(args.category);
        return svc.getCategoryMarket(query);
      },
    },
  ];
}

const defaultTools = createTools();

export function listToolDeclarations(tools = defaultTools) {
  return tools.map(({ name, description, parameters }) => ({ name, description, parameters }));
}

// Nunca lança: devolve { ok, data } ou { ok: false, error: { code, message } } para o modelo poder explicar a limitação.
export async function executeTool(name, args, tools = defaultTools) {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return { ok: false, error: { code: 'TOOL_NOT_FOUND', message: `Ferramenta desconhecida: ${String(name).slice(0, 60)}.` } };
  if (args === undefined || args === null) args = {};
  if (typeof args !== 'object' || Array.isArray(args)) {
    return { ok: false, error: { code: 'INVALID_ARGS', message: 'Os argumentos devem ser um objeto.' } };
  }
  try {
    return { ok: true, data: await tool.execute(args) };
  } catch (err) {
    if (err instanceof ToolArgError) return { ok: false, error: { code: 'INVALID_ARGS', message: err.message } };
    if (err instanceof CoinGeckoError || err instanceof SolanaError || err instanceof SimulationError) {
      return { ok: false, error: { code: err.code, message: err.message } };
    }
    console.error(`[agent-tool:${name}]`, err);
    return { ok: false, error: { code: 'TOOL_FAILED', message: 'Falha inesperada ao executar a ferramenta.' } };
  }
}

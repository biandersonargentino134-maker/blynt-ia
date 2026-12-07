import { getTokenMintInfo, isMintRisky, SolanaError } from './solana.js';
import { getOnchainTokenInfo, getOnchainTokenData, getOnchainTopHolders } from './coingecko.js';
import { RISK_RULES, RISK_DISCLAIMER } from '../config/riskRules.js';
import { fmt, fmtUsd, levelAtLeast, levelAtMost, summarize, sortAlerts } from './risk.js';

const shortAddr = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : 'endereço desconhecido');

// Combina 4 fontes (Promise.allSettled, nenhuma derruba as outras):
// 1) RPC da Solana (fonte de verdade para mint/freeze authority, já usado em evaluateMintSafety);
// 2) metadados on-chain da CoinGecko (nome, imagem, redes sociais, honeypot, distribuição de holders);
// 3) dados de mercado on-chain da CoinGecko (preço, FDV, market cap, volume, liquidez);
// 4) maiores holders on-chain da CoinGecko (plano pago; pode não estar disponível).
export async function getTokenXray(mint) {
  const network = 'solana';
  const [mintRes, infoRes, dataRes, holdersRes] = await Promise.allSettled([
    getTokenMintInfo(mint),
    getOnchainTokenInfo(network, mint),
    getOnchainTokenData(network, mint),
    getOnchainTopHolders(network, mint, { holders: 20 }),
  ]);

  // Se o próprio RPC confirma que isso não é um mint SPL válido, não há raio-X possível.
  if (mintRes.status === 'rejected' && mintRes.reason instanceof SolanaError && mintRes.reason.code === 'MINT_NOT_FOUND') {
    throw mintRes.reason;
  }

  const mintInfo = mintRes.status === 'fulfilled' ? mintRes.value : null;
  const info = infoRes.status === 'fulfilled' ? infoRes.value : null;
  const market = dataRes.status === 'fulfilled' ? dataRes.value : null;
  const holders = holdersRes.status === 'fulfilled' ? holdersRes.value : null;

  const alerts = [];

  // 1-2. Autoridades do mint, lidas direto da blockchain (mesma lógica de evaluateMintSafety em risk.js)
  if (mintInfo) {
    if (mintInfo.mintAuthority) {
      alerts.push({
        id: 'mint-authority', rule: 'MINT_AUTHORITY_ACTIVE', severity: 'medium',
        title: 'Autoridade de emissão ativa',
        description: 'Este token ainda tem autoridade de emissão (mint authority) ativa na blockchain: quem a controla pode emitir novas unidades a qualquer momento, diluindo o valor do token.',
        subject: { type: 'asset', id: mint, mint },
        indicator: 'mint_authority_active', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: 'Alerta quando a conta do mint ainda possui mintAuthority definida (não revogada) na blockchain.',
      });
    }
    if (mintInfo.freezeAuthority) {
      alerts.push({
        id: 'freeze-authority', rule: 'FREEZE_AUTHORITY_ACTIVE', severity: 'high',
        title: 'Autoridade de congelamento ativa',
        description: 'Este token ainda tem autoridade de congelamento (freeze authority) ativa na blockchain: quem a controla pode congelar contas e impedir o uso dos tokens.',
        subject: { type: 'asset', id: mint, mint },
        indicator: 'freeze_authority_active', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: 'Alerta quando a conta do mint ainda possui freezeAuthority definida (não revogada) na blockchain.',
      });
    }
  } else {
    alerts.push({
      id: 'mint-check-failed', rule: 'MINT_CHECK_FAILED', severity: 'info',
      title: 'Verificação de autoridades indisponível',
      description: 'Não foi possível verificar as autoridades do mint direto na blockchain no momento.',
      subject: { type: 'asset', id: mint, mint },
      indicator: 'mint_check_failed', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
      criterion: 'Informativo quando a checagem on-chain das autoridades do mint falha (rede ou RPC indisponível).',
    });
  }

  if (info) {
    // 3. Honeypot (sinal da própria CoinGecko; "unknown" não gera alerta, só fica sem dado)
    if (info.isHoneypot === true) {
      alerts.push({
        id: 'honeypot', rule: 'HONEYPOT_SUSPECTED', severity: 'high',
        title: 'Possível honeypot',
        description: 'A CoinGecko sinaliza este token como possível honeypot (token que pode ser comprado mas não revendido). Verifique antes de negociar.',
        subject: { type: 'asset', id: mint, mint },
        indicator: 'is_honeypot', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: 'Alerta quando a CoinGecko classifica o token como honeypot.',
      });
    }

    // 4. Concentração nos 10 maiores holders
    if (info.holders.top10Pct !== null) {
      const sev = levelAtLeast(info.holders.top10Pct, RISK_RULES.tokenTop10Concentration);
      if (sev) {
        alerts.push({
          id: 'holder-concentration', rule: 'HIGH_HOLDER_CONCENTRATION', severity: sev,
          title: 'Concentração alta nos maiores holders',
          description: `Os 10 maiores endereços concentram ${fmt(info.holders.top10Pct)}% do supply do token${info.holders.count ? ` (${info.holders.count.toLocaleString('pt-BR')} holders no total)` : ''}.`,
          subject: { type: 'asset', id: mint, mint },
          indicator: 'top10_holders_pct', value: Number(info.holders.top10Pct.toFixed(2)), unit: '%',
          threshold: RISK_RULES.tokenTop10Concentration, period: 'snapshot',
          criterion: `Média a partir de ${RISK_RULES.tokenTop10Concentration.medium}% e alta a partir de ${RISK_RULES.tokenTop10Concentration.high}% do supply nos 10 maiores holders.`,
        });
      }
    }

    // 5. Participação do desenvolvedor
    if (info.developerHoldingPct !== null) {
      const sev = levelAtLeast(info.developerHoldingPct, RISK_RULES.tokenDeveloperHolding);
      if (sev) {
        alerts.push({
          id: 'developer-holding', rule: 'HIGH_DEVELOPER_HOLDING', severity: sev,
          title: 'Desenvolvedor com participação alta',
          description: `A carteira do desenvolvedor detém ${fmt(info.developerHoldingPct)}% do supply do token.`,
          subject: { type: 'asset', id: mint, mint },
          indicator: 'developer_holding_pct', value: Number(info.developerHoldingPct.toFixed(2)), unit: '%',
          threshold: RISK_RULES.tokenDeveloperHolding, period: 'snapshot',
          criterion: `Média a partir de ${RISK_RULES.tokenDeveloperHolding.medium}% e alta a partir de ${RISK_RULES.tokenDeveloperHolding.high}% do supply na carteira do desenvolvedor.`,
        });
      }
    }
  } else {
    alerts.push({
      id: 'metadata-unavailable', rule: 'METADATA_UNAVAILABLE', severity: 'info',
      title: 'Metadados on-chain indisponíveis',
      description: `Não encontramos metadados on-chain para ${shortAddr(mint)} na CoinGecko. Pode ser um token muito novo ou pouco negociado.`,
      subject: { type: 'asset', id: mint, mint },
      indicator: 'metadata_unavailable', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
      criterion: 'Informativo quando o endpoint on-chain de metadados da CoinGecko não tem dado para o token.',
    });
  }

  // 6. Liquidez baixa (reserva total das pools)
  if (market?.totalReserveUsd !== null && market?.totalReserveUsd !== undefined) {
    const sev = levelAtMost(market.totalReserveUsd, RISK_RULES.tokenLowLiquidityUsd);
    if (sev) {
      alerts.push({
        id: 'low-liquidity', rule: 'LOW_LIQUIDITY_TOKEN', severity: sev,
        title: 'Liquidez baixa',
        description: `As pools deste token somam ${fmtUsd(market.totalReserveUsd)} em reserva; vender um valor grande pode derrubar bastante o preço.`,
        subject: { type: 'asset', id: mint, mint },
        indicator: 'total_reserve_usd', value: Math.round(market.totalReserveUsd), unit: 'USD',
        threshold: RISK_RULES.tokenLowLiquidityUsd, period: 'snapshot',
        criterion: `Média abaixo de ${fmtUsd(RISK_RULES.tokenLowLiquidityUsd.medium)} e alta abaixo de ${fmtUsd(RISK_RULES.tokenLowLiquidityUsd.high)} de reserva total nas pools.`,
      });
    }
  } else if (!market) {
    alerts.push({
      id: 'market-data-unavailable', rule: 'MARKET_DATA_UNAVAILABLE', severity: 'info',
      title: 'Dados de mercado on-chain indisponíveis',
      description: 'Não encontramos preço, FDV ou liquidez on-chain para este token na CoinGecko.',
      subject: { type: 'asset', id: mint, mint },
      indicator: 'market_data_unavailable', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
      criterion: 'Informativo quando o endpoint on-chain de dados de mercado da CoinGecko não tem dado para o token.',
    });
  }

  if (!holders) {
    alerts.push({
      id: 'holders-list-unavailable', rule: 'HOLDERS_LIST_UNAVAILABLE', severity: 'info',
      title: 'Lista de maiores holders indisponível',
      description: 'A lista detalhada dos maiores holders não está disponível (endpoint exclusivo de planos pagos da CoinGecko, ou token sem dado suficiente).',
      subject: { type: 'asset', id: mint, mint },
      indicator: 'holders_list_unavailable', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
      criterion: 'Informativo quando o endpoint on-chain de maiores holders da CoinGecko falha ou não está no plano da chave configurada.',
    });
  }

  return {
    mint,
    network,
    fetchedAt: new Date().toISOString(),
    identity: info ? {
      name: info.name, symbol: info.symbol, decimals: info.decimals, imageUrl: info.imageUrl,
      coingeckoCoinId: info.coingeckoCoinId, description: info.description, categories: info.categories,
    } : { name: null, symbol: null, decimals: mintInfo?.decimals ?? null, imageUrl: null, coingeckoCoinId: null, description: null, categories: [] },
    socials: info ? { websites: info.websites, ...info.socials } : { websites: [], discordUrl: null, telegramHandle: null, twitterHandle: null },
    security: {
      mintAuthority: mintInfo?.mintAuthority ?? null,
      freezeAuthority: mintInfo?.freezeAuthority ?? null,
      risky: mintInfo ? isMintRisky(mintInfo) : null,
      isHoneypot: info?.isHoneypot ?? null,
      gtScore: info?.gtScore ?? null,
      gtVerified: info?.gtVerified ?? null,
      // Checagem equivalente feita pela própria CoinGecko, só como referência cruzada (a fonte
      // principal é o campo acima, lido direto da blockchain).
      coingeckoMintAuthorityFlag: info?.mintAuthorityFlag ?? null,
      coingeckoFreezeAuthorityFlag: info?.freezeAuthorityFlag ?? null,
    },
    holders: {
      count: info?.holders?.count ?? null,
      top10Pct: info?.holders?.top10Pct ?? null,
      restPct: info?.holders?.restPct ?? null,
      developerHoldingPct: info?.developerHoldingPct ?? null,
      list: holders?.list ?? [],
    },
    market: market ?? { priceUsd: null, fdvUsd: null, marketCapUsd: null, volume24hUsd: null, totalReserveUsd: null, totalSupply: null, lastTradeAt: null },
    dataAvailability: { mintCheck: Boolean(mintInfo), metadata: Boolean(info), marketData: Boolean(market), holdersList: Boolean(holders) },
    summary: summarize(alerts),
    alerts: sortAlerts(alerts),
    rules: {
      tokenTop10Concentration: RISK_RULES.tokenTop10Concentration,
      tokenDeveloperHolding: RISK_RULES.tokenDeveloperHolding,
      tokenLowLiquidityUsd: RISK_RULES.tokenLowLiquidityUsd,
    },
    disclaimer: `${RISK_DISCLAIMER} Metadados, holders e dados de mercado on-chain vêm da CoinGecko (GeckoTerminal); autoridades de mint/congelamento vêm direto do RPC da Solana.`,
  };
}

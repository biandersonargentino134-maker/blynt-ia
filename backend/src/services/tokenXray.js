import { getTokenMintInfo, isMintRisky, SolanaError } from './solana.js';
import { getOnchainTokenInfo, getOnchainTokenData, getOnchainTopHolders } from './coingecko.js';
import { RISK_RULES, RISK_DISCLAIMER, RISK_DISCLAIMER_EN } from '../config/riskRules.js';
import { fmt, fmtUsd, levelAtLeast, levelAtMost, summarize, sortAlerts } from './risk.js';

const T = (pt, en) => (lang) => (lang === 'en' ? en : pt);
const shortAddr = (a, lang = 'pt') => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : T('endereço desconhecido', 'unknown address')(lang));

// Combina 4 fontes (Promise.allSettled, nenhuma derruba as outras):
// 1) RPC da Solana (fonte de verdade para mint/freeze authority, já usado em evaluateMintSafety);
// 2) metadados on-chain da CoinGecko (nome, imagem, redes sociais, honeypot, distribuição de holders);
// 3) dados de mercado on-chain da CoinGecko (preço, FDV, market cap, volume, liquidez);
// 4) maiores holders on-chain da CoinGecko (plano pago; pode não estar disponível).
export async function getTokenXray(mint, lang = 'pt') {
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
        title: T('Autoridade de emissão ativa', 'Active mint authority')(lang),
        description: T(
          'Este token ainda tem autoridade de emissão (mint authority) ativa na blockchain: quem a controla pode emitir novas unidades a qualquer momento, diluindo o valor do token.',
          "This token still has an active mint authority on-chain: whoever controls it can mint new units at any time, diluting the token's value."
        )(lang),
        subject: { type: 'asset', id: mint, mint },
        indicator: 'mint_authority_active', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: T(
          'Alerta quando a conta do mint ainda possui mintAuthority definida (não revogada) na blockchain.',
          "Alerts when the mint account still has a mintAuthority set (not revoked) on-chain."
        )(lang),
      });
    }
    if (mintInfo.freezeAuthority) {
      alerts.push({
        id: 'freeze-authority', rule: 'FREEZE_AUTHORITY_ACTIVE', severity: 'high',
        title: T('Autoridade de congelamento ativa', 'Active freeze authority')(lang),
        description: T(
          'Este token ainda tem autoridade de congelamento (freeze authority) ativa na blockchain: quem a controla pode congelar contas e impedir o uso dos tokens.',
          'This token still has an active freeze authority on-chain: whoever controls it can freeze accounts and block the use of the tokens.'
        )(lang),
        subject: { type: 'asset', id: mint, mint },
        indicator: 'freeze_authority_active', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: T(
          'Alerta quando a conta do mint ainda possui freezeAuthority definida (não revogada) na blockchain.',
          "Alerts when the mint account still has a freezeAuthority set (not revoked) on-chain."
        )(lang),
      });
    }
  } else {
    alerts.push({
      id: 'mint-check-failed', rule: 'MINT_CHECK_FAILED', severity: 'info',
      title: T('Verificação de autoridades indisponível', 'Authority check unavailable')(lang),
      description: T(
        'Não foi possível verificar as autoridades do mint direto na blockchain no momento.',
        "Couldn't verify the mint's authorities on-chain right now."
      )(lang),
      subject: { type: 'asset', id: mint, mint },
      indicator: 'mint_check_failed', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
      criterion: T(
        'Informativo quando a checagem on-chain das autoridades do mint falha (rede ou RPC indisponível).',
        'Informational when the on-chain mint-authority check fails (network or RPC unavailable).'
      )(lang),
    });
  }

  if (info) {
    // 3. Honeypot (sinal da própria CoinGecko; "unknown" não gera alerta, só fica sem dado)
    if (info.isHoneypot === true) {
      alerts.push({
        id: 'honeypot', rule: 'HONEYPOT_SUSPECTED', severity: 'high',
        title: T('Possível honeypot', 'Possible honeypot')(lang),
        description: T(
          'A CoinGecko sinaliza este token como possível honeypot (token que pode ser comprado mas não revendido). Verifique antes de negociar.',
          "CoinGecko flags this token as a possible honeypot (a token that can be bought but not resold). Check before trading."
        )(lang),
        subject: { type: 'asset', id: mint, mint },
        indicator: 'is_honeypot', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: T('Alerta quando a CoinGecko classifica o token como honeypot.', 'Alerts when CoinGecko classifies the token as a honeypot.')(lang),
      });
    }

    // 4. Concentração nos 10 maiores holders
    if (info.holders.top10Pct !== null) {
      const sev = levelAtLeast(info.holders.top10Pct, RISK_RULES.tokenTop10Concentration);
      if (sev) {
        const countNote = info.holders.count
          ? T(` (${info.holders.count.toLocaleString('pt-BR')} holders no total)`, ` (${info.holders.count.toLocaleString('en-US')} holders in total)`)(lang)
          : '';
        alerts.push({
          id: 'holder-concentration', rule: 'HIGH_HOLDER_CONCENTRATION', severity: sev,
          title: T('Concentração alta nos maiores holders', 'High concentration among top holders')(lang),
          description: T(
            `Os 10 maiores endereços concentram ${fmt(info.holders.top10Pct, 1, lang)}% do supply do token${countNote}.`,
            `The top 10 addresses hold ${fmt(info.holders.top10Pct, 1, lang)}% of the token's supply${countNote}.`
          )(lang),
          subject: { type: 'asset', id: mint, mint },
          indicator: 'top10_holders_pct', value: Number(info.holders.top10Pct.toFixed(2)), unit: '%',
          threshold: RISK_RULES.tokenTop10Concentration, period: 'snapshot',
          criterion: T(
            `Média a partir de ${RISK_RULES.tokenTop10Concentration.medium}% e alta a partir de ${RISK_RULES.tokenTop10Concentration.high}% do supply nos 10 maiores holders.`,
            `Medium from ${RISK_RULES.tokenTop10Concentration.medium}% and high from ${RISK_RULES.tokenTop10Concentration.high}% of supply in the top 10 holders.`
          )(lang),
        });
      }
    }

    // 5. Participação do desenvolvedor
    if (info.developerHoldingPct !== null) {
      const sev = levelAtLeast(info.developerHoldingPct, RISK_RULES.tokenDeveloperHolding);
      if (sev) {
        alerts.push({
          id: 'developer-holding', rule: 'HIGH_DEVELOPER_HOLDING', severity: sev,
          title: T('Desenvolvedor com participação alta', 'Developer holds a large share')(lang),
          description: T(
            `A carteira do desenvolvedor detém ${fmt(info.developerHoldingPct, 1, lang)}% do supply do token.`,
            `The developer's wallet holds ${fmt(info.developerHoldingPct, 1, lang)}% of the token's supply.`
          )(lang),
          subject: { type: 'asset', id: mint, mint },
          indicator: 'developer_holding_pct', value: Number(info.developerHoldingPct.toFixed(2)), unit: '%',
          threshold: RISK_RULES.tokenDeveloperHolding, period: 'snapshot',
          criterion: T(
            `Média a partir de ${RISK_RULES.tokenDeveloperHolding.medium}% e alta a partir de ${RISK_RULES.tokenDeveloperHolding.high}% do supply na carteira do desenvolvedor.`,
            `Medium from ${RISK_RULES.tokenDeveloperHolding.medium}% and high from ${RISK_RULES.tokenDeveloperHolding.high}% of supply in the developer's wallet.`
          )(lang),
        });
      }
    }
  } else {
    alerts.push({
      id: 'metadata-unavailable', rule: 'METADATA_UNAVAILABLE', severity: 'info',
      title: T('Metadados on-chain indisponíveis', 'On-chain metadata unavailable')(lang),
      description: T(
        `Não encontramos metadados on-chain para ${shortAddr(mint, lang)} na CoinGecko. Pode ser um token muito novo ou pouco negociado.`,
        `We couldn't find on-chain metadata for ${shortAddr(mint, lang)} on CoinGecko. It may be a very new or thinly traded token.`
      )(lang),
      subject: { type: 'asset', id: mint, mint },
      indicator: 'metadata_unavailable', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
      criterion: T(
        'Informativo quando o endpoint on-chain de metadados da CoinGecko não tem dado para o token.',
        "Informational when CoinGecko's on-chain metadata endpoint has no data for the token."
      )(lang),
    });
  }

  // 6. Liquidez baixa (reserva total das pools)
  if (market?.totalReserveUsd !== null && market?.totalReserveUsd !== undefined) {
    const sev = levelAtMost(market.totalReserveUsd, RISK_RULES.tokenLowLiquidityUsd);
    if (sev) {
      alerts.push({
        id: 'low-liquidity', rule: 'LOW_LIQUIDITY_TOKEN', severity: sev,
        title: T('Liquidez baixa', 'Low liquidity')(lang),
        description: T(
          `As pools deste token somam ${fmtUsd(market.totalReserveUsd, lang)} em reserva; vender um valor grande pode derrubar bastante o preço.`,
          `This token's pools hold ${fmtUsd(market.totalReserveUsd, lang)} in reserves; selling a large amount could move the price a lot.`
        )(lang),
        subject: { type: 'asset', id: mint, mint },
        indicator: 'total_reserve_usd', value: Math.round(market.totalReserveUsd), unit: 'USD',
        threshold: RISK_RULES.tokenLowLiquidityUsd, period: 'snapshot',
        criterion: T(
          `Média abaixo de ${fmtUsd(RISK_RULES.tokenLowLiquidityUsd.medium, lang)} e alta abaixo de ${fmtUsd(RISK_RULES.tokenLowLiquidityUsd.high, lang)} de reserva total nas pools.`,
          `Medium below ${fmtUsd(RISK_RULES.tokenLowLiquidityUsd.medium, lang)} and high below ${fmtUsd(RISK_RULES.tokenLowLiquidityUsd.high, lang)} of total pool reserves.`
        )(lang),
      });
    }
  } else if (!market) {
    alerts.push({
      id: 'market-data-unavailable', rule: 'MARKET_DATA_UNAVAILABLE', severity: 'info',
      title: T('Dados de mercado on-chain indisponíveis', 'On-chain market data unavailable')(lang),
      description: T(
        'Não encontramos preço, FDV ou liquidez on-chain para este token na CoinGecko.',
        "We couldn't find on-chain price, FDV, or liquidity for this token on CoinGecko."
      )(lang),
      subject: { type: 'asset', id: mint, mint },
      indicator: 'market_data_unavailable', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
      criterion: T(
        'Informativo quando o endpoint on-chain de dados de mercado da CoinGecko não tem dado para o token.',
        "Informational when CoinGecko's on-chain market-data endpoint has no data for the token."
      )(lang),
    });
  }

  if (!holders) {
    alerts.push({
      id: 'holders-list-unavailable', rule: 'HOLDERS_LIST_UNAVAILABLE', severity: 'info',
      title: T('Lista de maiores holders indisponível', 'Top-holders list unavailable')(lang),
      description: T(
        'A lista detalhada dos maiores holders não está disponível (endpoint exclusivo de planos pagos da CoinGecko, ou token sem dado suficiente).',
        "The detailed top-holders list isn't available (a paid-plan-only CoinGecko endpoint, or the token lacks enough data)."
      )(lang),
      subject: { type: 'asset', id: mint, mint },
      indicator: 'holders_list_unavailable', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
      criterion: T(
        "Informativo quando o endpoint on-chain de maiores holders da CoinGecko falha ou não está no plano da chave configurada.",
        "Informational when CoinGecko's on-chain top-holders endpoint fails or isn't included in the configured key's plan."
      )(lang),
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
    disclaimer: T(
      `${RISK_DISCLAIMER} Metadados, holders e dados de mercado on-chain vêm da CoinGecko (GeckoTerminal); autoridades de mint/congelamento vêm direto do RPC da Solana.`,
      `${RISK_DISCLAIMER_EN} On-chain metadata, holders, and market data come from CoinGecko (GeckoTerminal); mint/freeze authorities come straight from the Solana RPC.`
    )(lang),
  };
}

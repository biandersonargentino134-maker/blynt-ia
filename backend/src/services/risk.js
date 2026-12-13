import { RISK_RULES, RISK_DISCLAIMER, RISK_DISCLAIMER_EN } from '../config/riskRules.js';
import { getPortfolio } from './portfolio.js';
import { getMarkets } from './coingecko.js';
import { getTokenMintInfo } from './solana.js';

const SOL_MINT = 'So11111111111111111111111111111111111111112';
const SEVERITY_ORDER = { high: 0, medium: 1, low: 2, info: 3 };

export const fmt = (n, d = 1, lang = 'pt') =>
  Number(n).toLocaleString(lang === 'en' ? 'en-US' : 'pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtUsd = (n, lang = 'pt') => (lang === 'en' ? `$${fmt(n, 0, 'en')}` : `US$ ${fmt(n, 0, 'pt')}`);

// Textos fixos (título/descrição/critério) nos dois idiomas, por regra de risco. "lang" é 'pt' ou 'en'.
const T = (pt, en) => (lang) => (lang === 'en' ? en : pt);

// Severidade para indicadores em que valores ALTOS são piores (ex.: concentração).
export function levelAtLeast(value, { medium, high }) {
  if (value >= high) return 'high';
  if (value >= medium) return 'medium';
  return null;
}
// Severidade para indicadores em que valores BAIXOS/negativos são piores (ex.: queda, volume).
export function levelAtMost(value, { medium, high }) {
  if (value <= high) return 'high';
  if (value <= medium) return 'medium';
  return null;
}

const shortMint = (m) => (m ? `${m.slice(0, 4)}…${m.slice(-4)}` : 'ativo');
const labelOf = (g) => g.symbol ?? `Token ${shortMint(g.mint)}`;

// SOL nativo e wSOL são o mesmo ativo econômico: agrupa para medir concentração e variação.
export function groupPositions(positions) {
  const ordered = [...positions].sort((a, b) => (a.type === 'SOL' ? -1 : 0) - (b.type === 'SOL' ? -1 : 0));
  const map = new Map();
  for (const p of ordered) {
    const key = p.type === 'SOL' || p.mint === SOL_MINT ? 'SOL' : p.mint;
    let g = map.get(key);
    if (!g) {
      g = {
        key, symbol: key === 'SOL' ? 'SOL' : p.symbol, name: key === 'SOL' ? 'Solana' : p.name,
        mint: key === 'SOL' ? null : p.mint, valueUsd: 0, change24hPct: null, volume24hUsd: null,
        marketCapUsd: null, includes: [],
      };
      map.set(key, g);
    }
    g.valueUsd += p.valueUsd;
    g.includes.push(p.symbol ?? p.mint);
    if (g.change24hPct === null) g.change24hPct = p.change24hPct ?? null;
    if (g.volume24hUsd === null) g.volume24hUsd = p.volume24hUsd ?? null;
    if (g.marketCapUsd === null) g.marketCapUsd = p.marketCapUsd ?? null;
  }
  const groups = [...map.values()].sort((a, b) => b.valueUsd - a.valueUsd);
  const total = groups.reduce((acc, g) => acc + g.valueUsd, 0);
  return groups.map((g) => ({ ...g, sharePct: total > 0 ? (g.valueUsd / total) * 100 : 0 }));
}

export function summarize(alerts) {
  const count = { high: 0, medium: 0, low: 0, info: 0 };
  for (const a of alerts) count[a.severity] += 1;
  const level = count.high ? 'high' : count.medium ? 'medium' : count.low ? 'low' : 'none';
  return { level, ...count };
}

export function sortAlerts(alerts) {
  return alerts.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || (b.exposurePct ?? 0) - (a.exposurePct ?? 0)
  );
}

// Função pura: avalia riscos de um portfólio já calculado por buildPortfolio/getPortfolio.
export function evaluateWalletRisks(portfolio, rules = RISK_RULES, lang = 'pt') {
  const { totals, positions } = portfolio;
  const alerts = [];
  const groups = groupPositions(positions);

  if (groups.length > 0) {
    // 1. Concentração no maior ativo
    const top = groups[0];
    const concSeverity = levelAtLeast(top.sharePct, rules.concentration);
    if (concSeverity) {
      const incl = top.includes.length > 1
        ? T(` (inclui ${top.includes.join(' + ')})`, ` (includes ${top.includes.join(' + ')})`)(lang)
        : '';
      alerts.push({
        id: `concentration:${top.key}`, rule: 'CONCENTRATION', severity: concSeverity,
        title: T('Concentração em um único ativo', 'Concentration in a single asset')(lang),
        description: T(
          `${labelOf(top)}${incl} representa ${fmt(top.sharePct, 1, lang)}% do valor precificado da carteira.`,
          `${labelOf(top)}${incl} makes up ${fmt(top.sharePct, 1, lang)}% of the wallet's priced value.`
        )(lang),
        subject: { type: 'asset', id: top.key, symbol: top.symbol, mint: top.mint },
        indicator: 'exposure_pct', value: Number(top.sharePct.toFixed(2)), unit: '%',
        threshold: rules.concentration, period: 'snapshot',
        criterion: T(
          `Média a partir de ${rules.concentration.medium}% e alta a partir de ${rules.concentration.high}% em um único ativo.`,
          `Medium from ${rules.concentration.medium}% and high from ${rules.concentration.high}% in a single asset.`
        )(lang),
        exposurePct: Number(top.sharePct.toFixed(2)),
      });
    }

    // 2. Diversificação (HHI)
    const hhi = groups.reduce((acc, g) => acc + g.sharePct * g.sharePct, 0);
    let hhiSeverity = levelAtLeast(hhi, rules.hhi);
    // A causa mais comum de HHI alto é a mesma concentração já sinalizada acima: evita
    // dois alertas "altos" pela mesma causa raiz rebaixando o HHI para "médio" nesse caso.
    const hhiDowngraded = hhiSeverity === 'high' && concSeverity === 'high';
    if (hhiDowngraded) hhiSeverity = 'medium';
    if (hhiSeverity) {
      const downgradeNote = hhiDowngraded
        ? T(
            ' Severidade limitada a média porque já há alerta de concentração alta pela mesma causa.',
            ' Severity capped at medium because a high-concentration alert for the same root cause already exists.'
          )(lang)
        : '';
      alerts.push({
        id: 'diversification:hhi', rule: 'LOW_DIVERSIFICATION', severity: hhiSeverity,
        title: T('Baixa diversificação', 'Low diversification')(lang),
        description: T(
          `Índice HHI de ${fmt(hhi, 0, lang)} (0 = muito diversificada, 10000 = um único ativo) com ${groups.length} ativo(s) precificado(s).${downgradeNote}`,
          `HHI index of ${fmt(hhi, 0, lang)} (0 = fully diversified, 10000 = a single asset) across ${groups.length} priced asset(s).${downgradeNote}`
        )(lang),
        subject: { type: 'portfolio', id: 'portfolio' },
        indicator: 'hhi', value: Math.round(hhi), unit: 'pontos', threshold: rules.hhi, period: 'snapshot',
        criterion: T(
          `Média a partir de ${rules.hhi.medium} e alta a partir de ${rules.hhi.high} (escala 0–10000). Quando a concentração no maior ativo já está alta, o HHI fica limitado a média para não contar duas vezes o mesmo problema.`,
          `Medium from ${rules.hhi.medium} and high from ${rules.hhi.high} (0–10000 scale). When the largest-asset concentration is already high, the HHI is capped at medium so the same problem isn't counted twice.`
        )(lang),
      });
    }

    // 3. Queda 24h e 4. liquidez, por ativo relevante
    for (const g of groups) {
      if (g.sharePct < rules.positionDrop24h.minSharePct) continue;
      if (g.change24hPct !== null) {
        const sev = levelAtMost(g.change24hPct, rules.positionDrop24h);
        if (sev) {
          alerts.push({
            id: `drop24h:${g.key}`, rule: 'POSITION_DROP_24H', severity: sev,
            title: T('Queda relevante em 24h', 'Significant 24h drop')(lang),
            description: T(
              `${labelOf(g)} variou ${fmt(g.change24hPct, 1, lang)}% em 24h e pesa ${fmt(g.sharePct, 1, lang)}% da carteira.`,
              `${labelOf(g)} moved ${fmt(g.change24hPct, 1, lang)}% in 24h and makes up ${fmt(g.sharePct, 1, lang)}% of the wallet.`
            )(lang),
            subject: { type: 'asset', id: g.key, symbol: g.symbol, mint: g.mint },
            indicator: 'price_change_24h_pct', value: Number(g.change24hPct.toFixed(2)), unit: '%',
            threshold: { medium: rules.positionDrop24h.medium, high: rules.positionDrop24h.high }, period: '24h',
            criterion: T(
              `Média em queda de ${Math.abs(rules.positionDrop24h.medium)}% ou mais e alta em ${Math.abs(rules.positionDrop24h.high)}% ou mais, para ativos com pelo menos ${rules.positionDrop24h.minSharePct}% da carteira.`,
              `Medium for a drop of ${Math.abs(rules.positionDrop24h.medium)}% or more and high at ${Math.abs(rules.positionDrop24h.high)}% or more, for assets with at least ${rules.positionDrop24h.minSharePct}% of the wallet.`
            )(lang),
            exposurePct: Number(g.sharePct.toFixed(2)),
          });
        }
      }
      if (g.volume24hUsd !== null) {
        const sev = levelAtMost(g.volume24hUsd, rules.lowVolume24hUsd);
        if (sev) {
          alerts.push({
            id: `lowvolume:${g.key}`, rule: 'LOW_LIQUIDITY', severity: sev,
            title: T('Volume de negociação baixo', 'Low trading volume')(lang),
            description: T(
              `${labelOf(g)} negociou ${fmtUsd(g.volume24hUsd, lang)} em 24h e pesa ${fmt(g.sharePct, 1, lang)}% da carteira; vender pode ser difícil.`,
              `${labelOf(g)} traded ${fmtUsd(g.volume24hUsd, lang)} in 24h and makes up ${fmt(g.sharePct, 1, lang)}% of the wallet; it may be hard to sell.`
            )(lang),
            subject: { type: 'asset', id: g.key, symbol: g.symbol, mint: g.mint },
            indicator: 'volume_24h_usd', value: Math.round(g.volume24hUsd), unit: 'USD',
            threshold: { medium: rules.lowVolume24hUsd.medium, high: rules.lowVolume24hUsd.high }, period: '24h',
            criterion: T(
              `Média abaixo de ${fmtUsd(rules.lowVolume24hUsd.medium, lang)} e alta abaixo de ${fmtUsd(rules.lowVolume24hUsd.high, lang)} de volume em 24h, para ativos com pelo menos ${rules.lowVolume24hUsd.minSharePct}% da carteira.`,
              `Medium below ${fmtUsd(rules.lowVolume24hUsd.medium, lang)} and high below ${fmtUsd(rules.lowVolume24hUsd.high, lang)} of 24h volume, for assets with at least ${rules.lowVolume24hUsd.minSharePct}% of the wallet.`
            )(lang),
            exposurePct: Number(g.sharePct.toFixed(2)),
          });
        }
      }
    }
  }

  // 5. Queda do portfólio em 24h
  if (totals.change24hPct !== null && totals.change24hPct !== undefined) {
    const sev = levelAtMost(totals.change24hPct, rules.portfolioDrop24h);
    if (sev) {
      alerts.push({
        id: 'portfolio-drop24h', rule: 'PORTFOLIO_DROP_24H', severity: sev,
        title: T('Queda da carteira em 24h', 'Wallet drop in 24h')(lang),
        description: T(
          `O valor estimado da carteira variou ${fmt(totals.change24hPct, 1, lang)}% em 24h.`,
          `The wallet's estimated value moved ${fmt(totals.change24hPct, 1, lang)}% in 24h.`
        )(lang),
        subject: { type: 'portfolio', id: 'portfolio' },
        indicator: 'portfolio_change_24h_pct', value: totals.change24hPct, unit: '%',
        threshold: rules.portfolioDrop24h, period: '24h',
        criterion: T(
          `Média em queda de ${Math.abs(rules.portfolioDrop24h.medium)}% ou mais e alta em ${Math.abs(rules.portfolioDrop24h.high)}% ou mais.`,
          `Medium for a drop of ${Math.abs(rules.portfolioDrop24h.medium)}% or more and high at ${Math.abs(rules.portfolioDrop24h.high)}% or more.`
        )(lang),
      });
    }
  }

  // 6. Cobertura da análise (informativo)
  if (totals.tokensWithoutPrice > 0) {
    alerts.push({
      id: 'coverage:unpriced', rule: 'UNPRICED_TOKENS', severity: 'info',
      title: T('Tokens sem preço na CoinGecko', 'Tokens without a CoinGecko price')(lang),
      description: T(
        `${totals.tokensWithoutPrice} token(s) da carteira não têm preço na CoinGecko e ficaram fora do valor e dos riscos calculados. Isso não significa que sejam seguros ou inseguros.`,
        `${totals.tokensWithoutPrice} token(s) in the wallet have no CoinGecko price and were left out of the calculated value and risks. This doesn't mean they're safe or unsafe.`
      )(lang),
      subject: { type: 'portfolio', id: 'portfolio' },
      indicator: 'tokens_without_price', value: totals.tokensWithoutPrice, unit: 'tokens', threshold: { info: 1 }, period: 'snapshot',
      criterion: T('Informativo quando há pelo menos 1 token sem preço.', 'Informational when at least 1 token has no price.')(lang),
    });
  }
  if (totals.tokensSkippedByLimit > 0) {
    alerts.push({
      id: 'coverage:skipped', rule: 'INCOMPLETE_ANALYSIS', severity: 'info',
      title: T('Análise incompleta', 'Incomplete analysis')(lang),
      description: T(
        `${totals.tokensSkippedByLimit} token(s) não foram consultados por causa do limite por análise; o valor e os riscos podem estar incompletos.`,
        `${totals.tokensSkippedByLimit} token(s) weren't queried due to the per-analysis limit; the value and risks may be incomplete.`
      )(lang),
      subject: { type: 'portfolio', id: 'portfolio' },
      indicator: 'tokens_skipped_by_limit', value: totals.tokensSkippedByLimit, unit: 'tokens', threshold: { info: 1 }, period: 'snapshot',
      criterion: T('Informativo quando algum token deixa de ser consultado por limite.', 'Informational when some token is skipped due to the limit.')(lang),
    });
  }

  const relevant = groups.filter((g) => g.sharePct >= rules.lowVolume24hUsd.minSharePct);
  return {
    summary: summarize(alerts),
    alerts: sortAlerts(alerts),
    coverage: {
      assetsEvaluated: groups.length,
      relevantAssetsWithoutLiquidityData: relevant.filter((g) => g.volume24hUsd === null).length,
    },
    rules,
    disclaimer: T(RISK_DISCLAIMER, RISK_DISCLAIMER_EN)(lang),
  };
}

// Função pura: avalia riscos de ativos individuais (dados normalizados de getMarkets).
export function evaluateAssetRisks(assets, rules = RISK_RULES, lang = 'pt') {
  const alerts = [];
  for (const a of assets) {
    const subject = { type: 'asset', id: a.id, symbol: a.symbol?.toUpperCase() ?? null };
    const label = a.name ?? a.id;

    if (a.change24hPct !== null) {
      const sev = levelAtMost(a.change24hPct, rules.assetDrop24h);
      if (sev) {
        alerts.push({
          id: `drop24h:${a.id}`, rule: 'PRICE_DROP_24H', severity: sev,
          title: T('Queda de preço em 24h', '24h price drop')(lang),
          description: T(`${label} variou ${fmt(a.change24hPct, 1, lang)}% em 24h.`, `${label} moved ${fmt(a.change24hPct, 1, lang)}% in 24h.`)(lang),
          subject,
          indicator: 'price_change_24h_pct', value: Number(a.change24hPct.toFixed(2)), unit: '%',
          threshold: rules.assetDrop24h, period: '24h',
          criterion: T(
            `Média em queda de ${Math.abs(rules.assetDrop24h.medium)}% ou mais e alta em ${Math.abs(rules.assetDrop24h.high)}% ou mais.`,
            `Medium for a drop of ${Math.abs(rules.assetDrop24h.medium)}% or more and high at ${Math.abs(rules.assetDrop24h.high)}% or more.`
          )(lang),
        });
      }
    }
    if (a.change7dPct !== null) {
      const sev = levelAtMost(a.change7dPct, rules.assetDrop7d);
      if (sev) {
        alerts.push({
          id: `drop7d:${a.id}`, rule: 'PRICE_DROP_7D', severity: sev,
          title: T('Queda de preço em 7 dias', '7-day price drop')(lang),
          description: T(`${label} variou ${fmt(a.change7dPct, 1, lang)}% em 7 dias.`, `${label} moved ${fmt(a.change7dPct, 1, lang)}% over 7 days.`)(lang),
          subject,
          indicator: 'price_change_7d_pct', value: Number(a.change7dPct.toFixed(2)), unit: '%',
          threshold: rules.assetDrop7d, period: '7d',
          criterion: T(
            `Média em queda de ${Math.abs(rules.assetDrop7d.medium)}% ou mais e alta em ${Math.abs(rules.assetDrop7d.high)}% ou mais.`,
            `Medium for a drop of ${Math.abs(rules.assetDrop7d.medium)}% or more and high at ${Math.abs(rules.assetDrop7d.high)}% or more.`
          )(lang),
        });
      }
    }
    if (a.high24hUsd !== null && a.low24hUsd !== null && a.low24hUsd > 0) {
      const range = ((a.high24hUsd - a.low24hUsd) / a.low24hUsd) * 100;
      const sev = levelAtLeast(range, rules.volatility24h);
      if (sev) {
        alerts.push({
          id: `volatility24h:${a.id}`, rule: 'HIGH_VOLATILITY_24H', severity: sev,
          title: T('Volatilidade alta em 24h', 'High 24h volatility')(lang),
          description: T(
            `${label} oscilou ${fmt(range, 1, lang)}% entre a mínima e a máxima das últimas 24h.`,
            `${label} swung ${fmt(range, 1, lang)}% between the 24h low and high.`
          )(lang),
          subject,
          indicator: 'range_24h_pct', value: Number(range.toFixed(2)), unit: '%',
          threshold: rules.volatility24h, period: '24h',
          criterion: T(
            `Média a partir de ${rules.volatility24h.medium}% e alta a partir de ${rules.volatility24h.high}% de amplitude (máxima − mínima) / mínima.`,
            `Medium from ${rules.volatility24h.medium}% and high from ${rules.volatility24h.high}% of range ((high − low) / low).`
          )(lang),
        });
      }
    }
    if (a.volume24hUsd !== null && a.marketCapUsd !== null && a.marketCapUsd > 0) {
      const turnover = a.volume24hUsd / a.marketCapUsd;
      const sev = levelAtLeast(turnover, rules.turnover);
      if (sev) {
        alerts.push({
          id: `turnover:${a.id}`, rule: 'HIGH_TURNOVER', severity: sev,
          title: T('Giro de volume elevado', 'High trading turnover')(lang),
          description: T(
            `${label} negociou ${fmt(turnover * 100, 1, lang)}% do seu market cap em 24h.`,
            `${label} traded ${fmt(turnover * 100, 1, lang)}% of its market cap in 24h.`
          )(lang),
          subject,
          indicator: 'volume_to_market_cap', value: Number(turnover.toFixed(3)), unit: 'razão',
          threshold: rules.turnover, period: '24h',
          criterion: T(
            `Média a partir de ${rules.turnover.medium * 100}% e alta a partir de ${rules.turnover.high * 100}% do market cap negociado em 24h. Indica atividade fora do normal, sem dizer se é positiva ou negativa.`,
            `Medium from ${rules.turnover.medium * 100}% and high from ${rules.turnover.high * 100}% of market cap traded in 24h. Indicates unusual activity, without saying whether it's positive or negative.`
          )(lang),
        });
      }
    }
  }
  return {
    summary: summarize(alerts),
    alerts: sortAlerts(alerts),
    coverage: { assetsEvaluated: assets.length },
    rules,
    disclaimer: T(RISK_DISCLAIMER, RISK_DISCLAIMER_EN)(lang),
  };
}

// Função pura (exceto pela chamada injetável getMintInfo): verifica, para cada ativo relevante
// da carteira, se o mint ainda tem autoridade de emissão (mintAuthority) ou de congelamento
// (freezeAuthority) ativas. Isso é lido direto da blockchain e é um sinal real de risco,
// não uma estimativa — mas não distingue um token centralizado legítimo (ex.: uma stablecoin)
// de um possível golpe; cabe ao usuário (ou ao agente) interpretar o contexto.
export async function evaluateMintSafety(positions, rules = RISK_RULES, { getMintInfo = getTokenMintInfo } = {}, lang = 'pt') {
  const groups = groupPositions(positions).filter(
    (g) => g.mint && g.sharePct >= rules.lowVolume24hUsd.minSharePct
  );
  if (groups.length === 0) return [];

  const results = await Promise.allSettled(groups.map((g) => getMintInfo(g.mint)));
  const alerts = [];
  results.forEach((res, i) => {
    const g = groups[i];
    if (res.status === 'rejected') {
      alerts.push({
        id: `mint-check-failed:${g.key}`, rule: 'MINT_CHECK_FAILED', severity: 'info',
        title: T('Verificação de segurança do token indisponível', 'Token safety check unavailable')(lang),
        description: T(
          `Não foi possível verificar as autoridades do token ${labelOf(g)} na blockchain no momento.`,
          `Couldn't verify ${labelOf(g)}'s authorities on-chain right now.`
        )(lang),
        subject: { type: 'asset', id: g.key, symbol: g.symbol, mint: g.mint },
        indicator: 'mint_check_failed', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: T(
          'Informativo quando a checagem on-chain das autoridades do mint falha (rede ou RPC indisponível).',
          'Informational when the on-chain mint-authority check fails (network or RPC unavailable).'
        )(lang),
      });
      return;
    }
    const info = res.value;
    if (info.mintAuthority) {
      alerts.push({
        id: `mint-authority:${g.key}`, rule: 'MINT_AUTHORITY_ACTIVE', severity: 'medium',
        title: T('Autoridade de emissão ativa', 'Active mint authority')(lang),
        description: T(
          `${labelOf(g)} ainda tem autoridade de emissão (mint authority) ativa na blockchain: quem a controla pode emitir novas unidades a qualquer momento, diluindo o valor do token.`,
          `${labelOf(g)} still has an active mint authority on-chain: whoever controls it can mint new units at any time, diluting the token's value.`
        )(lang),
        subject: { type: 'asset', id: g.key, symbol: g.symbol, mint: g.mint },
        indicator: 'mint_authority_active', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: T(
          'Alerta quando a conta do mint ainda possui mintAuthority definida (não revogada) na blockchain.',
          "Alerts when the mint account still has a mintAuthority set (not revoked) on-chain."
        )(lang),
        exposurePct: g.sharePct,
      });
    }
    if (info.freezeAuthority) {
      alerts.push({
        id: `freeze-authority:${g.key}`, rule: 'FREEZE_AUTHORITY_ACTIVE', severity: 'high',
        title: T('Autoridade de congelamento ativa', 'Active freeze authority')(lang),
        description: T(
          `${labelOf(g)} ainda tem autoridade de congelamento (freeze authority) ativa na blockchain: quem a controla pode congelar contas e impedir o uso dos tokens.`,
          `${labelOf(g)} still has an active freeze authority on-chain: whoever controls it can freeze accounts and block the use of the tokens.`
        )(lang),
        subject: { type: 'asset', id: g.key, symbol: g.symbol, mint: g.mint },
        indicator: 'freeze_authority_active', value: true, unit: 'boolean', threshold: { info: true }, period: 'snapshot',
        criterion: T(
          'Alerta quando a conta do mint ainda possui freezeAuthority definida (não revogada) na blockchain.',
          "Alerts when the mint account still has a freezeAuthority set (not revoked) on-chain."
        )(lang),
        exposurePct: g.sharePct,
      });
    }
  });
  return alerts;
}

export async function getWalletRisks(address, lang = 'pt') {
  const portfolio = await getPortfolio(address);
  const base = evaluateWalletRisks(portfolio, RISK_RULES, lang);
  const mintAlerts = await evaluateMintSafety(portfolio.positions, RISK_RULES, {}, lang);
  const alerts = mintAlerts.length ? sortAlerts([...base.alerts, ...mintAlerts]) : base.alerts;
  const summary = mintAlerts.length ? summarize(alerts) : base.summary;
  return {
    address,
    fetchedAt: new Date().toISOString(),
    portfolio: { valueUsd: portfolio.totals.valueUsd, pricedAssets: portfolio.totals.pricedAssets, fetchedAt: portfolio.fetchedAt },
    ...base,
    alerts,
    summary,
    warnings: portfolio.warnings,
  };
}

export async function getMarketRisks(ids, lang = 'pt') {
  const { assets, notFound, fetchedAt } = await getMarkets(ids);
  return { fetchedAt, notFound, ...evaluateAssetRisks(assets, RISK_RULES, lang) };
}

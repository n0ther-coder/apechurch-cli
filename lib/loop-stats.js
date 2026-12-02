/**
 * Shared helpers for cumulative loop/session metrics.
 */
import { bankrollApeToWei } from './bankroll-cap.js';
import { GP_PER_APE } from './constants.js';
import { formatRtpDetails, formatRtpTripletLine, resolveConfiguredGameVariant } from './rtp.js';
import { theme } from './theme.js';

function createLoopStatsBucket() {
  return {
    completedGames: 0,
    wins: 0,
    totalWageredApe: 0,
    totalPayoutApe: 0,
    totalFeesPaidApe: 0,
  };
}

export function createLoopStats() {
  return {
    ...createLoopStatsBucket(),
    byVariant: {},
    grossTotals: { totalWagerWei: 0n, totalPayoutWei: 0n },
  };
}

export function recordLoopGame(stats, {
  won = false,
  wageredApe = 0,
  payoutApe = 0,
  feesPaidApe = 0,
  economics = null,
  rtpGame = null,
  rtpConfig = null,
} = {}) {
  stats.completedGames += 1;
  stats.wins += won ? 1 : 0;
  stats.totalWageredApe += Number(wageredApe) || 0;
  stats.totalPayoutApe += Number(payoutApe) || 0;
  stats.totalFeesPaidApe += Number(feesPaidApe) || 0;
  stats.grossTotals.totalWagerWei += BigInt(economics?.wager_wei ?? bankrollApeToWei(wageredApe));
  stats.grossTotals.totalPayoutWei += BigInt(economics?.payout_wei ?? bankrollApeToWei(payoutApe));
  if (economics) {
    stats.economics ??= [];
    stats.economics.push(economics);
  }

  const variant = resolveConfiguredGameVariant({ game: rtpGame, config: rtpConfig });
  if (variant.variantKey) {
    stats.byVariant ||= {};
    stats.byVariant[variant.variantKey] ||= createLoopStatsBucket();
    const bucket = stats.byVariant[variant.variantKey];
    bucket.completedGames += 1;
    bucket.wins += won ? 1 : 0;
    bucket.totalWageredApe += Number(wageredApe) || 0;
    bucket.totalPayoutApe += Number(payoutApe) || 0;
    bucket.totalFeesPaidApe += Number(feesPaidApe) || 0;
  }

  return stats;
}

function formatSignedApe(amountApe) {
  const value = Number(amountApe) || 0;
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}`;
}

export function formatBalanceSnapshot({
  label = 'Balance',
  currentBalanceApe,
  startingBalanceApe = null,
} = {}) {
  const currentBalance = Number(currentBalanceApe) || 0;
  const baseLine = `⚖️  ${label}: ${currentBalance.toFixed(2)} APE`;

  if (startingBalanceApe === null || startingBalanceApe === undefined) {
    return baseLine;
  }

  const startingBalance = Number(startingBalanceApe) || 0;
  return `${baseLine} (${formatSignedApe(currentBalance - startingBalance)})`;
}

function formatPoints(points) {
  if (!Number.isFinite(points)) return '0';
  if (Number.isInteger(points)) return points.toString();
  return points.toFixed(1).replace(/\.0$/, '');
}

function formatWinRateLine({ wins, completedGames, winRate }) {
  return `✌️  Win rate: ${winRate.toFixed(2)}% (${wins}/${completedGames})`;
}

function formatRtpLine({ rtpGame, rtpConfig = null, rtp, totalPayoutApe, totalWageredApe, netResultApe }) {
  return `${formatRtpTripletLine({ game: rtpGame, config: rtpConfig, currentRtp: rtp })} ${formatRtpDetails({
    totalPayoutApe,
    totalWageredApe,
    netResultApe,
  })}`;
}

function formatPointsLine({ points, netResultApe }) {
  if (netResultApe > 0) {
    return `🧮 Points: ${formatPoints(points)} (+${formatPoints(points)} GP, +${netResultApe.toFixed(2)} APE)`;
  }
  if (netResultApe === 0) {
    return `🧮 Points: ${formatPoints(points)} (+${formatPoints(points)} GP)`;
  }
  return `🧮 Points: ${formatPoints(points)} (${(points / Math.abs(netResultApe)).toFixed(1)} GP/APE)`;
}

function getDerivedStats(stats = {}, { gpPerApe = GP_PER_APE } = {}) {
  const completedGames = stats?.completedGames || 0;
  const wins = stats?.wins || 0;
  const totalWageredApe = stats?.totalWageredApe || 0;
  const totalPayoutApe = stats?.totalPayoutApe || 0;
  const totalFeesPaidApe = stats?.totalFeesPaidApe || 0;
  const winRate = completedGames > 0 ? (wins / completedGames) * 100 : 0;
  const rtp = totalWageredApe > 0 ? (totalPayoutApe / totalWageredApe) * 100 : 0;
  const points = totalWageredApe * gpPerApe;
  const netResultApe = totalPayoutApe - totalWageredApe - totalFeesPaidApe;
  return {
    completedGames,
    wins,
    totalWageredApe,
    totalPayoutApe,
    totalFeesPaidApe,
    winRate,
    rtp,
    points,
    netResultApe,
  };
}

function getScopedLoopStats(stats, { rtpGame = null, rtpConfig = null } = {}) {
  const variant = resolveConfiguredGameVariant({ game: rtpGame, config: rtpConfig });
  if (!variant.variantKey) {
    return stats;
  }

  const bucket = stats?.byVariant?.[variant.variantKey];
  return bucket || stats;
}

function formatLoopProgressBar(currentGame, totalGames, width = 60) {
  if (
    !Number.isFinite(currentGame)
    || currentGame <= 0
    || !Number.isFinite(totalGames)
    || totalGames <= 0
  ) {
    return null;
  }

  const normalizedRatio = Math.min(Math.max(currentGame / totalGames, 0), 1);
  const filledWidth = Math.round(normalizedRatio * width);
  const emptyWidth = Math.max(0, width - filledWidth);
  const percentage = Math.round(normalizedRatio * 100);

  return `🔢  ${'▓'.repeat(filledWidth)}${'░'.repeat(emptyWidth)} ${percentage}%`;
}

export function formatLoopGameCompletion({ currentGame, maxGames = null, gameId = null } = {}) {
  if (!Number.isFinite(currentGame) || currentGame <= 0) {
    return '';
  }

  const lines = [
    `Game ${theme.bold(String(currentGame))} complete${gameId ? ` ${theme.gray(`(${gameId})`)}` : ''}`,
  ];

  if (Number.isFinite(maxGames) && maxGames > 0) {
    lines.push(formatLoopProgressBar(currentGame, maxGames));
  }

  return lines.join('\n');
}

export function formatLoopProgress({ currentBalanceApe, startingBalanceApe, stats, nextDelayLabel, rtpGame = null, rtpConfig = null, gpPerApe = GP_PER_APE }) {
  const {
    completedGames,
    wins,
    winRate,
    points,
    netResultApe,
  } = getDerivedStats(stats, { gpPerApe });
  const scopedRtpStats = getDerivedStats(getScopedLoopStats(stats, { rtpGame, rtpConfig }), { gpPerApe });
  const balanceDeltaApe = (Number(currentBalanceApe) || 0) - (Number(startingBalanceApe) || 0);
  const lines = [
    `⚖️  Balance: ${Number(currentBalanceApe).toFixed(2)} APE (${formatSignedApe(balanceDeltaApe)})`,
    formatWinRateLine({ wins, completedGames, winRate }),
    formatRtpLine({
      rtpGame,
      rtpConfig,
      rtp: scopedRtpStats.rtp,
      totalPayoutApe: scopedRtpStats.totalPayoutApe,
      totalWageredApe: scopedRtpStats.totalWageredApe,
      netResultApe: scopedRtpStats.netResultApe,
    }),
    formatPointsLine({ points, netResultApe }),
  ];

  if (nextDelayLabel) {
    lines.push(`⏳ Next game in ${nextDelayLabel}`);
  }

  return lines.join('\n');
}

export function formatSessionStats({ gamesPlayed, startingBalanceApe, endingBalanceApe, stats, rtpGame = null, rtpConfig = null, gpPerApe = GP_PER_APE } = {}) {
  const startingBalance = Number(startingBalanceApe) || 0;
  const endingBalance = Number(endingBalanceApe) || 0;
  const netResult = getDerivedStats(stats, { gpPerApe }).netResultApe;
  const sign = netResult >= 0 ? '+' : '';
  const {
    completedGames,
    wins,
    totalFeesPaidApe,
    winRate,
    points,
    netResultApe,
  } = getDerivedStats(stats, { gpPerApe });
  const scopedRtpStats = getDerivedStats(getScopedLoopStats(stats, { rtpGame, rtpConfig }), { gpPerApe });
  const displayedGames = Number.isFinite(gamesPlayed) ? gamesPlayed : completedGames;
  const netResultPrefix = netResult > 0 ? '🎉 ' : netResult < 0 ? '💀 ' : '🤝 ';
  const balanceComparator = endingBalance > startingBalance ? '>' : endingBalance < startingBalance ? '<' : '=';

  return [
    '🏁 Session Stats:',
    `   🎰 Games: ${displayedGames}`,
    `   💸 Fees paid: ${totalFeesPaidApe.toFixed(4)} APE`,
    `   ${netResultPrefix}net PnL: ${sign}${netResult.toFixed(2)} APE ${theme.dim(`(⚖️  end ${endingBalance.toFixed(2)} ${balanceComparator} start ${startingBalance.toFixed(2)})`)}`,
    `   ${formatWinRateLine({ wins, completedGames, winRate })}`,
    `   ${formatRtpLine({
      rtpGame,
      rtpConfig,
      rtp: scopedRtpStats.rtp,
      totalPayoutApe: scopedRtpStats.totalPayoutApe,
      totalWageredApe: scopedRtpStats.totalWageredApe,
      netResultApe: scopedRtpStats.netResultApe,
    })}`,
    `   ${formatPointsLine({ points, netResultApe })}`,
  ].join('\n');
}

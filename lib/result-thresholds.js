import { AsyncLocalStorage } from 'node:async_hooks';
import { formatEther, parseEther } from 'viem';

// A result threshold is an absolute currency amount or a whole percentage.
// Payout multipliers use a different parser and must never enter this function.
export function normalizePnlThreshold(value, label = 'PnL threshold', { allowZero = false } = {}) {
  const text = String(value ?? '').trim();
  if (/^\d+%$/.test(text)) {
    const percentage = BigInt(text.slice(0, -1));
    if (!allowZero && percentage === 0n) throw new Error(`${label} must be positive.`);
    return `${percentage}%`;
  }
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
    throw new Error(`Invalid ${label}: use an absolute APE amount or a whole percentage, such as 25%.`);
  }
  const amount = parseEther(text);
  if (amount < 0n || (!allowZero && amount === 0n)) throw new Error(`${label} must be positive.`);
  return text;
}

export function pnlThresholdWei(value, wagerWei = 0n) {
  if (value === null || value === undefined) return null;
  const text = normalizePnlThreshold(value, 'PnL threshold', { allowZero: true });
  if (text.endsWith('%') && BigInt(wagerWei) <= 0n) return null;
  return text.endsWith('%')
    ? BigInt(wagerWei) * BigInt(text.slice(0, -1)) / 100n
    : parseEther(text);
}

export function pnlThresholdApe(value, wagerApe = 0) {
  if (value === null || value === undefined) return null;
  const text = String(value);
  if (text.endsWith('%') && Number(wagerApe) <= 0) return null;
  return text.endsWith('%') ? Number(wagerApe) * Number(text.slice(0, -1)) / 100 : Number(text);
}

const wagerLossScope = new AsyncLocalStorage();
const WAGER_LOSS_LIMITS_ENV = 'APECHURCH_WAGER_LOSS_LIMITS';

export function getProspectiveMaxLossCondition({
  maxLoss = null, totalWagerWei = 0n, totalPayoutWei = 0n, nextWagerWei,
  minimumPayoutWei = 0n, owner = null,
}) {
  if (maxLoss === null || nextWagerWei <= 0n) return null;
  const limit = normalizePnlThreshold(maxLoss, '--max-loss');
  const projectedWagerWei = BigInt(totalWagerWei) + nextWagerWei;
  const projectedPnlWei = BigInt(totalPayoutWei) + minimumPayoutWei - projectedWagerWei;
  const thresholdWei = pnlThresholdWei(limit, projectedWagerWei);
  if (projectedPnlWei >= -thresholdWei) return null;
  return {
    kind: 'max_loss',
    limit,
    threshold_ape: formatEther(thresholdWei),
    projected_gross_pnl_ape: formatEther(projectedPnlWei),
    next_wager_ape: formatEther(nextWagerWei),
    minimum_payout_ape: formatEther(minimumPayoutWei),
    ...(owner === null ? {} : { owner }),
  };
}

export function inheritedWagerLossLimits() {
  const serialized = process.env[WAGER_LOSS_LIMITS_ENV];
  return serialized ? JSON.parse(serialized) : [];
}

export function wagerLossLimitEnvironment(limits) {
  return limits.length ? { [WAGER_LOSS_LIMITS_ENV]: JSON.stringify(limits) } : {};
}

export function withWagerLossLimits(limits, run) {
  return wagerLossScope.run(limits, run);
}

export function hasWagerLossLimits() {
  return Boolean(wagerLossScope.getStore()?.length);
}

export function isInheritedMaxLoss(condition) {
  return condition?.kind === 'max_loss' && condition.owner != null;
}

export function getWagerLossCondition(limits, totals, nextWagerWei, minimumPayoutWei = 0n) {
  for (const limit of limits) {
    const condition = getProspectiveMaxLossCondition({
      ...limit,
      totalWagerWei: BigInt(limit.totalWagerWei ?? 0n) + totals.totalWagerWei,
      totalPayoutWei: BigInt(limit.totalPayoutWei ?? 0n) + totals.totalPayoutWei,
      nextWagerWei,
      minimumPayoutWei,
    });
    if (condition) return condition;
  }
  return null;
}

export function getActiveWagerLossCondition(nextWagerWei, minimumPayoutWei) {
  return getWagerLossCondition(wagerLossScope.getStore() ?? [], {
    totalWagerWei: 0n, totalPayoutWei: 0n,
  }, nextWagerWei, minimumPayoutWei);
}

export function withWagerLossTotals(limits, totals) {
  return limits.map(limit => ({
    ...limit,
    totalWagerWei: (BigInt(limit.totalWagerWei ?? 0n) + totals.totalWagerWei).toString(),
    totalPayoutWei: (BigInt(limit.totalPayoutWei ?? 0n) + totals.totalPayoutWei).toString(),
  }));
}

export function formatMaxLossStop(condition) {
  return `Max loss: next wager could take gross PnL to ${condition.projected_gross_pnl_ape} APE (limit ${condition.threshold_ape} APE).`;
}

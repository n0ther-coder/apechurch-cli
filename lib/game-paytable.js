/**
 * Resolve and format the paytable for `game <name> --paytable`.
 *
 * Multipliers are serialized as decimal strings so bot callers do not lose
 * precision on large compounding tables. They are gross payout multipliers of
 * the complete game wager, before transaction fees.
 */
import { getBetSplitValue, getBetSplitOptionName, isLoopBetSplit, resolveSpinWager, applySpinConfig, validateSpinUsage } from './split-spin.js';
import { formatEther, parseEther } from 'viem';
import { parseDojoDropSpins, validateDojoDropWager } from './games/dojo-drop.js';
import { parseBlizzardBlitzSpins, validateBlizzardBlitzWager } from './games/blizzard-blitz.js';
import { parseGimbozGalaxySpins, validateGimbozGalaxyWager } from './games/gimboz-galaxy.js';
import { supportsSlotBonusBuy, validateSlotBonusOptions } from './games/cascade-slots.js';
import {
  getScrapForgeSelection, SCRAP_FORGE_AMP_WEIGHT, SCRAP_FORGE_GAME, SCRAP_FORGE_MATERIALS,
  SCRAP_FORGE_RULE_SOURCE, SCRAP_FORGE_WEIGHT_DENOMINATOR,
} from './games/scrap-forge.js';
import { getScrapMagnetDropTables, getScrapMagnetSelection, MAGNET_TABLE_BLOCK } from './games/scrap-magnet.js';
import { getScrapCrusherSelection, SCRAP_CRUSHER_RTP, SCRAP_CRUSHER_SYMBOLS } from './games/scrap-crusher.js';
import { parseGameConfigValue } from './game-config.js';
import { inferBaccaratWager, parseBaccaratBet } from './games/baccarat.js';
import { getBlocksGridLabel, parseBlocksGrid } from './games/blocks.js';
import { parseGimbozSmashInput } from './games/gimbozsmash.js';
import { buildGlydeOrCrashConfig } from './games/glydeorcrash.js';
import { getRouletteOutcomePayouts } from './roulette-bets.js';
import { prepareRouletteWager } from './roulette-shuffle.js';
import {
  BACCARAT_PAYOUT_NUMERATORS,
  BEAR_DICE_MODE_TABLES,
  BLACKJACK_PAYOUTS,
  BLIZZARD_BLITZ_SYMBOL_PAYTABLE,
  GIMBOZ_GALAXY_SYMBOL_PAYTABLE,
  BLOCKS_PAYOUTS_BY_GRID,
  COSMIC_PLINKO_OUTCOME_TABLES,
  JUNGLE_PLINKO_OUTCOME_TABLES,
  KENO_PAYOUTS_BY_PICKS,
  maxTablePayout,
  MONKEY_MATCH_OUTCOME_TABLES,
  PRIMES_MODE_TABLES,
  SPEED_KENO_PAYOUTS_BY_PICKS,
  SLOT_OUTCOME_TABLES,
  VIDEO_POKER_PAYOUTS,
} from './payout-tables.js';
import {
  getApestrongPayoutMultiplier,
  getGimbozSmashPayoutMultiplier,
} from './rtp.js';
import {
  BET_AMOUNTS as VIDEO_POKER_BET_AMOUNTS,
  HandStatusNames,
  MAX_BET_INDEX as VIDEO_POKER_MAX_BET_INDEX,
} from './stateful/video-poker/constants.js';

function normalizeDecimal(value) {
  const raw = String(value).trim().replace(/,/g, '').replace(/x$/i, '');
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return raw;
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  let [whole = '0', fraction = ''] = unsigned.split('.');
  whole = whole.replace(/^0+(?=\d)/, '') || '0';
  fraction = fraction.replace(/0+$/, '');
  const normalized = fraction ? `${whole}.${fraction}` : whole;
  return negative && normalized !== '0' ? `-${normalized}` : normalized;
}

function scaledIntegerToDecimal(value, scaleDigits) {
  const negative = value < 0n;
  const digits = (negative ? -value : value).toString().padStart(scaleDigits + 1, '0');
  const whole = scaleDigits > 0 ? digits.slice(0, -scaleDigits) : digits;
  const fraction = scaleDigits > 0 ? digits.slice(-scaleDigits).replace(/0+$/, '') : '';
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

function parseDecimalParts(value) {
  const normalized = normalizeDecimal(value);
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) {
    throw new Error(`Cannot multiply non-numeric payout multiplier: ${value}`);
  }
  const [whole, fraction = ''] = normalized.split('.');
  return { integer: BigInt(`${whole}${fraction}`), scale: fraction.length };
}

function multiplyDecimals(left, right) {
  const a = parseDecimalParts(left);
  const b = parseDecimalParts(right);
  return scaledIntegerToDecimal(a.integer * b.integer, a.scale + b.scale);
}

function formatRatio(numerator, denominator, precision = 18) {
  if (denominator === 0n) return null;
  const scale = 10n ** BigInt(precision);
  return scaledIntegerToDecimal((numerator * scale) / denominator, precision);
}

function formatUpperRatio(numerator, denominator, precision = 18) {
  if (denominator === 0n) return null;
  const scale = 10n ** BigInt(precision);
  return scaledIntegerToDecimal(((numerator * scale) + denominator - 1n) / denominator, precision);
}

function requireSplitAmount(options, game, split) {
  const amount = String(requireOption(options, 'amount', game));
  let wagerWei;
  try { wagerWei = parseEther(amount); } catch { throw new Error('--amount must be a positive APE amount.'); }
  if (wagerWei < BigInt(split)) {
    throw new Error(`--amount must provide at least 1 wei per ${split} split games.`);
  }
  return { amount: normalizeDecimal(amount), wagerWei };
}

function getSplitExtrema(min, max, wagerWei, split, { divideWagerFirst = true } = {}) {
  const runs = BigInt(split);
  const perRunWager = divideWagerFirst ? wagerWei / runs : wagerWei;
  const payoutWei = (multiplier) => {
    const { integer, scale } = parseDecimalParts(multiplier);
    return (perRunWager * integer) / ((10n ** BigInt(scale)) * (divideWagerFirst ? 1n : runs));
  };
  return {
    min: min === null ? null : formatRatio(payoutWei(min) * runs, wagerWei),
    minPayoutWei: min === null ? null : payoutWei(min) * runs,
    max: max === null ? null : formatUpperRatio(payoutWei(max) * runs, wagerWei),
  };
}

function compareMultipliers(left, right) {
  const a = Number(left);
  const b = Number(right);
  if (Number.isFinite(a) && Number.isFinite(b)) return a - b;
  if (Number.isFinite(a)) return -1;
  if (Number.isFinite(b)) return 1;
  return String(left).localeCompare(String(right));
}

function payoutRowsFromValues(values) {
  return [...new Set(values.map(normalizeDecimal))]
    .sort(compareMultipliers)
    .map((multiplier) => ({ multiplier }));
}

function normalizeRows(rows) {
  const seen = new Set();
  return rows
    .map((row) => ({ ...row, multiplier: normalizeDecimal(row.multiplier) }))
    .filter((row) => {
      const key = `${row.condition || ''}\u0000${row.multiplier}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((left, right) => compareMultipliers(left.multiplier, right.multiplier));
}

function getExtrema(rows) {
  const values = rows.map((row) => row.multiplier).sort(compareMultipliers);
  return { min: values[0] ?? null, max: values.at(-1) ?? null };
}

const exactMinimumPayout = Symbol();

function createResult(game, parameters, {
  rows = null,
  min = null,
  max = null,
  reason = null,
  minPayoutWei = null,
} = {}) {
  const normalizedRows = Array.isArray(rows) ? normalizeRows(rows) : null;
  const extrema = normalizedRows ? getExtrema(normalizedRows) : { min: null, max: null };
  const result = {
    game,
    parameters,
    multiplier_basis: 'gross_payout_over_wager_before_fees',
    min_multiplier: min === null ? extrema.min : normalizeDecimal(min),
    max_multiplier: max === null ? extrema.max : normalizeDecimal(max),
    payouts_enumerated: Boolean(normalizedRows),
    ...(normalizedRows ? { payout_count: normalizedRows.length, payouts: normalizedRows } : {}),
    ...(reason ? { enumeration_reason: reason } : {}),
  };
  if (minPayoutWei !== null) Object.defineProperty(result, exactMinimumPayout, { value: minPayoutWei });
  return result;
}

function requireOption(options, optionName, game) {
  const value = options?.[optionName];
  if (value === undefined || value === null || String(value).trim() === '') {
    throw new Error(`${game} paytable requires --${optionName.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)} because play has no fixed default for it.`);
  }
  return value;
}

function ensureInteger(value, label, min, max) {
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) throw new Error(`--${label} must be an integer between ${min} and ${max}.`);
  const parsed = Number(text);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`--${label} must be between ${min} and ${max}.`);
  }
  return parsed;
}

function publicConfigValue(gameEntry, field, internalValue) {
  const option = gameEntry?.config?.[field]?.options?.find((candidate) => Number(candidate.value) === Number(internalValue));
  return option?.publicValue ?? internalValue;
}

function resolveRisk(gameEntry, field, rawValue) {
  if (rawValue === undefined) return Number(gameEntry.config[field].default);
  return parseGameConfigValue(gameEntry, field, String(rawValue), { numericKind: 'public' });
}

function valuesFromOutcomeTable(table) {
  return payoutRowsFromValues((table || []).map((outcome) => outcome.payoutMultiplier));
}

function enumerateProducts(baseValues, count) {
  let values = ['1'];
  for (let index = 0; index < count; index += 1) {
    values = [...new Set(values.flatMap((current) => baseValues.map((next) => multiplyDecimals(current, next))))];
  }
  return payoutRowsFromValues(values);
}

function getKenoPayouts(gameEntry, options) {
  const picks = ensureInteger(options.picks ?? gameEntry.config.picks.default, 'picks', gameEntry.config.picks.min, gameEntry.config.picks.max);
  const table = KENO_PAYOUTS_BY_PICKS[picks];
  const rows = Object.entries(table).map(([hits, multiplier]) => ({
    condition: `${hits} hit${Number(hits) === 1 ? '' : 's'}`,
    multiplier,
  }));
  return createResult(gameEntry.key, { picks }, { rows });
}

function getSpeedKenoPayouts(gameEntry, options) {
  const picks = ensureInteger(options.picks ?? gameEntry.config.picks.default, 'picks', gameEntry.config.picks.min, gameEntry.config.picks.max);
  const split = ensureInteger(options.split ?? gameEntry.config.games.default, 'split', gameEntry.config.games.min, gameEntry.config.games.max);
  const rows = Object.entries(SPEED_KENO_PAYOUTS_BY_PICKS[picks]).map(([hits, multiplier]) => ({
    condition: `${hits} hit${Number(hits) === 1 ? '' : 's'}`,
    multiplier,
  }));
  const { min, max } = getExtrema(normalizeRows(rows));
  if (split > 1) {
    const { amount, wagerWei } = requireSplitAmount(options, gameEntry.key, split);
    return createResult(gameEntry.key, { picks, split, amount }, {
      ...getSplitExtrema(min, max, wagerWei, split), reason: 'split_greater_than_one',
    });
  }
  return createResult(gameEntry.key, { picks, split }, { rows });
}

function getPlinkoPayouts(gameEntry, options) {
  const mode = resolveRisk(gameEntry, 'mode', options.risk);
  const split = ensureInteger(options.split ?? gameEntry.config.balls.default, 'split', gameEntry.config.balls.min, gameEntry.config.balls.max);
  const table = gameEntry.key === 'jungle-plinko'
    ? JUNGLE_PLINKO_OUTCOME_TABLES[mode]
    : COSMIC_PLINKO_OUTCOME_TABLES[mode];
  const rows = valuesFromOutcomeTable(table);
  const { min, max } = getExtrema(rows);
  const parameters = { risk: publicConfigValue(gameEntry, 'mode', mode), split };
  if (split > 1) {
    const { amount, wagerWei } = requireSplitAmount(options, gameEntry.key, split);
    return createResult(gameEntry.key, { ...parameters, amount }, {
      ...getSplitExtrema(min, max, wagerWei, split), reason: 'split_greater_than_one',
    });
  }
  return createResult(gameEntry.key, parameters, { rows });
}

function getSlotsPayouts(gameEntry, options) {
  if (supportsSlotBonusBuy(gameEntry)) {
    const galaxy = gameEntry.key === 'gimboz-galaxy';
    const parseSpins = galaxy ? parseGimbozGalaxySpins : parseBlizzardBlitzSpins;
    const validateWager = galaxy ? validateGimbozGalaxyWager : validateBlizzardBlitzWager;
    validateSlotBonusOptions(gameEntry, options);
    const bonus = options.bonus ?? false;
    const split = bonus ? 1 : parseSpins(options.split ?? gameEntry.config.spins.default);
    const parameters = { split, bonus };
    if (options.amount !== undefined) {
      validateWager(parseEther(String(options.amount)), split, bonus);
      parameters.amount = normalizeDecimal(options.amount);
    }
    return {
      ...createResult(gameEntry.key, parameters, {
        min: '0', reason: 'cascade_and_bonus_outcomes_not_enumerated_overall_maximum_unverified',
      }),
      component_paytable: {
        source: galaxy ? 'public_symbolPayouts_and_frontend_snapshot_2026-10-26' : 'official_frontend_snapshot_2026-10-25',
        multiplier_basis: bonus ? `bonus_reference_spin_stake_purchase_divided_by_${galaxy ? 17 : 32}` : 'per_paid_spin_stake',
        match_counts: ['7-8', '9-10', '11+'],
        symbols: galaxy ? GIMBOZ_GALAXY_SYMBOL_PAYTABLE : BLIZZARD_BLITZ_SYMBOL_PAYTABLE,
      },
    };
  }
  const rawSplit = options.split ?? gameEntry.config.spins.default;
  const split = gameEntry.key === 'dojo-drop' ? parseDojoDropSpins(rawSplit)
    : ensureInteger(rawSplit, 'split', gameEntry.config.spins.min, gameEntry.config.spins.max);
  if (gameEntry.key === 'dojo-drop') {
    const parameters = { split };
    if (options.amount !== undefined) {
      const wagerWei = parseEther(String(options.amount));
      validateDojoDropWager(wagerWei, split);
      parameters.amount = normalizeDecimal(String(options.amount));
    }
    return createResult(gameEntry.key, parameters, {
      min: '0', max: '1000', reason: 'live_config_cap_snapshot_outcomes_not_enumerated',
    });
  }
  let rows = null;
  let min = '0';
  let max = null;
  let reason = null;

  if (SLOT_OUTCOME_TABLES[gameEntry.key]) {
    rows = valuesFromOutcomeTable(SLOT_OUTCOME_TABLES[gameEntry.key]);
    max = getExtrema(rows).max;
  } else if (gameEntry.key === 'reel-pirates') {
    reason = 'maximum_not_determinable_from_public_contract_data';
  }

  if (split > 1) {
    const { amount, wagerWei } = requireSplitAmount(options, gameEntry.key, split);
    return createResult(gameEntry.key, { split, amount }, {
      ...getSplitExtrema(min, max, wagerWei, split),
      reason: reason ?? 'split_greater_than_one',
    });
  }
  return rows
    ? createResult(gameEntry.key, { split }, { rows, min, max })
    : createResult(gameEntry.key, { split }, { min, max, reason });
}

function getRoulettePayouts(gameEntry, options) {
  const rawBet = requireOption(options, 'bet', gameEntry.key);
  const amount = String(requireOption(options, 'amount', gameEntry.key));
  let wagerWei;
  try { wagerWei = parseEther(amount); } catch { throw new Error('--amount must be a positive APE amount.'); }
  if (wagerWei <= 0n) throw new Error('--amount must be a positive APE amount.');
  const allocation = prepareRouletteWager({ wagerWei, bet: String(rawBet), chips: options.chips, shuffle: options.shuffle, gameEntry });
  const grouped = new Map();
  for (const { pocket, payoutWei } of getRouletteOutcomePayouts(allocation.gameNumbers, allocation.amounts)) {
    const multiplier = formatRatio(payoutWei, wagerWei);
    const pockets = grouped.get(multiplier) || [];
    pockets.push(pocket === 37 ? '00' : String(pocket));
    grouped.set(multiplier, pockets);
  }
  const rows = [...grouped.entries()].map(([multiplier, pockets]) => ({
    condition: `pocket ${pockets.join(', ')}`,
    multiplier,
  }));
  const result = createResult(gameEntry.key, {
    bet: allocation.bet,
    amount: normalizeDecimal(amount),
    ...(options.chips !== undefined || options.shuffle || /[:=]/.test(String(rawBet)) ? { chips: allocation.chips, chipValue: allocation.chipValue } : {}),
  }, { rows });
  if (allocation.shuffleInfo) result.parameters.shuffle = allocation.shuffleInfo;
  if (allocation.warnings.length) result.warnings = allocation.warnings;
  return result;
}

function getBaccaratPayouts(gameEntry, options) {
  const rawBet = String(requireOption(options, 'bet', gameEntry.key)).trim();
  const amount = String(options.amount ?? inferBaccaratWager(rawBet) ?? requireOption(options, 'amount', gameEntry.key));
  let totalWagerWei;
  try { totalWagerWei = parseEther(amount); } catch { throw new Error('--amount must be a positive APE amount.'); }
  if (totalWagerWei <= 0n) throw new Error('--amount must be a positive APE amount.');
  const parsed = parseBaccaratBet(rawBet, totalWagerWei);
  const playerPayout = parsed.isBanker ? 0n : (parsed.playerBankerBet * BigInt(BACCARAT_PAYOUT_NUMERATORS.player)) / 100n;
  const bankerPayout = parsed.isBanker ? (parsed.playerBankerBet * BigInt(BACCARAT_PAYOUT_NUMERATORS.banker)) / 100n : 0n;
  const tiePayout = parsed.playerBankerBet + ((parsed.tieBet * BigInt(BACCARAT_PAYOUT_NUMERATORS.tie)) / 100n);
  const rows = [
    { condition: 'Player wins', multiplier: formatRatio(playerPayout, totalWagerWei) },
    { condition: 'Banker wins', multiplier: formatRatio(bankerPayout, totalWagerWei) },
    { condition: 'Tie', multiplier: formatRatio(tiePayout, totalWagerWei) },
  ];
  return createResult(gameEntry.key, { bet: rawBet.toUpperCase(), amount: normalizeDecimal(amount) }, { rows });
}

function getBlocksPayouts(gameEntry, options) {
  if (options.split !== undefined && options.survive !== undefined) {
    throw new Error('Options --split and --survive cannot be used together for Blocks.');
  }
  const gridMode = parseBlocksGrid(options.grid, { defaultMode: Number(gameEntry.config.grid.default) });
  const mode = resolveRisk(gameEntry, 'mode', options.risk);
  const split = options.split === undefined ? null : ensureInteger(options.split, 'split', 1, 5);
  const survive = split === null ? ensureInteger(options.survive ?? gameEntry.config.runs.default, 'survive', 1, 5) : null;
  const baseRows = Object.entries(BLOCKS_PAYOUTS_BY_GRID[gridMode][mode]).map(([maxCount, multiplier]) => ({
    condition: `${maxCount} matching tiles`,
    multiplier,
  }));
  const uniqueBaseValues = ['0', ...baseRows.map((row) => normalizeDecimal(row.multiplier))];
  const maxBase = getExtrema(payoutRowsFromValues(uniqueBaseValues)).max;
  const parameters = {
    grid: getBlocksGridLabel(gridMode),
    risk: publicConfigValue(gameEntry, 'mode', mode),
    split,
    survive,
  };
  if (split !== null && split > 1) {
    const { amount, wagerWei } = requireSplitAmount(options, gameEntry.key, split);
    return createResult(gameEntry.key, { ...parameters, amount }, {
      ...getSplitExtrema('0', maxBase, wagerWei, split, { divideWagerFirst: false }),
      reason: 'split_greater_than_one',
    });
  }
  if (survive > 1) {
    const rows = enumerateProducts(uniqueBaseValues, survive);
    return createResult(gameEntry.key, parameters, { rows });
  }
  return createResult(gameEntry.key, parameters, {
    rows: [...baseRows, { condition: 'unpaid board', multiplier: '0' }],
  });
}

function getBearDicePayouts(gameEntry, options) {
  const difficulty = resolveRisk(gameEntry, 'difficulty', options.risk);
  const survive = ensureInteger(options.survive ?? gameEntry.config.rolls.default, 'survive', 1, 5);
  const payoutsBySum = BEAR_DICE_MODE_TABLES[difficulty]?.payoutsByRuns?.[survive];
  const safeRows = Object.entries(payoutsBySum).map(([sum, payout]) => ({
    condition: `sum ${sum}`,
    multiplier: scaledIntegerToDecimal(BigInt(payout), 2),
  }));
  const parameters = { risk: publicConfigValue(gameEntry, 'difficulty', difficulty), survive };
  if (survive === 1) {
    return createResult(gameEntry.key, parameters, { rows: [{ condition: 'losing sum', multiplier: '0' }, ...safeRows] });
  }
  const values = ['0', ...safeRows.map((row) => row.multiplier)];
  return createResult(gameEntry.key, parameters, { rows: enumerateProducts(values, survive) });
}

function getPrimesPayouts(gameEntry, options) {
  const difficulty = resolveRisk(gameEntry, 'difficulty', options.risk);
  const split = ensureInteger(options.split ?? gameEntry.config.runs.default, 'split', 1, 20);
  const table = PRIMES_MODE_TABLES[difficulty];
  const rows = [
    { condition: 'not prime and not zero', multiplier: '0' },
    { condition: 'prime', multiplier: scaledIntegerToDecimal(BigInt(table.primeMultiplier), 4) },
    { condition: 'zero', multiplier: scaledIntegerToDecimal(BigInt(table.zeroMultiplier), 4) },
  ];
  const parameters = { risk: publicConfigValue(gameEntry, 'difficulty', difficulty), split };
  const { min, max } = getExtrema(normalizeRows(rows));
  if (split > 1) {
    const { amount, wagerWei } = requireSplitAmount(options, gameEntry.key, split);
    return createResult(gameEntry.key, { ...parameters, amount }, {
      ...getSplitExtrema(min, max, wagerWei, split), reason: 'split_greater_than_one',
    });
  }
  return createResult(gameEntry.key, parameters, { rows });
}

function getGimbozSmashPayouts(gameEntry, options) {
  const parsed = parseGimbozSmashInput({
    range: options.range,
    outRange: options.outRange,
    cover: options.cover,
    defaultRange: gameEntry.config.range.default,
  });
  const multiplier = getGimbozSmashPayoutMultiplier(parsed.winCount);
  return createResult(gameEntry.key, {
    range: options.range ?? (options.cover === undefined && options.outRange === undefined ? gameEntry.config.range.default : null),
    cover: options.cover === undefined ? null : Number(options.cover),
    out_range: options.outRange ?? null,
    covered_numbers: parsed.winCount,
  }, {
    rows: [
      { condition: 'miss', multiplier: '0' },
      { condition: 'covered number', multiplier },
    ],
  });
}

function getBlackjackPayouts(options) {
  const side = String(options.side ?? '0');
  let sideWei;
  try { sideWei = parseEther(side); } catch { throw new Error('--side must be a non-negative APE amount.'); }
  if (sideWei < 0n) throw new Error('--side must be a non-negative APE amount.');
  if (sideWei === 0n) {
    return createResult('blackjack', { side: '0' }, {
      min: '0',
      max: String(BLACKJACK_PAYOUTS.natural),
      reason: 'stateful_actions_change_total_stake',
    });
  }
  const amount = String(requireOption(options, 'amount', 'blackjack'));
  let amountWei;
  try { amountWei = parseEther(amount); } catch { throw new Error('--amount must be a positive APE amount.'); }
  if (amountWei <= 0n) throw new Error('--amount must be a positive APE amount.');
  return createResult('blackjack', { amount: normalizeDecimal(amount), side: normalizeDecimal(side) }, {
    min: '0',
    reason: 'stateful_actions_change_total_stake_and_side_bet_combination',
  });
}

function getCashDashPayouts() {
  return createResult('cash-dash', {}, {
    min: '0',
    reason: 'stateful_compounding_and_mutable_row_payouts',
  });
}

function getVideoPokerPayouts(options) {
  const amount = Number(requireOption(options, 'amount', 'video-poker'));
  if (!VIDEO_POKER_BET_AMOUNTS.includes(amount)) {
    throw new Error(`--amount must be one of: ${VIDEO_POKER_BET_AMOUNTS.join(', ')} APE.`);
  }
  const jackpotEligible = amount === VIDEO_POKER_BET_AMOUNTS[VIDEO_POKER_MAX_BET_INDEX];
  const parameters = { amount: normalizeDecimal(amount) };
  if (jackpotEligible) {
    return createResult('video-poker', parameters, {
      min: '0',
      max: `${maxTablePayout(Object.values(VIDEO_POKER_PAYOUTS))} + jackpot/${amount}`,
      reason: 'dynamic_jackpot',
    });
  }
  const rows = Object.entries(VIDEO_POKER_PAYOUTS).map(([status, multiplier]) => ({
    condition: HandStatusNames[status],
    multiplier,
  }));
  return createResult('video-poker', parameters, {
    rows,
    min: '0',
    max: String(maxTablePayout(Object.values(VIDEO_POKER_PAYOUTS))),
  });
}

function getScrapForgePaytable(options) {
  const allowed = new Set(['paytable', 'json', 'split', 'forges', 'spin', 'betSplit', 'bet', 'amount']);
  const unsupported = Object.keys(options).find((key) => options[key] !== undefined && !allowed.has(key));
  if (unsupported) {
    const option = unsupported.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    throw new Error(`--${option} is unavailable for the Scrap Forge paytable.`);
  }
  const selection = getScrapForgeSelection(options);
  const wagerWei = selection ? parseEther(String(selection.wager_per_forge_ape)) : null;
  return {
    ...createResult(SCRAP_FORGE_GAME.key, selection ?? {}, { reason: 'complete_distribution_and_vault_payouts_unknown' }),
    source: SCRAP_FORGE_RULE_SOURCE,
    published_rtp_percent_approx: '96.3',
    probability_source: 'official_frontend_model',
    probability_weight_denominator: SCRAP_FORGE_WEIGHT_DENOMINATOR,
    notes: [],
    amp_weight: SCRAP_FORGE_AMP_WEIGHT,
    amp_probability_per_forge: String(SCRAP_FORGE_AMP_WEIGHT / SCRAP_FORGE_WEIGHT_DENOMINATOR),
    material_paytable: SCRAP_FORGE_MATERIALS.map(([material, multiplier, weight]) => ({
      material,
      multiplier,
      weight,
      ...(wagerWei === null ? {} : { payout_ape: formatEther(wagerWei * parseEther(multiplier) / parseEther('1')) }),
    })),
  };
}

/**
 * Return the normalized paytable description for one catalog entry.
 */
export function getGamePaytable(gameEntry, options = {}) {
  if (gameEntry?.key === SCRAP_FORGE_GAME.key) return getScrapForgePaytable(options);
  if (gameEntry?.key === 'scrap-crusher') {
    const allowed = ['paytable', 'json', 'split', 'spins', 'betSplit', 'bet', 'amount'];
    const unsupported = Object.keys(options).find((key) => options[key] !== undefined && !allowed.includes(key));
    if (unsupported) throw new Error(`--${unsupported.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)} is unavailable for the Scrap Crusher paytable.`);
    const selection = getScrapCrusherSelection(options);
    return {
      ...createResult(gameEntry.key, selection ?? {}, { min: '0', reason: 'complete_slot_and_vault_payout_distribution_unknown' }),
      source: 'official_replay_client',
      slot_cap_per_spin: 2500,
      published_rtp_percent: SCRAP_CRUSHER_RTP,
      crusher_symbols: SCRAP_CRUSHER_SYMBOLS.map(([symbol, multipliers, base, rift, crafts]) => ({
        symbol, multipliers, base_weight: base, rift_weight: rift, crafts,
      })),
    };
  }
  if (options.spins !== undefined) throw new Error("unknown option '--spins'");
  if (gameEntry?.key === 'scrap-magnet') {
    const allowed = ['paytable', 'json', 'split', 'drops', 'betSplit', 'bet', 'amount'];
    const unsupported = Object.keys(options).find((key) => options[key] !== undefined && !allowed.includes(key));
    if (unsupported) throw new Error(`--${unsupported.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)} is unavailable for the Scrap Magnet paytable.`);
    const selection = getScrapMagnetSelection(options);
    return {
      ...createResult(gameEntry.key, selection ?? {}, { min: '0', reason: 'round_payout_depends_on_meter_and_vault_prizes' }),
      source: 'contract_snapshot', block_number: String(MAGNET_TABLE_BLOCK), probability_weight_denominator: 10000000,
      drop_paytables: getScrapMagnetDropTables(selection),
    };
  }
  if (options.drops !== undefined) throw new Error('--drops is only for Scrap Magnet.');
  if (options.forges !== undefined) throw new Error('--forges is only for Scrap Forge.');
  validateSlotBonusOptions(gameEntry, options);
  if (getBetSplitValue(options) !== undefined) {
    validateSpinUsage(gameEntry, options);
    if (isLoopBetSplit(gameEntry, options)) throw new Error('--bet-split sequences require play --loop; inspect each game paytable using --amount equal to its stake.');
    const plan = resolveSpinWager(gameEntry, options.amount, getBetSplitValue(options), { optionName: getBetSplitOptionName(options) });
    const resolved = applySpinConfig({ ...options, amount: plan.amount }, plan);
    delete resolved.spin;
    delete resolved.betSplit;
    const result = getGamePaytable(gameEntry, resolved);
    Object.assign(result.parameters, { [options.betSplit !== undefined ? 'betSplit' : 'spin']: plan.spin, amount: plan.amount, unspent: plan.unspent });
    return result;
  }
  const key = gameEntry?.key;
  if (!key) throw new Error('Unknown game.');
  if (options.shuffle && key !== 'roulette') throw new Error('--shuffle is only for Roulette.');
  if (options.chips !== undefined && key !== 'roulette') throw new Error('--chips is only for Roulette.');

  switch (key) {
    case 'keno': return getKenoPayouts(gameEntry, options);
    case 'speed-keno': return getSpeedKenoPayouts(gameEntry, options);
    case 'jungle-plinko':
    case 'cosmic-plinko': return getPlinkoPayouts(gameEntry, options);
    case 'dino-dough':
    case 'bubblegum-heist':
    case 'geez-diggerz':
    case 'sushi-showdown':
    case 'reel-pirates':
    case 'blizzard-blitz':
    case 'gimboz-galaxy':
    case 'dojo-drop': return getSlotsPayouts(gameEntry, options);
    case 'roulette': return getRoulettePayouts(gameEntry, options);
    case 'baccarat': return getBaccaratPayouts(gameEntry, options);
    case 'blocks': return getBlocksPayouts(gameEntry, options);
    case 'bear-dice': return getBearDicePayouts(gameEntry, options);
    case 'primes': return getPrimesPayouts(gameEntry, options);
    case 'ape-strong': {
      const cover = ensureInteger(options.cover ?? gameEntry.config.range.default, 'cover', gameEntry.config.range.min, gameEntry.config.range.max);
      return createResult(key, { cover }, { rows: [
        { condition: 'miss', multiplier: '0' },
        { condition: 'win', multiplier: getApestrongPayoutMultiplier(cover) },
      ] });
    }
    case 'gimboz-smash': return getGimbozSmashPayouts(gameEntry, options);
    case 'glyde-or-crash': {
      const config = buildGlydeOrCrashConfig(options.cutoff ?? options.multiplier ?? gameEntry.config.multiplier.default, gameEntry);
      const multiplier = scaledIntegerToDecimal(BigInt(config.multiplierBasisPoints), 4);
      return createResult(key, { multiplier: config.multiplier }, { rows: [
        { condition: 'crash before target', multiplier: '0' },
        { condition: 'target reached', multiplier },
      ] });
    }
    case 'monkey-match': {
      const mode = resolveRisk(gameEntry, 'mode', options.risk);
      return createResult(key, { risk: publicConfigValue(gameEntry, 'mode', mode) }, {
        rows: valuesFromOutcomeTable(MONKEY_MATCH_OUTCOME_TABLES[mode]),
      });
    }
    case 'blackjack': return getBlackjackPayouts(options);
    case 'cash-dash': return getCashDashPayouts();
    case 'hi-lo-nebula': return createResult(key, {}, {
      min: '0',
      reason: 'stateful_compounding_and_dynamic_jackpot',
    });
    case 'video-poker': return getVideoPokerPayouts(options);
    default: throw new Error(`Payout information is unavailable for ${key}.`);
  }
}

// The handler supplies its final contract configuration, including chip allocation.
export function getMinimumGamePayoutWei(gameEntry, wagerWei, config) {
  if (['scrap-forge', 'scrap-magnet', 'scrap-crusher'].includes(gameEntry.key)) return 0n;
  if (gameEntry.key === 'roulette') {
    return getRouletteOutcomePayouts(config.gameNumbers, config.betAmountsWei.map(BigInt))
      .reduce((lowest, { payoutWei }) => lowest === null || payoutWei < lowest ? payoutWei : lowest, null) ?? 0n;
  }
  const { min_multiplier: multiplier, [exactMinimumPayout]: exact } = getGamePaytable(gameEntry, {
    amount: formatEther(wagerWei),
    risk: config.riskName ?? config.risk,
    grid: config.grid,
    split: config.split ?? config.forges ?? config.drops,
    survive: config.survive,
    bonus: config.bonus,
    bet: config.bet,
    picks: config.picks,
    cover: config.cover ?? (gameEntry.key === 'ape-strong' ? config.range : undefined),
    range: config.outRange ? undefined : config.range,
    outRange: config.outRange,
    multiplier: config.multiplier,
  });
  if (exact !== undefined) return exact;
  if (multiplier === null) return 0n;
  const { integer, scale } = parseDecimalParts(multiplier);
  return wagerWei * integer / 10n ** BigInt(scale);
}

function formatPlainTable(headers, rows) {
  const widths = headers.map((header, index) => Math.max(
    header.length,
    ...rows.map((row) => String(row[index] ?? '').length),
  ));
  const render = (row) => row.map((value, index) => String(value ?? '').padEnd(widths[index])).join('  ').trimEnd();
  return [render(headers), render(widths.map((width) => '-'.repeat(width))), ...rows.map(render)].join('\n');
}

/** Format a paytable description for terminal use. */
export function formatGamePaytable(result) {
  const lines = [`${String(result.game).toUpperCase()} PAYTABLE`, '', 'Parameters'];
  const parameters = Object.entries(result.parameters || {});
  lines.push(parameters.length
    ? formatPlainTable(['parameter', 'value'], parameters.map(([name, value]) => [name, value === null ? 'none' : value]))
    : '(none)');
  lines.push('', 'Overall multipliers', formatPlainTable(
    ['min_multiplier', 'max_multiplier'],
    [[result.min_multiplier === null ? 'unknown' : `${Number(result.min_multiplier).toFixed(2)}×`, result.max_multiplier === null ? 'unknown' : `${Number(result.max_multiplier).toFixed(2)}×`]],
  ));
  if (result.payouts_enumerated) {
    const hasConditions = result.payouts.some((row) => row.condition);
    lines.push('', 'Paytable', formatPlainTable(
      hasConditions ? ['condition', 'multiplier'] : ['multiplier'],
      result.payouts.map((row) => hasConditions
        ? [row.condition || '', `${Number(row.multiplier).toFixed(2)}×`]
        : [`${Number(row.multiplier).toFixed(2)}×`]),
    ));
  }
  if (result.enumeration_reason) lines.push('', `Enumeration: ${result.enumeration_reason}`);
  if (result.component_paytable) {
    const table = result.component_paytable;
    lines.push('', `Symbol awards (${table.multiplier_basis}; component multipliers)`, formatPlainTable(
      ['symbol', ...table.match_counts],
      table.symbols.map(row => [row.symbol, ...row.multipliers.map(value => `${value}×`)]),
    ));
    lines.push('These awards do not enumerate complete cascade/bonus payouts or establish overall maximum/RTP.');
  }
  if (result.material_paytable) {
    const priced = result.parameters.wager_per_forge_ape !== undefined;
    lines.push('', 'Material awards (official frontend model, per forge)', formatPlainTable(
      ['material', 'multiplier', 'probability', ...(priced ? ['payout (APE)'] : [])],
      result.material_paytable.map((row) => [
        row.material, `${row.multiplier}×`,
        `${(100 * row.weight / result.probability_weight_denominator).toFixed(4)}%`,
        ...(priced ? [row.payout_ape] : []),
      ]),
    ));
    lines.push('', 'AMP Vault trigger (official UI): 1 in 100 per forge.',
      'Published approximate RTP: 96.3%. Contract RNG and complete Vault odds are unverified.');
    lines.push(...result.notes);
  }
  for (const tier of result.drop_paytables ?? []) {
    lines.push('', `${tier.stake_per_drop_ape} APE per ${tier.capsule_class} drop`, formatPlainTable(
      ['outcome', 'weight', 'probability'],
      tier.rows.map(({ outcome, weight, probability_percent }) => [outcome, weight, `${probability_percent.toFixed(5)}%`]),
    ), `Player RTP ${tier.player_rtp_percent.toFixed(4)}% · nominal tracker RTP ${tier.nominal_rtp_percent.toFixed(4)}%`);
  }
  if (result.drop_paytables) lines.push('RTP includes eventual meter redemption before fees and gas. Player RTP values Vault prizes at 90% of capsule price.');
  if (result.crusher_symbols) {
    lines.push('', 'Symbol awards before Overclock (multiples of one paid spin)', formatPlainTable(
      ['symbol', '8–9', '10–11', '12+', 'base weight', 'Rift weight', 'crafts'],
      result.crusher_symbols.map(({ symbol, multipliers, base_weight, rift_weight, crafts }) => [
        symbol, ...multipliers.map((value) => value === 0 ? '—' : `${value}×`), base_weight, rift_weight, crafts ?? '—',
      ]),
    ), `Slot cap: ${result.slot_cap_per_spin.toLocaleString('en-US')}× per paid spin, including its bonus.`,
    `Published before-fee RTP: ${result.published_rtp_percent.slot_cash}% slot cash, ${result.published_rtp_percent.player}% at Vault prize value.`);
  }
  return lines.join('\n');
}

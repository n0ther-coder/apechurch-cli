import { reportLoopFailure } from '../../terminal-summary.js';
import { assertCompleteResultCosts } from '../../game-costs.js';
import { aggregateEconomicsPayloads, pickEconomicsFields } from '../../economics.js';
/**
 * @fileoverview Video Poker (Gimboz Poker) - Main Module
 *
 * Jacks or Better video poker implementation.
 * Supports both human players (interactive REPL) and AI agents (JSON mode).
 *
 * Features:
 * - Standard Jacks or Better rules
 * - Fixed denomination bets (10, 25, 50, 100, 250, 400 APE)
 * - Optimal hold strategy suggestions
 * - Auto-play mode with optimal strategy (--auto flag)
 * - Loop mode for continuous play (--loop flag)
 * - Resume interrupted games
 * - Progressive jackpot for Royal Flush at max bet
 * - Multiple display modes (ASCII cards, simple text, JSON)
 * - Betting strategies (flat, martingale, etc.)
 *
 * Game Flow:
 * 1. Player places bet → playGame() transaction
 * 2. VRF deals 5 cards
 * 3. Player selects cards to hold (1-5 or none)
 * 4. Redraw transaction replaces non-held cards
 * 5. Final hand evaluated → payout
 *
 * Hand Rankings (Jacks or Better):
 * - Royal Flush: 250x (or jackpot at max bet)
 * - Straight Flush: 50x
 * - Four of a Kind: 25x
 * - Full House: 9x
 * - Flush: 6x
 * - Straight: 4x
 * - Three of a Kind: 3x
 * - Two Pair: 2x
 * - Jacks or Better: 1x
 *
 * @module lib/stateful/video-poker/index
 */
import readline from 'readline';
import { formatEther, parseEther } from 'viem';
import { formatMaxLossStop, getWagerLossCondition, inheritedWagerLossLimits } from '../../result-thresholds.js';
import { resolveGameDisplayName } from '../../../registry.js';
import { createClients, getBalanceWithRetry } from '../../wallet.js';
import { loadProfile, resolveGpPerApe, resolveGpPerApeInfo, formatGpPerApeNotice } from '../../profile.js';
import {
  calculateNextBet,
  getBankrollFractionRuntimeError,
  getBetStrategyUsageError,
  getStrategyNames,
  resolveStrategy,
} from '../../strategies/index.js';
import {
  createLoopTerminalState,
  deriveLoopLossControls,
  formatLoopTerminalConditionMessage,
  getBalanceLoopTerminalCondition,
  getRemainingBankrollApe,
  getSingleGameLoopTerminalCondition,
  parseLoopTerminalOptions,
  readWagerLossLimit,
} from '../../loop-conditions.js';
import {
  createLoopStats,
  formatBalanceSnapshot,
  formatLoopGameCompletion,
  formatLoopProgress,
  formatSessionStats,
  recordLoopGame,
} from '../../loop-stats.js';
import {
  estimateVideoPokerLoopRunoutMonteCarlo,
  formatLoopRunoutEstimate,
} from '../../loop-estimate.js';
import {
  hasActiveGame,
  getActiveGames,
  getOldestActiveGame,
  getActiveGameCount,
  removeActiveGame,
} from '../../profile.js';
import { BINARY_NAME, GAS_RESERVE_APE } from '../../constants.js';
import {
  VIDEO_POKER_CONTRACT,
  GameState,
  BET_AMOUNTS,
  MAX_BET_INDEX,
} from './constants.js';
import {
  getVrfFees,
  getGameState,
  validateBetAmount,
  getJackpotTotal,
} from './state.js';
import {
  startGame,
  executeRedraw,
  completeGame,
  waitForState,
} from './actions.js';
import {
  renderGame,
  renderHoldPrompt,
  parseHoldInput,
  renderPayoutTable,
  formatHoldConfirmation,
  formatOutcomeFooter,
  isWinningHand,
  renderGameFullDecisionEndAuto,
  renderGameFullDecisionEndInteractive,
  renderGameFullPromptLine,
  renderGameFullDecisionStart,
} from './display.js';
import { getOptimalHold, holdToRedraw } from './strategy.js';
import {
  DEFAULT_LOOP_DELAY_SECONDS,
  formatDelayMs,
  getAutoThinkDelayMs,
  getLoopDelayMs,
  normalizeHumanTiming,
  resolveLoopDelaySeconds,
  sleep,
} from '../timing.js';
import {
  isAutoModeEnabled,
  isBestAutoMode,
  normalizeAutoMode,
} from '../auto.js';
import { isMaxBetAmount } from './evaluator.js';
import { getBestHoldByEV } from './solver.js';
import { queueWinChimeFromWei } from '../../chime.js';

// Minimum balance floor for loop mode
const MIN_BALANCE_FLOOR = 1;
const VIDEO_POKER_DISPLAY_NAME = resolveGameDisplayName({
  gameKey: 'video-poker',
  contract: VIDEO_POKER_CONTRACT,
  fallbackName: 'Video Poker',
});

/**
 * Interactive prompt helper
 */
function prompt(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function promptInline(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(`${question} `, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

/**
 * Check for unfinished games and prompt to resume
 */
async function checkUnfinished(opts = {}) {
  const count = getActiveGameCount('video-poker');
  if (count === 0) return null;

  const gameId = getOldestActiveGame('video-poker');

  if (opts.json) {
    console.log(JSON.stringify({
      hasUnfinished: true,
      gameId,
      count,
    }));
    return gameId;
  }

  console.log(`\n⚠️  You have ${count} unfinished ${VIDEO_POKER_DISPLAY_NAME} game${count > 1 ? 's' : ''}.`);
  console.log(`   Game ID: ${gameId}`);
  console.log(`   To clear queue: $ ${BINARY_NAME} video-poker clear\n`);

  if (opts.autoResume) {
    console.log('   Auto-resuming because --auto is enabled.\n');
    return gameId;
  }

  const answer = await prompt('Resume this game? (Y/n): ');
  if (answer.toLowerCase() === 'n') {
    return null;
  }

  return gameId;
}

/**
 * Main entry point - start a new game (with optional looping)
 */
export async function start(amount, opts = {}) {
  const progress = {};
  try {
    return await startSession(amount, opts, progress);
  } catch (error) {
    if (progress.stats) reportLoopFailure(progress.stats, { game: 'video-poker', error, json: progress.json, silent: progress.json, loop: Boolean(opts.loop) });
    throw error;
  }
}

async function startSession(amount, opts = {}, progress = {}) {
  const profile = loadProfile();
  const displayMode = opts.json ? 'json' : (opts.display || profile.cardDisplay || 'full');
  const isJson = displayMode === 'json';
  const verbose = Boolean(opts.verbose);
  const resilient = Boolean(opts.resilient);
  const showSolver = Boolean(opts.solver);
  const loopMode = opts.loop || false;
  let humanTiming;
  const autoMode = normalizeAutoMode(opts.auto);
  let targetBalance;
  let minProfit;
  let minBalance;
  let maxLoss;
  let maxGames;
  let targetX;
  let targetProfitApe;
  let retrace;
  let recoverLoss;
  let givebackProfit;
  const maxBet = opts.maxBet ? parseFloat(opts.maxBet) : null;
  const minBet = opts.minBet ? parseFloat(opts.minBet) : null;
  let gpPerApe;
  let gpPerApeInfo;
  let loopDelaySeconds;
  try {
    humanTiming = normalizeHumanTiming(opts.human);
    loopDelaySeconds = resolveLoopDelaySeconds({
      rawDelay: opts.delay,
      human: humanTiming,
      defaultDelaySeconds: DEFAULT_LOOP_DELAY_SECONDS,
    });
  } catch (error) {
    if (error.accounting || error.code === 'ACCOUNTING_INCOMPLETE') throw error;
    const err = { error: error.message };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }

  try {
    gpPerApeInfo = resolveGpPerApeInfo({ cliGpPerApe: opts.gpApe, profile });
    gpPerApe = gpPerApeInfo.gpPerApe;
  } catch (error) {
    if (error.accounting || error.code === 'ACCOUNTING_INCOMPLETE') throw error;
    const err = { error: error.message };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }

  // Betting strategy setup
  const betStrategyName = opts.betStrategy || 'flat';
  let betStrategy;
  try {
    betStrategy = resolveStrategy(betStrategyName);
  } catch (error) {
    if (error.accounting || error.code === 'ACCOUNTING_INCOMPLETE') throw error;
    const err = { error: error.message };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }
  if (!betStrategy) {
    const err = { error: `Unknown betting strategy: "${betStrategyName}". Available: ${getStrategyNames()}` };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }

  // Validate loop parameters
  try {
    ({
      targetBalance,
      minProfit,
      minBalance,
      maxLoss,
      maxGames,
      targetX,
      targetProfit: targetProfitApe,
      retrace,
      recoverLoss,
      givebackProfit,
    } = parseLoopTerminalOptions(opts));
  } catch (error) {
    if (error.accounting || error.code === 'ACCOUNTING_INCOMPLETE') throw error;
    const err = { error: error.message };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }
  if (opts.maxBet !== undefined && (isNaN(maxBet) || maxBet <= 0)) {
    const err = { error: `Invalid --max-bet value: "${opts.maxBet}". Must be a positive number.` };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }
  if (opts.minBet !== undefined && (isNaN(minBet) || minBet <= 0)) {
    const err = { error: `Invalid --min-bet value: "${opts.minBet}". Must be a positive number.` };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }
  if (opts.auto !== undefined && autoMode === null) {
    const err = { error: `Invalid --auto mode: "${opts.auto}". Valid values: simple, best.` };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }
  if (opts.delay !== undefined && (!Number.isFinite(loopDelaySeconds) || loopDelaySeconds < 1)) {
    const err = { error: `Invalid --delay value: "${opts.delay}". Must be a number >= 1.` };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }

  // Helper: find closest valid bet amount
  function findClosestBet(targetBet, availableBalance) {
    // Filter bets we can afford
    const floor = minBet || 0;
    const cap = maxBet || Infinity;
    const affordableBets = BET_AMOUNTS.filter(b => b <= availableBalance && b >= floor && b <= cap);
    if (affordableBets.length === 0) return null;

    const atOrBelowTarget = affordableBets.filter(b => b <= targetBet);
    if (atOrBelowTarget.length > 0) {
      return atOrBelowTarget[atOrBelowTarget.length - 1];
    }
    return affordableBets[0];
  }

  let pendingResumeGameId = null;
  const autoResumeEnabled = isAutoModeEnabled(autoMode);
  // Check for unfinished games
  let existingGameId = await checkUnfinished({
    json: isJson,
    autoResume: autoResumeEnabled,
  });
  while (existingGameId) {
    if (!loopMode) {
      const resumed = await resume(existingGameId, opts);
      if (autoResumeEnabled && !isJson && resumed?.status === 'missing') {
        const nextGameId = getOldestActiveGame('video-poker');
        if (nextGameId) {
          console.log(`   Cleared stale unfinished ${VIDEO_POKER_DISPLAY_NAME} game ${existingGameId}; checking next queued game.\n`);
          existingGameId = nextGameId;
          continue;
        }
        console.log(`   Cleared stale unfinished ${VIDEO_POKER_DISPLAY_NAME} game ${existingGameId}; starting a new game.\n`);
        break;
      }
      return resumed;
    }
    pendingResumeGameId = existingGameId;
    break;
  }

  // Validate bet amount
  const betStrategyUsageError = getBetStrategyUsageError(betStrategy, {
    bankrollCap: opts.bankrollCap ?? null,
    bankrollStop: opts.bankrollStop ?? null,
    loopMode,
    hasBaseBet: amount !== undefined && amount !== null,
    minBalance,
    maxLoss,
  });
  if (betStrategyUsageError) {
    const err = { error: betStrategyUsageError };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }

  const betValidation = (amount === undefined || amount === null) && betStrategy.requiresNoBaseBet
    ? { valid: true, index: 0, amount: 0 }
    : validateBetAmount(amount);
  if (!betValidation.valid) {
    if (isJson) return console.log(JSON.stringify({ error: betValidation.error }));
    console.error(`\n❌ ${betValidation.error}\n`);
    return;
  }

  const betAmountIndex = betValidation.index;
  const betApe = betValidation.amount;

  // Get wallet
  const wagerLossLimits = inheritedWagerLossLimits();
  const wagerLossLimit = readWagerLossLimit(opts);
  if (wagerLossLimit !== null) wagerLossLimits.push({ maxLoss: wagerLossLimit });
  let wagerLossStop = null;
  function checkWagerLoss(wagerWei, openWagerWei = 0n) {
    const { totalWagerWei, totalPayoutWei } = progress.stats.grossTotals;
    return getWagerLossCondition(wagerLossLimits, { totalWagerWei: totalWagerWei + openWagerWei, totalPayoutWei }, wagerWei);
  }

  const { getWallet } = await import('../../wallet.js');
  const account = getWallet();
  const { publicClient, walletClient } = createClients(account);

  // Track session stats for loop mode
  let gamesPlayed = 0;
  let startingBalance = null;
  let lastGameResult = null;
  const loopStats = createLoopStats();
  Object.assign(progress, { stats: loopStats, json: isJson });
  const loopTerminalState = createLoopTerminalState();
  let loopEstimateShown = false;
  let loopEstimateConfirmed = false;

  // Initialize betting strategy
  const baseBet = betApe;
  let betStrategyState = betStrategy.init(baseBet, { maxBet, minBet, fraction: betStrategy.fraction });
  let currentRtpConfig = {
    betAmountApe: betApe,
  };

  if (loopMode && !isJson) {
    console.log(`${formatGpPerApeNotice({ info: gpPerApeInfo })}\n`);
  }

  async function finalizeIteration({ gameSummary, balanceBeforeGame, fallbackBetApe }) {
    gamesPlayed++;

    lastGameResult = gameSummary;

    if (gameSummary) {
      recordLoopGame(loopStats, {
        won: gameSummary.won,
        wageredApe: gameSummary.bet,
        payoutApe: gameSummary.payout,
        feesPaidApe: gameSummary.feesPaidApe,
        economics: gameSummary.accounting_version ? gameSummary : null,
        rtpGame: 'video-poker',
        rtpConfig: currentRtpConfig,
      });
    }

    const balanceAfterBal = await getBalanceWithRetry(publicClient, account.address);
    const balanceAfterGame = parseFloat(formatEther(balanceAfterBal));
    return balanceAfterGame;
  }

  // Main loop (runs once if not in loop mode)
  while (true) {
    // Check balance
    const balance = await getBalanceWithRetry(publicClient, account.address);
    const balanceApe = parseFloat(formatEther(balance));
    const availableApe = Math.max(balanceApe - GAS_RESERVE_APE, 0);

    // Track starting balance
    if (startingBalance === null) {
      startingBalance = balanceApe;
      const derivedLossControls = deriveLoopLossControls({
        bankrollCap: opts.bankrollCap ?? null,
        bankrollStop: opts.bankrollStop ?? null,
        startingBalanceWei: balance,
        minBalance,
        maxLoss,
        startingBalanceApe: startingBalance,
      });
      minBalance = derivedLossControls.minBalance;
      maxLoss = derivedLossControls.maxLoss;
      if (derivedLossControls.bankrollCapState) loopTerminalState.bankrollCap = derivedLossControls.bankrollCapState;

      const bankrollFractionRuntimeError = getBankrollFractionRuntimeError(betStrategy, { maxLoss: getRemainingBankrollApe({ bankrollCapState: loopTerminalState.bankrollCap, bankrollCap: opts.bankrollCap ?? null, bankrollStop: opts.bankrollStop ?? null, currentBalanceApe: startingBalance, startingBalanceApe: startingBalance, maxLoss, minBalance, sessionPnlApe: 0 }) });
      if (bankrollFractionRuntimeError) {
        const err = { error: bankrollFractionRuntimeError };
        if (isJson) return console.log(JSON.stringify(err));
        console.error(`\n❌ ${err.error}\n`);
        return;
      }
      if (!loopMode && !isJson) {
        console.log('');
        console.log(formatBalanceSnapshot({
          label: 'Balance before game',
          currentBalanceApe: balanceApe,
        }));
        console.log('');
      }
    }

    let gameSummary;
    let fallbackBetApe = betApe;

    if (pendingResumeGameId) {
      const resumeGameId = pendingResumeGameId;
      pendingResumeGameId = null;

      const resumed = await resume(resumeGameId, {
        ...opts,
        completedGameNumber: gamesPlayed + 1,
        gameLabel: formatLoopGameLabel(gamesPlayed + 1, maxGames),
        maxGames,
      });

      if (resumed?.status === 'missing') {
        continue;
      }

      if (!resumed || resumed.status !== 'completed') {
        if (!isJson) {
          console.log(`\n🛑 Stopping: unfinished ${VIDEO_POKER_DISPLAY_NAME} game still needs manual intervention.\n`);
        }
        const endingBalance = parseFloat(formatEther(await getBalanceWithRetry(publicClient, account.address)));
        printSessionStats(gamesPlayed, startingBalance, endingBalance, loopStats, gpPerApe);
        break;
      }

      gameSummary = resumed.gameSummary;
      fallbackBetApe = resumed.betApe ?? fallbackBetApe;
    } else {
      // Calculate bet using betting strategy (in loop mode)
      let currentBet = betApe;
      let currentBetIndex = betAmountIndex;
      if (loopMode) {
        const bankrollRemainingApe = getRemainingBankrollApe({ bankrollCapState: loopTerminalState.bankrollCap,
          bankrollCap: opts.bankrollCap ?? null,
          bankrollStop: opts.bankrollStop ?? null,
          minBalance,
          sessionPnlApe: loopStats.totalPayoutApe - loopStats.totalWageredApe - loopStats.totalFeesPaidApe,
          totalWagerApe: loopStats.totalWageredApe,
          currentBalanceApe: balanceApe,
          startingBalanceApe: startingBalance,
          maxLoss,
        });
        const { bet: idealBet, state: newState, capped } = calculateNextBet(
          betStrategy, betStrategyState, lastGameResult,
          { maxBet, minBet, availableBalance: availableApe, bankrollRemainingApe }
        );
        betStrategyState = newState;

        // Find closest valid bet amount for video poker
        const validBet = findClosestBet(idealBet, availableApe);
        if (validBet === null) {
          console.log(`\n🛑 Stopping: Cannot afford minimum bet (need ${BET_AMOUNTS[0]} APE)`);
          printSessionStats(gamesPlayed, startingBalance, balanceApe, loopStats, gpPerApe);
          break;
        }
        currentBet = validBet;
        currentBetIndex = BET_AMOUNTS.indexOf(validBet);

        // Show bet info for progressive strategies
        if (!isJson && betStrategyName !== 'flat') {
          const adjusted = validBet !== idealBet ? ` (adjusted from ${idealBet.toFixed(2)})` : '';
          console.log(`   📊 ${betStrategyName}: betting ${currentBet} APE${adjusted}`);
        }
      }

      const vrfFees = await getVrfFees(publicClient);
      const vrfFeeApe = parseFloat(formatEther(vrfFees.initial));
      const requiredApe = currentBet + vrfFeeApe;

      const preGameTerminalCondition = getBalanceLoopTerminalCondition({
        bankrollCap: opts.bankrollCap ?? null,
        bankrollStop: opts.bankrollStop ?? null,
        economics: loopStats.economics,
        sessionPnlApe: loopStats.totalPayoutApe - loopStats.totalWageredApe - loopStats.totalFeesPaidApe,
          totalWagerApe: loopStats.totalWageredApe,
          currentBalanceApe: balanceApe,
        startingBalanceApe: startingBalance,
        targetBalance,
        minProfit,
        minBalance,
        maxLoss,
        maxGames,
        minBalanceFloor: MIN_BALANCE_FLOOR,
        recoverLoss,
        givebackProfit,
        gamesPlayed,
        state: loopTerminalState,
      });
      if (loopMode && preGameTerminalCondition) {
        console.log('');
        console.log(formatLoopTerminalConditionMessage(preGameTerminalCondition, {
          currentBalanceApe: balanceApe,
          startingBalanceApe: startingBalance,
          gamesPlayed,
        }));
        printSessionStats(gamesPlayed, startingBalance, balanceApe, loopStats, gpPerApe);
        break;
      }

      // Check if can afford bet
      if (availableApe < requiredApe) {
        if (loopMode) {
          console.log(`\n🛑 Stopping: Cannot afford ${currentBet} APE bet (have ${availableApe.toFixed(2)} APE available)`);
          printSessionStats(gamesPlayed, startingBalance, balanceApe, loopStats, gpPerApe);
          break;
        }
        if (isJson) return console.log(JSON.stringify({ error: 'Insufficient balance', required: requiredApe, available: availableApe }));
        console.error(`\n❌ Insufficient balance. Need ${requiredApe.toFixed(4)} APE, have ${availableApe.toFixed(4)} APE\n`);
        return;
      }

      let jackpotApe = null;
      if (loopMode && !isJson && !loopEstimateShown) {
        if (currentBetIndex === MAX_BET_INDEX) {
          try {
            jackpotApe = parseFloat(formatEther(await getJackpotTotal(publicClient)));
          } catch {
            jackpotApe = null;
          }
        }

        const sessionMinBalanceApe = typeof maxLoss === 'number' ? Math.max(balanceApe - maxLoss, 0) : null;
        const estimateMinBalanceApe = minBalance !== null && sessionMinBalanceApe !== null
          ? Math.max(minBalance, sessionMinBalanceApe)
          : (minBalance ?? sessionMinBalanceApe);
        const estimateLine = formatLoopRunoutEstimate(
          estimateVideoPokerLoopRunoutMonteCarlo({
            balanceApe,
            availableApe,
            minBalanceApe: estimateMinBalanceApe,
            betAmountApe: currentBet,
            jackpotApe,
            initialFeeApe: parseFloat(formatEther(vrfFees.initial)),
            redrawFeeApe: parseFloat(formatEther(vrfFees.redraw)),
          })
        );

        loopEstimateShown = true;
        const promptText = estimateLine ? `\n${estimateLine}. Proceed? (Y/n) ` : '\nProceed? (Y/n) ';
        const answer = await prompt(promptText);
        if (answer.trim().toLowerCase() === 'n') {
          console.log('\nLoop cancelled.\n');
          return;
        }
        loopEstimateConfirmed = true;
      }

      // Show jackpot for max bet
      if (verbose && !isJson && currentBetIndex === MAX_BET_INDEX) {
        if (jackpotApe === null) {
          const jackpot = await getJackpotTotal(publicClient);
          jackpotApe = parseFloat(formatEther(jackpot));
        }
        console.log(`\n💎 Jackpot: ${jackpotApe.toFixed(2)} APE (Royal Flush at max bet)`);
      }

      wagerLossStop = checkWagerLoss(parseEther(String(currentBet)));
      if (wagerLossStop) {
        if (!isJson) console.log(formatMaxLossStop(wagerLossStop));
        break;
      }

      // Start the game
      currentRtpConfig = {
        betAmountApe: currentBet,
        ...(jackpotApe !== null && jackpotApe > 0 ? { jackpotApe } : {}),
      };
      if (verbose && !isJson) {
        console.log(`\n🃏 Starting ${VIDEO_POKER_DISPLAY_NAME} - ${currentBet} APE bet${formatLoopGameLabel(gamesPlayed + 1, maxGames) ? ` [${formatLoopGameLabel(gamesPlayed + 1, maxGames)}]` : ''}`);
        console.log('   Sending transaction...');
      }

      let result;
      try {
        result = await startGame({
          account,
          publicClient,
          walletClient,
          betAmountIndex: currentBetIndex,
          vrfFeeInitial: vrfFees.initial,
          json: isJson,
          resilient,
        });
      } catch (error) {
        // The transaction layer already exhausted its retry policy.
        // Preserve the failed costs and stop instead of opening a new game.
        throw error;
      }

      if (verbose && !isJson) {
        console.log(`   Game ID: ${result.gameId}`);
        console.log('   Waiting for initial deal...\n');
      }

      // Wait for initial deal
      let state;
      try {
        state = await waitForState(publicClient, result.gameId, {
          onPoll: isJson || !verbose ? null : () => process.stdout.write('.'),
          resilient,
          transactionHash: result.hash,
          walletAddress: account.address,
        });
      } catch (error) {
        if (error?.code === 'STATEFUL_VRF_TIMEOUT' || error?.code === 'STATEFUL_STATE_READ_FAILED') {
          throw error;
        }
        error.gameId = String(result.gameId);
        throw error;
      }

      if (verbose && !isJson) console.log('');

      // Enter game loop
      gameSummary = await gameLoop(account, publicClient, walletClient, state, {
        completedGameNumber: gamesPlayed + 1,
        displayMode,
        autoMode,
        verbose,
        showSolver,
        gameLabel: formatLoopGameLabel(gamesPlayed + 1, maxGames),
        human: humanTiming,
        maxGames,
        vrfFeeRedraw: vrfFees.redraw,
        initialFeeApe: vrfFeeApe,
        gpPerApe,
        resilient,
      });
      fallbackBetApe = currentBet;
    }

    if (!gameSummary) break;
    const balanceAfterGame = await finalizeIteration({
      gameSummary,
      balanceBeforeGame: balanceApe,
      fallbackBetApe,
    });

    // If not looping, show the final balance and exit after one game
    if (!loopMode) {
      if (!isJson) {
        console.log('');
        console.log(formatBalanceSnapshot({
          label: 'Balance after game',
          currentBalanceApe: balanceAfterGame,
          startingBalanceApe: startingBalance,
        }));
        console.log('');
      }
      break;
    }

    // Small delay between games - show balance
    const nextDelayMs = getLoopDelayMs({ delaySeconds: loopDelaySeconds, human: humanTiming });
    const singleGameTerminalCondition = getSingleGameLoopTerminalCondition({
      sessionPnlApe: loopStats.totalPayoutApe - loopStats.totalWageredApe - loopStats.totalFeesPaidApe,
      totalWagerApe: loopStats.totalWageredApe,
      gameResult: gameSummary,
      targetX,
      targetProfit: targetProfitApe,
      retrace,
    });
    const sessionTerminalCondition = getBalanceLoopTerminalCondition({
      bankrollCap: opts.bankrollCap ?? null,
      bankrollStop: opts.bankrollStop ?? null,
      economics: loopStats.economics,
      sessionPnlApe: loopStats.totalPayoutApe - loopStats.totalWageredApe - loopStats.totalFeesPaidApe,
          totalWagerApe: loopStats.totalWageredApe,
          currentBalanceApe: balanceAfterGame,
      startingBalanceApe: startingBalance,
      targetBalance,
      minProfit,
      minBalance,
      maxLoss,
      maxGames,
      minBalanceFloor: MIN_BALANCE_FLOOR,
      recoverLoss,
      givebackProfit,
      gamesPlayed,
      state: loopTerminalState,
    });
    const terminalConditionReached = singleGameTerminalCondition || sessionTerminalCondition;
    console.log('');
    console.log(formatLoopProgress({
      currentBalanceApe: balanceAfterGame,
      startingBalanceApe: startingBalance,
      stats: loopStats,
      rtpGame: 'video-poker',
      rtpConfig: currentRtpConfig,
      gpPerApe,
      nextDelayLabel: terminalConditionReached ? null : formatDelayMs(nextDelayMs),
    }));
    console.log('');
    if (singleGameTerminalCondition) {
      console.log(formatLoopTerminalConditionMessage(singleGameTerminalCondition, { gamesPlayed }));
      printSessionStats(gamesPlayed, startingBalance, balanceAfterGame, loopStats, gpPerApe);
      break;
    }
    if (sessionTerminalCondition) {
      console.log(formatLoopTerminalConditionMessage(sessionTerminalCondition, {
        currentBalanceApe: balanceAfterGame,
        startingBalanceApe: startingBalance,
        gamesPlayed,
      }));
      printSessionStats(gamesPlayed, startingBalance, balanceAfterGame, loopStats, gpPerApe);
      break;
    }
    if (terminalConditionReached) continue;
    await sleep(nextDelayMs);
  }
  if (isJson && (wagerLossStop || (loopMode && loopStats.economics?.length))) {
    const games = loopStats.economics ?? [];
    console.log(JSON.stringify({ game: 'video-poker', status: games.length ? 'complete' : 'loop_control_reached',
      loop: loopMode, games_played: games.length, games_detail: games,
      ...(wagerLossStop ? { loop_control: wagerLossStop } : {}),
      ...aggregateEconomicsPayloads(games) }));
  }
}

function printResumeQueue(gameIds) {
  console.log(`\n🧩 Unfinished ${VIDEO_POKER_DISPLAY_NAME} Games (${gameIds.length})\n`);
  for (const [index, gameId] of gameIds.entries()) {
    console.log(`   ${index + 1}. Game ${gameId}`);
  }
  console.log('');
}

async function resumeSingleGame(gameId, opts = {}) {
  const profile = loadProfile();
  const displayMode = opts.json ? 'json' : (opts.display || profile.cardDisplay || 'full');
  const isJson = displayMode === 'json';
  const verbose = Boolean(opts.verbose);
  const resilient = Boolean(opts.resilient);
  const showSolver = Boolean(opts.solver);
  const autoMode = normalizeAutoMode(opts.auto);
  let gpPerApe;

  try {
    gpPerApe = resolveGpPerApe({ cliGpPerApe: opts.gpApe, profile });
  } catch (error) {
    if (error.accounting || error.code === 'ACCOUNTING_INCOMPLETE') throw error;
    const err = { error: error.message };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }

  if (opts.auto !== undefined && autoMode === null) {
    const err = { error: `Invalid --auto mode: "${opts.auto}". Valid values: simple, best.` };
    if (isJson) return console.log(JSON.stringify(err));
    console.error(`\n❌ ${err.error}\n`);
    return;
  }

  const { getWallet } = await import('../../wallet.js');
  const account = getWallet();
  const { publicClient, walletClient } = createClients(account);
  const showSingleGameBalance = !isJson && opts.completedGameNumber == null;

  if (verbose && !isJson) {
    console.log(`\n🃏 Resuming ${VIDEO_POKER_DISPLAY_NAME} - Game ${gameId}`);
    console.log('   Fetching game state...\n');
  }

  let state;
  try {
    state = await getGameState(publicClient, gameId);
  } catch (error) {
    if (error.accounting || error.code === 'ACCOUNTING_INCOMPLETE') throw error;
    removeActiveGame('video-poker', gameId);
    if (isJson) console.log(JSON.stringify({ error: `Game not found: ${gameId}` }));
    else console.error(`\n❌ Game not found: ${gameId}\n`);
    return { status: 'missing', gameId, betApe: null, gameSummary: null };
  }

  // Verify ownership
  if (state.player.toLowerCase() !== account.address.toLowerCase()) {
    if (isJson) console.log(JSON.stringify({ error: 'Game belongs to different wallet' }));
    else console.error('\n❌ This game belongs to a different wallet\n');
    return { status: 'blocked', gameId, betApe: null, gameSummary: null };
  }

  const vrfFees = await getVrfFees(publicClient);
  let startingBalanceApe = null;
  if (showSingleGameBalance) {
    const startingBalanceBal = await getBalanceWithRetry(publicClient, account.address);
    startingBalanceApe = parseFloat(formatEther(startingBalanceBal));
    console.log('');
    console.log(formatBalanceSnapshot({
      label: 'Balance before game',
      currentBalanceApe: startingBalanceApe,
    }));
    console.log('');
  }

  const gameSummary = await gameLoop(account, publicClient, walletClient, state, {
    completedGameNumber: opts.completedGameNumber ?? null,
    displayMode,
    autoMode,
    verbose,
    showSolver,
    human: opts.human,
    maxGames: opts.maxGames ?? null,
    vrfFeeRedraw: vrfFees.redraw,
    gameLabel: opts.gameLabel || null,
    gpPerApe,
    resilient,
  });

  if (gameSummary && showSingleGameBalance) {
    const endingBalanceBal = await getBalanceWithRetry(publicClient, account.address);
    const endingBalanceApe = parseFloat(formatEther(endingBalanceBal));
    console.log('');
    console.log(formatBalanceSnapshot({
      label: 'Balance after game',
      currentBalanceApe: endingBalanceApe,
      startingBalanceApe,
    }));
    console.log('');
  }

  return {
    status: gameSummary ? 'completed' : 'incomplete',
    gameId: state.gameId,
    betApe: state.betAmountApe,
    gameSummary,
  };
}

/**
 * Resume an existing game
 */
export async function resume(gameIdInput, opts = {}) {
  const profile = loadProfile();
  const displayMode = opts.json ? 'json' : (opts.display || profile.cardDisplay || 'full');
  const isJson = displayMode === 'json';
  const gameIds = gameIdInput ? [gameIdInput] : getActiveGames('video-poker');
  if (gameIds.length === 0) {
    if (isJson) console.log(JSON.stringify({ error: `No active ${VIDEO_POKER_DISPLAY_NAME} games` }));
    else console.error(`\n❌ No active ${VIDEO_POKER_DISPLAY_NAME} games to resume\n`);
    return { status: 'missing', gameId: null, betApe: null, gameSummary: null };
  }

  if (!gameIdInput && !isJson) {
    printResumeQueue(gameIds);
  }

  let lastResult = { status: 'missing', gameId: null, betApe: null, gameSummary: null };
  const results = [];
  for (const [index, gameId] of gameIds.entries()) {
    if (!gameIdInput && !isJson) {
      console.log(`▶️  Resuming ${VIDEO_POKER_DISPLAY_NAME} game ${index + 1}/${gameIds.length}: ${gameId}\n`);
    }

    const result = await resumeSingleGame(gameId, opts);
    lastResult = result || lastResult;
    results.push(result);

    if (result?.status === 'completed' || result?.status === 'missing') {
      continue;
    }

    if (!gameIdInput && !isJson && index < gameIds.length - 1) {
      console.log(`🛑 Stopping batch resume. Remaining unfinished ${VIDEO_POKER_DISPLAY_NAME} games stay queued.\n`);
    }
    break;
  }

  if (results.length <= 1) {
    return lastResult;
  }

  return {
    ...lastResult,
    status: results.every(result => result?.status === 'completed' || result?.status === 'missing')
      ? 'completed'
      : lastResult.status,
    results,
  };
}

/**
 * Show status of current game
 */
export async function status(gameIdInput, opts = {}) {
  const profile = loadProfile();
  const displayMode = opts.json ? 'json' : (opts.display || profile.cardDisplay || 'full');
  const isJson = displayMode === 'json';

  let gameId = gameIdInput;
  if (!gameId) {
    gameId = getOldestActiveGame('video-poker');
    if (!gameId) {
      if (isJson) return console.log(JSON.stringify({ active_games: 0 }));
      console.log(`\nNo active ${VIDEO_POKER_DISPLAY_NAME} games.\n`);
      return;
    }
  }

  const { getWallet } = await import('../../wallet.js');
  const account = getWallet();
  const { publicClient } = createClients(account);

  const state = await getGameState(publicClient, gameId);
  const output = renderGame(state, { displayMode });
  console.log(output);
}

/**
 * Show payout table
 */
export function payouts() {
  console.log(renderPayoutTable());
}

/**
 * Main game loop
 */
async function gameLoop(account, publicClient, walletClient, initialState, opts = {}) {
  const displayMode = opts.displayMode || 'full';
  const isJson = displayMode === 'json';
  const fullDisplay = displayMode === 'full';
  const verbose = Boolean(opts.verbose);
  const showSolver = Boolean(opts.showSolver);
  const autoMode = opts.autoMode || null;
  const autoPlay = isAutoModeEnabled(autoMode);
  const vrfFeeRedraw = opts.vrfFeeRedraw;
  const completedGameNumber = opts.completedGameNumber ?? null;
  const gameLabel = opts.gameLabel || null;
  const gpPerApe = opts.gpPerApe;
  const maxGames = opts.maxGames ?? null;
  const resilient = Boolean(opts.resilient);
  let feesPaidApe = Number(opts.initialFeeApe) || 0;
  let lastActionTxHash = null;

  let state = initialState;
  const gameId = state.gameId;
  let completedSummary = null;
  let decisionContext = await getDecisionContext(state, {
    autoMode,
    showSolver,
    publicClient,
    isJson,
  });

  // Render current state
  printVideoPokerState(state, {
    displayMode,
    isJson,
    fullDisplay,
    gameLabel,
    suggestionLine: decisionContext.suggestionLine,
    fullView: state.awaitingDecision ? 'decision-top' : null,
  });

  // Check if already complete
  if (state.isComplete) {
    completedSummary = getCompletedGameSummary(state, { feesPaidApe });
    maybePlayWinChime(state, isJson);
    completeGame(gameId, {
      wagerApe: completedSummary?.bet,
      payoutApe: completedSummary?.payout,
      feesPaidApe: completedSummary?.feesPaidApe,
      gpPerApe,
      walletAddress: account.address,
      txHash: lastActionTxHash,
    });
    if (!isJson) {
      const completionOutput = formatLoopGameCompletion({
        currentGame: completedGameNumber,
        maxGames,
        gameId,
      });
      console.log(`${completionOutput || `Game ${gameId} complete!`}\n`);
    }
    return completedSummary;
  }

  // Check if waiting for RNG
  if (state.awaitingRNG) {
    if (verbose && !isJson) console.log('  Waiting for cards...');
    state = await waitForState(publicClient, gameId, {
      resilient,
      transactionHash: lastActionTxHash,
      walletAddress: account.address,
    });
    decisionContext = await getDecisionContext(state, {
      autoMode,
      showSolver,
      publicClient,
      isJson,
    });
    printVideoPokerState(state, {
      displayMode,
      isJson,
      fullDisplay,
      gameLabel,
      suggestionLine: decisionContext.suggestionLine,
      fullView: state.awaitingDecision ? 'decision-top' : null,
    });
    maybePlayWinChime(state, isJson);
  }

  // If awaiting decision, prompt for which cards to HOLD
  if (state.awaitingDecision) {
    let cardsToRedraw;
    let holdMask;

    if (autoPlay) {
      cardsToRedraw = decisionContext.cardsToRedraw;

      if (!isJson && !fullDisplay && decisionContext.autoLog) {
        printAutoHoldDecision(decisionContext.autoLog);
      }

      await sleep(getAutoThinkDelayMs());
    } else {
      if (showSolver && !isJson && !fullDisplay && decisionContext.suggestionLine) {
        console.log('');
        console.log(`  ? ${decisionContext.suggestionLine}`);
        console.log('');
      }

      // Interactive: prompt for cards to HOLD (rest get discarded)
      const input = fullDisplay
        ? await promptInline(renderGameFullPromptLine('Hold which? (e.g. "2 4")'))
        : await prompt(renderHoldPrompt());
      cardsToRedraw = parseHoldInput(input);

      // Safeguard: if discarding all AND have a winning hand, confirm
      const discardingAll = cardsToRedraw.every(r => r);
      if (discardingAll && isWinningHand(state.handStatus)) {
        // They're about to throw away a winning hand!
        const confirm = await prompt(`  ⚠️  You have a winner! Discard all anyway? (y/n): `);
        if (confirm.toLowerCase() !== 'y') {
          // Let them try again
          const input2 = await prompt(renderHoldPrompt());
          cardsToRedraw = parseHoldInput(input2);
        }
      }
    }
    holdMask = cardsToRedraw.map((value) => !value);

    const discardCount = cardsToRedraw.filter(Boolean).length;

    if (!isJson) {
      if (fullDisplay) {
      } else {
        console.log(formatHoldConfirmation(state.initialCards, cardsToRedraw));
        console.log('');
      }

      if (verbose) {
        console.log('  Sending transaction...');
      }
    }

    try {
      const redrawResult = await executeRedraw({
        account,
        publicClient,
        walletClient,
        gameId,
        cardsToRedraw,
        vrfFeeRedraw,
        resilient,
        json: isJson,
      });
      lastActionTxHash = redrawResult?.hash ?? null;
      if (discardCount > 0) {
        feesPaidApe += parseFloat(formatEther(vrfFeeRedraw));
      }
    } catch (error) {
      throw error;
    }

    // Wait for final result
    if (discardCount > 0) {
      if (verbose && !isJson) console.log('  Waiting for new cards...\n');
      state = await waitForState(publicClient, gameId, {
        resilient,
        transactionHash: lastActionTxHash,
        walletAddress: account.address,
      });
    } else {
      // No discards = immediate resolution
      state = await getGameState(publicClient, gameId);
    }

    // Show final result
    if (!isJson && fullDisplay) {
      if (autoPlay) {
        console.log(renderGameFullDecisionEndAuto(state, {
          hold: holdMask,
        }));
      } else {
        console.log(renderGameFullDecisionEndInteractive(state, {
          hold: holdMask,
        }));
      }
      console.log(formatOutcomeFooter(state));
    } else {
      printVideoPokerState(state, {
        displayMode,
        isJson,
        fullDisplay,
        gameLabel,
      });
    }
    maybePlayWinChime(state, isJson);
  }

  // Mark complete
  if (state.isComplete) {
    completedSummary = getCompletedGameSummary(state, { feesPaidApe });
    completeGame(gameId, {
      wagerApe: completedSummary?.bet,
      payoutApe: completedSummary?.payout,
      feesPaidApe: completedSummary?.feesPaidApe,
      gpPerApe,
      walletAddress: account.address,
      txHash: lastActionTxHash,
    });
    if (!isJson) {
      const completionOutput = formatLoopGameCompletion({
        currentGame: completedGameNumber,
        maxGames,
        gameId,
      });
      console.log(`${completionOutput || `Game ${gameId} complete!`}\n`);
    }
  }

  return completedSummary;
}

function printVideoPokerState(state, {
  displayMode,
  isJson,
  fullDisplay,
  gameLabel,
  suggestionLine = null,
  fullView = null,
} = {}) {
  let output;

  if (!isJson && fullDisplay && fullView === 'decision-top' && state.awaitingDecision) {
    output = renderGameFullDecisionStart(state, { gameLabel, suggestionLine });
  } else {
    output = renderGame(state, { displayMode, gameLabel, suggestionLine });
  }

  console.log(output);
}

async function getDecisionContext(state, {
  autoMode,
  showSolver,
  publicClient,
  isJson,
} = {}) {
  if (!state?.awaitingDecision) {
    return { cardsToRedraw: null, suggestionLine: null, autoLog: null };
  }

  const autoPlay = isAutoModeEnabled(autoMode);
  const bestAuto = isBestAutoMode(autoMode);
  let bestDecision = null;

  if (bestAuto || showSolver) {
    try {
      let jackpotApe = 0;

      if (isMaxBetAmount(state.betAmountApe)) {
        const jackpot = await getJackpotTotal(publicClient);
        jackpotApe = parseFloat(formatEther(jackpot));
      }

      bestDecision = getBestHoldByEV(state.initialCards, {
        betAmountApe: state.betAmountApe,
        jackpotApe,
      });
    } catch (error) {
      if (error.accounting || error.code === 'ACCOUNTING_INCOMPLETE') throw error;
      if (bestAuto && !isJson) {
        console.log(`  ⚠️  Best EV unavailable (${error.message}). Falling back to simple.\n`);
      }
    }
  }

  if (autoPlay) {
    if (bestAuto && bestDecision) {
      return {
        cardsToRedraw: holdToRedraw(bestDecision.hold),
        suggestionLine: formatSuggestedHold(bestDecision.hold, `Expected multiplier ${bestDecision.evMultiplier.toFixed(2)}×`),
        autoLog: {
          label: 'Best EV',
          hold: bestDecision.hold,
          detail: `Expected multiplier ${bestDecision.evMultiplier.toFixed(2)}×`,
        },
      };
    }

    const optimal = getOptimalHold(state.initialCards);
    return {
      cardsToRedraw: holdToRedraw(optimal.hold),
      suggestionLine: formatSuggestedHold(optimal.hold, optimal.reason),
      autoLog: {
        label: 'Optimal',
        hold: optimal.hold,
        detail: optimal.reason,
      },
    };
  }

  if (showSolver && bestDecision) {
    return {
      cardsToRedraw: null,
      suggestionLine: formatSuggestedHold(bestDecision.hold, `Expected multiplier ${bestDecision.evMultiplier.toFixed(2)}×`),
      autoLog: null,
    };
  }

  return { cardsToRedraw: null, suggestionLine: null, autoLog: null };
}

function maybePlayWinChime(state, isJson) {
  if (!state?.isComplete || !isWinningHand(state.handStatus)) {
    return;
  }

  queueWinChimeFromWei({
    payoutWei: state.totalPayout,
    wagerWei: state.betAmount,
    isJson,
  });
}

function getCompletedGameSummary(state, { feesPaidApe = 0 } = {}) {
  assertCompleteResultCosts(state);
  if (!state?.isComplete) {
    return null;
  }

  return {
    ...pickEconomicsFields(state),
    won: state.pnl_wei != null ? BigInt(state.pnl_wei) > 0n : state.totalPayout > state.betAmount,
    bet: state.betAmountApe,
    payout: state.totalPayoutApe,
    feesPaidApe: state.cost_ape === undefined || state.cost_ape === null ? feesPaidApe : Number(state.cost_ape),
    exactPayout: true,
  };
}

function formatLoopGameLabel(currentGame, totalGames) {
  if (!Number.isFinite(currentGame) || currentGame <= 0) {
    return null;
  }

  return totalGames ? `Game #${currentGame} /${totalGames}` : `Game #${currentGame}`;
}

/**
 * Print session statistics
 */
function printSessionStats(gamesPlayed, startingBalance, endingBalance, stats, gpPerApe) {
  console.log('');
  console.log(formatSessionStats({
    gamesPlayed,
    startingBalanceApe: startingBalance,
    endingBalanceApe: endingBalance,
    stats,
    rtpGame: 'video-poker',
    gpPerApe,
  }));
  console.log('');
}

function printAutoHoldDecision({ label, hold, detail }) {
  const holdCount = hold.filter(Boolean).length;

  if (holdCount === 5) {
    console.log(`  🤖 ${label}: Hold all (${detail})`);
    return;
  }

  if (holdCount === 0) {
    console.log(`  🤖 ${label}: Discard all (${detail})`);
    return;
  }

  const heldPositions = hold
    .map((value, index) => (value ? index + 1 : null))
    .filter(Boolean)
    .join(', ');

  console.log(`  🤖 ${label}: Hold ${heldPositions} (${detail})`);
}

function formatSuggestedHold(hold, detail) {
  const holdCount = hold.filter(Boolean).length;

  if (holdCount === 5) {
    return `Hold all (${detail})`;
  }

  if (holdCount === 0) {
    return `Discard all (${detail})`;
  }

  const heldPositions = hold
    .map((value, index) => (value ? index + 1 : null))
    .filter(Boolean)
    .join(',');

  return `Hold ${heldPositions} (${detail})`;
}

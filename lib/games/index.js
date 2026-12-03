/**
 * @fileoverview Game Router - Unified entry point for all game types
 *
 * This module provides a single playGame() function that routes to
 * the appropriate game handler based on game type.
 *
 * Architecture:
 * - Each game type has its own handler module (plinko.js, roulette.js, etc.)
 * - Handlers export play*() and get*Config() functions
 * - This router maps game types to handlers and validates input
 *
 * Adding a New Game:
 * 1. Create lib/games/<type>.js with play<Type>() and get<Type>Config()
 * 2. Import the handler here
 * 3. Add to gameHandlers and configGetters maps
 * 4. See docs/ADDING_GAMES.md for the full guide
 *
 * @module lib/games/index
 */
import { validateSlotBonusOptions } from './cascade-slots.js';
import { parseEther } from 'viem';
import { resolveGame, listGames } from '../../registry.js';
import { createClients } from '../wallet.js';
import { sanitizeError } from '../utils.js';
import { getBetSplitValue, getBetSplitOptionName, validateSpinUsage, resolveLiveSpinWager, resolveSpinWager } from '../split-spin.js';
import { parseGameConfigValue } from '../game-config.js';

// ============================================================================
// GAME HANDLER IMPORTS
// ============================================================================

import { playPlinko, getPlinkoConfig } from './plinko.js';
import { playSlots, getSlotsConfig } from './slots.js';
import { getScrapForgePlaySelection } from './scrap-forge.js';
import { getScrapMagnetPlaySelection } from './scrap-magnet.js';
import { getScrapCrusherPlaySelection } from './scrap-crusher.js';
import { playRoulette, getRouletteConfig } from './roulette.js';
import { playBaccarat, getBaccaratConfig } from './baccarat.js';
import { playApestrong, getApestrongConfig } from './apestrong.js';
import { playKeno, getKenoConfig } from './keno.js';
import { playSpeedKeno, getSpeedKenoConfig } from './speedkeno.js';
import { playBearDice, getBearDiceConfig } from './beardice.js';
import { playMonkeyMatch, getMonkeyMatchConfig } from './monkeymatch.js';
import { playPrimes, getPrimesConfig } from './primes.js';
import { playBlocks, getBlocksConfig } from './blocks.js';
import { playGimbozSmash, getGimbozSmashConfig } from './gimbozsmash.js';
import { playGlydeOrCrash, getGlydeOrCrashConfig } from './glydeorcrash.js';

// ============================================================================
// HANDLER REGISTRY
// ============================================================================

/**
 * Human-readable list of available games for error messages
 * @type {string}
 */
const GAME_LIST = listGames().join(' | ');

/**
 * Map of game types to their play handler functions
 *
 * Each handler takes standardized parameters and returns a response object.
 * Handler signature: async function(params) => response
 *
 * @type {Object<string, Function>}
 */
const gameHandlers = {
  plinko: playPlinko,       // Jungle/Cosmic Plinko (ball drop)
  slots: playSlots,         // Dino Dough, Bubblegum Heist (slot machines)
  roulette: playRoulette,   // American roulette
  baccarat: playBaccarat,   // Classic baccarat
  apestrong: playApestrong, // Pick-your-odds dice
  keno: playKeno,           // Standard keno (1-10 picks from 1-40)
  speedkeno: playSpeedKeno, // Fast keno (1-5 picks from 1-20, batched)
  beardice: playBearDice,   // Bear-A-Dice (avoid unlucky numbers)
  monkeymatch: playMonkeyMatch, // Monkey Match (poker hands from barrels)
  primes: playPrimes,       // Prime-or-zero batched number game
  blocks: playBlocks,       // Blocks (selectable max-of-a-kind grid, independent or compounding rolls)
  gimbozsmash: playGimbozSmash, // Gimboz Smash (1-100 target intervals, up to 2 windows)
  speedcrash: playGlydeOrCrash, // Glyde or Crash (fixed-target crash multiplier)
};

/**
 * Map of game types to their config getter functions
 *
 * Config getters extract game-specific parameters from CLI options
 * and return a normalized config object.
 *
 * @type {Object<string, Function>}
 */
export const configGetters = {
  plinko: getPlinkoConfig,
  slots: getSlotsConfig,
  roulette: getRouletteConfig,
  baccarat: getBaccaratConfig,
  apestrong: getApestrongConfig,
  keno: getKenoConfig,
  speedkeno: getSpeedKenoConfig,
  beardice: getBearDiceConfig,
  monkeymatch: getMonkeyMatchConfig,
  primes: getPrimesConfig,
  blocks: getBlocksConfig,
  gimbozsmash: getGimbozSmashConfig,
  speedcrash: getGlydeOrCrashConfig,
};

// ============================================================================
// MAIN ENTRY POINT
// ============================================================================

/**
 * Play a game - unified entry point for all game types
 *
 * This is the main function called by the CLI play command.
 * It validates input, resolves the game, and routes to the appropriate handler.
 *
 * @param {Object} params - Game parameters
 * @param {import('viem/accounts').PrivateKeyAccount} params.account - Player's account
 * @param {string} params.game - Canonical game key (e.g., 'jungle-plinko', 'roulette')
 * @param {number|string} params.amountApe - Wager amount in APE
 * @param {number|string} [params.risk] - Public risk level (risk-based games)
 * @param {string} [params.grid] - Blocks grid dimensions: 2x2, 3x3, or 4x4
 * @param {number} [params.gridMode] - Normalized internal Blocks grid mode
 * @param {number} [params.mode] - Internal mode value (legacy surface)
 * @param {number} [params.split] - Number of independent split attempts for Blocks, Plinko, Speed Keno, Primes, or slots
 * @param {number} [params.survive] - Number of all-or-nothing survival attempts for Bear Dice or Blocks
 * @param {number} [params.balls] - Legacy internal alias for Plinko split count
 * @param {string} [params.betSplit] - Exact APE per attempt within amountApe budget
 * @param {string} [params.spin] - Deprecated slot-only alias for betSplit
 * @param {string} [params.betSplit] - Exact APE per native split attempt; canonical option
 * @param {string} [params.bet] - Bet type (roulette, baccarat)
 * @param {string} [params.chips] - Roulette purchased chip count (defaults to the sum in bet)
 * @param {number} [params.range] - Internal win probability % (apestrong)
 * @param {number|string} [params.cover] - Public cover value for ApeStrong or Gimboz Smash
 * @param {number} [params.picks] - Number of picks (keno)
 * @param {string} [params.numbers] - Specific numbers to pick (keno)
 * @param {number} [params.games] - Number of batched games (speed keno)
 * @param {number} [params.difficulty] - Internal difficulty value (legacy surface)
 * @param {number} [params.rolls] - Legacy internal alias for Bear Dice survival count
 * @param {number} [params.runs] - Legacy internal alias for Bear Dice/Blocks survival count or Primes split count
 * @param {string} [params.targets] - One or two Gimboz Smash target intervals
 * @param {string} [params.outRange] - Gimboz Smash outside range to exclude from the winning set
 * @param {string} [params.multiplier] - Glyde or Crash target multiplier
 * @param {number} [params.timeoutMs] - How long to wait for result (0 = don't wait)
 * @param {string} [params.referral] - Referral address
 * @param {string|number|bigint} [params.xGameId] - Expert override for gameData gameId
 * @param {string} [params.xRef] - Expert override for gameData referral address
 * @param {string} [params.xUserRandomWord] - Expert override for gameData userRandomWord
 *
 * @returns {Promise<Object>} Response object with status, tx, and result
 * @throws {Error} If game is unknown or parameters are invalid
 *
 * @example
 * // Play Jungle Plinko
 * const result = await playGame({
 *   account,
 *   game: 'jungle-plinko',
 *   amountApe: 10,
 *   mode: 2,
 *   balls: 50,
 *   timeoutMs: 30000,
 * });
 *
 * // Play Roulette
 * const result = await playGame({
 *   account,
 *   game: 'roulette',
 *   amountApe: 5,
 *   bet: 'RED',
 *   timeoutMs: 30000,
 * });
 */
export async function playGame({
  account,
  game,
  amountApe,
  risk,
  grid,
  gridMode,
  mode,
  split,
  survive,
  balls,
  spin,
  betSplit,
  bonus,
  strictPreflight = false,
  bet,
  chips,
  shuffle,
  rouletteShuffle,
  range,
  cover,
  picks,
  numbers,
  games,
  difficulty,
  rolls,
  runs,
  targets,
  outRange,
  multiplier,
  timeoutMs,
  referral,
  xGameId,
  xRef,
  xUserRandomWord,
  gpPerApe,
  resilient = false,
  prepareOnly = false,
  publicClient: estimationClient = null,
}) {
  // Normalize game key
  const gameKey = String(game || '').toLowerCase();

  // Validate timeout (default to 0 = don't wait)
  const safeTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs >= 0 ? timeoutMs : 0;

  // Resolve game from registry
  const gameEntry = resolveGame(gameKey);
  if (!gameEntry) {
    throw new Error(`Unknown game. Use: ${GAME_LIST}`);
  }

  if (shuffle && gameEntry.type !== 'roulette') throw new Error('--shuffle is only for Roulette.');
  validateSlotBonusOptions(gameEntry, { bonus, spin, betSplit });

  if (gameEntry.key === 'scrap-forge') {
    if ([survive, balls, games, runs, rolls].some((value) => value !== undefined)) {
      throw new Error('Use --split for the Scrap Forge forge count.');
    }
    const selection = getScrapForgePlaySelection({ amount: amountApe, split, spin, betSplit });
    amountApe = selection.round_wager_ape;
    split = selection.forges;
    spin = undefined;
    betSplit = undefined;
  }
  if (gameEntry.key === 'scrap-magnet') {
    if ([survive, balls, games, runs, rolls].some((value) => value !== undefined)) {
      throw new Error('Use --split for the Scrap Magnet drop count.');
    }
    const selection = getScrapMagnetPlaySelection({ amount: amountApe, split, spin, betSplit, bet });
    amountApe = selection.round_wager_ape;
    split = selection.drops;
    betSplit = undefined;
  }

  let crusherSelection;
  if (gameEntry.key === 'scrap-crusher') {
    if ([survive, balls, games, runs, rolls].some((value) => value !== undefined)) {
      throw new Error('Use --split or --spins for the Scrap Crusher paid spin count.');
    }
    crusherSelection = getScrapCrusherPlaySelection({ amount: amountApe, split, spin, betSplit, bet });
    amountApe = crusherSelection.round_wager_ape;
    split = crusherSelection.spins;
    betSplit = undefined;
  }

  // Parse wager amount
  let wager;
  try {
    wager = parseEther(String(amountApe));
  } catch (error) {
    throw new Error(`Invalid amount: ${sanitizeError(error)}`);
  }

  const exactBetOptions = { spin, betSplit, split, survive, balls, games, runs, rolls, bonus };
  const exactBet = getBetSplitValue(exactBetOptions);
  const optionName = getBetSplitOptionName(exactBetOptions);
  if (exactBet !== undefined) {
    validateSpinUsage(gameEntry, exactBetOptions);
    resolveSpinWager(gameEntry, amountApe, exactBet, { optionName });
  }

  // Create blockchain clients
  const { publicClient, walletClient } = prepareOnly
    ? { publicClient: estimationClient ?? createClients().publicClient, walletClient: null }
    : createClients(account);

  if (exactBet !== undefined) {
    const plan = await resolveLiveSpinWager(publicClient, gameEntry, amountApe, exactBet, { optionName });
    wager = parseEther(plan.amount);
    split = plan.split;
    strictPreflight = true;
  }

  // Get handler for this game type
  const handler = gameHandlers[gameEntry.type];
  if (!handler) {
    throw new Error(`Unsupported game type: ${gameEntry.type}`);
  }

  let resolvedMode = mode;
  let resolvedDifficulty = difficulty;

  if (risk !== undefined) {
    if (gameEntry.config?.mode?.cliName === 'risk') {
      resolvedMode = parseGameConfigValue(gameEntry, 'mode', risk, { numericKind: 'public' });
    } else if (gameEntry.config?.difficulty?.cliName === 'risk') {
      resolvedDifficulty = parseGameConfigValue(gameEntry, 'difficulty', risk, { numericKind: 'public' });
    }
  }

  // Delegate to game-specific handler
  return handler({
    account,
    publicClient,
    walletClient,
    prepareOnly,
    gameEntry,
    wager,
    crusherSelection,
    // Game-specific parameters (handlers extract what they need)
    risk,
    grid,
    gridMode,
    mode: resolvedMode,
    split,
    bonus,
    survive,
    balls,
    strictPreflight,
    bet,
    chips,
    shuffle,
    rouletteShuffle,
    range,
    cover,
    picks,
    numbers,
    games,
    difficulty: resolvedDifficulty,
    rolls,
    runs,
    targets,
    outRange,
    multiplier,
    referral,
    xGameId,
    xRef,
    xUserRandomWord,
    gpPerApe,
    resilient,
    timeoutMs: safeTimeoutMs,
  });
}

// Build the same stateless request without creating a signer or submitting it.
export function prepareGameTransaction(options) {
  return playGame({ ...options, prepareOnly: true });
}

// ============================================================================
// RE-EXPORTS
// ============================================================================

/**
 * Re-export registry functions for convenience
 *
 * Allows consumers to import everything from lib/games
 */
export { resolveGame, listGames };

/**
 * Re-export individual config getters
 *
 * Used by strategy selection to get game parameters from CLI options
 */
export { getPlinkoConfig } from './plinko.js';
export { getSlotsConfig } from './slots.js';
export { getRouletteConfig } from './roulette.js';
export { getBaccaratConfig } from './baccarat.js';
export { getApestrongConfig } from './apestrong.js';
export { getKenoConfig } from './keno.js';
export { getSpeedKenoConfig } from './speedkeno.js';
export { getBearDiceConfig } from './beardice.js';
export { getMonkeyMatchConfig } from './monkeymatch.js';
export { getPrimesConfig } from './primes.js';
export { getBlocksConfig } from './blocks.js';
export { getGimbozSmashConfig } from './gimbozsmash.js';
export { getGlydeOrCrashConfig } from './glydeorcrash.js';

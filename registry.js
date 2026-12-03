/**
 * @fileoverview Game Registry for Ape Church CLI
 *
 * Central registry of all supported games with:
 * - Contract addresses
 * - Game configuration (parameters, limits)
 * - VRF (Verifiable Random Function) settings
 * - Multiplier/payout information
 *
 * Adding a New Game:
 * 1. Add entry to GAME_REGISTRY array
 * 2. Implement game handler in lib/games/<type>.js
 * 3. Register handler in lib/games/index.js
 * 4. See docs/ADDING_GAMES.md for the full guide
 *
 * @module registry
 */
import { ROULETTE_BNF } from './lib/roulette-layout.js';
import { SCRAP_FORGE_GAME } from './lib/games/scrap-forge.js';
import { SCRAP_MAGNET_GAME } from './lib/games/scrap-magnet.js';
import { SCRAP_CRUSHER_GAME } from './lib/games/scrap-crusher.js';
import {
  APESTRONG_CONTRACT,
  BACCARAT_CONTRACT,
  BACCARAT_WAGER_LIMITS,
  BEAR_DICE_CONTRACT,
  BLACKJACK_CONTRACT,
  BLIZZARD_BLITZ_CONTRACT,
  BLOCKS_CONTRACT,
  BUBBLEGUM_HEIST_CONTRACT,
  CASH_DASH_CONTRACT,
  COSMIC_PLINKO_CONTRACT,
  CULT_QUEST_CONTRACT,
  DINO_DOUGH_CONTRACT,
  DOJO_DROP_CONTRACT,
  GEEZ_DIGGERZ_CONTRACT,
  GIMBOZ_GALAXY_CONTRACT,
  GIMBOZ_SMASH_CONTRACT,
  GLYDE_OR_CRASH_CONTRACT,
  HI_LO_NEBULA_CONTRACT,
  JUNGLE_PLINKO_CONTRACT,
  KENO_CONTRACT,
  MONKEY_MATCH_CONTRACT,
  PRIMES_CONTRACT,
  REEL_PIRATES_CONTRACT,
  RICOS_REVENGE_CONTRACT,
  ROULETTE_CONTRACT,
  SPEED_KENO_CONTRACT,
  SUSHI_SHOWDOWN_CONTRACT,
  VIDEO_POKER_CONTRACT,
} from './lib/constants.js';

// ============================================================================
// GAME REGISTRY
// ============================================================================

/**
 * Master list of all supported games
 *
 * Each game entry contains:
 * - key: Unique identifier (used in CLI and storage)
 * - name: Human-readable name
 * - slug: URL-safe identifier (matches ape.church URLs)
 * - type: Game type for handler routing (plinko, slots, roulette, etc.)
 * - description: User-facing description
 * - contract: On-chain contract address
 * - abiVerified: Whether the verified on-chain ABI/paytable logic has been checked locally
 * - config: Game-specific parameters and their limits
 * - vrf: VRF fee calculation settings
 * - multipliers: Payout multipliers (where applicable)
 *
 * @type {Array<Object>}
 */
export const GAME_REGISTRY = [
  // ===========================================================================
  // KENO - Pick numbers, match draws
  // ===========================================================================
  {
    key: 'keno',
    name: 'Keno',
    slug: 'keno',
    type: 'keno',
    description: 'Pick 1-10 unique numbers from 1-40. The contract draws 10 winning numbers without replacement; 5 picks has the best exact RTP, while 10/10 still reaches 1,000,000x.',
    contract: KENO_CONTRACT,
    abiVerified: true,
    config: {
      picks: {
        min: 1,
        max: 10,
        default: 5,
        description: 'How many numbers to pick (1-10). More picks = higher risk/reward.',
        bnf: [
          '<picks> ::= <integer>',
          '; semantic constraint: 1 <= value <= 10',
        ],
      },
      numbers: {
        description: 'Which numbers to bet on (1-40). If not specified, random picks are used.',
        bnf: [
          '<numbers> ::= "random" | <keno-number> ( "," <keno-number> )*',
          '<keno-number> ::= <integer>',
          '; semantic constraint: 1 <= value <= 40',
        ],
        examples: ['1,7,13,25,40', '5,10,15,20,25,30,35,40', 'random'],
      },
    },
    vrf: {
      type: 'static', // Uses getVRFFee() with no args
    },
  },

  // ===========================================================================
  // APESTRONG - Pick-your-odds dice game
  // ===========================================================================
  {
    key: 'ape-strong',
    name: 'ApeStrong',
    aliases: ['apestrong', 'strong'],
    slug: 'ape-strong',
    type: 'apestrong',
    description: 'Pick your odds! Choose a cover (5-95) — roll under to win. Higher cover = more likely to win, lower payout.',
    contract: APESTRONG_CONTRACT,
    abiVerified: true,
    config: {
      range: {
        cliName: 'cover',
        min: 5,
        max: 95,
        default: 50,
        description: 'Win probability (%). Roll under this number to win. Lower = riskier, bigger payout.',
        bnf: [
          '<cover> ::= <integer>',
          '; semantic constraint: 5 <= value <= 95',
        ],
        examples: [
          { value: 50, payout: '1.95x', winChance: '50%' },
          { value: 25, payout: '3.9x', winChance: '25%' },
          { value: 75, payout: '1.2999x', winChance: '75%' },
          { value: 5, payout: '19.5x', winChance: '5%' },
          { value: 95, payout: '1.025x', winChance: '95%' },
        ],
      },
    },
    vrf: {
      type: 'static',
    },
  },

  // ===========================================================================
  // BACCARAT - Classic casino game
  // ===========================================================================
  {
    key: 'baccarat',
    name: 'Baccarat',
    slug: 'baccarat',
    type: 'baccarat',
    description: 'Classic baccarat. Bet on Player (2x), Banker (1.95x), or Tie (9x).',
    contract: BACCARAT_CONTRACT,
    wagerLimits: BACCARAT_WAGER_LIMITS,
    abiVerified: true,
    config: {
      bet: {
        description: 'What to bet on: PLAYER, BANKER, TIE. Numbered legs are proportional parts of the wager. Without an amount, their sum supplies the wager in APE.',
        bnf: [
          '<bet> ::= "PLAYER" | "BANKER" | "TIE" | <combo-bet>',
          '<combo-bet> ::= <leg> [ <leg> ]',
          '<leg> ::= <parts> <side-bet>',
          '<parts> ::= positive decimal parts with at most 18 decimal places',
          '<side-bet> ::= "PLAYER" | "BANKER" | "TIE"',
        ],
        examples: ['PLAYER', 'BANKER', 'TIE', '140 BANKER 10 TIE', '180 PLAYER 20 TIE'],
      },
    },
    // Payout multipliers (includes house edge)
    multipliers: {
      player: 2.0,    // Even money
      banker: 1.95,   // 5% commission on banker wins
      tie: 9.0,       // High payout but rare (~9.5% probability)
    },
    vrf: {
      type: 'static',
    },
  },

  // ===========================================================================
  // ROULETTE - American roulette with 0 and 00
  // ===========================================================================
  {
    key: 'roulette',
    name: 'Roulette',
    slug: 'roulette',
    type: 'roulette',
    description: 'Classic roulette with American layout (0, 00, 1-36). Bet on numbers, colors, or sections.',
    contract: ROULETTE_CONTRACT,
    abiVerified: true,
    config: {
      bet: {
        description: 'Numbers, outside bets and composed SPLIT/STREET/SQUARE/LINE bets on the 1–36 grid. BET=CHIPS assigns counts; --shuffle preserves joint wins and payouts.',
        bnf: ROULETTE_BNF,
        examples: ['RED', 'BLACK', '17', '0', '00', 'RED,BLACK', 'DOZEN:1=2', 'COLUMN:2=1', 'SPLIT:8-11=2', 'STREET:4=1', 'SQUARE:2-6=1', 'LINE:7-12=1', 'LOW', 'ODD'],
      },
      chips: {
        description: 'Optional purchased chip count. Chip value is total wager divided by this count, defaulting to the sum in BET=CHIPS. Excess purchased chips stay unallocated and at risk.',
        bnf: [
          '<chips> ::= <integer> ; positive; defaults to the sum in --bet',
          '; --chips below the sum in --bet fails before wallet access or transactions',
          '; --chips above the sum in --bet warns and continues with unallocated chips',
          '; chip value = floor(total wager in wei / purchased chips)',
        ],
        examples: ['4', '5'],
      },
      shuffle: {
        flag: true,
        description: 'Sample an equivalent allocation with identical bet types, chip counts and joint win probabilities.',
        bnf: ['<shuffle> ::= "--shuffle"'],
      },
    },
    /**
     * Bet type mappings: user input → on-chain bet type value
     *
     * The contract uses numeric bet types:
     * - 1 = Zero (0)
     * - 2-37 = Numbers 1-36
     * - 38 = Double Zero (00)
     * - 39-50 = Outside bets (thirds, columns, colors, etc.)
     */
    betTypes: {
      '0': 1,                // Zero
      '00': 38,              // Double Zero (American roulette)
      // Numbers 1-36 map to 2-37 (handled dynamically in encoder)
      'DOZEN:1': 39, 'DOZEN:2': 40, 'DOZEN:3': 41,
      'COLUMN:1': 42, 'COLUMN:2': 43, 'COLUMN:3': 44,
      'LOW': 45, 'HIGH': 46,
      'EVEN': 47,
      'ODD': 48,
      'BLACK': 49,
      'RED': 50,
    },
    // Approximate multipliers (with house edge)
    multipliers: {
      number: 36.9,   // Single number (including 0, 00) - true odds would be 38:1
      color: 2.05,    // RED, BLACK
      parity: 2.05,   // ODD, EVEN
      half: 2.05,     // LOW, HIGH
      third: 3.075,   // DOZEN:1, DOZEN:2, DOZEN:3
      // Composed straight bets, before wei rounding
      split: 18.45,
      street: 12.3,
      square: 9.225,
      line: 6.15,
      column: 3.075,  // COLUMN:1, COLUMN:2, COLUMN:3
    },
    vrf: {
      type: 'static',
    },
  },

  // ===========================================================================
  // JUNGLE PLINKO - Ball-drop game with multiplier buckets
  // ===========================================================================
  {
    key: 'jungle-plinko',
    name: 'Jungle Plinko',
    aliases: ['jungleplinko', 'jungle'],
    slug: 'jungle-plinko',
    type: 'plinko',
    description: 'Drop balls through pegs into multiplier buckets. Higher risk levels unlock wider payout swings and a fatter tail.',
    contract: JUNGLE_PLINKO_CONTRACT,
    abiVerified: true,
    config: {
      mode: {
        min: 0,
        max: 4,
        default: 0,
        cliName: 'risk',
        description: 'Risk level. 0=Low, 1=Moderate, 2=High, 3=Degen, 4=Ultra Degen.',
        bnf: [
          '<risk> ::= <integer> | "Low" | "Moderate" | "High" | "Degen" | "Ultra Degen"',
          '; semantic constraint: 0 <= value <= 4',
        ],
        options: [
          { value: 0, label: 'Low', aliases: ['safe'], desc: 'Tightest Jungle board, lowest variance and smallest tail' },
          { value: 1, label: 'Moderate', aliases: ['medium'], desc: 'Balanced Jungle board with wider swings than Low' },
          { value: 2, label: 'High', desc: 'Higher volatility and a much larger top-end payout' },
          { value: 3, label: 'Degen', aliases: ['extreme'], desc: 'Very spiky board built around big tail outcomes' },
          { value: 4, label: 'Ultra Degen', aliases: ['ultradegen'], desc: 'Maximum Jungle volatility and the highest moonshot buckets' },
        ],
      },
      balls: {
        min: 1,
        max: 100,
        default: 100,
        cliName: 'split',
        description: 'Number of independent ball drops. Wager is split across all drops. Higher split count = smoother variance.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 100',
        ],
      },
    },
    /**
     * VRF fee calculation for Plinko
     *
     * Plinko needs more gas per ball (each ball = additional randomness).
     * Formula: getVRFFee(baseGas + balls * perUnitGas)
     */
    vrf: {
      type: 'plinko',
      baseGas: 289000,    // Base gas for transaction
      perUnitGas: 11000,  // Additional gas per ball
    },
  },

  // ===========================================================================
  // COSMIC PLINKO - Biased-ball plinko with static VRF fee
  // ===========================================================================
  {
    key: 'cosmic-plinko',
    name: 'Cosmic Plinko',
    aliases: ['cosmic'],
    slug: 'cosmic-plinko',
    type: 'plinko',
    description: 'Drop balls through pegs into asymmetric multiplier buckets. Higher modes = bigger volatility and top-end payouts.',
    contract: COSMIC_PLINKO_CONTRACT,
    abiVerified: true,
    config: {
      mode: {
        min: 0,
        max: 2,
        default: 0,
        cliName: 'risk',
        description: 'Risk level. 0=Low, 1=Modest, 2=High.',
        bnf: [
          '<risk> ::= <integer> | "Low" | "Modest" | "High"',
          '; semantic constraint: 0 <= value <= 2',
        ],
        options: [
          { value: 0, label: 'Low', desc: 'Most stable Cosmic board, top payout 50x' },
          { value: 1, label: 'Modest', desc: 'Mid-volatility Cosmic board, top payout 100x' },
          { value: 2, label: 'High', desc: 'Highest volatility Cosmic board, top payout 250x' },
        ],
      },
      balls: {
        min: 1,
        max: 30,
        default: 30,
        cliName: 'split',
        description: 'Number of independent ball drops. Wager is split across all drops. Higher split count = smoother variance.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 30',
        ],
      },
    },
    vrf: {
      type: 'static',
    },
  },

  // ===========================================================================
  // BLOCKS - selectable max-of-a-kind grid with independent or compounding rolls
  // ===========================================================================
  {
    key: 'blocks',
    name: 'Blocks',
    slug: 'blocks',
    type: 'blocks',
    description: 'Max-of-a-kind game on a 2x2, 3x3, or 4x4 grid. The implicit default remains 3x3; use --split for independent rolls or --survive for all-or-nothing compounding rolls.',
    contract: BLOCKS_CONTRACT,
    abiVerified: true,
    config: {
      grid: {
        default: 0,
        cliDefault: '3x3',
        cliName: 'grid',
        description: 'Board dimensions. The CLI accepts only the explicit values 2x2, 3x3, and 4x4; omitting --grid preserves the legacy 3x3 board.',
        bnf: [
          '<grid> ::= "2x2" | "3x3" | "4x4"',
        ],
        options: [
          { value: 2, label: '2x2', desc: '4 tiles; compact board with the shortest max-of-a-kind ladder' },
          { value: 0, label: '3x3', desc: '9 tiles; backwards-compatible default used by the previous Blocks contract' },
          { value: 1, label: '4x4', desc: '16 tiles; widest board and payout ladder' },
        ],
      },
      mode: {
        min: 0,
        max: 1,
        default: 0,
        cliName: 'risk',
        description: 'Risk level. The max-of-a-kind survival threshold depends on the grid: Low starts at 2/3/5 matches and High at 3/4/6 matches for 2x2/3x3/4x4 respectively.',
        bnf: [
          '<risk> ::= <integer> | "Low" | "High"',
          '; semantic constraint: value ∈ {0, 1}',
        ],
        options: [
          { value: 0, label: 'Low', desc: 'Lower grid-specific winning threshold and smoother payout ladder' },
          { value: 1, label: 'High', desc: 'Higher grid-specific winning threshold and more volatile payout ladder' },
        ],
      },
      split: {
        min: 1,
        max: 5,
        cliName: 'split',
        description: 'Number of independent rolls (1-5). The wager is divided across the rolls and their payouts are summed; a losing roll forfeits only its share. Cannot be combined with --survive.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 5',
        ],
      },
      runs: {
        min: 1,
        max: 5,
        default: 1,
        cliName: 'survive',
        description: 'Number of all-or-nothing compounding rolls (1-5). Each winning roll compounds the current payout; any losing roll zeroes the whole game. Cannot be combined with --split.',
        bnf: [
          '<survive> ::= <integer>',
          '; semantic constraint: 1 <= value <= 5',
        ],
      },
    },
    vrf: {
      type: 'blocks',
      baseGas: 600000,
      perTileGas: 25000,
    },
  },

  // ===========================================================================
  // DINO DOUGH - Dinosaur-themed slot machine
  // ===========================================================================
  {
    key: 'dino-dough',
    name: 'Dino Dough',
    aliases: ['dinodough', 'dino'],
    slug: 'dino-dough',
    type: 'slots',
    description: 'Dinosaur-themed slot machine. Spin for matching symbols and multipliers.',
    contract: DINO_DOUGH_CONTRACT,
    abiVerified: true,
    config: {
      spins: {
        min: 1,
        max: 15,
        default: 15,
        cliName: 'split',
        description: 'Number of independent paid spins. Wager is split across all spins. Higher split count = smoother variance.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 15',
        ],
      },
    },
    vrf: {
      type: 'slots', // Uses getVRFFee() with no args
    },
  },

  // ===========================================================================
  // BUBBLEGUM HEIST - Candy-themed slot machine
  // ===========================================================================
  {
    key: 'bubblegum-heist',
    name: 'Bubblegum Heist',
    aliases: ['bubblegumheist', 'bubblegum', 'heist'],
    slug: 'bubblegum-heist',
    type: 'slots',
    description: 'Candy-themed slot machine. Spin for sweet multipliers and jackpots.',
    contract: BUBBLEGUM_HEIST_CONTRACT,
    abiVerified: true,
    config: {
      spins: {
        min: 1,
        max: 15,
        default: 15,
        cliName: 'split',
        description: 'Number of independent paid spins. Wager is split across all spins. Higher split count = smoother variance.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 15',
        ],
      },
    },
    vrf: {
      type: 'slots',
    },
  },

  // ===========================================================================
  // GEEZ DIGGERZ - Lower-ceiling multi-spin slot machine
  // ===========================================================================
  {
    key: 'geez-diggerz',
    name: 'Geez Diggerz',
    aliases: ['geezdiggerz', 'geez', 'diggerz'],
    slug: 'geez-diggerz',
    type: 'slots',
    description: 'Verified multi-spin slot with symmetric 6-symbol reels, a 50x top line, and a flatter rebate-heavy paytable than the other slots.',
    contract: GEEZ_DIGGERZ_CONTRACT,
    abiVerified: true,
    config: {
      spins: {
        min: 1,
        max: 15,
        default: 15,
        cliName: 'split',
        description: 'Number of independent paid spins. Wager is split across all spins. Higher split count = smoother variance.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 15',
        ],
      },
    },
    vrf: {
      type: 'slots',
    },
  },

  // ===========================================================================
  // GIMBOZ SMASH - One-or-two inclusive target intervals on a 1-100 board
  // ===========================================================================
  {
    key: 'gimboz-smash',
    name: 'Gimboz Smash',
    aliases: ['gimbozsmash', 'smash'],
    slug: 'gimboz-smash',
    type: 'gimbozsmash',
    description: 'Pick one or two inclusive target intervals on a 1-100 board, randomize a cover count, or express an outside bet via one excluded range. Exact payout depends only on the final covered numbers, not on where those intervals sit.',
    contract: GIMBOZ_SMASH_CONTRACT,
    abiVerified: true,
    config: {
      range: {
        default: '1-50',
        description: 'One or two inclusive target ranges on the public 1-100 board. Total covered numbers across all intervals must stay within 1-95. Single numbers must be written as n-n.',
        bnf: [
          '<range> ::= <target-range> | <target-range> "," <target-range>',
          '<target-range> ::= <integer> "-" <integer>',
          '; semantic constraint: every endpoint is within 1..100, each range is inclusive, and total covered numbers across all ranges is within 1..95',
        ],
        examples: [
          '1-50',
          '20-80',
          '1-20,81-100',
          '1-6,94-100',
        ],
      },
      cover: {
        min: 1,
        max: 95,
        description: 'Randomly choose one valid inside or outside placement with exactly this many winning numbers. Placement selection is uniform across all valid inside and outside encodings.',
        bnf: [
          '<cover> ::= <integer>',
          '; semantic constraint: 1 <= value <= 95',
        ],
        examples: [
          1,
          50,
          95,
        ],
      },
      outRange: {
        cliName: 'out-range',
        description: 'One excluded inclusive range for outside-style bets. The CLI rewrites it into explicit winning targets before encoding the contract payload.',
        bnf: [
          '<out-range> ::= <target-range>',
          '; semantic constraint: every endpoint is within 1..100, the range is inclusive, and excluded coverage is within 5..95',
        ],
        examples: [
          '45-50',
          '1-50',
          '41-95',
        ],
      },
    },
    vrf: {
      type: 'static',
    },
  },

  // ===========================================================================
  // GLYDE OR CRASH - Fixed-target crash multiplier game
  // ===========================================================================
  {
    key: 'glyde-or-crash',
    name: 'Glyde or Crash',
    aliases: ['glyde', 'glyde-crash', 'glydecrash', 'speed-crash', 'speedcrash', 'crash'],
    slug: 'speed-crash',
    type: 'speedcrash',
    description: 'Fixed-target crash game. Pick a target multiplier, then win only if the revealed crash multiplier reaches or exceeds it. Common round-number targets stay near 97% exact RTP, while arbitrary targets near the 10,000x ceiling can quantize lower.',
    contract: GLYDE_OR_CRASH_CONTRACT,
    abiVerified: true,
    config: {
      multiplier: {
        cliName: 'cutoff',
        min: 1.01,
        max: 10000,
        default: '2x',
        description: 'Target cash-out multiplier. The verified contract allows 1.01x-10,000x; the current public UI presets start at 1.5x.',
        bnf: [
          '<multiplier> ::= <number> [ "x" ]',
          '; semantic constraint: 1.01 <= value <= 10000 and at most 4 decimal places',
        ],
        examples: [
          { value: '1.5x', winChance: '64.6666%', payout: '1.5x' },
          { value: '2x', winChance: '48.5%', payout: '2x' },
          { value: '10x', winChance: '9.7%', payout: '10x' },
          { value: '10000x', winChance: '0.0097%', payout: '10000x' },
        ],
      },
    },
    vrf: {
      type: 'static',
    },
  },

  // ===========================================================================
  // SUSHI SHOWDOWN - High-ceiling multi-spin slot machine
  // ===========================================================================
  {
    key: 'sushi-showdown',
    name: 'Sushi Showdown',
    aliases: ['sushishowdown', 'sushi'],
    slug: 'sushi-showdown',
    type: 'slots',
    description: 'Verified multi-spin slot with 7 live symbol indexes, a 500x top line, and a wider fractional mid-tier payout surface.',
    contract: SUSHI_SHOWDOWN_CONTRACT,
    abiVerified: true,
    config: {
      spins: {
        min: 1,
        max: 15,
        default: 15,
        cliName: 'split',
        description: 'Number of independent paid spins. Wager is split across all spins. Higher split count = smoother variance.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 15',
        ],
      },
    },
    vrf: {
      type: 'slots',
    },
  },

  // ===========================================================================
  // REEL PIRATES - Match-anywhere cascade slot
  // ===========================================================================
  {
    key: 'reel-pirates',
    name: 'Reel Pirates',
    aliases: ['reelpirates', 'pirates', 'reel'],
    slug: 'reel-pirates',
    type: 'slots',
    description: 'Pirate-themed match-anywhere cascade slot. Eight or more matching regular symbols can pay; four scatters trigger a 5-spin bonus with additive multipliers.',
    contract: REEL_PIRATES_CONTRACT,
    abiVerified: false,
    config: {
      spins: {
        min: 1,
        max: 15,
        default: 15,
        cliName: 'split',
        description: 'Number of independent paid base spins in the session. Wager is split across all base spins; total wager must be at least 2.5 APE per spin.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 15',
        ],
      },
      gameDataOrder: 'spins-first',
      minBetPerSpinApe: 2.5,
    },
    vrf: {
      type: 'slots-dynamic',
      baseGas: 550000,
      perUnitGas: 200000,
      executorFee: 'per-spin',
    },
  },

  // ===========================================================================
  // BLIZZARD BLITZ - Match-anywhere cascades and optional bonus buy
  // ===========================================================================
  {
    key: 'blizzard-blitz',
    name: 'Blizzard Blitz',
    aliases: ['blizzardblitz', 'blizzard'],
    slug: 'blizzard-blitz',
    type: 'slots',
    description: '5x5 match-anywhere cascade slot. Seven matching regular symbols pay; five scatters trigger five free spins. Bonus chests double the spin multiplier (advertised up to 4,096x). Supports a direct bonus buy. Settlement is on-chain; exact RTP and the overall maximum are unverified.',
    contract: BLIZZARD_BLITZ_CONTRACT,
    abiVerified: false,
    config: {
      spins: {
        min: 1, max: 20, default: 10, cliName: 'split',
        description: 'Paid base spins share the total wager, with a minimum 2.5 APE per spin. Free spins are included in the settled result. --bet-split sets exact APE per paid spin within the amount budget.',
        bnf: [
          '<blizzard-command> ::= "play" <blizzard-game> <ape> [ <split> | "--split" <split> | "--bet-split" <ape> | "--spin" <spin> | "--bonus" ] <play-shared-option>*',
          '<blizzard-game> ::= "blizzard-blitz" | "blizzardblitz" | "blizzard"',
          '<split> ::= <integer>',
          '; 1 <= split <= 20; default 10; total wager >= 2.5 APE × split',
          '; --bet-split maximizes count <= 20 within the amount budget; fees are additional',
          '; duplicate positional/named counts must agree; malformed counts are errors',
          '; also accepts timeout and entropy/referral overrides; shared grammar and loop/stop/bet-strategy controls: see play --help',
        ],
      },
      bonus: {
        cliName: 'bonus', flag: true, default: false,
        description: 'Buy one bonus round instead of base spins. Amount is the full purchase cost (minimum 100 APE), with a reference spin stake of amount / 32. Rejects --split, exact-stake flags and positional counts. Fees are additional; loop repeats purchases.',
        bnf: ['<bonus-option> ::= "--bonus"', '; one bonus purchase; amount >= 100 APE; five free spins; default: base play'],
      },
      gameDataOrder: 'spins-first-uint8-bonus', minBetPerSpinApe: 2.5,
    },
    vrf: { type: 'slots-dynamic', baseGas: 550000, perUnitGas: 200000, executorFee: 'per-spin' },
  },

  // ===========================================================================
  // GIMBOZ OF THE GALAXY - Warp Drive cascades and bonus purchases
  // ===========================================================================
  {
    key: 'gimboz-galaxy',
    name: 'Gimboz of the Galaxy',
    aliases: ['gimbozgalaxy', 'galaxy'],
    slug: 'gimboz-of-the-galaxy',
    type: 'slots',
    description: '6x5 count-anywhere cascade slot: seven matching ordinary symbols pay. Four Black Holes wipe and refill the board within the same spin. Warp charge 100 triggers three free spins on an 8x5 grid; bonus charge 300 grants one +3 retrigger, at most six free spins. Supports a direct bonus buy. Contract settlement; exact RTP and overall maximum are unverified.',
    contract: GIMBOZ_GALAXY_CONTRACT,
    abiVerified: false,
    config: {
      spins: {
        min: 1, max: 10, default: 10, cliName: 'split',
        description: 'Purchased base spins sharing the total wager; minimum 3 APE per spin. Cascades, board refills and awarded bonus spins are included in settlement. --bet-split sets exact APE per purchased spin within the amount budget, leaving the remainder unspent.',
        bnf: [
          '<galaxy-game> ::= "gimboz-galaxy" | "gimbozgalaxy" | "galaxy"',
          '<galaxy-play> ::= "play" <galaxy-game> <ape> [ <split> | "--split" <split> | "--bet-split" <ape> | "--spin" <spin> | "--bonus" ] <galaxy-play-option>*',
          '<galaxy-bet> ::= "bet" "--game" <galaxy-game> "--amount" <ape> [ "--split" <split> | "--bet-split" <ape> | "--spin" <spin> | "--bonus" ] <bet-option>*',
          '<galaxy-table> ::= "game" <galaxy-game> "--paytable" [ "--amount" <ape> ] [ "--split" <split> | "--bet-split" <ape> | "--spin" <spin> | "--bonus" ] [ "--json" ]',
          '<galaxy-play-option> ::= <play-shared-option> | "--timeout" <integer> | "--x-gameId" <uint256> | "--x-ref" <address> | "--x-userRandomWord" <bytes32>',
          '<split> ::= <integer> ; 1 <= split <= 10; default 10',
          '<ape> ::= <positive-decimal> ; at most 18 decimal places',
          '; base amount >= 3 APE × split; --bet-split and its deprecated alias --spin require an amount budget',
          '; exact stake >= 3 APE; count = min(floor(budget / stake), 10); unused budget is not wagered',
          '; exact-stake options conflict with each other and explicit counts; duplicate positional/named counts must agree',
          '; loop, stop limits, bet strategies, timeout, retry, JSON, validation, and entropy/referral controls use the shared command grammar; see play --help and bet --help',
        ],
      },
      bonus: {
        cliName: 'bonus', flag: true, default: false,
        description: 'Buy one bonus round: amount is the full purchase cost, minimum 100 APE; reference spin stake is amount / 17. Starts with three free spins and can retrigger once for three more. Rejects explicit counts, --spin and --bet-split. Fees are additional; loop repeats full purchases.',
        bnf: ['<bonus-option> ::= "--bonus"', '; one purchase, encoded count 1; amount >= 100 APE; 3 initial free spins, at most 6; default: base play'],
      },
      gameDataOrder: 'spins-first-uint8-bonus', minBetPerSpinApe: 3,
    },
    vrf: { type: 'slots-dynamic', baseGas: 550000, perUnitGas: 200000, executorFee: 'per-spin' },
  },

  SCRAP_FORGE_GAME,
  SCRAP_MAGNET_GAME,
  SCRAP_CRUSHER_GAME,
  // ===========================================================================
  // DOJO DROP - Blades, persistent bonus drops, and column chests
  // ===========================================================================
  {
    key: 'dojo-drop',
    name: 'Dojo Drop',
    aliases: ['dojodrop', 'dojo'],
    slug: 'dojo-drop',
    type: 'slots',
    description: 'Drop blades into a 5x6 wall, collect broken-block prizes, and clear columns for multiplying chests. Three Lucky Cats award four bonus drops. The current public configuration caps each paid spin at 1,000x; theoretical RTP is unverified.',
    contract: DOJO_DROP_CONTRACT,
    abiVerified: false,
    config: {
      spins: {
        min: 1,
        max: 15,
        default: 15,
        cliName: 'split',
        description: 'Independent paid spins, with the total wager split across them. Minimum 2.5 APE per spin. Bonus drops do not add to this count.',
        bnf: [
          '<dojo-command> ::= "play" <dojo-game> <ape> [ <split> | "--split" <split> | "--bet-split" <ape> | "--spin" <spin> ] <play-shared-option>*',
          '<dojo-game> ::= "dojo-drop" | "dojodrop" | "dojo"',
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 15; default: 15',
          '; total wager >= 2.5 APE × split; invalid counts and smaller totals fail before wallet access',
          '; --bet-split maximizes count within budget/live limit, leaves the remainder unspent and rejects explicit counts',
          '; duplicate positional/named counts must agree; bonus drops are automatic, with no bonus buy',
          '; timeout, entropy/referral, loop/stop/bet-strategy, retry and JSON options: see play --help',
        ],
      },
      gameDataOrder: 'spins-first-uint8',
      minBetPerSpinApe: 2.5,
    },
    vrf: {
      type: 'slots-dynamic',
      baseGas: 500000,
      perUnitGas: 150000,
      executorFee: 'per-spin',
    },
  },

  // ===========================================================================
  // SPEED KENO - Fast batched keno variant
  // ===========================================================================
  {
    key: 'speed-keno',
    name: 'Speed Keno',
    aliases: ['speedkeno', 'skeno', 'speed'],
    slug: 'speed-keno',
    type: 'speedkeno',
    description: 'Fast batched Keno on a 20-number board. The contract draws 5 winners without replacement per game; 5 picks has the best exact RTP, while batching up to 20 games mainly changes variance and fee overhead.',
    contract: SPEED_KENO_CONTRACT,
    abiVerified: true,
    config: {
      picks: {
        min: 1,
        max: 5,
        default: 3,
        description: 'How many numbers to pick (1-5). More picks = higher risk/reward.',
        bnf: [
          '<picks> ::= <integer>',
          '; semantic constraint: 1 <= value <= 5',
        ],
      },
      numbers: {
        description: 'Which numbers to bet on (1-20). If not specified, random picks are used.',
        bnf: [
          '<numbers> ::= "random" | <speed-keno-number> ( "," <speed-keno-number> )*',
          '<speed-keno-number> ::= <integer>',
          '; semantic constraint: 1 <= value <= 20',
        ],
        examples: ['1,7,13', '5,10,15,18,20', 'random'],
      },
      games: {
        min: 1,
        max: 20,
        default: 20,
        cliName: 'split',
        description: 'Number of independent Speed Keno games to batch (1-20). Wager is split across all games.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 20',
        ],
      },
    },
    // Perfect match multipliers
    multipliers: {
      '5/5': 2000,
      '4/4': 100,
      '3/3': 20,
      '2/2': 4,
      '1/1': 2,
    },
    /**
     * VRF fee calculation for Speed Keno
     *
     * More games = more randomness needed
     * Formula: getVRFFee(baseGas + games * perUnitGas)
     */
    vrf: {
      type: 'speedkeno',
      baseGas: 325000,
      perUnitGas: 55000,
    },
  },

  // ===========================================================================
  // MONKEY MATCH - Poker hands from barrels
  // ===========================================================================
  {
    key: 'monkey-match',
    name: 'Monkey Match',
    aliases: ['monkeymatch', 'monkey'],
    slug: 'monkey-match',
    type: 'monkeymatch',
    description: 'Five monkeys are drawn from 5 independent VRF words. Low uses 6 monkey types for easier matches; High uses 7 and leans into higher-volatility hands.',
    contract: MONKEY_MATCH_CONTRACT,
    abiVerified: true,
    config: {
      mode: {
        min: 1,
        max: 2,
        default: 1,
        cliName: 'risk',
        cliMin: 0,
        cliMax: 1,
        cliDefault: 0,
        description: 'Risk level. 0=Low uses 6 monkey types; 1=High uses 7 monkey types and a more volatile payout surface.',
        bnf: [
          '<risk> ::= <integer> | "Low" | "High"',
          '; semantic constraint: value ∈ {0, 1}',
        ],
        options: [
          { value: 1, publicValue: 0, label: 'Low', aliases: ['low risk'], desc: '6 monkey types, easier matches, lower variance, 97.99% exact RTP' },
          { value: 2, publicValue: 1, label: 'High', aliases: ['high risk', 'normal risk'], desc: '7 monkey types, harder matches, higher exact RTP at 98.29%' },
        ],
      },
    },
    vrf: {
      type: 'static',
    },
  },

  // ===========================================================================
  // BEAR-A-DICE - Avoid unlucky dice rolls
  // ===========================================================================
  {
    key: 'bear-dice',
    name: 'Bear-A-Dice',
    aliases: ['bear', 'dice'],
    slug: 'bear-dice',
    type: 'beardice',
    description: 'All-or-nothing 2d6 survival game. Roll up to 5 times; the first losing sum ends the game and zeroes the payout.',
    contract: BEAR_DICE_CONTRACT,
    abiVerified: true,
    config: {
      difficulty: {
        min: 0,
        max: 4,
        default: 0,
        cliName: 'risk',
        description: 'Risk level. Higher = more losing sums. Stick to 0 for the safest default.',
        bnf: [
          '<risk> ::= <integer> | "Easy" | "Medium" | "Hard" | "Expert" | "Master"',
          '; semantic constraint: 0 <= value <= 4',
        ],
        options: [
          { value: 0, label: 'Easy', desc: 'Lose on 7 — safest mode' },
          { value: 1, label: 'Medium', aliases: ['normal'], desc: 'Lose on 6,7,8 — moderate risk' },
          { value: 2, label: 'Hard', desc: 'Lose on 5,6,7,8,9 — very risky!' },
          { value: 3, label: 'Expert', aliases: ['extreme'], desc: 'Lose on 4,5,6,7,8,9,10 — brutal' },
          { value: 4, label: 'Master', desc: 'Lose on 3-11 — only 2 or 12 wins!' },
        ],
      },
      rolls: {
        min: 1,
        max: 5,
        default: 1,
        cliName: 'survive',
        description: 'Number of all-or-nothing survival rolls (1-5). Higher survive count = higher payout, but the first losing sum zeroes the entire payout.',
        bnf: [
          '<survive> ::= <integer>',
          '; semantic constraint: 1 <= value <= 5',
        ],
      },
    },
    /**
     * VRF fee calculation for Bear-A-Dice
     *
     * More rolls = more randomness
     */
    vrf: {
      type: 'beardice',
      baseGas: 500000,
      perUnitGas: 100000,
    },
  },

  // ===========================================================================
  // PRIMES - Prime-or-zero number game
  // ===========================================================================
  {
    key: 'primes',
    name: 'Primes',
    slug: 'primes',
    type: 'primes',
    description: 'Roll 1-4 digits with leading zeros. Prime numbers pay the base multiplier; zero is the fixed top-payout case.',
    contract: PRIMES_CONTRACT,
    abiVerified: true,
    config: {
      difficulty: {
        min: 0,
        max: 3,
        default: 0,
        cliName: 'risk',
        description: 'Risk level. Higher modes expand the number space, lower the hit rate, and raise the fixed zero payout.',
        bnf: [
          '<risk> ::= <integer> | "Easy" | "Medium" | "Hard" | "Extreme"',
          '; semantic constraint: 0 <= value <= 3',
        ],
        options: [
          { value: 0, label: 'Easy', desc: '1 digit, 50% total hit rate, zero pays 2.2x' },
          { value: 1, label: 'Medium', desc: '2 digits, 26% total hit rate, zero pays 10.5x' },
          { value: 2, label: 'Hard', desc: '3 digits, 16.9% total hit rate, zero pays 56x' },
          { value: 3, label: 'Extreme', desc: '4 digits, 12.3% total hit rate, zero pays 500x' },
        ],
      },
      runs: {
        min: 1,
        max: 20,
        default: 20,
        cliName: 'split',
        description: 'Number of independent Primes runs to batch. The wager is split evenly across all runs.',
        bnf: [
          '<split> ::= <integer>',
          '; semantic constraint: 1 <= value <= 20',
        ],
      },
    },
    vrf: {
      type: 'primes',
      baseGas: 520000,
      perUnitGas: 80000,
    },
  },
];

// Exact stakes use native batching where available, otherwise a finite play loop.
for (const game of GAME_REGISTRY) {
  if (game.config.betSplit) continue;
  if (['blocks', 'plinko', 'primes', 'speedkeno', 'slots'].includes(game.type)) {
    game.config.betSplit = {
      cliName: 'bet-split',
      description: 'Exact APE per independent attempt. Maximize count within the wager budget and contract limits; leave the remainder unspent. Cannot be combined with --split, --survive, or positional counts. Fees are additional.',
      bnf: [
        '<bet-split> ::= <ape>',
        '; positive decimal APE with at most 18 decimals; subject to contract bet-size limits',
        '; count = min(floor(budget / bet-split), supported contract attempt limit); count must be at least 1',
        '; actual wager = count × bet-split; unused budget is not wagered',
      ],
    };
    if (game.type === 'blocks') {
      game.config.betSplit.description = 'Exact APE per independent attempt. Without --survive, batch independent rolls within the transaction budget and native count limit. With --survive, require play --loop and spend a finite total session budget on whole survival games, keeping their internal steps. Cannot be combined with --split or positional counts. Fees are additional.';
      game.config.betSplit.bnf.push('; with --survive: requires play --loop; budget counts whole games, not internal survival steps');
    }
    if (game.type === 'slots') {
      game.config.spin = { ...game.config.betSplit, cliName: 'spin',
        deprecated: true,
        description: 'Deprecated alias for --bet-split. Use only one of the two names.',
        bnf: ['<spin> ::= <ape> ; deprecated alias for --bet-split on slot machines only'] };
    }
  } else {
    game.config.betSplit = {
      cliName: 'bet-split',
      description: 'Exact APE per independent game. Requires play --loop and an explicit total wager budget; stops before the remainder is smaller than one wager. Safety controls may stop earlier. Survival steps stay inside each game. Payouts do not refill the wager budget; fees are additional. Dynamic bet strategies are incompatible.',
      bnf: ['<bet-split> ::= <ape>', '; requires play --loop and an explicit total wager budget',
        '; positive decimal APE with at most 18 decimals',
        '; independent games = floor(budget / bet-split); safety controls can stop earlier'],
    };
  }
}

// ============================================================================
// GAME INDEX (Fast Lookup)
// ============================================================================

export const ABI_VERIFIED_SYMBOL = '✔︎';

const SUPPLEMENTAL_DISPLAY_GAMES = Object.freeze([
  Object.freeze({
    key: 'blackjack',
    name: 'Blackjack',
    aliases: ['bj'],
    contract: BLACKJACK_CONTRACT,
    abiVerified: true,
  }),
  Object.freeze({
    key: 'video-poker',
    name: 'Video Poker',
    aliases: ['vp'],
    contract: VIDEO_POKER_CONTRACT,
    abiVerified: true,
  }),
  Object.freeze({
    key: 'hi-lo-nebula',
    name: 'Hi-Lo Nebula',
    aliases: ['hilonebula', 'hilo'],
    contract: HI_LO_NEBULA_CONTRACT,
    abiVerified: true,
  }),
  Object.freeze({
    key: 'cash-dash',
    name: 'Cash Dash',
    aliases: ['cashdash', 'dash'],
    contract: CASH_DASH_CONTRACT,
    abiVerified: true,
  }),
  Object.freeze({
    key: 'blizzard-blitz',
    name: 'Blizzard Blitz',
    aliases: ['blizzardblitz', 'blizzard'],
    contract: BLIZZARD_BLITZ_CONTRACT,
    abiVerified: false,
  }),
  Object.freeze({
    key: 'gimboz-galaxy',
    name: 'Gimboz of the Galaxy',
    aliases: ['gimbozgalaxy', 'galaxy'],
    contract: GIMBOZ_GALAXY_CONTRACT,
    abiVerified: false,
  }),
  Object.freeze({
    key: 'ricos-revenge',
    name: "Rico's Revenge",
    aliases: ['ricosrevenge', 'ricos', 'rico'],
    contract: RICOS_REVENGE_CONTRACT,
    abiVerified: false,
  }),
  Object.freeze({
    key: 'cult-quest',
    name: 'Cult Quest',
    aliases: ['cultquest', 'cult'],
    contract: CULT_QUEST_CONTRACT,
    abiVerified: false,
  }),
]);

const GAME_TITLE_COLLATOR = new Intl.Collator('en', {
  sensitivity: 'base',
  numeric: true,
});

function normalizeGameLookupInput(input) {
  return String(input || '')
    .replace(/\s*✔︎$/, '')
    .trim()
    .toLowerCase();
}

export function stripAbiVerifiedSymbol(name) {
  return String(name || '').replace(/\s*✔︎$/, '').trim();
}

export function formatGameDisplayName(name, abiVerified = false) {
  const baseName = String(name || '').trim();
  if (!baseName) return '';
  if (!abiVerified) {
    return baseName;
  }

  const normalizedBaseName = stripAbiVerifiedSymbol(baseName);
  return `${normalizedBaseName} ${ABI_VERIFIED_SYMBOL}`;
}

export function getGameDisplayName(game) {
  return formatGameDisplayName(game?.name, Boolean(game?.abiVerified));
}

/**
 * Map for O(1) game lookup by canonical key, alias, or display name
 *
 * Populated at module load time from GAME_REGISTRY.
 * Maps primary keys, aliases, and display names to game entries.
 *
 * @type {Map<string, Object>}
 */
const GAME_INDEX = new Map();
const GAME_BY_CONTRACT = new Map();
const SUPPLEMENTAL_DISPLAY_GAME_INDEX = new Map();
const SUPPLEMENTAL_DISPLAY_GAME_BY_CONTRACT = new Map();

// Build index from registry
for (const game of GAME_REGISTRY) {
  const displayName = getGameDisplayName(game);

  // Index by primary key
  GAME_INDEX.set(normalizeGameLookupInput(game.key), game);
  GAME_INDEX.set(normalizeGameLookupInput(game.name), game);
  GAME_INDEX.set(normalizeGameLookupInput(displayName), game);
  for (const alias of game.aliases || []) {
    GAME_INDEX.set(normalizeGameLookupInput(alias), game);
  }
  GAME_BY_CONTRACT.set(String(game.contract).toLowerCase(), game);

}

for (const game of SUPPLEMENTAL_DISPLAY_GAMES) {
  SUPPLEMENTAL_DISPLAY_GAME_INDEX.set(normalizeGameLookupInput(game.key), game);
  SUPPLEMENTAL_DISPLAY_GAME_INDEX.set(normalizeGameLookupInput(game.name), game);
  for (const alias of game.aliases || []) {
    SUPPLEMENTAL_DISPLAY_GAME_INDEX.set(normalizeGameLookupInput(alias), game);
  }
  SUPPLEMENTAL_DISPLAY_GAME_BY_CONTRACT.set(String(game.contract).toLowerCase(), game);

}

// ============================================================================
// LOOKUP FUNCTIONS
// ============================================================================

/**
 * Resolve a game by canonical key, alias, or display name
 *
 * Case-insensitive lookup that works with primary keys, aliases, and display names.
 *
 * @param {string|null} input - Game key, alias, display name, or null
 * @returns {Object|null} Game entry object, or null if not found
 *
 * @example
 * resolveGame('jungle-plinko') // Returns jungle-plinko entry
 * resolveGame('Jungle Plinko') // Returns jungle-plinko entry
 * resolveGame('ROULETTE')    // Returns roulette entry (case-insensitive)
 * resolveGame('invalid')     // Returns null
 */
export function resolveGame(input) {
  if (!input) return null;
  const key = normalizeGameLookupInput(input);
  return GAME_INDEX.get(key) || null;
}

export function resolveGameByContract(contract) {
  if (!contract) return null;
  return GAME_BY_CONTRACT.get(String(contract).toLowerCase()) || null;
}

export function resolveGameDisplayName({ gameKey = null, contract = null, fallbackName = null } = {}) {
  const gameEntry = resolveGame(gameKey) || resolveGameByContract(contract);
  if (gameEntry) {
    return getGameDisplayName(gameEntry);
  }

  const supplementalGame = SUPPLEMENTAL_DISPLAY_GAME_BY_CONTRACT.get(String(contract || '').toLowerCase())
    || SUPPLEMENTAL_DISPLAY_GAME_INDEX.get(normalizeGameLookupInput(gameKey))
    || SUPPLEMENTAL_DISPLAY_GAME_INDEX.get(normalizeGameLookupInput(fallbackName));
  if (supplementalGame) {
    return formatGameDisplayName(supplementalGame.name, Boolean(supplementalGame.abiVerified));
  }

  const normalizedFallback = String(fallbackName || '').trim();
  return normalizedFallback || 'Unknown';
}

function compareGamesByTitle(a, b) {
  const titleA = stripAbiVerifiedSymbol(a?.name || '');
  const titleB = stripAbiVerifiedSymbol(b?.name || '');
  return GAME_TITLE_COLLATOR.compare(titleA, titleB)
    || GAME_TITLE_COLLATOR.compare(String(a?.key || ''), String(b?.key || ''));
}

/**
 * List all available game keys
 *
 * Returns primary keys only, ordered alphabetically by game title.
 * Useful for help text and validation.
 *
 * @returns {string[]} Array of game keys
 *
 * @example
 * listGames()
 * // ['ape-strong', 'baccarat', 'bear-dice', 'blocks', ...]
 */
export function listGames() {
  return [...GAME_REGISTRY]
    .sort(compareGamesByTitle)
    .map((game) => game.key);
}

# Changelog

> Summary: Release history for `apechurch-cli`. Track notable changes by version, with `Unreleased` collecting work that has not been published yet.

All notable changes to this project will be documented in this file.

## [Unreleased]

## [40.1.0]

### Added

- Play Scrap Crusher at six fixed stakes, with up to 20 paid spins.
  Show live tier limits and separate VRF, executor and sender gas costs.
- Inspect spin cash awards, linked AMP Vault draws and session replays.
  Keep NFT marks separate from cash settlement and wallet history PnL.
- Document component awards, Rift Shift and Jumpstart mechanics, Vault
  odds and the basis of the operator's published RTP.

## [39.1.0]

### Added
- Play Scrap Magnet at six fixed denominations with live fee quotes and
  gas preflight. Use the same wager selection in play, bet and simulation.
- Read both Scrap Magnet charge meters and inspect drop outcomes and
  linked AMP Vault settlement. Account for APE without including NFT marks.
- Publish exact per-drop weights, wager limits and the assumptions behind
  the player and nominal payout models.

## [39.0.1]

### Fixed
- Treat a Scrap Forge amount with `--bet-split` as a budget when the forge
  count is omitted. Cap the count at the selected tier's limit and leave
  unused funds unspent.

## [38.0.0]

### Added
- Play Scrap Forge by exact denomination and forge count using the live Lens
  quote and mandatory gas preflight.
- Track cash payouts and AMP Vault delivery in CLI results, pending-play
  reconciliation, and wallet history. Report NFT prizes and marks separately.
- Document Forge wager selection, fees, and settlement evidence in the
  command and game references.

### Fixed
- Resolve game names, explicit aliases, and unique prefixes consistently
  for `game` actions. List matching game keys when a prefix is ambiguous.
- Group each game's supported options, testing flags, and examples in its
  help. Include grammar with verbose help or print it alone with `--bnf`.
- Validate stateless payload overrides and result timeouts before wallet access,
  and reject gameplay options that would otherwise be ignored.
- Restrict the deprecated `--spin` alias to slot machines. Use `--bet-split`
  for exact stakes in other eligible games.
- Clarify how Scrap Forge splits a total wager into paid forges and show
  the allowed counts for each stake.
- Add `--bet` and `--forges` as Scrap Forge aliases for the stake per forge
  and the number of forges in one round.

## [37.4.0]

### Added
- Correlate separate Scrap Forge Vault reveal receipts to the round's Vault
  request and show matching pulls and NFT delivery evidence.
- Simulate a quoted Scrap Forge play with a public sender address using
  a read-only RPC call.

## [37.3.0]

### Added
- Read live Scrap Forge wager and randomness quotes from the official Lens.
- Inspect round outcomes, the reported and metal payouts, capsule spend,
  and linked Vault pull records by round ID.
- Show the official frontend model weights in the Scrap Forge paytable.

## [37.2.0]

### Added
- Match historical Scrap Forge submissions to ApeVRF reveal receipts by
  request sequence and user contribution. Inspect NFT-shaped receipt
  transfers and optionally trace APE payments through Forge and ClaimManager.

## [37.1.0]

### Added
- Inspect Scrap Forge wager tiers, material awards, and AMP capsule allocations
  from the CLI. Read historical submissions by transaction hash, with receipt
  gas, wager evidence, and a link to the official replay.
- Document historical fees and public evidence for Scrap Forge, including the
  limits of the payout model and the available AMP Vault statistics.

## [37.0.1]

### Fixed
- Keep resilient runs open through temporary HTTP and RPC failures during wallet
  balance checks. Reuse infrastructure backoff after short retries and surface
  permanent errors immediately.

## [37.0.0]

### Added
- Track the first settled wager through direct plays, game loops, nested bot
  calls, and resumption. Expose it in wei through the bot session and in run
  summaries when known.

## [36.1.0]

### Added
- Check transaction value and maximum gas cost against a retained balance before
  signing, pinning the checked gas and fee limits on the submitted transaction.
- Preserve the stronger retained balance across nested runtime calls and expose
  signing-check support to integrations.

### Fixed
- Stop unaffordable transaction attempts without retrying or requesting a signature.

## [36.0.0]

Require suffixed latest-game multiplier thresholds and cumulative net PnL percentages.
Rename Glyde/Crash cashout configuration to --cutoff and preserve latest settled
play metadata across bot calls and resumption. See [migration](docs/migrations/v36.md).

## [35.1.1]

### Fixed
- Script bucket sync identifies macOS immutable and append-only flags and
  reports local permission and filesystem errors against the destination.

## [35.1.0]

### Added
- Read live Baccarat wager limits from the CLI and bot context.

### Changed
- Numbered Baccarat bets infer an omitted amount or split an explicit
  wager proportionally in whole wei. Check the live minimum before play.
- Baccarat help documents the shortest play command, required parameters
  for manual bets, persona defaults, and combined wager examples.
- The Baccarat reference includes command grammar, loop options, exact
  split budgets, bet precedence and read-only paytable usage.

## [35.0.0]

### Changed
- Calculated monetary thresholds and shortfall diagnostics discard fractional
  wei before applying the configured strategic difference precision.
- Bot configuration errors use exit code 78, propagate through nested calls,
  and terminate script watchers with process-state and lock cleanup.

## [34.0.0]

### Added
- Exact wei-based bot cost planning with read-only preparation through the
  stateless game encoders and RPC gas estimation for a specified wager.
- Bounded local gas calibration from successful receipts, with mode/chain
  isolation, expiry, deduplication and conservative fallback/buffering.

### Changed
- Cost estimates retain contract fee precision, expose their gas basis and
  treat explicit gas units as a planning floor. Accounting remains receipt-based.

### Compatibility
- Cost planning can reserve more or less gas than the former fixed baseline,
  depending on RPC estimates and recent receipts. Explicit gas units now set a
  minimum reserve. Review stake sizing integrations when upgrading to CLI 34.

## [33.1.0]

### Added
- Shared strategy precision with absolute monetary comparisons, including exact
  rational thresholds, configurable decimal resolution and legacy `none` mode.
- Nested invocation inheritance, explicit overrides, saved precision on resume,
  and sparse shortfall reporting without quantizing accounting or stakes.

### Compatibility
- Bot strategies default to `--strategy-precision none`, preserving their
  existing decision behavior. Set a decimal precision to opt in.
  Legacy pending runs retain their saved behavior. Capital protections and
  standalone game execution retain their existing comparisons.

## [33.0.0]

### Added
- Shared `--bankroll-stop` residual-capital thresholds across stateless loops,
  stateful commands and standard bot controls, independently of the upper cap.
- Exact net-capital stop reporting, relative wallet-floor forwarding and pending
  resume validation, while fractional sizing retains the full allocation.
- CLI 33 migration comparison and implementation requirements for capital stops.

### Compatibility
- The new option requires CLI 33; scripts without it retain their behavior.
  See [the migration guide](docs/migrations/v33.md).

## [32.1.0]

### Added
- Gimboz of the Galaxy base spins and direct bonus purchases, with aliases,
  exact-stake budgets, strict validation, live VRF/executor fees, contract
  settlement and optional reel offsets with actual bonus-spin counts.
- Full game BNF/help, component paytable, per-reel symbol frequencies and
  public contract evidence, including historical replay reconciliation and
  the differences between the tutorial and Warp/Board Wipe behavior.
- Existing history variants now support getter recovery with the game's
  complete tuple. Exact RTP, outcome odds and overall maximum remain unverified.

## [31.1.0]

### Added
- Blizzard Blitz base spins and direct bonus purchases, including aliases,
  strict split/exact-stake validation, dynamic VRF/executor fees, contract
  settlement and optional reel-offset details with existing history variants.
- Component symbol paytable, exhaustive help and BNF, contract evidence and
  analytics limitations for Blizzard Blitz; complete shared documentation
  and analytics coverage for Dojo Drop.

### Fixed
- Reject conflicting positional and named Dojo Drop spin counts.
- Reconcile playable/history catalog counts and Blizzard Blitz classifications.

## [31.0.0]

### Breaking
- Roulette uses `BET=CHIPS`, `LOW/HIGH`, `DOZEN:1..3` and `COLUMN:1..3`.
  Saved history remains readable; see [migration](docs/GAMES_REFERENCE.md#roulette-syntax-migration).

### Added
- SPLIT, STREET, SQUARE and LINE selectors on the 1–36 grid, composed from
  verified native straight bets with overlap merging and explicit wei dust.
- Roulette `--shuffle` preserves bet types, chip counts, every joint win
  probability and the exact native payout distribution; bounded search fails
  before submission when no sample is found.
- A live native-entry limit check, shared BNF/help, and contract-backed payout
  verification for every supported selector.

## [30.0.0]

### Breaking
- Gross wager/payout and payout multipliers are separate from net PnL Profit
  after all actual additional execution costs. Earlier scripts are incompatible
  without migration; see [the two-column guide](docs/migrations/v30.md).
- Wallet limits are `--min-balance` / `--max-balance`; profit/loss options now
  consistently control net results in APE or whole percentages.

### Added
- Receipt-based accounting with separate gross wager/payout, payout multiplier,
  additional VRF/protocol/executor/gas/other costs, and net PnL Profit
- Persistent per-transaction cost ledgers, including reverted attempts, safe
  pending reconciliation, and cost exports for terminal transaction errors
- Shared economic and threshold helpers plus implementation guidance for games
  and external bot integrations
- Shared `sync [path] -r/--recursive` support for log and script subfolders, preserving relative paths
- Aggregate `bucket status` shows both log/script selections and every stored bucket, including inactive entries
- Independent `bucket:log` and `bucket:script` selections, with two-way synchronization of manually named JSON command scripts
- Remote-only `empty [path]` requiring explicit `bucket:log` or `bucket:script`, within its selected bucket, with an object list and mandatory `EMPTY` confirmation while retaining local files and the bucket itself
- Resilient transaction classifications for allowlisted contract pause guards, propagated RNG/VRF failures, out-of-gas failures, and RPC-node errors, with hard-coded generic and 24-hour infrastructure retry queues
- Standardized human-facing terminal timestamps in local `YYYY-MMM-DD HH:mm:ss±ZZZZ` form, including cyan timestamps on bot balance snapshots and scheduled retry notices
- Optional Cloudflare R2 bot log mirroring with encrypted per-bucket credentials, a new `bucket` setup/status/list/enable command surface with password-gated verbose inspection, and best-effort remote writes that preserve the local bot log path under an optional prefix
- Blackjack exact-EV auto-play now runs through a worker with `--solver-timeout-ms`, so slow or failing solver branches fall back to simple strategy without blocking the main CLI process
- Blackjack `--auto max` as a higher-budget exact-EV mode using `150000` solver states and a `30000` ms worker timeout by default
- Blackjack `--solver [simple|best|max]` manual suggestions, with `best` and `max` showing both worker and simple-strategy choices
- **Cash Dash ✔︎**: Full stateful command with verified start / guess / cashout flow
  - `apechurch-cli cash-dash <amount>` starts a new run with aliases `cashdash` and `dash`
  - `resume`, `status`, `payouts`, `clear`, `guess <tile>`, and `cashout` actions
  - `--tile`, `--cashout-after`, `--auto simple|best`, `--solver`, loop controls, and betting strategies
- **Cash Dash docs and verification trail**
  - New contract note: `docs/verification/CASH_DASH_CONTRACT.md`
  - Updated `COMMAND_REFERENCE`, `GAMES_REFERENCE`, and README game coverage
- **Gimboz Smash ✔︎**: Full simple-game support with verified one-or-two interval targets, `--range` / `--out-range` CLI help, exact cover-count RTP modeling, and history reconstruction
- **Gimboz Smash docs and verification trail**
  - New contract note: `docs/verification/GIMBOZ_SMASH_CONTRACT.md`
  - New analytics note: `docs/analytics/GIMBOZ_SMASH_ANALYTICS.md`
  - Updated `ABI_VERIFICATION`, `COMMAND_REFERENCE`, and `GAMES_REFERENCE`

### Changed
- Wallet thresholds use `--min-balance` and `--max-balance`. Profit/loss guards
  use net PnL in APE or whole percentages of matching wager; `--take-profit`
  and `--stop-loss` now alias the net profit/loss guards
- Loop totals, history win/loss classification, and result output use actual
  additional costs. Cumulative payout multipliers divide matching cumulative
  wager, while planning estimates remain separate from execution results
- Explicit fixed single-game stakes preserve up to 18 decimal places; display
  rounding does not change gameplay inputs or condition comparisons
- Native loops stop after exhausted transaction retries and pause on pending
  plays instead of submitting a fresh wager
- Both bucket types now sync only direct files by default, suggest recursive mode for excluded folders, and share help that explicitly identifies unqualified sync as logs only
- Bucket commands report environment sources without exposing values and explicitly note when a command-line bucket name takes precedence, without additional confirmation
- Bucket documentation, command indexes, and inline help now prefer `bucket:log` and `bucket:script`, with a Cloudflare setup and credential security guide plus examples for selective sync, named script revisions, remote prefixes, deletion, and temporary downloads
- Public bot examples and fixtures now use neutral names and generic arguments, while the npm package uses an explicit file allowlist to exclude local checkouts, tests, maintainer docs, and development artifacts
- Video Poker validation, loop RTP/jackpot estimates, displays, and docs now consistently follow the verified live contract denominations (`10`, `25`, `50`, `100`, `250`, and `400 APE`), with progressive-jackpot eligibility only at the `400 APE` maximum
- History sync now treats `--chunk-size` as an initial maximum, recursively shrinks oversized or timed-out RPC log ranges, reuses the learned size for the rest of the run, checkpoints every completed initial range, batches fallback game-info reads, and progressively processes bounded metadata/stateful backlogs during refresh/download only
- Plain `history` now performs only current GP/wAPE balance reads after local metadata normalization; `--offline` keeps the entire read path local, while scoreboard and game-stat reads no longer trigger implicit metadata RPC lookups
- Bot balance and routine summaries now label payout-minus-wager values as `gross pnl`; callers can explicitly label balance-derived values as `net pnl`
- Resilient generic/reverted retries now use `30s, 1m, 2m, 5m, 10m × 6, 1h × 7`; network/DNS, contract/RNG, gas, and RPC-node retries use `3m, 7m, 10m × 5, 30m × 10, 1h × 18`
- Retry notices now identify the failure category/message and show the next attempt timestamp; nested bot plays forward these notices without polluting JSON stdout
- `games`, `game <name>`, `status`, history/status helpers, and stateful queue hints now treat `cash-dash` as a supported `ABI verified` game
- Cash Dash manual starts now render the opening row and prompt for the first guess when `--tile` is omitted; the full board displays newest rows first with cash/death icons
- `games`, `game <name>`, `play`, `bet`, RTP summaries, and wallet-history decoding now treat `gimboz-smash` as a supported `ABI verified` game
- Hi-Lo Nebula dedicated command now accepts the shared stateful loop controls, including `--loop`, `--max-games`, session stop conditions, and betting strategies

### Fixed
- Latest-log `presign` requests now resolve the current remote object before reusing a cached URL, preventing a still-valid link to an older log from bypassing the listing

## [8.2.2] - 2026-04-13

### Changed
- Hi-Lo Nebula `--auto best` now scores continuations on net EV, subtracting the extra VRF fee from each future guess while keeping the live jackpot share as the terminal bonus snapshot
- Hi-Lo Nebula manual `Suggested action` hints now appear only with `--solver`, using the same `best` continuation engine when requested
- Hi-Lo Nebula helper text and unfinished-game resume hints now advertise `--solver` alongside `--auto [best]`

## [8.2.1] - 2026-04-13

### Changed
- Refined the Hi-Lo Nebula full display to use the new compact streak layout with centered draw rows, inline range guides, and simplified decision prompts
- Added the standalone `hilo` alias across the CLI catalog and help surface
- Kept the initial Hi-Lo render to a plain waiting message until the first card is revealed

## [8.2.0] - 2026-04-13

### Added
- **Hi-Lo Nebula ✔︎**: Full stateful command with verified start / guess / cashout flow
  - `apechurch-cli hi-lo-nebula <amount>` starts a new run
  - `resume`, `status`, `payouts`, `clear`, and direct action aliases (`high`, `lower`, `same`, `cashout`)
  - `--display full|simple|json`
  - `--auto simple|best` for risk-averse cashout and jackpot-aware continuation heuristics
- **Hi-Lo Nebula docs and verification trail**
  - New contract note: `docs/verification/HI_LO_NEBULA_CONTRACT.md`
  - New analytics note: `docs/analytics/HI_LO_NEBULA_ANALYTICS.md`
  - Updated `ABI_VERIFICATION`, `COMMAND_REFERENCE`, and `GAMES_REFERENCE`
- **Hi-Lo Nebula coverage**
  - New display renderer tests
  - Stateful history refresh now rebuilds Hi-Lo Nebula sessions from `getGameInfo`

### Changed
- `games`, `game <name>`, `status`, and history/status helpers now treat `hi-lo-nebula` as a supported stateful title
- The repo now marks Hi-Lo Nebula as `ABI verified` with a contract-backed rank-only draw model and live jackpot getter support

### Added
- `--auto [simple|best]` for stateful games
- Exact EV `best` solver for Video Poker, including live jackpot value at max bet
- Unit coverage for stateful auto parsing, video poker evaluation, and EV solver

### Changed
- `--auto` without a mode now explicitly means `simple`
- `blackjack --auto best` now prints `not implemented (fallback to simple)`
- `--human` now adds a weighted 3-9s delay on top of `--delay`
- Video Poker docs now describe Royal Flush correctly as `250x + jackpot`

## [1.2.15] - 2026-02-05

### Added
- **Transaction Retry for Game Creation**: All game modes now have 1 retry with 2s backoff
  - Blackjack `startGame()` - retry on failure
  - Video Poker `startGame()` - retry on failure
  - Standard `play` command (already had this) - now consistent across all modes

### Changed
- **Loop Mode Resilience**: All `--loop` modes now continue on transient errors
  - Play, Blackjack, and Video Poker loops all use same pattern
  - Track consecutive errors - stop after 3 failures in a row
  - 5-second delay before retrying after error
  - Clear error messages show retry count: `(1/3 consecutive errors)`
  - Prevents single RPC hiccup from breaking long sessions

### Fixed
- Blackjack loop stopping immediately on any game creation error
- Video Poker loop stopping immediately on any game creation error
- Play loop stopping immediately on transaction errors

## [1.2.14] - 2026-02-05

### Added
- **Color Theme System**: Unified semantic color theming via `lib/theme.js`
  - Semantic colors: win/loss, positive/negative, success/error, etc.
  - Formatters: `formatPnL()`, `formatBalance()`, `formatHistoryLine()`, etc.
  - Card colors: Red suits (♥ ♦) vs black suits (♠ ♣)
  - Uses chalk with automatic NO_COLOR support
  - Self-documenting for future commands

### Changed
- **status**: Colored output with semantic styling
- **history**: Games colored by win/loss, improved formatting
- **games**: Game names highlighted, descriptions styled
- **play**: Win/loss results now color-coded with P&L
- **house status**: Yields green, staked amounts blue, profits colored
- Stateful games (blackjack, video-poker) get colored card rendering

### Developer Notes
- New code should import from `lib/theme.js`
- Use semantic colors (`theme.win`, `theme.error`) not raw colors
- Formatters handle sign/color automatically
- Legacy `colorize()` in display.js deprecated but still works

## [1.2.13] - 2026-02-05

### Added
- **Betting Strategies**: Control bet sizing based on win/loss patterns
  - `flat` — Same bet every time (default)
  - `martingale` — Double on loss, reset on win
  - `reverse-martingale` — Double on win, reset on loss
  - `fibonacci` — Fibonacci sequence on losses
  - `dalembert` — +1 unit on loss, -1 on win
  - Use with `--bet-strategy <name>` and `--max-bet <ape>` for safety cap
- **Loop Controls**: Comprehensive automation options
  - `--max-games <n>` — Stop after N games
  - `--target <ape>` — Stop when balance reaches target
  - `--stop-loss <ape>` — Stop when balance drops to limit
  - Works on `play`, `blackjack`, and `video-poker` commands
- **Parameter Validation**: Comprehensive input validation
  - Invalid strategy names show available options
  - Invalid numeric parameters show clear errors
  - Logical validation (stop-loss < target)
  - Balance-aware warnings at loop start
- **Transaction Retry**: Automatic retry on transaction failures
  - 1 retry with 2-second backoff
  - Better error messages for common RPC issues
- **Documentation Overhaul**:
  - Complete SKILL.md rewrite with all games, strategies, patterns
  - New GAMES_REFERENCE.md with detailed syntax for every game
  - Updated README with full feature list

### Changed
- Balance display shows at each loop iteration with session P&L
- Better error messages for rate limits, gas issues, nonce errors
- Blackjack/Video Poker loops now track results for betting strategies

## [1.2.11] - 2026-02-04

### Added
- **Blackjack**: Full interactive blackjack with optimal strategy
  - `apechurch-cli blackjack <amount>` — Interactive play
  - `apechurch-cli blackjack <amount> --auto` — Auto-play with basic strategy
  - `--loop` support for continuous play
  - All actions: hit, stand, double, split, insurance, surrender
  - Resume unfinished games with `blackjack resume`
- **Video Poker**: Jacks or Better with optimal hold strategy
  - `apechurch-cli video-poker <amount>` — Interactive play
  - `apechurch-cli video-poker <amount> --auto` — Auto-play
  - Fixed denominations: 1, 5, 10, 25, 50, 100 APE
  - Progressive jackpot on Royal Flush at max bet
- **Game Clear Commands**: Remove stuck active games
  - `apechurch-cli blackjack clear`
  - `apechurch-cli video-poker clear`

### Fixed
- Windows path handling for `__dirname` (ENOENT double drive letter)

## [1.0.12] - 2026-02-03

### Added
- **ApeStrong game**: Pick-your-odds dice game
  - Choose win probability from 5-95%
  - Lower range = higher payout (e.g., 5% → 19.5x, 50% → 1.95x)
  - `apechurch-cli play ape-strong 10 50`
  - Aliases: `strong`, `dice`, `limbo`
  - Strategy support with persona-based range selection
- **Keno**: Classic keno with 1-10 picks from 1-40
- **Speed Keno**: Fast batched keno, 1-5 picks from 1-20
- **Monkey Match**: Poker hands from barrel monkeys
- **Bear-A-Dice**: Avoid unlucky dice rolls

## [1.0.2] - 2026-02-03

### Added
- **Pause/Resume commands**: Control autonomous play
  - `apechurch-cli pause` — stops heartbeat from playing
  - `apechurch-cli resume` — allows heartbeat to play again
- **Balance check in bet command**: Prevents play if balance ≤ 1 APE

### Changed
- **Error handling polish**: All errors return clean JSON
  - No stack traces leaked
  - Common RPC/network errors have friendly messages

## [1.0.1] - 2026-02-03

### Changed
- **Faster cooldowns**: Reduced from minutes to seconds
- **Username flexibility**: Any username up to 32 chars
- **Clearer install output**: Shows when username was auto-generated

## [1.0.0] - 2026-02-03

### Added
- Initial release
- Core games: Jungle Plinko, Dino Dough, Bubblegum Heist, Roulette, Baccarat
- Wallet management with optional encryption
- Loop mode with `--loop` flag
- Strategy presets: conservative, balanced, aggressive, degen
- JSON output for all commands
- SIWE-based username registration

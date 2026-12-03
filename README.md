# @n0ther/apechurch-cli

CLI 36 changes result-threshold syntax and scope. See the [migration guide](docs/migrations/v36.md).

**CLI 30 breaks compatibility with scripts written for earlier versions.**
Review and migrate wallet limits, profit/loss thresholds, JSON consumers and
output assumptions using the [two-column migration guide](docs/migrations/v30.md).
All version-specific guides are indexed in [docs/migrations](docs/migrations/README.md).

> Summary: Ape Church CLI with encrypted local wallet handling, game automation, on-chain history reporting, and JSON interfaces for bots and AI agents.

CLI for [Ape Church](https://ape.church) games on ApeChain.

Private keys stay local, are stored on disk only in encrypted form, and are never sent by the CLI to Ape Church services in plaintext. The CLI supports game automation, on-chain reporting, and structured output for terminal users and bots.

## Project Scope

The package provides:

- **Local custody:** `bin/cli.js` and `lib/wallet.js` enforce encrypted wallet storage, local password prompts, multi-wallet selection, password rotation, and local signing.
- **A maintained game registry:** `registry.js` centralizes supported games, aliases, verified ABI metadata, RTP references, VRF fee behavior, and display names, so the CLI can expose consistent help, JSON, docs, and automation behavior across the catalog.
- **Verified game coverage:** `docs/verification/` and `lib/games/` back the ABI-verified labels used by the CLI; the catalog covers 26 implemented games and 28 tracked history games.
- **Stateful game engines:** `lib/stateful/blackjack/`, `lib/stateful/video-poker/`, `lib/stateful/hi-lo-nebula/`, and `lib/stateful/cash-dash/` include resumable local state, command-specific actions, display layers, auto-play, and solver/strategy code.
- **Operator-grade history and reporting:** `lib/wallet-analysis.js`, `lib/history.js`, `lib/scores.js`, and the `history`, `scoreboard`, and `fees` commands build local per-wallet caches, reconstruct game variants, report real wallet economics, and keep offline reads fast.
- **AI-agent and bot runtime:** `lib/bots.js` exposes `ctx.playJson(...)`, `ctx.gamePaytable(...)`, `ctx.botJson(...)`, session helpers, nested bot chime propagation, logs, and machine-readable command output so external agents can run the CLI without a browser.
- **Formal command surface:** `docs/COMMAND_REFERENCE.md`, `docs/GAMES_REFERENCE.md`, and the generated CLI help document the grammar, aliases, JSON modes, and loop controls expected by users and automation.

## Personal Bots For Humans And AI Agents

Bot strategy comparisons support `--strategy-precision <0..18|none>` (default
`none`): absolute APE tolerance with inherited settings and exact accounting.
See the [runtime contract](docs/BOTS.md#strategy-precision). Cost planning also
supports [exact fees and receipt-calibrated gas](docs/BOTS.md#cost-planning).

`apechurch-cli` treats personal bots as a first-class local extension point. This repository contains the bot loader, runtime helpers, and public contract; personal bot implementations live in a separate local directory or Git repository that you control. A bot is trusted code discovered by the CLI, run through the same encrypted local wallet, and constrained by the same command grammar, wallet guards, and JSON reporting surfaces as manual play.

For human operators, this means private routines can be packaged as named commands instead of fragile shell scripts: recovery play, bankroll routing, game-specific experiments, scheduled loop variants, or multi-step strategies can live under a bot directory with its own `README.md`, `bot.json`, usage help, and run logs. Operators can list available bots, inspect their help, pass standard min-balance/max-balance controls, and review JSON summaries after each run:

```bash
apechurch-cli bot --list
apechurch-cli bot <bot-command> --help
apechurch-cli bot <bot-command> 10 --max-balance 25 --min-balance 5
```

For AI agents, the same surface is intentionally machine-friendly. `lib/bots.js` exposes a narrow runtime context with helpers such as `ctx.resolveGame(...)`, `ctx.resolveBot(...)`, `ctx.play(...)`, `ctx.playJson(...)`, `ctx.gamePaytable(...)`, `ctx.reconcilePendingPlay(...)`, `ctx.botRun(...)`, `ctx.botJson(...)`, `ctx.validatePlayArgs(...)`, and `ctx.validateBotArgs(...)`, so an agent can classify commands through the game catalog and bot registry, inspect payout bounds without wagering, compose live plays, reconcile already-submitted stateless games, validate arguments before execution, and consume structured results without scraping terminal output. The bot runtime also tracks nested calls, forwards chimes through parent/child bot chains, and writes per-bot JSON logs under `APECHURCH_CLI_LOG_DIR`.

Bot discovery is local and explicit:

```bash
# Default personal bot root:
~/.apechurch-cli/bots

# Or point at any local bot repository or directory you control:
export APECHURCH_CLI_BOTS_DIR=/path/to/local-bots
export APECHURCH_CLI_LOG_DIR=/path/to/local-bot-logs
apechurch-cli bot --list
```

Use **`bucket:log` for bot logs** and **`bucket:script` for JSON command scripts**. Each has an independent active Cloudflare R2 bucket. **Create both buckets and their access credentials in Cloudflare first**: CLI `install` only saves encrypted credentials and enables the local selection; it does not create or verify the remote bucket. Follow the [bucket setup and security guide](docs/BUCKETS.md), then sync all files or select one bot/script:

```bash
apechurch-cli bucket:log install example-logs
apechurch-cli bucket:script install example-scripts
apechurch-cli bucket status  # Both selections and every stored entry
apechurch-cli bucket:log sync -r
apechurch-cli bucket:log sync example-bot
apechurch-cli bucket:script sync
apechurch-cli bucket:script sync report-v2
```

`enable` selects saved credentials; `disable` clears that type's local selection without revoking credentials or stopping a running process. Both install commands read the same `APECHURCH_CLI_R2_*` variables, but different bucket names can store different credentials. An explicit bucket argument takes precedence over the environment, with a notice when the variable is set. Environment credentials skip their interactive questions; notices identify the source variables without revealing values.

Log uploads during bot runs are best-effort and require `APECHURCH_CLI_PASS`; local logs remain available if R2 fails. Scripts are synchronized explicitly. For both types, `sync [path]` handles direct files only; add `-r` to include all subfolders. `bucket sync` without a type handles logs only. Every bucket help variant shows both types. Before revising a script, sync, save the revision with a manually chosen new name such as `report-v2.json`, then sync again. Sync never deletes files or reloads a running watcher.

Use `bucket:log presign` or `bucket:script presign` for temporary download links. Use `bucket:log empty [path]` or `bucket:script empty [path]` to empty a path in the selected bucket (`bucket empty` is rejected) (omit the path for the entire bucket), after listing and `EMPTY` confirmation; local copies can be uploaded again by a later sync. The [bucket command reference](docs/COMMAND_REFERENCE.md#r2-buckets) includes setup, versioned script maintenance, remote prefixes, deletion, and download examples.

This design keeps bot strategy private while still giving both humans and AI agents a stable execution contract. The CLI does not need to know whether a bot was written by a person, generated by an agent, or maintained collaboratively; it only requires a manifest, a documented entry point, and well-formed calls back into the public `apechurch-cli` surface. Keep bot repositories private or public as needed, install or clone them wherever convenient, and switch between them by changing `APECHURCH_CLI_BOTS_DIR`. Use [docs/BOTS.md](./docs/BOTS.md) plus `apechurch-cli bot --help` for the public loader contract.

## Features

### Supported Games

- **28 implemented games:** `ApeStrong ✔︎`, `Roulette ✔︎`, `Baccarat ✔︎`, `Jungle Plinko ✔︎`, `Cosmic Plinko ✔︎`, `Keno ✔︎`, `Speed Keno ✔︎`, `Dino Dough ✔︎`, `Bubblegum Heist ✔︎`, `Geez Diggerz ✔︎`, `Gimboz Smash ✔︎`, `Glyde or Crash ✔︎`, `Reel Pirates`, `Dojo Drop`, `Blizzard Blitz`, `Gimboz of the Galaxy`, `Scrap Forge`, `Scrap Magnet`, `Scrap Crusher`, `Cash Dash ✔︎`, `Hi-Lo Nebula ✔︎`, `Sushi Showdown ✔︎`, `Monkey Match ✔︎`, `Bear-A-Dice ✔︎`, `Blocks ✔︎`, `Primes ✔︎`, `Blackjack ✔︎`, and `Video Poker ✔︎ / Gimboz Poker`. Of these, 21 are ABI-verified. `Blizzard Blitz`, `Dojo Drop`, `Gimboz of the Galaxy`, `Reel Pirates`, `Scrap Forge`, `Scrap Magnet`, and `Scrap Crusher` are in the ABI verification backlog.
- **Personal bot support:** humans and AI agents can package private routines as local bots with manifests, help text, nested calls, JSON summaries, and standard wallet guards
- **Fully AI agents playable:** browserless CLI flows, local signing, JSON output, formal command grammar, and self-describing game metadata make it straightforward for coding agents and automations to use directly
- **Improved auto gameplay:** `Blackjack ✔︎`, `Cash Dash ✔︎`, `Hi-Lo Nebula ✔︎`, and `Video Poker ✔︎ / Gimboz Poker` include interactive flows, better auto-play, solver-backed decisions, and loop-friendly automation controls
- **Fully on-chain settlement:** every wager is placed on ApeChain and resolved by the live contracts with their on-chain RNG integrations, including Chainlink VRF and Pyth V2 where applicable

### CLI Capabilities

Use `play forge 100 10` or `bet --game forge --bet 10 --forges 10` for
ten forges of 10 APE each. Use `game forge --limits`
for wager tiers, `game forge --paytable` for component awards, and
`game forge --transaction <hash>` for historical submissions. Add
`--reveal <hash>` to match their ApeVRF receipts and optionally `--trace`
to inspect native APE transfers through a tracing RPC. See the
[Scrap Forge reference](docs/GAMES_REFERENCE.md#scrap-forge).
Use `game forge --quote --bet 10 --forges 10` for the live wager and
randomness fee, and `game forge --round <id>` for Forge outcomes and
linked Vault pull records.
Add `--simulate-from <address>` to a quote for a read-only play simulation.
Use `--vault-reveal <hash>` with `--transaction` to match a separate Vault draw.

Use `play magnet 250 10` to select ten Standard drops at 25 APE.
`game scrap-magnet --meter` reads both charge balances, their shortfalls
and the common expiry for the current play wallet. Use
`game magnet --paytable` for six exact drop tables, `--quote` for live
VRF and `--round` for settled cash and Vault delivery.
[Scrap Magnet reference](docs/GAMES_REFERENCE.md#scrap-magnet)

Use `play crusher 100 10` or `bet --game crusher --bet 10 --spins 10`
for ten paid spins at 10 APE. Use `game crusher --limits` for current
limits, `--quote` for VRF and executor fees, and `--round` for spin
awards and Vault settlement. [Scrap Crusher reference](docs/GAMES_REFERENCE.md#scrap-crusher)

- **Encrypted-only local signer:** private keys stay encrypted on disk, plaintext wallet export is disabled, and signing happens locally without transmitting the key to Ape Church services
- **AI-agent-first operator UX:** fully AI agents playable command surface with structured outputs, local history caches, and no browser dependency
- **Stateful automation:** blackjack, cash-dash, hi-lo-nebula, and video-poker auto gameplay, side-bet support, unfinished-game recovery, and EV / Monte Carlo helpers for loop planning
- **Ape Church coverage:** Jungle Plinko, Cosmic Plinko, `Blocks ✔︎`, `Primes ✔︎`, `Glyde or Crash ✔︎`, and the maintained game registry
- **ABI-verified game metadata:** verified contracts are marked with `✔︎` in CLI output, help, JSON payloads, and docs; ApeStrong ✔︎, Roulette ✔︎, Baccarat ✔︎, Jungle Plinko ✔︎, Cosmic Plinko ✔︎, Keno ✔︎, Speed Keno ✔︎, Dino Dough ✔︎, Bubblegum Heist ✔︎, Geez Diggerz ✔︎, Gimboz Smash ✔︎, Glyde or Crash ✔︎, Cash Dash ✔︎, Hi-Lo Nebula ✔︎, Sushi Showdown ✔︎, Monkey Match ✔︎, Bear-A-Dice ✔︎, Blocks ✔︎, Primes ✔︎, Blackjack ✔︎, and Video Poker ✔︎ use verified on-chain contract data
- **RTP and payout modeling:** expected RTP, reported RTP, current RTP, and max-payout references across the game catalog, with exact/formula/statistical provenance markers where available
- **Exact Plinko modeling:** Jungle and Cosmic Plinko mode RTP and top payouts are derived from the live on-chain bucket tables, and Plinko stats are grouped by risk level rather than by ball count
- **Per-wallet history cache:** `wallet download` reconstructs supported on-chain history into a local cache, with incremental backfills and offline `history` reads across 28 tracked public games
- **Game reporting:** `Recent Games`, compact `Game Status`, and full `Game Stats` views show net profit, win rate, RTP, unfinished local games, and per-game breakdowns
- **Automation tooling:** loop mode supports `max-balance`, `retrace`, `min-balance`, `max-games`, machine-readable JSON output, and strategy-driven game/config selection
- **Stateful UX improvements:** unfinished-game recovery, blackjack side bets, solver-backed auto decisions, and EV / Monte Carlo helpers for loop planning
- **Documentation:** formal BNF argument grammar in CLI help, a bundled games reference, examples, and explicit coverage and limitations for on-chain reporting

## Quick Start

```bash
# Install
npm install -g @n0ther/apechurch-cli

# Optional for non-interactive local signing
export APECHURCH_CLI_PASS=your-local-password

# Optional to override the username/profile API
export APECHURCH_CLI_PROFILE_URL=https://www.ape.church/api/profile

# Fresh install/import prompts securely for the private key
apechurch-cli install

# Fund wallet with APE on ApeChain
# Bridge: https://relay.link/bridge/apechain

# Check status
apechurch-cli status

# Download on-chain history for the local wallet
apechurch-cli wallet download

# Read cached history and stats
apechurch-cli history --stats

# Play one random game/config automatically
apechurch-cli play --auto

# Play continuously
apechurch-cli play --loop
```

The selected wallet is tracked by `~/.apechurch-cli/wallets/current.json`, which points to `wallets/<address>.json`. Encrypted wallet material lives only in address-specific entries under `~/.apechurch-cli/wallets/`; if an entry is a symlink, normal filesystem resolution applies.

## Native Win Chimes

By default, `apechurch-cli` installs the optional native `speaker` package and uses it to play short slot-like win chimes locally. If the native audio backend is missing or cannot start, gameplay continues and the CLI falls back to terminal BEL where the terminal supports it.

`npm audit` currently reports `speaker@0.5.5` for [GHSA-w5fc-gj3h-26rx](https://github.com/advisories/GHSA-w5fc-gj3h-26rx), a denial-of-service advisory with no upstream package fix. For normal `apechurch-cli` use the practical impact should be very low: this CLI is meant to run locally, the worker synthesizes a small PCM buffer in memory, and it does not decode remote audio, process wallet secrets, or expose a network listener. It is still not literally zero risk, because `speaker` is native code and a DoS can still crash or hang the local chime process.

Default install with native chimes:

```bash
npm install -g @n0ther/apechurch-cli
```

Security-first install without the native chime backend:

```bash
npm install -g @n0ther/apechurch-cli --omit=optional
```

For a local checkout, use the same choice:

```bash
# Default: native chimes enabled
npm install

# Security-first: skip optional native dependencies
npm install --omit=optional
```

If you already installed the package globally and want to switch to the no-native-chime install, reinstall it explicitly:

```bash
npm uninstall -g @n0ther/apechurch-cli
npm install -g @n0ther/apechurch-cli --omit=optional
```

To keep the package installed normally but silence all chimes for one command:

```bash
APECHURCH_CLI_SUPPRESS_CHIME=1 apechurch-cli play --auto
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `APECHURCH_CLI_CONFIG_DIR` | `~/.apechurch-cli` | Root directory for local CLI config and data, including wallet, profiles, history, state, scores, default bots, and default bot logs |
| `APECHURCH_CLI_BOTS_DIR` | `$APECHURCH_CLI_CONFIG_DIR/bots` | Personal local bot root; set this to the directory that contains bot folders with `bot.json` |
| `APECHURCH_CLI_LOG_DIR` | `$APECHURCH_CLI_CONFIG_DIR/log` | Bot log root; run logs are written under per-bot subdirectories such as `log/<bot-name>` |
| `APECHURCH_CLI_SCR_DIR` | `$APECHURCH_CLI_CONFIG_DIR/scripts` | Custom script directory for JSON command scripts used by `apechurch-cli script` |
| `APECHURCH_CLI_R2_PREFIX` | unset | Optional object-key prefix for best-effort R2 mirrors of bot JSON logs |
| `APECHURCH_CLI_R2_NAME` | none | Optional bucket-name fallback for `bucket:log install` / `bucket:script install` |
| `APECHURCH_CLI_R2_ACCOUNT_ID` | none | Shared account-ID install value (skips its interactive question) for `bucket:log install` / `bucket:script install` |
| `APECHURCH_CLI_R2_TOKEN` | none | Shared API-token install value (skips its interactive question) for `bucket:log install` / `bucket:script install` |
| `APECHURCH_CLI_R2_KEY` | none | Shared access-key install value (skips its interactive question) for `bucket:log install` / `bucket:script install` |
| `APECHURCH_CLI_R2_SECRET` | none | Shared secret-access-key install value (skips its interactive question) for `bucket:log install` / `bucket:script install` |
| `APECHURCH_CLI_PK` | none | Optional fallback for non-interactive fresh install/reinstall only |
| `APECHURCH_CLI_PASS` | none | Wallet password for non-interactive install/signing; otherwise the CLI prompts locally when needed |
| `APECHURCH_CLI_PROFILE_URL` | `https://www.ape.church/api/profile` | Username/profile API endpoint override |
| `APECHAIN_RPC_URL` | `https://rpc.apechain.com/http` | Optional custom ApeChain RPC URL or comma/whitespace-separated URLs; the default RPC remains appended as a fallback |
| `APECHURCH_CLI_FORCE_COLOR` | unset | Force ANSI color in plain output when set to `1`; equivalent to `--color` |
| `NO_COLOR` | unset | Disable ANSI color output when set |
| `APECHURCH_CLI_FORCE_CHIME` | unset | Force win chimes in JSON/nested bot flows when set to `1` |
| `APECHURCH_CLI_SUPPRESS_CHIME` | unset | Disable win chimes entirely when set to `1` |
| `APECHURCH_CLI_SUPPRESS_VERSION_BANNER` | unset | Suppress the stderr version banner when set to `1`; nested bot CLI calls set this internally |

## Reference Docs

- Full CLI command, option, alias, and shared BNF reference: [docs/COMMAND_REFERENCE.md](./docs/COMMAND_REFERENCE.md)
- Per-game syntax and game-specific grammar: [docs/GAMES_REFERENCE.md](./docs/GAMES_REFERENCE.md)
- Personal bot development guide: [docs/BOTS.md](./docs/BOTS.md)
- Personal bot command syntax and runtime helper reference: [docs/COMMAND_REFERENCE.md](./docs/COMMAND_REFERENCE.md#bot-name-args)
- The House mechanics, current `House Yield` semantics, and planning-grade APY model: [docs/HOUSE_REFERENCE.md](./docs/HOUSE_REFERENCE.md)

## Profile

`profile` defaults to `show`. Mutating flags require `profile set`. `profile set --username <name>` registers or changes the username via the same SIWE flow as `register`.

```bash
# Show the selected wallet profile
apechurch-cli profile
apechurch-cli profile show

# Register or change the username from profile
apechurch-cli profile set --username smith

# Set persona and card rendering
apechurch-cli profile set --persona aggressive --card-display simple

# Set or clear the wallet-specific current GP/APE rate
apechurch-cli profile set --gp-ape 7.5
apechurch-cli profile set --no-gp-ape
```

Profile flags:

- `--username <name>`: register or change the username for the selected wallet
- `--persona <name>`: `conservative | balanced | aggressive | degen`
- `--card-display <mode>`: `full | simple | json`
- `--referral <address>`: local-only `0x`-prefixed wallet address used on future game transactions
- `--gp-ape <points>`: positive decimal GP/APE override for the selected wallet
- `--no-gp-ape`: clear the wallet-specific GP/APE override and fall back to the base default

`--referral` does not change the SIWE username registration payload and does not retroactively affect old plays.

## History Download & Reporting

Use `wallet download` to reconstruct supported gaming history from ApeChain into a per-wallet local file, then read that cache with `history` without rebuilding the chain view every time.

The CLI currently implements 28 playable games, 21 of which are ABI-verified. Wallet history tracks 30 distinct Ape Church games, including history-only support for `Rico's Revenge` and `Cult Quest`. Locally started Cash Dash runs are tracked through the same unfinished-game and local-history flow as the other stateful commands.

If `[address]` is omitted, both commands use the local wallet address.

```bash
# Download history for the local wallet address
apechurch-cli wallet download

# List wallets with local cached history files
apechurch-cli history --list

# Download history for any wallet
apechurch-cli wallet download 0x1234...abcd

# Narrow the sync to a recent block range
apechurch-cli wallet download 0x1234...abcd --from-block 35000000 --to-block 35300000

# Rebuild the local history file from genesis
apechurch-cli wallet download 0x1234...abcd --from-block 0

# Read saved history plus history stats
apechurch-cli history 0x1234...abcd

# Show more than the default 10 recent cached games
apechurch-cli history 0x1234...abcd --limit 25

# Show every cached game
apechurch-cli history 0x1234...abcd --all

# Show only history stats
apechurch-cli history 0x1234...abcd --stats

# Show history stats split by game
apechurch-cli history 0x1234...abcd --breakdown

# Show weekly wAPE wagered totals with play breakdowns
apechurch-cli history 0x1234...abcd --leaderboard

# Append the cached wallet leaderboard to the history report
apechurch-cli history 0x1234...abcd --scoreboard

# Include game IDs in the terminal leaderboard tables
apechurch-cli history 0x1234...abcd --scoreboard --ids

# Include game URLs in the terminal leaderboard tables
apechurch-cli history 0x1234...abcd --scoreboard --url

# Read the cached leaderboard on its own
apechurch-cli scoreboard 0x1234...abcd

# Show game IDs in the standalone terminal leaderboard
apechurch-cli scoreboard 0x1234...abcd --ids

# Show URLs in the standalone terminal leaderboard
apechurch-cli scoreboard 0x1234...abcd --url

# Refresh from chain before showing
apechurch-cli history 0x1234...abcd --refresh

# Merge a full-range refresh before showing
apechurch-cli history 0x1234...abcd --refresh --from-block 0

# Machine-readable output
apechurch-cli history 0x1234...abcd --json
```

Sync and cache behavior:

- `wallet download` is incremental by default. Without `--from-block`, it resumes from `last_synced_block + 1`.
- Use `wallet download --from-block 0` to rebuild the local history file from scratch, or pass an explicit historical range to fill older blocks.
- Explicit backfills and `history --refresh` are merged into the local file and deduplicated by `contract + game_id`.
- `history --refresh` runs the same on-chain sync path before reading the local file, but it does not clear cached records first.
- The default or user-provided `--chunk-size` is the initial maximum block span. Oversized or timed-out RPC log ranges shrink automatically; the learned size is reused for the rest of the run and never exceeds that initial maximum.
- Every successful initial range is checkpointed, so a later refresh failure resumes after the last completed range.
- Cached metadata is normalized locally for all history, scoreboard, and game-stat reads. Missing RPC metadata and incomplete stateful entries are processed only during refresh/download, with new records first and bounded, resumable legacy backlogs.
- Plain `history` performs only the current GP and wAPE balance reads; `history --offline` skips those reads as well.
- `history` shows `👀 Recent Games` plus `📜 History Stats` by default. `--stats` suppresses the game list, while `--breakdown` appends the same stats split by game.
- `history --leaderboard` shows global and weekly wAPE wagered, grouped from Sunday 00:00 UTC and listed newest first, with each week's games sorted by play count. Terminal amounts are rounded to 2 decimals; JSON keeps exact cached values.
- `history --scoreboard` appends two cached Top 20 tables: `Highest Multipliers` and `Biggest Payouts`.
- Scoreboard terminal tables hide the reference column by default; pass `--url` to show `game_url` or `--ids` to show `game_id`. If both are passed, the last option wins. JSON output keeps both fields.
- Standard `history` output also includes a compact `🎮 Game Status` section with per-game `played`, `net`, `win rate`, `RTP`, and local `unfinished` counts when available.

Text output includes:

- `🎰 Games`: economically synced games included in totals
- `💸 Contract fees paid`: contract-side fees actually paid by the wallet
- `⛽️ Gas paid`: network gas actually paid by the wallet
- `PnL Profit`: `payout - wager - additional costs`
- `✌️ Win rate`: wins divided by economically synced games
- `🎲 RTP`: `total payout / total wagered`
- `🎟️  APE Wagered (wAPE)`: current on-chain balance / total APE wagered by synced games
- `🧮 Gimbo Points (GP)`: current on-chain balance / total GP received from synced games; every `10,000 GP` equals `1 Level`

`wallet download` options:

| Option | Description |
|--------|-------------|
| `--list` | List locally available wallet addresses |
| `--from-block <n>` | Start block for the sync; `wallet download --from-block 0` rebuilds the history file |
| `--to-block <n>` | End block for the sync (default: latest block) |
| `--chunk-size <n>` | Initial maximum block span per log query; oversized or timed-out ranges shrink automatically (default: `50000`) |
| `--json` | Emit the machine-readable download report |

`history` options:

| Option | Description |
|--------|-------------|
| `--list` | Show wallet addresses with local cached history files |
| `--limit <n>` | Number of recent cached games to show (default: `10`) |
| `--all` | Show all cached games instead of the recent slice |
| `--ids` | Show game IDs in history lines and scoreboard tables |
| `--stats` | Show only history stats |
| `--breakdown` | Append the same stats split by game |
| `--leaderboard` | Show weekly wAPE wagered totals grouped from Sunday 00:00 UTC |
| `--scoreboard` | Append the cached wallet leaderboard derived from history |
| `--url` | Show game URLs in terminal scoreboard tables |
| `--offline` | Read cached history without current GP or wAPE balance reads |
| `--refresh` | Merge an on-chain sync before rendering |
| `--from-block <n>` | Start block for `--refresh` |
| `--to-block <n>` | End block for `--refresh` (default: latest block) |
| `--chunk-size <n>` | Initial maximum block span for `--refresh`; oversized or timed-out ranges shrink automatically |
| `--json` | Emit the machine-readable cached report |

`games` options:

| Option | Description |
|--------|-------------|
| `-l`, `--list` | Print only plain `[play] <game> <parameters>` lines |
| `--stats` | Append the full `Game Stats` catalog after the game summary, using local history when available |
| `--json` | Emit the game registry as JSON |

Coverage and limits:

- Downloaded histories live under `~/.apechurch-cli/history/<wallet>_history.json`.
- Economic totals only include games whose wager, payout, fees, gas, and GP can be reconstructed exactly from on-chain data. Total wAPE wagered uses canonical `wager_wei`.
- The downloader tracks 30 distinct public games. Stateless implemented and history-only contracts are reconstructed from settlement logs, fallback play logs, and game-specific reads. Scrap Forge, Scrap Magnet and Scrap Crusher include game and AMP Vault settlement reads. Saved stateful entries use their game-specific getters.
- `Blackjack` and `Video Poker` (`Gimboz Poker` in Ape Church naming) cannot yet be generically enumerated from raw RPC, so locally-known entries remain minimal until a reliable fetch path is implemented.
- Sponsored transactions contribute `0` contract fees and `0` gas for the analyzed wallet.

## Games

| Game | Command | Aliases | Description |
|------|---------|---------|-------------|
| ApeStrong ✔︎ | `play ape-strong 10 --cover 50` | `apestrong`, `strong` | Pick-your-odds dice |
| Roulette ✔︎ | `play roulette 10 RED` | - | American roulette; `BET=CHIPS`, grid groups, purchased `--chips`, and exact `--shuffle` |
| Baccarat ✔︎ | `play baccarat 10 BANKER` | - | Classic baccarat |
| Jungle Plinko ✔︎ | `play jungle-plinko 10 --risk 0 --split 100` | `jungleplinko`, `jungle` | Drop balls for multipliers |
| Cosmic Plinko ✔︎ | `play cosmic-plinko 10 --risk 0 --split 30` | `cosmic` | Asymmetric plinko with higher top-end payouts |
| Keno ✔︎ | `play keno 10` | - | Pick numbers 1-40 |
| Speed Keno ✔︎ | `play speed-keno 10 --split 20` | `speedkeno`, `skeno`, `speed` | Fast batched keno |
| Dino Dough ✔︎ | `play dino-dough 10 --split 15` | `dinodough`, `dino` | Slot machine |
| Bubblegum Heist ✔︎ | `play bubblegum-heist 10 --split 15` | `bubblegumheist`, `bubblegum`, `heist` | Slot machine |
| Cash Dash ✔︎ | `cash-dash 10 --auto` | `cashdash`, `dash` | Stateful death-tile ladder game with cash-out |
| Geez Diggerz ✔︎ | `play geez-diggerz 10 --split 15` | `geezdiggerz`, `geez`, `diggerz` | Slot machine |
| Gimboz Smash ✔︎ | `play gimboz-smash 10 1-50`, `play gimboz-smash 10 --cover 50`, or `play gimboz-smash 10 --out-range 45-50` | `gimbozsmash`, `smash` | One-or-two interval target game on a 1-100 board |
| Glyde or Crash ✔︎ | `play glyde-or-crash 10 2x` | `glyde`, `glyde-crash`, `glydecrash`, `speed-crash`, `speedcrash`, `crash` | Target a crash multiplier |
| Gimboz of the Galaxy | `play galaxy 30 --split 10` or `play galaxy 100 --bonus` | `gimbozgalaxy`, `galaxy` | 6 × 5 Warp cascades; 1–10 base spins; bonus starts at 3 free spins, at most 6; exact RTP unverified |
| Blizzard Blitz | `play blizzard 25 --split 10` or `play blizzard 100 --bonus` | `blizzardblitz`, `blizzard` | 5 × 5 cascades; 1–20 paid spins or one bonus purchase; exact RTP unverified |
| Dojo Drop | `play dojo-drop 25 --split 10` | `dojodrop`, `dojo` | Blades, blocks, bonus drops, and chest multipliers; minimum 2.5 APE per paid spin |
| Reel Pirates | `play reel-pirates 40 --split 15` | `reelpirates`, `pirates`, `reel` | Match-anywhere cascade slot |
| Hi-Lo Nebula ✔︎ | `hi-lo-nebula 10 --auto winston-ladder` | `hilonebula`, `hilo`, `nebula` | Stateful higher/lower/same card streak game with cash-out and ladder auto-play |
| Sushi Showdown ✔︎ | `play sushi-showdown 10 --split 15` | `sushishowdown`, `sushi` | Slot machine |
| Monkey Match ✔︎ | `play monkey-match 10` | `monkeymatch`, `monkey` | Poker hands from barrels |
| Bear-A-Dice ✔︎ | `play bear-dice 10` | `bear`, `dice` | Avoid unlucky numbers |
| Blocks ✔︎ | `play blocks 10 --risk 0 --grid 4x4 --split 5` | - | Selectable 2x2, 3x3, or 4x4 max-of-a-kind board; use `--split 1-5` for independent rolls or `--survive 1-5` for compounding rolls |
| Primes ✔︎ | `play primes 10 --risk 0 --split 20` | - | Prime-or-zero number draws with split-bet runs |
| Blackjack ✔︎ | `blackjack 25 --side 1 --auto` | `bj` | H17 card game with auto-play and optional player side bet |
| Video Poker ✔︎ / Gimboz Poker | `video-poker 10 --auto` | `vp` | Jacks or Better with auto-play and solver tools |

Gimboz of the Galaxy supports `--split`, exact `--bet-split`
and `--bonus`. Base default is ten spins, at least 3 APE each. A bonus
purchase costs at least 100 APE with reference stake amount ⁄ 17; it starts
with three free spins and can extend once to six. Fees and gas are additional.
See [contract and tutorial discrepancies](docs/verification/GIMBOZ_GALAXY_CONTRACT.md)
and [paytable, reel frequencies and analytics limits](docs/analytics/GIMBOZ_GALAXY_ANALYTICS.md).

Blizzard Blitz supports the slot-family `--split` count and exact-stake
`--bet-split` budget modes (base default 10, range 1–20, minimum 2.5 APE per spin).
`--bonus` buys one five-free-spin round for the amount, at least 100 APE,
and rejects explicit counts and exact-stake flags. Fees are additional. The bonus
reference stake is amount ⁄ 32, while payout ratios and net PnL use the full
purchase cost. Both modes use the standard loop/stop/bet-strategy controls.
`game blizzard --paytable` separates symbol awards from unverified complete
outcomes. See [Blizzard Blitz](docs/verification/BLIZZARD_BLITZ_CONTRACT.md)
and [Dojo Drop analytics](docs/analytics/DOJO_DROP_ANALYTICS.md).

## Argument Grammar (BNF)

Use `apechurch-cli <command> --help --verbose` (or `-h -v`) for help with
formal argument grammar. Use `apechurch-cli <command> --bnf` for grammar
alone. A named game can use either form, such as `apechurch-cli game forge --bnf`.

```bnf
<points> ::= <number>                        ; decimal GP per APE rate; value > 0
<keno-numbers> ::= "random" | <keno-number> ( "," <keno-number> )*
<keno-number> ::= <integer>                  ; 1 <= value <= 40
<speed-keno-numbers> ::= "random" | <speed-keno-number> ( "," <speed-keno-number> )*
<speed-keno-number> ::= <integer>            ; 1 <= value <= 20
<roulette-bets> ::= <roulette-entry> ( "," <roulette-entry> )*
<roulette-entry> ::= <roulette-bet> [ "=" <roulette-chip-count> ]
<roulette-bet> ::= "0" | "00" | <roulette-number> | "RED" | "BLACK" | "EVEN" | "ODD" | "LOW" | "HIGH" | "DOZEN:" <roulette-section> | "COLUMN:" <roulette-section> | "SPLIT:" <roulette-number> "-" <roulette-number> | "STREET:" <roulette-number> | "SQUARE:" <roulette-number> "-" <roulette-number> | "LINE:" <roulette-number> "-" <roulette-number>
<roulette-section> ::= "1" | "2" | "3"
<roulette-number> ::= <integer>                    ; 1 <= value <= 36
<roulette-chip-count> ::= <integer>                ; positive; omitted per-bet count defaults to 1
<roulette-chips> ::= <integer>                     ; positive purchased count; defaults to the sum of per-bet counts
; SPLIT: adjacent grid numbers a < b; STREET: first number is 1,4,...,34.
; SQUARE: lower/upper endpoints a,b with b=a+4, a in columns 1 or 2.
; LINE: endpoints a,b with b=a+5, a=1,4,...,31. Inside groups exclude 0 and 00.
; Roulette: purchased chips < allocated chips is an error before wallet access or transactions.
; Roulette: purchased chips > allocated chips warns and continues with the difference unallocated.
; Roulette chip value = floor(total wager in wei / purchased chips).
; Inside groups split their allocation equally over native straight bets, rounding down to wei.
; --shuffle preserves types, chip counts, all joint win probabilities and exact payout distribution.
; Shuffle uses bounded rejection sampling; failure stops before submitting a transaction.
<baccarat-bet> ::= "PLAYER" | "BANKER" | "TIE" | <combo-baccarat-bet>
<combo-baccarat-bet> ::= <baccarat-leg> [ <baccarat-leg> ]
<baccarat-leg> ::= <baccarat-parts> <baccarat-side>
<baccarat-parts> ::= <number>
<baccarat-side> ::= "PLAYER" | "BANKER" | "TIE"
```

Numbered Baccarat bets use weights to split an explicit wager, or infer the
amount in APE from their sum. Read the live per-hand minimum with
`apechurch-cli game baccarat --limits --json`. See the
[Baccarat examples](docs/GAMES_REFERENCE.md#baccarat-).

Roulette supports all native outside/straight bets and composed grid SPLIT, STREET, SQUARE and LINE bets. See [complete syntax and shuffle rules](docs/GAMES_REFERENCE.md#roulette-) and [version 31 migration](docs/GAMES_REFERENCE.md#roulette-syntax-migration).

`--numbers` must be passed as one CLI token, for example `--numbers 1,7,13,25,40`.

The full command surface lives in [docs/COMMAND_REFERENCE.md](./docs/COMMAND_REFERENCE.md). The full per-game grammar lives in [docs/GAMES_REFERENCE.md](./docs/GAMES_REFERENCE.md).

## Loop Mode

Play continuously with safety controls:

```bash
# Basic loop
apechurch-cli play --loop

# With safety limits
apechurch-cli play --loop --max-balance 200 --min-balance 50 --max-games 100

# Stop on session P&L thresholds
apechurch-cli play roulette 10 RED --loop --min-profit 25
apechurch-cli play roulette 10 RED --loop --max-loss 20

# Stop after any big hit
apechurch-cli play ape-strong 10 --cover 50 --loop --target-x 3.9x
apechurch-cli play ape-strong 10 --cover 50 --loop --target-profit 39
apechurch-cli play roulette 10 RED --loop --retrace 10

# Stop after net P&L arms at a drawdown/run-up, then returns to break-even
apechurch-cli play roulette 10 RED --loop --recover-loss 25
apechurch-cli play roulette 10 RED --loop --giveback-profit 40

# Specific game
apechurch-cli play ape-strong 10 --cover 50 --loop --max-balance 150
```

| Option | Description |
|--------|-------------|
| `--max-balance <ape>` | Stop when balance reaches target |
| `--min-profit <ape|n%>` | Stop when session P&L reaches the target profit |
| `--target-x <x>` | Stop when one game pays at least this multiplier |
| `--target-profit <ape|n%>` | Net profit: APE on latest game; whole % on cumulative session |
| `--retrace <ape|n%>` | Net loss: APE on latest game; whole % on cumulative session |
| `--recover-loss <ape|n%>` | Arm when net session P&L reaches `-<ape>` or worse; stop when it returns to break-even/profit |
| `--giveback-profit <ape|n%>` | Arm when net session P&L reaches `+<ape>` or better; stop when it returns to break-even/loss |
| `--min-balance <ape>` | Stop when balance drops to limit; if used without `--bankroll`/`--max-loss`, the session bankroll is derived as `starting balance - min-balance` |
| `--max-loss <ape|n%>`, `--bankroll <ape>` | Stop before the next wager could exceed the gross loss limit |
| `--bankroll-cap <ape>` | Cap allocated capital and stop after a settled result leaves net capital above it; see [shared bankroll cap](docs/BANKROLL_CAP.md) |
| `--bankroll-stop <ape>` | Stop when initial allocated bankroll + cumulative net PnL is at or below this residual amount; sizing still uses the full bankroll |
| `--max-games <n>` | Stop after N games |
| `--delay <sec>` | Seconds between games (default: 3) |
| `--gp-ape <points>` | Override the loop points conversion for this run |

Profit/loss thresholds accept APE amounts or whole percentages of the actual
cumulative wager in the controlled scope. Multiplier thresholds require `x`
and at most two decimals. A transaction batch is one game; Blackjack uses the
whole concluded hand. `--take-profit` aliases `--min-profit` and
`--stop-loss` aliases `--max-loss`; wallet limits remain `--max-balance` and
`--min-balance`. See [Accounting](docs/ACCOUNTING.md).

Loop summaries now assume a base rate of `5 GP/APE`. Use `--gp-ape <points>` for a one-off override, or persist a wallet-specific current rate with `apechurch-cli profile set --gp-ape <points>`.

## GP Rate Controls

Local loop summaries and local-only GP estimates use a base rate of `5 GP/APE`.

- One-off override for a single run: `--gp-ape <points>` on `bet`, `play`, `blackjack`, `cash-dash`, `hi-lo-nebula`, and `video-poker`
- Wallet-specific current override: `apechurch-cli profile set --gp-ape <points>`
- Clear the wallet-specific current override: `apechurch-cli profile set --no-gp-ape`

When on-chain GP is available for a settled game, reporting uses that on-chain value instead of any local estimate.

## Betting Strategies

```bash
# Martingale: double on loss, reset on win
apechurch-cli play roulette 10 RED --loop --bet-strategy martingale --max-bet 100

# Fibonacci: sequence on losses
apechurch-cli play --loop --bet-strategy fibonacci

# Bankroll fraction: bet 9% of remaining bankroll, capped/floored
apechurch-cli play roulette --bet RED --loop --bankroll 500 --bet-strategy bankroll-fraction=0.09 --max-bet 100 --min-bet 5
```

| Strategy | Behavior |
|----------|----------|
| `flat` | Same bet every time (default) |
| `martingale` | Double on loss, reset on win |
| `reverse-martingale` | Double on win, reset on loss |
| `fibonacci` | Fibonacci sequence on losses |
| `dalembert` | +1 unit on loss, -1 on win |
| `bankroll-fraction=<n>` | Bet fraction `n` of remaining bankroll each game; requires `--bankroll`/`--max-loss`, `--min-balance` or `--bankroll-cap`, and conflicts with an explicit wager amount |

`bankroll-fraction=<n>` uses remaining bankroll as `--bankroll + session P&L`; when only `--min-balance` is supplied, the bankroll is derived from `starting balance - min-balance`. `--max-bet` caps the dynamic wager and `--min-bet` floors it.
When using bankroll-fraction, omit the wager amount and use named game configuration flags such as `--bet RED` or `--cover 50`.

## Stateful Games

`video-poker` is the CLI command for Ape Church's `Gimboz Poker`.

Interactive multi-transaction games with auto-play support:

```bash
# Auto-play
apechurch-cli blackjack 10 --auto --loop
apechurch-cli play blackjack 10 --auto --loop
apechurch-cli cash-dash 10 --auto --cashout-after 1
apechurch-cli play cash-dash 10 --auto --cashout-after 1
apechurch-cli blackjack 25 --side 1 --auto
apechurch-cli cash-dash 10 --solver     # Interactive tile suggestion (best EV)
apechurch-cli hi-lo-nebula 10 --auto winston-ladder
apechurch-cli hi-lo-nebula 10 --solver winston-ladder
apechurch-cli video-poker 10 --auto --loop
apechurch-cli video-poker 10 --solver    # Interactive hold suggestion (best EV)

# Interactive mode
apechurch-cli blackjack 10
apechurch-cli cash-dash 10              # Prompts for the opening tile
```

- `--auto` enables automatic play for stateful games
- stateful games can be routed through `play`, which is the intended surface for personal bot automation
- blackjack follows the live H17 rule surface: the dealer hits soft 17, and auto-play / estimates model that rule
- `blackjack --side <ape>` adds a player side bet to the opening deal without changing the in-hand EV solver
- `blackjack --auto best --solver-max-states <n> --solver-timeout-ms <ms>` controls the exact-EV worker; defaults are `50000` states and `5000` ms, with fallback to simple mode when either guard trips
- `blackjack --auto max` is the same exact-EV worker with larger defaults: `150000` states and `30000` ms
- `blackjack --solver [simple|best|max]` shows manual suggestions; `best` and `max` print both the worker choice and the simple-strategy choice
- `cash-dash` shows the opening row and prompts for the first tile when `--tile` is omitted in manual mode
- `cash-dash --cashout-after <rows>` lets auto-play target deeper rows before cashing out
- `hi-lo-nebula --auto winston-ladder` plays up to two on-chain games with the same initial bet, up to seven guesses each, targeting net profit of half the opening bet, over one or two games, with recorded additional costs included
- `hi-lo-nebula --solver [mode]` defaults to `best` and can show manual hints for `simple`, `best`, or `winston-ladder`
- `video-poker --solver` shows the same best-EV hold suggestion in interactive mode
- `video-poker --display full` now uses the boxed ASCII table layout; `simple` keeps the compact text layout
- `blackjack` and `video-poker` use `--delay 5` by default in loop mode
- where loop game estimates are supported, startup prints a pre-loop estimate before asking `Proceed? (Y/n)`; games with a Monte Carlo model show the typical run plus lucky-day / bad-run bounds, while the others keep the EV-based estimate
- use `apechurch-cli help auto` for advanced stateful auto-play modes and pacing controls

## Commands

```bash
# Stateless games
apechurch-cli play --auto                        # Auto-select random stateless game/config
apechurch-cli play [game] [amount] [config...]  # Play a specific stateless game
apechurch-cli games --list                       # Plain play-line catalog

# Stateful games
apechurch-cli play blackjack <amount> [--auto [simple|best|max]] [--solver [simple|best|max]] [--solver-max-states <n>] [--solver-timeout-ms <ms>]
apechurch-cli play cash-dash <amount> [--auto [simple|best]]
apechurch-cli play hi-lo-nebula <amount> [--auto [simple|best|winston-ladder]]
apechurch-cli cash-dash <amount> [--auto [simple|best]]  # Cash Dash (aliases: cashdash, dash)
apechurch-cli hi-lo-nebula <amount> [--auto [simple|best|winston-ladder]]  # Hi-Lo Nebula
apechurch-cli blackjack <amount> [--auto [simple|best|max]] [--solver [simple|best|max]] [--side <ape>] [--solver-max-states <n>] [--solver-timeout-ms <ms>]  # Blackjack (alias: bj)
apechurch-cli video-poker <amount> [--auto]     # Video Poker / Gimboz Poker (alias: vp)

# Shared helpers
apechurch-cli status                            # Check balance
apechurch-cli script write custom_script <command...>  # Write a JSON command script
apechurch-cli script read custom_script         # Print a copy-pasteable command from a JSON script
apechurch-cli script watch custom_script        # Watch and relaunch a JSON command script
apechurch-cli wallet --list                     # List locally available wallet addresses
apechurch-cli wallet download [address]         # Download supported on-chain history into local cache
apechurch-cli bot [name] [args...]             # Run a personal local bot or list discovered bots
apechurch-cli bucket status                     # All stored buckets and log/script selections
apechurch-cli bucket:log status                 # Inspect the selected log bucket
apechurch-cli bucket:script status --json       # Inspect the independent script bucket
apechurch-cli bucket:log sync [path] [-r]             # Sync direct log files; -r includes subfolders
apechurch-cli bucket:script sync [path] [-r]       # Sync direct scripts; -r includes subfolders
apechurch-cli bucket:log empty archive/  # List remote folder contents and confirm deletion
apechurch-cli bucket:script empty report-v1.json  # Confirm deletion of one remote file
apechurch-cli bucket:log presign example-bot -o latest-log --force  # Download the latest bot log
apechurch-cli bucket:script presign report-v2 -t 900  # Temporary link to a named script
apechurch-cli games                             # List all games
apechurch-cli game <name>                       # Game details
apechurch-cli game keno --paytable               # Payout table using play defaults
apechurch-cli game speed-keno --paytable --picks 3 --split 1 --json
apechurch-cli pause                             # Stop autonomous play
apechurch-cli continue                          # Continue play
apechurch-cli history --list                    # List wallets with local cached history files
apechurch-cli history [address] [--stats] [--breakdown] [--leaderboard] [--scoreboard] [--ids] [--url] [--refresh]  # Read cached history and reporting
apechurch-cli scoreboard [address] [--ids] [--url]     # Read cached leaderboard tables
apechurch-cli commands                          # Full reference
```

Custom scripts are JSON command files stored under `APECHURCH_CLI_SCR_DIR`, which defaults to `$APECHURCH_CLI_CONFIG_DIR/scripts`. `script write` converts the command tokens after `<nome_script>` into JSON, `script read` renders that JSON back to a copy-pasteable command, and `script watch` executes the JSON command through `apechurch-cli` with polling and relaunch controls. The `.json` suffix is appended to `<nome_script>` when omitted, so `custom_script` and `custom_script.json` address the same file.

```bash
apechurch-cli script write custom_script bot example-bot "profile=conservative --limit 3" --json
apechurch-cli script read custom_script
apechurch-cli script watch custom_script
apechurch-cli script watch custom_script --every 60
apechurch-cli script watch custom_script --if-balance-over 500
apechurch-cli script watch custom_script --every 30 --if-balance-over 500 --if-balance-under 1500
```

The saved `$APECHURCH_CLI_CONFIG_DIR/scripts/custom_script.json` is JSON:

```json
{
  "command": [
    {
      "bot": "example-bot",
      "profile": {
        "arg": "profile",
        "value": [
          "conservative --limit 3"
        ]
      }
    },
    "--json"
  ]
}
```

`script` requires exactly one action: `write`, `read`, or `watch`; there is no implicit default action. `script write` and `script read` never execute commands. JSON command objects store `option: value` pairs; standalone strings store flags without parameters. Values shaped as `{ "arg": "name", "value": [...] }` render as editable `name=value` payloads. Known bare optional-value defaults are normalized to explicit values where supported, such as `--auto simple`, `--solver best` for Blackjack/Hi-Lo Nebula, and `--human weighted:3-9` for the current weighted bare-human timing profile. For `script watch`, `--every` is an integer number of seconds and defaults to `60`. `--if-balance-over <APE>` requires the selected wallet balance to be strictly greater than the amount, while `--if-balance-under <APE>` requires it to be strictly lower. `script watch` does not launch another copy while the previous `custom_script` process group recorded in local state is still alive. When a bot exits with a known play still `pending`, the watcher relaunches the same argv in resume mode and bypasses balance gates only for that checkpointed continuation; fresh runs remain gated and reconciliation never authorizes a replacement wager. Watch state records the next expected attempt and wake delay, and each attempt/status line prints a cyan local timestamp before the message.

### Resilient transaction retry

`--resilient` keeps the same game/action payload alive across explicitly retryable failures. The schedules are hard-coded in `lib/tx-resilience.js`:

- Generic transient errors and reverted receipts wait `30s`, `1m`, `2m`, `5m`, `10m` six times, then `1h` seven times before exiting (17 retries over `8h08m30s`).
- Network/DNS outages, allowlisted contract guards, propagated RNG/VRF failures, out-of-gas errors, and RPC-node errors wait `3m`, `7m`, `10m` five times, `30m` ten times, then `1h` eighteen times before exiting (35 retries over exactly 24 hours).
- The contract-guard allowlist is `PRICE TOO LOW, PvH GAMES PAUSED`, `All Games Paused`, and `Paused`. Other deterministic contract reverts remain non-retryable unless they match the RNG/VRF or out-of-gas classifications.

Each retry prints the error category, the sanitized contract/node message, the wait period, and the next local timestamp in `YYYY-MMM-DD HH:mm:ss±ZZZZ` form. JSON bot logs retain ISO UTC timestamps. Once a transaction hash exists, a confirmation timeout is returned as pending rather than broadcasting the action again.

With `--resilient`, wallet balance checks in bots, `play`, and `bet` keep the current run open and use the infrastructure schedule after the short read retries are exhausted. Temporary HTTP failures include 408, 429, and server errors such as 500, 502, 503, and 504. Responses requiring a configuration, capability, or access change, such as 401, 501, and 505, exit the read without a resilience wait.

Stateful games treat a delayed VRF callback as an outstanding game to reconcile, not as a failed action. After the initial two-minute polling window, `--resilient` checks the same game ID with the infrastructure backoff schedule and repeats the final one-hour interval for as long as the confirmed game remains pending. It never replaces the wager or action. Each notice reports the total wait, transaction, game contract, VRF coordinator/consumer, and request ID when those identifiers are available from the receipt. When the on-chain state becomes actionable, play resumes at the interrupted decision point. Without `--resilient`, the command exits with the same diagnostic and an explicit resume command.

Use `apechurch-cli games` or `apechurch-cli game <name>` to see the current alias set in the terminal.

For split games (including slots), `--split <count>` sets the number of
independent attempts. `--bet-split <APE>` sets exact APE per attempt and
uses the maximum supported count that fits the transaction wager budget.
For example, `apechurch-cli play dino-dough 23 --bet-split 4` wagers 20 APE
across five spins, leaving 3 APE unspent before fees. Slot machines also
accept the deprecated alias `--spin`. Native exact-stake batching conflicts
with `--split`, `--survive`, `--bonus`, and positional attempt counts.
Scrap Forge accepts an explicit forge count with its exact denomination.
For Blocks with `--survive`, use `--loop`: the budget instead funds whole
survival games at the exact stake, preserving their internal steps.

For single-game stateless calls, `--bet-split` requires `--loop` and treats
the amount as a total session wager budget. For example,
`apechurch-cli play roulette 23 --bet-split 4 --bet RED --loop` plays at
most five separate 4-APE games and leaves 3 APE unwagered. Safety controls
can stop earlier; winnings do not refill the wager budget, and fees/gas
require additional funds. Each Bear-A-Dice game retains its own internal
`--survive` steps. Dynamic bet strategies conflict with this fixed stake;
stateful games do not accept it. See the
[command reference](./docs/COMMAND_REFERENCE.md#bet).

`apechurch-cli game <name> --paytable` inspects payouts without starting a game. Terminal output is tabular; `--json` returns the same data for automation. Every result includes the resolved values of all parameters that can change that game's paytable and the overall `min_multiplier` and `max_multiplier`. The command reuses the same fixed defaults as `play`; when no fixed default exists, the error names the required option. For split games, `--split 1` enumerates the paytable when the underlying outcomes are static, while a split greater than one reports only the overall bounds. Games with dynamic or otherwise non-enumerable payout sets also report only their bounds. A bound is `null` when public contract data cannot determine it safely.

## For AI Agents

All commands support `--json` for machine-readable output:

```bash
apechurch-cli status --json
apechurch-cli play --auto --json
apechurch-cli play --loop --json
apechurch-cli wallet download 0x1234...abcd --json
apechurch-cli history 0x1234...abcd --breakdown --json
apechurch-cli scoreboard 0x1234...abcd --json
```

Use `--color` to force ANSI color in plain output when piping or redirecting. JSON output remains uncolored.

See [SKILL.md](./SKILL.md) for complete agent documentation.
Maintainer and deep-dive docs live under `docs/README.md` in the repo.

## Requirements

- Node.js >= 18
- APE on ApeChain (gas + wagers)

## Links

- **Website:** https://ape.church
- **Games:** https://ape.church/games
- **Bridge APE:** https://relay.link/bridge/apechain
- **GitHub:** https://github.com/ape-church/agent-skills

## License

ISC

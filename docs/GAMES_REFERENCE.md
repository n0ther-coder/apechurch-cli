# Games Reference

> Summary: Comparison-first guide for every supported game, plus a compact appendix for public Ape Church games not yet exposed by this CLI. Keeps syntax and high-signal RTP/volatility notes in one place, while deeper mechanics and verification trails live under `docs/verification/`.

Compact syntax and comparison notes for all Ape Church CLI games.

The CLI currently implements 28 playable games. Of those, 21 are ABI-verified and marked with `✔︎`. `Blizzard Blitz`, `Dojo Drop`, `Gimboz of the Galaxy`, `Reel Pirates`, `Scrap Forge`, `Scrap Magnet`, and `Scrap Crusher` are in the ABI verification backlog. Wallet history tracks 30 distinct Ape Church games by also including history-only coverage for `Rico's Revenge` and `Cult Quest`.

Treat published running RTP values as observed snapshots, not guaranteed long-run returns. For ABI-backed tuple layouts, payout matrices, and maintainer-facing verification evidence, follow the per-game links in `docs/verification/`. For compact exact outcome distributions meant to help choose variants, see [docs/analytics/README.md](./analytics/README.md).

The `✔︎` marker means this repo has locally verified the game's ABI-facing behavior against verified on-chain contract data. Supported games without the symbol are still playable in the CLI, but they have not yet been promoted to `ABI verified`; see [ABI_VERIFICATION.md](./ABI_VERIFICATION.md) for the maintainer checklist.

---

## Quick Reference

Ordering: alphabetical by game title.

| Game | Positional Syntax | Flag Syntax | Aliases |
|------|------------------|-------------|---------|
| ApeStrong ✔︎ | `play ape-strong <amt> --cover <cover>` | `--game ape-strong --amount X --cover Y` | `apestrong`, `strong` |
| Baccarat ✔︎ | `play baccarat <amt> <bet>` | `--game baccarat --amount X --bet Y` | - |
| Bear-A-Dice ✔︎ | `play bear-dice <amt>` | `--game bear-dice --amount X --risk Y --survive Z` | `bear`, `dice` |
| Blackjack ✔︎ | `blackjack <amt>` | `blackjack <amt> --side X --auto best` | `bj` |
| Gimboz of the Galaxy | `play gimboz-galaxy <amt> [<split>]` | `--game gimboz-galaxy --amount X [--split Y \| --bet-split Z \| --bonus]` | `gimbozgalaxy`, `galaxy` |
| Blizzard Blitz | `play blizzard-blitz <amt> [<split>]` | `--game blizzard-blitz --amount X [--split Y \| --bet-split Z \| --bonus]` | `blizzardblitz`, `blizzard` |
| Blocks ✔︎ | `play blocks <amt> <risk> <survive>` | `--game blocks --amount X --risk Y --grid 2x2\|3x3\|4x4 [--split Z \| --survive Z]` | - |
| Bubblegum Heist ✔︎ | `play bubblegum-heist <amt> <split>` | `--game bubblegum-heist --amount X --split Y` | `bubblegumheist`, `bubblegum`, `heist` |
| Cash Dash ✔︎ | `cash-dash <amt>` | `cash-dash <amt> --auto --cashout-after N` | `cashdash`, `dash` |
| Cosmic Plinko ✔︎ | `play cosmic-plinko <amt> <risk> <split>` | `--game cosmic-plinko --amount X --risk Y --split Z` | `cosmic` |
| Dino Dough ✔︎ | `play dino-dough <amt> <split>` | `--game dino-dough --amount X --split Y` | `dinodough`, `dino` |
| Dojo Drop | `play dojo-drop <amt> [<split>]` | `--game dojo-drop --amount X --split Y` | `dojodrop`, `dojo` |
| Geez Diggerz ✔︎ | `play geez-diggerz <amt> <split>` | `--game geez-diggerz --amount X --split Y` | `geezdiggerz`, `geez`, `diggerz` |
| Gimboz Smash ✔︎ | `play gimboz-smash <amt> <range>` | `--game gimboz-smash --amount X --range Y` or `--cover N` | `gimbozsmash`, `smash` |
| Glyde or Crash ✔︎ | `play glyde-or-crash <amt> <multiplier>` | `--game glyde-or-crash --amount X --cutoff Y` | `glyde`, `glyde-crash`, `glydecrash`, `speed-crash`, `speedcrash`, `crash` |
| Hi-Lo Nebula ✔︎ | `hi-lo-nebula <amt>` | `hi-lo-nebula <amt> --auto best --loop` | `hilonebula`, `hilo`, `nebula` |
| Jungle Plinko ✔︎ | `play jungle-plinko <amt> <risk> <split>` | `--game jungle-plinko --amount X --risk Y --split Z` | `jungleplinko`, `jungle` |
| Keno ✔︎ | `play keno <amt>` | `--game keno --amount X --picks Y --numbers Z` | - |
| Monkey Match ✔︎ | `play monkey-match <amt>` | `--game monkey-match --amount X --risk Y` | `monkeymatch`, `monkey` |
| Primes ✔︎ | `play primes <amt> <risk> <split>` | `--game primes --amount X --risk Y --split Z` | - |
| Reel Pirates | `play reel-pirates <amt> <split>` | `--game reel-pirates --amount X --split Y` | `reelpirates`, `pirates`, `reel` |
| Roulette ✔︎ | `play roulette <amt> <bet>` | `--game roulette --amount X --bet Y` | - |
| Scrap Forge | `play scrap-forge <amt> [<count>]` | `--game scrap-forge --bet X --forges Y` | `scrapforge`, `forge` |
| Scrap Magnet | `play scrap-magnet <amt> [<count>]` | `--game scrap-magnet --bet X --drops Y` | `scrapmagnet`, `magnet` |
| Scrap Crusher | `play scrap-crusher <amt> [<count>]` | `--game scrap-crusher --bet X --spins Y` | `scrapcrusher`, `crusher` |
| Speed Keno ✔︎ | `play speed-keno <amt>` | `--game speed-keno --amount X --picks Y --split Z` | `speedkeno`, `skeno`, `speed` |
| Sushi Showdown ✔︎ | `play sushi-showdown <amt> <split>` | `--game sushi-showdown --amount X --split Y` | `sushishowdown`, `sushi` |
| Video Poker ✔︎ / Gimboz Poker | `video-poker <amt>` | `video-poker <amt> --auto best` | `vp` |

## Grammar Conventions

This reference uses compact BNF with semantic constraints in comments:

```bnf
<ape> ::= <number>                 ; decimal APE amount; value > 0
<integer> ::= ...                  ; base-10 integer token parsed by the CLI
```

For list-like arguments such as `--numbers`, the entire value must be one CLI token:

```bash
apechurch-cli play keno 10 --numbers 1,7,13,25,40
```

Not:

```bash
apechurch-cli play keno 10 --numbers 1 7 13 25 40
```

---

## Fee Conventions

- `wager` in this guide means the intended buy-in, not necessarily the full `tx.value` sent on-chain.
- Many games add a separate VRF / RNG fee on top of the wager; the CLI auto-reads and adds that amount for you.
- Some games also apply percentage fees to the post-VRF buy-in, or bake their commission into the payout table instead of charging a second explicit tx surcharge.

---

## Accepted Wagers

For simple `play` games, the CLI accepts any positive APE amount that can be parsed and funded by the current wallet. There is no shared fixed-denomination whitelist for those games. In loop mode, the built-in strategy presets still default to a `1 APE` floor unless you override strategy settings. The main exceptions are `video-poker`, which is fixed-denomination, and `blackjack`, which separates the main bet from optional side exposure.

`--bet-split <APE>` fixes the exact wager per independent attempt. Native
split games derive a count within the transaction budget and contract limit:
`play dino-dough 23 --bet-split 4` wagers 20 APE over five spins and leaves
3 APE unspent. Slot machines also accept the deprecated alias `--spin`.
Native batching rejects `--split`, `--survive`, `--bonus`, and positional
attempt counts. Scrap Forge, Scrap Magnet and Scrap Crusher accept a
denomination with an explicit paid attempt count. Blocks with explicit
`--survive` instead requires `--loop` and funds independent whole survival
games from a total session budget, retaining their internal steps.

Single-game stateless calls require `--loop` and consume a total session
wager budget: `play roulette 23 --bet-split 4 --bet RED --loop` allows at most
five separate 4-APE games. Safety controls can stop earlier; payouts do not
refill the budget. Bear-A-Dice retains its internal `--survive` steps inside
each game. An exact single-game quota is not reduced by balance caps or
changed by dynamic betting strategies. Fees/gas need additional funds;
stateful games do not accept the option. See the
[command reference](./COMMAND_REFERENCE.md#bet) for sizing and validation.

Ordering: alphabetical by game title.

| Game | Accepted Main Bet | Min / Floor | Max / Cap | Fee Model | Notes |
|------|-------------------|-------------|-----------|------------|-------|
| ApeStrong ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF + live `2.2%` platform fee | Single total wager |
| Baccarat ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF; `BANKER` commission is baked into the `1.95x` payout | Numbered legs supply weights or an implicit wager. Read the live minimum with `game baccarat --limits` |
| Bear-A-Dice ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | VRF scales with rolls + `2%` platform fee | Single total wager; volatility comes from risk and rolls |
| Blackjack ✔︎ | Any positive APE main bet | Main bet must be `> 0`; `--side` must be `>= 0` | No explicit CLI max besides wallet balance and `--max-bet` in loop mode | Action-based VRF; `double` / `split` / `insurance` are extra stakes, not fees | `double` and `split` each add another initial-bet-sized stake; `insurance` costs half the initial bet |
| Blocks ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | VRF scales with `runs × grid tiles` | `--split 1-5` divides the wager across independent rolls; `--survive 1-5` compounds the full payout and zeroes it on any dead roll |
| Bubblegum Heist ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF + `2%` platform fee | Total wager is split across `1-15` spins |
| Cash Dash ✔︎ | Any positive APE amount | CLI accepts `> 0` | No explicit CLI max besides wallet balance and contract-side liquidity constraints | VRF on start and each guess + live `2.5%` platform fee on each compounded row wager | `cashOut()` is non-payable; continuing registers the current cashout as the next wager |
| Cosmic Plinko ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF | Total wager is split across `1-30` balls |
| Dino Dough ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF + `2%` platform fee | Total wager is split across `1-15` spins |
| Geez Diggerz ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF + `2%` platform fee | Total wager is split across `1-15` spins |
| Gimboz Smash ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF | Single total wager across one or two inclusive target intervals; total covered numbers must stay within `1-95` |
| Glyde or Crash ✔︎ | Any positive APE amount | Public UI and CLI practice floor at `1 APE`; target must be `>= 1.01x` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF + live `2.8%` platform fee | Single total wager; target multiplier must be within `1.01x .. 10000x` |
| Hi-Lo Nebula ✔︎ | Any positive APE amount | CLI accepts `> 0` | No explicit CLI max besides wallet balance and contract-side liquidity constraints | VRF on start and each guess + `2.5%` platform + `0.5%` jackpot fee | `cashOut()` is non-payable |
| Jungle Plinko ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | VRF scales with balls | Total wager is split across `1-100` balls |
| Keno ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF | Single total wager |
| Monkey Match ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF + live `2%` platform fee | Single total wager |
| Primes ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | VRF scales with runs + live `2%` platform fee | Total wager is split across `1-20` runs |
| Reel Pirates | At least `2.5 APE` per spin | `total wager >= spins * 2.5 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | VRF scales with paid base spins + `EXECUTOR_FEE()` per spin | Total wager is split across `1-15` base spins |
| Roulette ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static live RNG fee; house edge is in the payout multipliers | Total wager is split evenly across comma-separated bets |
| Scrap Crusher | 2.5, 5, 10, 25, 50, or 100 APE per paid spin | 2.5 APE base wager | 2,000 APE base wager at the documented live cap | Live VRF, executor and sender gas above the wager. The 3.2% platform fee comes from within the wager. | 1–20 paid spins at a fixed stake |
| Speed Keno ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | VRF scales with batched games | Total wager is split across `1-20` batched games |
| Sushi Showdown ✔︎ | Any positive APE amount | CLI accepts `> 0`; strategy auto-sizing usually floors at `1 APE` | No explicit CLI max besides wallet balance, `--max-bet`, and any contract-side limits | Static VRF + `2%` platform fee | Total wager is split across `1-15` spins |
| Video Poker ✔︎ / Gimboz Poker | Fixed denominations only | Fixed list: `10`, `25`, `50`, `100`, `250`, `400 APE` | Fixed max `400 APE` | Separate start / redraw VRF; stand-pat redraw is free | Loop mode rounds to the closest affordable valid denomination; jackpot eligibility requires `400 APE` |

---

Ordering for supported game sections below: alphabetical by game title.

## ApeStrong ✔︎

**Type:** Dice / Limbo
**Contract:** `0x0717330c1a9e269a0e034aBB101c8d32Ac0e9600`
**Aliases:** `apestrong`, `strong`
**ABI verified:** `true`
**Verification notes:** [APESTRONG_CONTRACT.md](./verification/APESTRONG_CONTRACT.md)
**Analytics:** [APESTRONG_ANALYTICS.md](./analytics/APESTRONG_ANALYTICS.md)

Range-based one-word VRF game. You choose a win probability cover `5-95`; the contract wins on `winningNumber < range` and settles from a live payout table rather than a closed-form multiplier.

**Command:** `apechurch-cli play ape-strong <amount> --cover <cover>`

```bnf
<amount> ::= <ape>
<cover> ::= <integer>              ; 5 <= value <= 95
```

**Compare:**
- Exact RTP: `97.38% - 97.50%` across the supported range surface.
- Max supported multiplier: `19.5x` at `range 5`.
- Operational note: `range 50` is the clean coin-flip baseline; `range 75` and `95` are slightly below the usual `97.5 / range` table due to live payout exceptions.
- ApeStrong and Gimboz Smash are not identical across the whole shared surface: at `75`, ApeStrong is `1.2999x` / `97.4925%` RTP vs. Gimboz Smash `1.3x` / `97.5000%`; at `95`, ApeStrong is `1.025x` / `97.3750%` vs. Gimboz Smash `1.0263x` / `97.4985%`.

## Baccarat ✔︎

**Type:** Table
**Contract:** `0xB08C669dc0419151bA4e4920E80128802dB5497b`
**ABI verified:** `true`
**Verification notes:** [BACCARAT_CONTRACT.md](./verification/BACCARAT_CONTRACT.md)
**Analytics:** [BACCARAT_ANALYTICS.md](./analytics/BACCARAT_ANALYTICS.md)

Classic baccarat with contract-backed combined bets. You can play `PLAYER`, `BANKER`, or `TIE`, or combine one main side with an explicit `TIE` leg; `PLAYER` and `BANKER` together are not valid on-chain.

**Command** `apechurch-cli play baccarat [<amount>] [<bet>]`

```bnf
<bet> ::= "PLAYER" | "BANKER" | "TIE" | <numbered-bet>
<numbered-bet> ::= <parts> <side> [ <parts> <side> ]
<side> ::= "PLAYER" | "BANKER" | "TIE"
<parts> ::= <positive-decimal>
```

Numbered bets accept up to 18 decimal places per weight and at most one main
side and one TIE leg. Quote the payload when omitting the positional amount
or using `--bet`. The flag takes precedence over a positional bet.

```bash
apechurch-cli play baccarat "35 BANKER 5 TIE"
apechurch-cli play baccarat 100 "35 BANKER 5 TIE"
apechurch-cli play baccarat 150 "42 BANKER 10 TIE" --bet-split 50 --loop
apechurch-cli bet --game baccarat --bet "35 BANKER 5 TIE"
apechurch-cli game baccarat --paytable --bet "35 BANKER 5 TIE"
apechurch-cli game baccarat --limits --json
```

The first example infers 40 APE and allocates 35 to BANKER and 5 to TIE.
The second allocates 87.5 and 12.5 APE. With `--bet-split`, the explicit
amount or inferred sum supplies the budget. The third example plans up to
three 50-APE hands, with 50 × 42 / 52 on BANKER and 50 × 10 / 52 on TIE
before wei rounding. The residual wei goes to the larger fractional
remainder, with ties favoring the main side.

The CLI rejects a selected leg that rounds to zero. Gameplay also checks the
live per-hand total against the tracker minimum before submitting. The VRF
fee is additional. Use `play --validate-only` for offline allocation and
`game baccarat --limits --json` for the live minimum. A bare side with
`bet` or `--paytable` requires `--amount`.

**Compare:**
- Exact RTP: **`98.94%`** on `BANKER`, **`98.77%`** on `PLAYER`, `85.88%` on `TIE`.
- Max payout: `9x` on `TIE`.
- Operational note: `BANKER` remains the best-EV simple bet; combo-bet RTP is just the wager-weighted average of the chosen legs.

## Bear-A-Dice ✔︎

**Type:** Dice
**Contract:** `0x6a48A513A46955D8622C809Fce876d2f11142003`
**Aliases:** `bear`, `dice`
**ABI verified:** `true`
**Verification notes:** [BEAR_DICE_CONTRACT.md](./verification/BEAR_DICE_CONTRACT.md)
**Analytics:** [BEAR_DICE_ANALYTICS.md](./analytics/BEAR_DICE_ANALYTICS.md)

All-or-nothing compounded `2d6` survival game. You pick a risk level and `1-5` rolls; every safe sum compounds the payout, and the first losing sum zeroes the whole run.

**Command:** `apechurch-cli play bear-dice <amount> [--risk <0-4|Easy|Medium|Hard|Expert|Master>] [--survive <1-5>]`

```bnf
<amount> ::= <ape>
<risk> ::= <integer> | "Easy" | "Medium" | "Hard" | "Expert" | "Master"  ; 0 <= value <= 4
<survive> ::= <integer>            ; 1 <= value <= 5
```

**Compare:**
- Exact RTP surface: `97.25% - 97.94%` depending on risk and roll count.
- Max payout: from `1.830x` on Easy / 1 roll up to `1,847,949.193x` on Master / 5 rolls.
- Operational note: there is no cash-out path; higher rolls only buy tail risk.

## Blackjack ✔︎

**Type:** Cards
**Contract:** `0x03AC9d823cCc27df9F0981FD3975Ca6F13067Ed7`
**Aliases:** `bj`
**ABI verified:** `true`
**Verification notes:** [BLACKJACK_CONTRACT.md](./verification/BLACKJACK_CONTRACT.md)
**Analytics:** [BLACKJACK_ANALYTICS.md](./analytics/BLACKJACK_ANALYTICS.md)

Stateful blackjack with interactive actions, optional player-side exposure, and `--auto` support. This repo's promoted surface is based on the public production ABI, not an explorer-verified Solidity source. See [SKILL.md](../SKILL.md#blackjack-) for the user-facing action flow.

**Command:** `apechurch-cli blackjack <amount> [--side <ape>] [--auto [simple|best|max]] [--solver [simple|best|max]] [--solver-max-states <n>] [--solver-timeout-ms <ms>]`

```bnf
<amount> ::= <ape>
<side> ::= <number>                ; decimal APE amount; value >= 0
<auto-mode> ::= "simple" | "best" | "max"
<solver-max-states> ::= <integer>  ; positive exact-EV search cap; defaults 50000/150000
<solver-timeout-ms> ::= <integer>  ; positive exact-EV worker timeout; defaults 5000/30000
```

**Compare:**
- RTP references used by the repo: **`100.05%`** main-only model, `79.88%` player-side only, `82.02%` dealer-side only.
- Dealer rule: live H17; the dealer hits soft 17.
- Core payouts: natural blackjack `2.5x`, normal win `2.0x`, surrender refund `0.5x`.
- `--solver-max-states` and `--solver-timeout-ms` apply to exact-EV modes in both auto and manual-solver flows: `best` defaults to `50000` states / `5000` ms, and `max` defaults to `150000` states / `30000` ms. The worker falls back to simple mode when either guard trips.
- `--solver [simple|best|max]` applies the same decision engines in manual mode without sending actions; `best` and `max` show both the worker decision and the simple decision.
- Operational note: the main game remains a statistical model; the note file now holds the full action-cost and state-layout trail.

**On-chain H17 evidence:**

These recent completed games were read through `getGameInfo(gameId)` on the live Blackjack contract. Each dealer hand reached `6 + A = soft 17` and then drew another card, confirming that the dealer hits soft 17. Use [ApeScan readContract](https://apescan.io/address/0x03AC9d823cCc27df9F0981FD3975Ca6F13067Ed7#readContract) with the listed game id to reproduce the state.

| Game ID | Completed At (CEST) | Dealer Cards | Evidence |
|---------|---------------------|--------------|----------|
| [99510688323277774808189985470574577974425351704928502458537662926535820065335](https://apescan.io/address/0x03AC9d823cCc27df9F0981FD3975Ca6F13067Ed7#readContract) | `2026-05-12 16:16:24` | `6s, As, 3d` | `6 + A` soft 17, then hit `3` for soft 20 |
| [77812801484122263968586016604514782848730548159477039383535570773428865502168](https://apescan.io/address/0x03AC9d823cCc27df9F0981FD3975Ca6F13067Ed7#readContract) | `2026-05-12 05:56:56` | `6c, Ac, Ad` | `6 + A` soft 17, then hit `A` for soft 18 |
| [3684004821532526616751431729648887116381896381839973536604235964900052479437](https://apescan.io/address/0x03AC9d823cCc27df9F0981FD3975Ca6F13067Ed7#readContract) | `2026-05-12 05:55:31` | `6d, Ac, 3s` | `6 + A` soft 17, then hit `3` for soft 20 |

## Blocks ✔︎

**Type:** Board / VRF
**Contract:** `0x74D430c8e705eBB8EF0BA05bfDe54E901410a288`
**ABI verified:** `true`
**Verification notes:** [BLOCKS_CONTRACT.md](./verification/BLOCKS_CONTRACT.md)
**Analytics:** [BLOCKS_ANALYTICS.md](./analytics/BLOCKS_ANALYTICS.md)

Multi-roll max-of-a-kind game with a selectable `2x2`, `3x3`, or `4x4` board. The payout depends only on the largest same-color count, not on tile adjacency. `--split` divides the wager across independent rolls and sums their payouts; `--survive` carries and compounds the full payout, so any dead count ends the whole game at `0x`.

**Command:** `apechurch-cli play blocks <amount> <risk> <survive>` or `apechurch-cli play blocks <amount> --risk <risk> [--grid <grid>] [--split <1-5> | --survive <1-5>]`

`--grid` accepts only the explicit strings `2x2`, `3x3`, and `4x4`; omitting it selects `3x3`. Numeric contract modes such as `0`, `1`, or `2` are rejected on the public CLI surface. `--split` and `--survive` are mutually exclusive; omitting both selects `--survive 1`.

```bnf
<amount> ::= <ape>
<risk> ::= <integer> | "Low" | "High"  ; value ∈ {0, 1}
<grid> ::= "2x2" | "3x3" | "4x4"     ; optional; default "3x3"
<split> ::= <integer>              ; 1 <= value <= 5; independent rolls
<survive> ::= <integer>            ; 1 <= value <= 5
```

**Compare:**

- Exact one-roll RTP: `2x2 = 97.69%` in both risks; `3x3 = 97.97% Low / 97.86% High`; `4x4 = 97.85% Low / 97.91% High`.
- Per-roll top payout: `2x2 = 12x Low / 51x High`; `3x3 = 2500x Low / 5000x High`; `4x4 = 25000x` in both risks.
- Survival thresholds (`Low / High`): `2x2 = 2 / 3`, `3x3 = 3 / 4`, and `4x4 = 5 / 6` matching tiles.
- Independent `--split` rolls use the same one-roll payout table and reduce variance as the count rises. Integer division can slightly reduce the aggregate payout relative to the total wager at wei precision. Compounding `--survive` RTP is the one-roll RTP raised to the roll count.
- Blocks has no cash-out path. See the analytics note for all `36` grid/risk/settlement variants.

## Bubblegum Heist ✔︎

**Type:** Slots
**Contract:** `0xB5Da735118e848130B92994Ee16377dB2AE31a4c`
**Aliases:** `bubblegumheist`, `bubblegum`, `heist`
**ABI verified:** `true`
**Verification notes:** [BUBBLEGUM_HEIST_CONTRACT.md](./verification/BUBBLEGUM_HEIST_CONTRACT.md)
**Analytics:** [BUBBLEGUM_HEIST_ANALYTICS.md](./analytics/BUBBLEGUM_HEIST_ANALYTICS.md)

Same slots ABI family as Dino Dough, but with a different live reel and paytable snapshot. The current contract has `5` symbol indexes per reel and a lower top line.

**Command:** `apechurch-cli play bubblegum-heist <amount> <spins>`

```bnf
<amount> ::= <ape>
<spins> ::= <integer>              ; 1 <= value <= 15; amount >= spins * 2.5 APE
```

**Compare:**
- Exact RTP: **`97.79962375%`** per spin.
- Max payout: `100x`.
- Operational note: lower ceiling than Dino, but still a contract-backed ordered slot rather than a generic three-of-a-kind toy model.

## Cash Dash ✔︎

**Type:** Stateful ladder / death-tile cash-out
**Contract:** `0xbcfA645D79F4ccF2B5448aC67309DCd15Bc94035`
**Aliases:** `cashdash`, `dash`
**ABI verified:** `true`
**Verification notes:** [CASH_DASH_CONTRACT.md](./verification/CASH_DASH_CONTRACT.md)
**Analytics:** [CASH_DASH_ANALYTICS.md](./analytics/CASH_DASH_ANALYTICS.md)

Stateful row-by-row tile ladder. Starting a run places the first tile guess immediately. Each resolved safe row compounds the current cashout value; the next `makeGuess` registers that cashout value as the next wager. A death tile ends the run with zero payout, while `cashOut()` settles the current cashout after any resolved safe row.

**Command:** `apechurch-cli cash-dash <amount> [--tile <tile>] [--auto [simple|best]] [--cashout-after <rows>] [--solver] [--loop]`

```bnf
<amount> ::= <ape>
<tile> ::= "random" | <integer>       ; opening tile 1-7, later rows use the active row size
<auto-mode> ::= "simple" | "best"
```

**Compare:**
- Verified row payouts by tile count: `7 -> 1.10x`, `6 -> 1.15x`, `5 -> 1.20x`, `4 -> 1.28x`, `3 -> 1.44x`, `2 -> 1.92x`.
- Seed `0` row order starts `7, 6, 5, 4, 3`, then repeats, with every 20th resolved row using `2` tiles.
- Manual starts without `--tile` render the opening row and prompt for the first guess before sending `play`; auto/JSON starts use tile `1` unless `--tile` is supplied.
- The full board renders newest rows first, with 💵 for selected safe tiles and 💀 for revealed death tiles.
- `--auto` defaults to cashing out after the first safe row; `--cashout-after N` intentionally targets deeper rows.
- `--auto best` and `--solver` treat continuation as negative-EV once a cashout is available, while still honoring `--cashout-after` as an explicit risk target.
- Operational note: whole-run RTP is policy-dependent because the player can cash out after any safe row.

## Cosmic Plinko ✔︎

**Type:** Plinko
**Contract:** `0x674Bd91adb41897fA780386E610168afBB05e694`
**Aliases:** `cosmic`
**ABI verified:** `true`
**Verification notes:** [COSMIC_PLINKO_CONTRACT.md](./verification/COSMIC_PLINKO_CONTRACT.md)
**Analytics:** [COSMIC_PLINKO_ANALYTICS.md](./analytics/COSMIC_PLINKO_ANALYTICS.md)

Asymmetric weighted-bucket Plinko with a narrower risk range than Jungle. Ball count `1-30` mainly changes variance; the exact EV surface is risk-driven.

**Command:** `apechurch-cli play cosmic-plinko <amount> <risk> <split>`

```bnf
<amount> ::= <ape>
<risk> ::= <integer> | "Low" | "Modest" | "High"  ; 0 <= value <= 2
<split> ::= <integer>              ; 1 <= value <= 30
```

**Compare:**
- Exact RTP by risk: **`97.73%`**, **`97.76%`**, **`97.80%`**.
- Top multipliers: `50x`, `100x`, `250x`.
- Operational note: `risk 2` (`High`) has the best exact RTP and the highest tail risk.

## Dino Dough ✔︎

**Type:** Slots
**Contract:** `0x9ebb4Df257B971582BAf096b62CA41DE7723F3CB`
**Aliases:** `dinodough`, `dino`
**ABI verified:** `true`
**Verification notes:** [DINO_DOUGH_CONTRACT.md](./verification/DINO_DOUGH_CONTRACT.md)
**Analytics:** [DINO_DOUGH_ANALYTICS.md](./analytics/DINO_DOUGH_ANALYTICS.md)

Verified ordered `3`-reel slot with `6` live symbol indexes per reel and `1-15` spins per tx. Spin count only changes floor-division dust against the buy-in; the contract-backed per-spin EV is fixed by the live reel tables and ordered payout matrix.

**Command:** `apechurch-cli play dino-dough <amount> <spins>`

```bnf
<amount> ::= <ape>
<spins> ::= <integer>              ; 1 <= value <= 15
```

**Compare:**
- Exact RTP: **`97.89751366817333%`** per spin.
- Max payout: `333x`.
- Operational note: much deeper ordered paytable than the public crop suggests; use the analytics note for the full ordered triple matrix.

## Gimboz of the Galaxy

**Type:** Slots / Count-anywhere Warp cascades and bonus rounds
**Contract:** `0x1AC78E6a153DeEd1b8dB67b9813991651D53E3a6`
**Aliases:** `gimbozgalaxy`, `galaxy`
**ABI verified:** `false`
**Evidence:** [contract and tutorial discrepancies](verification/GIMBOZ_GALAXY_CONTRACT.md),
[component paytable, reel frequencies and analytics](analytics/GIMBOZ_GALAXY_ANALYTICS.md).

The base board is 6 × 5; seven ordinary symbols anywhere can pay and
cascade. Four remaining Black Holes wipe/refill within the same spin.
Base Warp resets per purchased spin; reaching 100 triggers three free spins
on 8 × 5. The bonus meter accumulates to 300 for one +3 extension, at most
six free spins. The wipe charges only ordinary tiles, excluding Black Holes.

```bnf
<game> ::= "gimboz-galaxy" | "gimbozgalaxy" | "galaxy"
<base> ::= "play" <game> <ape> [ <split> | "--split" <split> | "--spin" <ape> | "--bet-split" <ape> ] <galaxy-play-option>*
<bonus> ::= "play" <game> <ape> "--bonus" <galaxy-play-option>*
<galaxy-play-option> ::= <play-shared-option> | "--timeout" <integer> | "--x-gameId" <uint256> | "--x-ref" <address> | "--x-userRandomWord" <bytes32>
<split> ::= <integer> ; 1 ≤ value ≤ 10; default 10
<ape> ::= <positive-decimal> ; at most 18 decimal places
; base wager ≥ 3 APE × split; duplicate named/positional counts must agree
; exact stake ≥ 3 APE; maximizes count ≤ 10 within budget; remainder unspent
; --spin is deprecated. Use --bet-split for an exact stake without explicit counts.
; --bonus: full purchase ≥ 100 APE, encoded count 1, reference amount ⁄ 17
; --bonus rejects counts and exact-stake options; fees and gas additional
```

`bet --game galaxy --amount <ape>` accepts the same named game options.
`game galaxy --paytable [--amount <ape>]` accepts `--split`, deprecated `--spin`,
`--bet-split` or `--bonus`, and optional `--json`. Standard loop, stop,
bet-strategy, bankroll, retry, timeout and expert controls use the
[shared command grammar](COMMAND_REFERENCE.md).

```bash
apechurch-cli play galaxy 30 --split 10 --validate-only --json
apechurch-cli play gimbozgalaxy 25 --bet-split 4 --validate-only --json
apechurch-cli play gimboz-galaxy 170 --bonus --validate-only --json
apechurch-cli game galaxy --paytable --bonus --json
```

A synthetic 170 APE bonus purchase has a 10 APE reference stake; the full
170 APE remains the wager for payout ratios and PnL. Fees use
`getVRFFee(550000 + 200000 × encoded count)` plus
`EXECUTOR_FEE() × encoded count`, with receipt gas separate. Optional replay
returns exact offsets and actual bonus-spin counts. No numerical exact RTP,
complete outcome distribution or overall maximum is claimed.

## Blizzard Blitz

**Type:** Slots / Match-anywhere cascades and bonus rounds
**Contract:** `0x64b27c1c69559A795C98958614398dD7195AE1B8`
**Aliases:** `blizzardblitz`, `blizzard`
**ABI verified:** `false`
**Evidence:** [contract](verification/BLIZZARD_BLITZ_CONTRACT.md),
[analytics and symbol table](analytics/BLIZZARD_BLITZ_ANALYTICS.md).

Seven ordinary symbols anywhere on a 5 × 5 grid can pay; winning symbols
cascade. Five scatters advertise five free spins. Bonus chests double a
spin multiplier, advertised up to 4,096×; this is not a verified whole-game cap.

```bnf
<game> ::= "blizzard-blitz" | "blizzardblitz" | "blizzard"
<base> ::= "play" <game> <ape> [ <split> | "--split" <split> | "--bet-split" <ape> | "--spin" <ape> ]
<bonus> ::= "play" <game> <ape> "--bonus"
<split> ::= <integer> ; 1 ≤ value ≤ 20; default 10
; base total ≥ 2.5 APE × split
; --bet-split sets exact APE per paid spin, maximizes count within budget/limit,
; and leaves unused budget unspent; it rejects explicit counts
; --bonus buys one five-free-spin round for amount ≥ 100 APE,
; reference stake = amount / 32; rejects --split, exact-stake flags and positional counts
; --spin is deprecated
; normal loop/stop/bet-strategy, timeout, retry, JSON and expert controls apply
```

```bash
apechurch-cli play blizzard 25 --split 10 --validate-only --json
apechurch-cli play blizzardblitz 23 --bet-split 4 --validate-only --json
apechurch-cli play blizzard 100 --bonus --validate-only --json
apechurch-cli bet --game blizzard --amount 25 --split 10
apechurch-cli game blizzard --paytable --bonus --json
```

Fees: live `getVRFFee(550000 + 200000 × encoded spins)` plus
`EXECUTOR_FEE() × encoded spins`, with actual gas accounted separately.
A bonus purchase encodes one spin for fees, with the full purchase cost
as wager; loop limits and gross payout ratios use that cost. All settlement
values and optional reel-offset detail come from the contract. No exact
RTP, full outcome probabilities or overall maximum are asserted.
`--paytable` separates visible symbol awards from whole-game bounds.

## Dojo Drop

**Type:** Slots / Block destruction
**Contract:** `0x914d11f805586dF8Ed440Fe23dcdce929965FBb1`
**Aliases:** `dojodrop`, `dojo`
**ABI verified:** `false`
**Contract notes:** [DOJO_DROP_CONTRACT.md](./verification/DOJO_DROP_CONTRACT.md)
**Analytics:** [DOJO_DROP_ANALYTICS.md](./analytics/DOJO_DROP_ANALYTICS.md)

Blades attack a five-column wall. Broken blocks pay gross prizes; cleared
columns unlock multiplying chests. Three Lucky Cats trigger four bonus drops
on a fresh copy of the same wall, with damage carried between bonus drops.
Results and replay masks are read from the contract.

```bnf
<game> ::= "dojo-drop" | "dojodrop" | "dojo"
<command> ::= "play" <game> <amount> [ <split> | "--split" <split> | "--bet-split" <ape> | "--spin" <ape> ]
<bet> ::= "bet" "--game" <game> "--amount" <ape> [ "--split" <split> | "--bet-split" <ape> | "--spin" <ape> ]
<table> ::= "game" <game> "--paytable" [ "--amount" <ape> ] [ "--split" <split> | "--bet-split" <ape> | "--spin" <ape> ] [ "--json" ]
<amount> ::= <ape>              ; total wager >= 2.5 APE × split
<split> ::= <integer>           ; 1 <= value <= 15; default 15
; --split <split> is the named count form; --bet-split <ape> sets APE per spin
; --bet-split rejects explicit counts and leaves unused budget unspent
; --spin is deprecated
; conflicting counts, malformed counts, and insufficient totals are errors
; standard loop/stop/bet-strategy, retry, timeout, JSON and expert controls apply
; bonus drops are automatic; no separate bonus-buy option
```

```bash
apechurch-cli play dojo-drop 25 --split 10 --validate-only --json
apechurch-cli game dojo --paytable --split 1
apechurch-cli play dojo-drop 5 --split 2 --json
```

VRF uses `500000 + 150000 × split` callback gas; the live executor fee is added
per paid spin. Bonus drops are included in the paid-spin result. Wager and
gross payout remain separate from VRF, executor and transaction gas costs.
The dated public configuration has a `1,000x` gross cap per paid spin;
`--paytable` reports that bound without enumerating outcomes. Theoretical RTP
and exact outcome probabilities remain unverified. The live `getGameConfig`
can be read through the replay adapter; checked-in bounds are a snapshot.

## Geez Diggerz ✔︎

**Type:** Slots
**Contract:** `0xB02b13Adb8eAaFe1F41ec942612C4a4862b74d1D`
**Aliases:** `geezdiggerz`, `geez`, `diggerz`
**ABI verified:** `true`
**Verification notes:** [GEEZ_DIGGERZ_CONTRACT.md](./verification/GEEZ_DIGGERZ_CONTRACT.md)
**Analytics:** [GEEZ_DIGGERZ_ANALYTICS.md](./analytics/GEEZ_DIGGERZ_ANALYTICS.md)

Verified ordered `3`-reel slot with `6` live symbol indexes and the same cumulative `82`-stop reel table on all `3` reels. Spin count can be `1-15`; only floor-division dust changes across spin counts, not the contract-backed per-spin EV.

**Command:** `apechurch-cli play geez-diggerz <amount> <spins>`

```bnf
<amount> ::= <ape>
<spins> ::= <integer>              ; 1 <= value <= 15
```

**Compare:**
- Exact RTP: **`97.694552458612%`** per spin.
- Max payout: `50x`.
- Operational note: flatter, rebate-heavy paytable than the other promoted slots; positive payout is about `41.02%`, while net-profit outcomes are about `30.00%`.

## Gimboz Smash ✔︎

**Type:** Range / Target
**Contract:** `0x17e219844F25F3FED6E422DdaFfD2E6557eBCEd3`
**Aliases:** `gimbozsmash`, `smash`
**ABI verified:** `true`
**Verification notes:** [GIMBOZ_SMASH_CONTRACT.md](./verification/GIMBOZ_SMASH_CONTRACT.md)
**Analytics:** [GIMBOZ_SMASH_ANALYTICS.md](./analytics/GIMBOZ_SMASH_ANALYTICS.md)

Verified one-or-two-interval target game on a public `1-100` board. The CLI accepts human-facing inclusive intervals such as `20-80` or `1-20,81-100`, accepts randomized cover input via `--cover 50`, and also accepts outside-style input via `--out-range 45-50`, which it rewrites into explicit winning intervals before encoding the contract payload. Exact payout depends only on the total covered numbers across all declared intervals, not on where those intervals sit on the board.

**Command:** `apechurch-cli play gimboz-smash <amount> <range>`, `apechurch-cli play gimboz-smash <amount> --cover <cover>`, or `apechurch-cli play gimboz-smash <amount> --out-range <range>`

```bnf
<amount> ::= <ape>
<cover> ::= <integer>              ; 1 <= value <= 95
<range> ::= <target-range> | <target-range> "," <target-range>
<target-range> ::= <integer> "-" <integer>
; semantic constraint: every endpoint is within 1..100, each range is inclusive, and total covered numbers across all ranges is within 1..95
<out-range> ::= <target-range>
; semantic constraint: the excluded outside range is inclusive and must cover between 5 and 95 numbers
```

**Compare:**
- Exact RTP: `97.4918% - 97.50%` across every supported cover count.
- Max payout: `97.5x` when you cover exactly `1` number.
- Operational note: the live contract still stores winning intervals directly, so `--cover` and `--out-range` are CLI conveniences that rewrite into the explicit target ranges required by the contract. `--cover` chooses uniformly across every valid inside and outside placement for that cover count.
- ApeStrong and Gimboz Smash are not identical across the whole shared surface: at `75`, Gimboz Smash is `1.3x` / `97.5000%` RTP vs. ApeStrong `1.2999x` / `97.4925%`; at `95`, Gimboz Smash is `1.0263x` / `97.4985%` vs. ApeStrong `1.025x` / `97.3750%`.

## Glyde or Crash ✔︎

**Type:** Crash / Fixed target
**Contract:** `0x5b44ce34300d1b8d32b5a6119f192e3eda74e144`
**Aliases:** `glyde`, `glyde-crash`, `glydecrash`, `speed-crash`, `speedcrash`, `crash`
**ABI verified:** `true`
**Verification notes:** [GLYDE_OR_CRASH_CONTRACT.md](./verification/GLYDE_OR_CRASH_CONTRACT.md)
**Analytics:** [GLYDE_OR_CRASH_ANALYTICS.md](./analytics/GLYDE_OR_CRASH_ANALYTICS.md)

Verified fixed-target crash game. The player chooses a target multiplier, the contract reveals a final crash multiplier, and the wager wins only if `crashMultiplier >= targetMultiplier`. The public presets start at `1.5x`, but the verified contract and current numeric input surface allow `1.01x .. 10000x`.

**Command:** `apechurch-cli play glyde-or-crash <amount> <multiplier>` or `apechurch-cli bet --game glyde-or-crash --amount <amount> --cutoff <multiplier>`

```bnf
<amount> ::= <ape>
<multiplier> ::= <number> [ "x" ]
; semantic constraint: 1.01 <= value <= 10000 and at most 4 decimal places
```

**Compare:**
- Exact RTP surface: `96.01020424% - 97.00%` across the full supported target range.
- Max payout: `10000x`.
- Exact player win probability at target `T` is `floor(9_700_000_000 / T) / 1_000_000`, where `T` is the basis-point target multiplier from the verified contract.
- Operational note: many round-number presets (`2x`, `5x`, `10x`, `50x`, `100x`, `1000x`, `10000x`) land exactly on `97.00%` RTP, while arbitrary near-ceiling targets can quantize lower.
- Naming note: Ape Church public material also uses the spelling `Glyder or Crash`, but the verified contract name is `SpeedCrash`.

## Hi-Lo Nebula ✔︎

**Type:** Cards / Cash-out streak
**Contract:** `0xa67d5CD51028cAaa367eEFcE90a5eA0b71c6cBE2`
**Aliases:** `hilonebula`, `hilo`, `nebula`
**ABI verified:** `true`
**Verification notes:** [HI_LO_NEBULA_CONTRACT.md](./verification/HI_LO_NEBULA_CONTRACT.md)
**Analytics:** [HI_LO_NEBULA_ANALYTICS.md](./analytics/HI_LO_NEBULA_ANALYTICS.md)

Stateful sequential card-prediction game with explicit `HIGHER`, `LOWER`, `SAME`, and `CASHOUT` actions. The verified contract does **not** use a `52`-card deck: it samples only ranks `2..A` uniformly with replacement, so suits and deck depletion are not part of the on-chain model.

**Command:** `apechurch-cli hi-lo-nebula <amount> [--auto [simple|best|winston-ladder]] [--solver [simple|best|winston-ladder]] [--loop]`

```bnf
<amount> ::= <ape>
<auto-mode> ::= "simple" | "best" | "winston-ladder"
```

**Compare:**
- Public references still carried by the repo: `97.5%` calculated RTP and **`97.84%`** running RTP from the archived transparency snapshot.
- Verified mechanics: `play`, `makeGuess`, `cashOut`, live `getVRFFee`, verified `getGameInfo`, and a live `getJackpotAmount(betAmount)` getter.
- `--auto best` uses a VRF-aware net-EV continuation solver on the verified branch model, with the live jackpot share treated as the terminal bonus snapshot.
- `--auto winston-ladder` plays up to two on-chain games with the same initial bet, up to seven guesses per game, targeting net profit of half the opening bet, with recorded additional costs added to its gross cashout targets. Across two games its payout multiplier uses their combined wager.
- `--solver [mode]` enables manual `Suggested action` hints from any Hi-Lo auto mode and defaults to `best`.
- `--loop` now supports the common session stop conditions and betting strategies used by the other stateful games.
- Operational note: the repo now verifies the rank/paytable model exactly, but it still does **not** promote one closed-form whole-game RTP because the player can stop after any successful guess and the jackpot pool is live.

## Jungle Plinko ✔︎

**Type:** Plinko
**Contract:** `0x88683B2F9E765E5b1eC2745178354C70A03531Ce`
**Aliases:** `jungleplinko`, `jungle`
**ABI verified:** `true`
**Verification notes:** [JUNGLE_PLINKO_CONTRACT.md](./verification/JUNGLE_PLINKO_CONTRACT.md)
**Analytics:** [JUNGLE_PLINKO_ANALYTICS.md](./analytics/JUNGLE_PLINKO_ANALYTICS.md)

Weighted-bucket Plinko, not a peg-by-peg physics sim. Mode controls the bucket table; ball count mainly changes variance and the tiny floor-division dust from splitting the wager across `1-100` balls.

**Command:** `apechurch-cli play jungle-plinko <amount> <risk> <split>`

```bnf
<amount> ::= <ape>
<risk> ::= <integer> | "Low" | "Moderate" | "High" | "Degen" | "Ultra Degen"  ; 0 <= value <= 4
<split> ::= <integer>              ; 1 <= value <= 100
```

**Compare:**
- Exact RTP by risk: `97.94% - 98.00%`.
- Top multipliers: `2.2x`, `5x`, `15x`, `100x`, `1000x` from risk `0` to `4`.
- Operational note: more balls smooth variance, but risk is what changes the real payout surface.

## Keno ✔︎

**Type:** Keno
**Contract:** `0xc936D6691737afe5240975622f0597fA2d122FAd`
**ABI verified:** `true`
**Verification notes:** [KENO_CONTRACT.md](./verification/KENO_CONTRACT.md)
**Analytics:** [KENO_ANALYTICS.md](./analytics/KENO_ANALYTICS.md)

Classic `1-40` keno with `10` winning numbers drawn without replacement. Specific chosen numbers do not change exact EV; pick count is the only strategic lever.

**Command:** `apechurch-cli play keno <amount> [--picks <1-10>] [--numbers <list|random>]`

```bnf
<amount> ::= <ape>
<picks> ::= <integer>              ; 1 <= value <= 10
<numbers> ::= "random" | <keno-number> ( "," <keno-number> )*
<keno-number> ::= <integer>        ; 1 <= value <= 40
```

**Compare:**
- Exact RTP by pick count: `93.32% - 94.68%`.
- Max payout: `1,000,000x` on `10/10`.
- Operational note: `5 picks` is the best-EV lane; higher pick counts mainly buy variance and top-end exposure.

## Monkey Match ✔︎

**Type:** Matching
**Contract:** `0x59EBd3406b76DCc74102AFa2cA5284E9AAB6bA28`
**Aliases:** `monkeymatch`, `monkey`
**ABI verified:** `true`
**Verification notes:** [MONKEY_MATCH_CONTRACT.md](./verification/MONKEY_MATCH_CONTRACT.md)
**Analytics:** [MONKEY_MATCH_ANALYTICS.md](./analytics/MONKEY_MATCH_ANALYTICS.md)

Five independent monkey draws scored as multiplicity hands. There is no redraw or action tree; risk choice is the whole strategy surface.

**Command:** `apechurch-cli play monkey-match <amount> [--risk <0-1|Low|High>]`

```bnf
<amount> ::= <ape>
<risk> ::= <integer> | "Low" | "High"  ; value ∈ {0, 1}
```

**Compare:**
- Exact RTP: **`97.99%`** in Low, **`98.29%`** in High.
- Max payout: `50x` in both modes.
- Operational note: `risk 1` (`High`, on-chain mode `2`) has the better EV; `risk 0` (`Low`, on-chain mode `1`) is the lower-variance barrel mix.

## Primes ✔︎

**Type:** Number / VRF
**Contract:** `0xC1aCd12aA34dC33979871EF95c540D46A6566B4b`
**ABI verified:** `true`
**Verification notes:** [PRIMES_CONTRACT.md](./verification/PRIMES_CONTRACT.md)
**Analytics:** [PRIMES_ANALYTICS.md](./analytics/PRIMES_ANALYTICS.md)

Batched prime-or-zero number game. Risk controls the numeric range and fixed multipliers; run count only changes variance and floor-division dust.

**Command:** `apechurch-cli play primes <amount> <risk> <split>`

```bnf
<amount> ::= <ape>
<risk> ::= <integer> | "Easy" | "Medium" | "Hard" | "Extreme"  ; 0 <= value <= 3
<split> ::= <integer>              ; 1 <= value <= 20
```

**Compare:**
- Exact RTP: **`98.00%`** on Easy/Medium/Hard and **`98.04%`** on Extreme.
- Max fixed top payout: `500x` on Extreme via zero.
- Operational note: the transparency running RTP can sit above **`100%`**, but the contract-backed long-run surface is still the fixed risk table in the verification note.

## Scrap Forge

Slot with AMP Vault prizes. Aliases are `scrapforge` and `forge`. Use
`play forge 100 10` or `bet --game forge --bet 10 --forges 10` for ten
forges of 10 APE each. With a budget and no explicit count,
`--bet-split 10` buys as many whole forges as the budget and tier allow.
`--bet` is an alias for `--bet-split`. View the wager limits, component paytable,
quotes, ordered outcomes, Vault pulls and reveal evidence with `game forge`.
See the [Scrap Forge command grammar](COMMAND_REFERENCE.md#scrap-forge).

The official site accepts 10, 50, 100, 500 or 1,000 APE per forge. The
corresponding count maxima are 15, 15, 15, 8 and 4, with a round minimum of
10 APE and a maximum of 4,000 APE before randomness and gas. At each tier
the advertised AMP marginal is 1%. A hit opens Standard or Premium Vault
capsules. The official frontend's 96.3% model includes an assumed Vault
contribution of 9.0 percentage points.

The Lens quotes VRF at submission. Sender gas is additional. Public examples
route 2.5% to FeeReceiver from within the stake. Cash results account for
metal awards and delivered APE Vault prizes. NFT deliveries and listing
marks are reported separately. Loops stop when settlement is pending.

- ABI verified: false. [Contract and fee evidence](verification/SCRAP_FORGE_CONTRACT.md).
- [Material paytable, count limits and conditional statistics](analytics/SCRAP_FORGE_ANALYTICS.md).
- [Shared AMP Prize Vault](worlds/HV-MTL%20Scrapyard/README.md#amp-vault-and-pull-pass).

## Scrap Magnet

Scrapyard slot with aliases `scrapmagnet` and `magnet`. Each round uses
1–10 drops at one denomination. Stakes of 25, 50 and 75 APE select
Standard. Stakes of 250, 500 and 750 APE select Premium. The round wager
ranges from 25 to 7,500 APE, plus the live VRF fee and sender gas.

Use `play magnet 250 10` or `bet --game magnet --bet 25 --drops 10`
for ten drops at 25 APE. The total or per-drop stake alone selects one
drop. With a budget and per-drop stake, omitting the count buys the
maximum number of whole drops within the tier limit.

A direct grab awards one or more AMP Vault crates. A miss can pay scrap
cash and adds 20% of the stake to the active meter. A guaranteed crate
fires at 100 APE of Standard charge or 1,000 APE of Premium charge.
`game magnet --meter` shows both balances, their shortfalls, and the
contract's common expiry for the current play wallet. `--json` returns
the same values in structured form.

Use `game magnet --limits` for denominations, `--paytable` for exact
per-drop weights and modeled RTP, `--quote` for current VRF and
transaction value, and `--round <id>` for results and delivery status.
Cash PnL includes scrap and delivered APE prizes. The CLI records NFT
assets and marks separately. Pending settlement stops a loop.

- [Command grammar](COMMAND_REFERENCE.md#scrap-magnet)
- [Contract evidence and fees](verification/SCRAP_MAGNET_CONTRACT.md)
- [Drop odds, meter and RTP](analytics/SCRAP_MAGNET_ANALYTICS.md)
- [Shared AMP Prize Vault](worlds/HV-MTL%20Scrapyard/README.md#amp-vault-and-pull-pass)

## Scrap Crusher

Count-based 6×5 tumble slot with aliases `scrapcrusher` and `crusher`.
Each session uses 1–20 paid spins at 2.5, 5, 10, 25, 50, or 100 APE
per spin. The maximum base wager is 2,000 APE. Native APE sessions
also pay live VRF, executor fees and sender gas.

Use `play crusher 100 10` or `bet --game crusher --bet 10 --spins 10`
for ten paid spins at 10 APE. `--spins` aliases `--split` and
`--bet` aliases `--bet-split`. A budget with a per-spin stake and
no count buys whole spins up to the live limit. The balance of the
budget stays available.

Symbol groups craft parts or HV Core wilds while advancing the
Overclock multiplier. A dead board can get a Jumpstart. Shards
trigger Rift Shift free spins. Each paid spin has a 2,500× slot cash
cap including its bonus and can produce Standard or Premium Vault
pulls. The operator's before-fee RTP is 88.72% slot cash and 96.44%
including the expected value of Vault prizes.

Use `game crusher --limits` for current limits, `--paytable` for
component awards, `--quote` for current fees, and `--round <id>` or
`--transaction <hash>` for session status and replay. Cash results
combine slot cash and delivered Vault APE. NFT assets and marks are
reported separately. Pending settlement stops a loop.

- [Command grammar](COMMAND_REFERENCE.md#scrap-crusher)
- [Contract evidence and fees](verification/SCRAP_CRUSHER_CONTRACT.md)
- [Paytable, mechanics and RTP](analytics/SCRAP_CRUSHER_ANALYTICS.md)
- [Shared AMP Prize Vault](worlds/HV-MTL%20Scrapyard/README.md#amp-vault-and-pull-pass)

## Reel Pirates

**Type:** Slots / Cascade
**Contract:** `0x5E405198B349d6522BbB614E7391bDC4F4F6f681`
**Aliases:** `reelpirates`, `pirates`, `reel`
**ABI verified:** `false`
**Verification notes:** [REEL_PIRATES_CONTRACT.md](./verification/REEL_PIRATES_CONTRACT.md)
**Analytics:** [REEL_PIRATES_ANALYTICS.md](./analytics/REEL_PIRATES_ANALYTICS.md)

Pirate-themed match-anywhere cascade slot. The public docs describe regular-symbol pays at `8-9`, `10-11`, and `12+` identical symbols anywhere on the board; `4+` scatter chests trigger `5` free spins; bonus multipliers are additive and can reach `100x`.

**Command:** `apechurch-cli play reel-pirates <amount> <split>`

```bnf
<amount> ::= <ape>
<split> ::= <integer>              ; optional, default 15; 1 <= value <= 15; amount >= split * 2.5 APE
```

**Compare:**
- Observed running RTP from the supplied analytics screenshot: **`100.07%`**.
- Exact closed-form RTP: not published from the current local/public source set.
- Operational note: playable via the observed `play(address,bytes)` payload, dynamic `getVRFFee(uint32)` path, and per-spin executor fee, but not promoted to `ABI verified` because the live contract is unverified on ApeScan.

## Roulette ✔︎

**Type:** Table
**Contract:** `0x1f48A104C1808eb4107f3999999D36aeafEC56d5`
**ABI verified:** `true`
**Verification notes:** [ROULETTE_CONTRACT.md](./verification/ROULETTE_CONTRACT.md)
**Analytics:** [ROULETTE_ANALYTICS.md](./analytics/ROULETTE_ANALYTICS.md)

American roulette on a `38`-pocket wheel: `0`, `00`, and `1–36`. The contract natively accepts straight numbers and outside bets. The CLI also composes grid SPLIT, STREET, SQUARE and LINE bets from equal allocations to native straight numbers. These groups cover only the `1–36` grid; `0` and `00` are distinct straight selections and lose on every outside bet.

**Command:** `apechurch-cli play roulette <amount> --bet <bet-list> [--chips <integer>] [--shuffle]` (the bet list may also be positional)

```bnf
<amount> ::= <ape>
<bet-list> ::= <roulette-entry> ( "," <roulette-entry> )*
<roulette-entry> ::= <roulette-bet> [ "=" <chip-count> ]
<chip-count> ::= <integer>        ; positive; omitted counts mean one chip
<chips> ::= <integer>             ; positive purchased total; defaults to the sum in --bet
<roulette-bet> ::= "0" | "00" | <n> | "RED" | "BLACK" | "EVEN" | "ODD" | "LOW" | "HIGH" | "DOZEN:" <section> | "COLUMN:" <section> | "SPLIT:" <n> "-" <n> | "STREET:" <n> | "SQUARE:" <n> "-" <n> | "LINE:" <n> "-" <n>
<section> ::= "1" | "2" | "3"
<n> ::= <integer>                ; 1 <= value <= 36; no leading zeroes
<roulette-option> ::= "--chips" <chips> | "--shuffle"
```

| Selection | Valid coverage | Gross multiplier before wei rounding |
|---|---|---:|
| `0`, `00`, `1` through `36` | One distinct pocket | 36.9× |
| `SPLIT:a-b` | `a < b`: horizontal neighbours in one row, or `b = a + 3` | 18.45× |
| `STREET:n` | `n,n+1,n+2`, where `n = 1,4,…,34` | 12.3× |
| `SQUARE:a-b` | `a,a+1,a+3,a+4`, where `b = a + 4`, `a ≤ 32`, and `a` is in column 1 or 2 | 9.225× |
| `LINE:a-b` | Six consecutive grid numbers, where `b = a + 5` and `a = 1,4,…,31` | 6.15× |
| `RED`, `BLACK`, `EVEN`, `ODD`, `LOW`, `HIGH` | 18 pockets; LOW = 1–18, HIGH = 19–36 | 2.05× |
| `DOZEN:1`, `DOZEN:2`, `DOZEN:3` | 1–12, 13–24, 25–36 | 3.075× |
| `COLUMN:1`, `COLUMN:2`, `COLUMN:3` | Grid columns starting at 1, 2, 3 with step 3 | 3.075× |

Each entry uses `BET=CHIPS`; an omitted count means one chip. Without `--chips`, the purchased count is the sum of entry counts. Chip value is `floor(total wager in wei / purchased chips)`. An entry receives `chip value × its count`; each inside group divides that amount equally over its covered numbers, rounding each share down to wei. Overlapping groups and straight bets merge their shares per native number, because the contract rejects repeated codes. JSON reports the semantic `bet` and `chipCounts` in entry order; `gameNumbers`, `numBets`, and `betAmountsWei` describe the merged native entries and can have a different length.

```bash
apechurch-cli play roulette 2 --bet 'RED=3,BLACK=1'
apechurch-cli play roulette 2.5 --chips 5 --bet 'RED=3,BLACK=1'
apechurch-cli play roulette 6 --bet 'SPLIT:8-11=2,STREET:4=1,SQUARE:2-6=1,LINE:7-12=1,LOW=1' --validate-only --json
apechurch-cli game roulette --paytable --amount 2 --bet '9=1,RED=1' --shuffle --json
```

Excess purchased chips warn and remain unallocated and at risk. An insufficient purchased count fails before wallet access or any transaction. Warnings go to stderr and JSON metadata. Duplicate semantic selections are rejected; different overlapping selections are allowed. Chip-division dust, group-division dust, and unallocated chips remain part of the wager denominator. A sole native entry equal to the total is reduced by one wei for the contract's strict component limit. Groups need at least one wei per covered number. VRF and gas are additional costs. Each play reads the live `MAX_GUESSES` limit and checks the number of merged native entries before submission.

Chip value is recomputed from each actual loop wager. `--validate-only --json` inspects the exact allocation without wallet access. Use `game roulette --paytable --amount ... --bet ...` to enumerate the effective gross payouts.

**Shuffle equivalence:** `--shuffle` keeps each entry's type and chip count, the purchased chip count, and the exact probability of every joint win/loss pattern across the 38 pockets. It then verifies the complete distribution of actual integer-wei payouts. Choices can change within each class, including number selections, and 0/00 remain distinct pockets excluded from all outside bets. Thus a number originally covered by a color selection remains covered by the chosen color. Entries are matched by position; this conservative structural definition excludes mixes that merely happen to share a payout histogram while changing the relationships between bets.

The sampler draws uniformly and independently from each entry's class, rejecting the entire candidate when a constraint fails. This samples accepted assignments without enumerating or storing all combinations. The original combination can be selected again. Search stops after 50,000 attempts or 500,000 entry checks; exhaustion raises an error before a transaction, without substituting an unchecked combination. A preview and a later play are independent samples; loops sample anew for each wager. JSON includes the selected `bet` and `shuffle.originalBet`.

**Compare:** Fully allocated stakes before wei rounding share RTP `36.9 / 38 ≈ 97.105263%`. The exact configured RTP and maximum payout use the actual merged amounts, all 38 outcomes, and the full wager denominator.

### Roulette syntax migration

Version 31 replaces the earlier outside-bet labels and `BET:CHIPS` counts. Use `=` for chip counts and `:` to select a numbered section or inside group. New commands reject the previous syntax; saved historical configurations and native on-chain allocations remain readable.

| Previous selection | Version 31 |
|---|---|
| `RED:3,BLACK:1` | `RED=3,BLACK=1` |
| `17:2` | `17=2` |
| `FIRST_HALF`, `SECOND_HALF` | `LOW`, `HIGH` |
| `FIRST_THIRD:2` | `DOZEN:1=2` |
| `SECOND_THIRD`, `THIRD_THIRD` | `DOZEN:2`, `DOZEN:3` |
| `FIRST_COL:2` / `FIRST_COLUMN:2` | `COLUMN:1=2` |
| `SECOND_COL`, `THIRD_COL` | `COLUMN:2`, `COLUMN:3` |

Bare selections still mean one chip. The purchased `--chips` count and its warning/error rules are unchanged. Update command strings using the table above; the full grammar, composed group rules and `--shuffle` behavior are documented in this Roulette section.

## Speed Keno ✔︎

**Type:** Keno (Batched)
**Contract:** `0x40EE3295035901e5Fd80703774E5A9FE7CE2B90C`
**Aliases:** `speedkeno`, `skeno`, `speed`
**ABI verified:** `true`
**Verification notes:** [SPEED_KENO_CONTRACT.md](./verification/SPEED_KENO_CONTRACT.md)
**Analytics:** [SPEED_KENO_ANALYTICS.md](./analytics/SPEED_KENO_ANALYTICS.md)

Fast batched keno on a `1-20` board. You choose `1-5` picks and batch `1-20` mini-games into one tx; batch count changes fee efficiency and variance, while pick count changes actual EV.

**Command:** `apechurch-cli play speed-keno <amount> [--picks <1-5>] [--split <1-20>] [--numbers <list|random>]`

```bnf
<amount> ::= <ape>
<picks> ::= <integer>              ; 1 <= value <= 5
<split> ::= <integer>              ; 1 <= value <= 20
<numbers> ::= "random" | <speed-keno-number> ( "," <speed-keno-number> )*
<speed-keno-number> ::= <integer>  ; 1 <= value <= 20
```

**Compare:**
- Exact RTP by pick count: `97.37% - 97.84%`.
- Max payout: `2,000x` on `5/5`.
- Operational note: `5 picks` is the best-EV lane; batch count only changes dust and pacing, not the per-game draw EV.

## Sushi Showdown ✔︎

**Type:** Slots
**Contract:** `0x7B53Ec7A5e1C30D4b91D2c3Ec0472a6E4818a657`
**Aliases:** `sushishowdown`, `sushi`
**ABI verified:** `true`
**Verification notes:** [SUSHI_SHOWDOWN_CONTRACT.md](./verification/SUSHI_SHOWDOWN_CONTRACT.md)
**Analytics:** [SUSHI_SHOWDOWN_ANALYTICS.md](./analytics/SUSHI_SHOWDOWN_ANALYTICS.md)

Verified ordered `3`-reel slot in the same ABI family as Dino Dough, Bubblegum Heist, and Geez Diggerz, but with `7` live symbol indexes and asymmetric reels. Spin count can be `1-15`; the per-spin EV comes from the live reel tables and full ordered paytable snapshot.

**Command:** `apechurch-cli play sushi-showdown <amount> <spins>`

```bnf
<amount> ::= <ape>
<spins> ::= <integer>              ; 1 <= value <= 15
```

**Compare:**
- Exact RTP: **`97.87165381190353%`** per spin.
- Max payout: `500x`.
- Operational note: lower hit rate than Geez at about `31.19%`, but a much fatter top tail and many fractional mid-tier payouts from the live basis-point table.

## Video Poker ✔︎ / Gimboz Poker

**Type:** Cards
**Contract:** `0x4f7D016704bC9A1d373E512e10CF86A0E7015D1D`
**Aliases:** `vp`
**ABI verified:** `true`
**Verification notes:** [VIDEO_POKER_CONTRACT.md](./verification/VIDEO_POKER_CONTRACT.md)
**Analytics:** [VIDEO_POKER_ANALYTICS.md](./analytics/VIDEO_POKER_ANALYTICS.md)

Stateful Jacks or Better with one redraw, interactive play, and an exact hold-EV solver. `video-poker` is the CLI command; Ape Church calls the same game `Gimboz Poker`.

**Command:** `apechurch-cli video-poker <amount> [--auto [simple|best]]`

```bnf
<amount> ::= "10" | "25" | "50" | "100" | "250" | "400"
<auto-mode> ::= "simple" | "best"
```

**Compare:**
- Exact base RTP: **`98.1649%`** at any fixed denomination.
- Jackpot uplift: `98.1649% + jackpot_ape / 160,000` at `400 APE` only.
- Operational note: redraw fee is `0` when standing pat; jackpot eligibility exists only at the max fixed bet.

---

## Common Loop Options

All games support these with `--loop`.
Note: `play` defaults to `--delay 3`, while `blackjack`, `cash-dash`, `hi-lo-nebula`, and `video-poker` default to `--delay 5`.

```bash
--loop                    # Enable continuous play
--delay <seconds>         # Fixed time between games
--human [range]           # Add human-like delay on top of --delay; bare/default weighted:3-9, e.g. 2-17
--max-balance <ape>       # Stop at target balance
--min-profit <ape>        # Stop at target session profit
--target-x <x>            # Stop after any single-game payout multiplier at or above X
--target-profit <ape|n%>  # Net profit: APE on latest game; whole % on cumulative session
--retrace <ape|n%>        # Net loss: APE on latest game; whole % on cumulative session
--recover-loss <ape>      # Stop once net P&L reaches -<ape>, then gets back to break-even/profit
--giveback-profit <ape>   # Stop once net P&L reaches +<ape>, then falls back to break-even/loss
--min-balance <ape>         # Stop at loss limit
--max-loss <ape>          # Stop at target session loss
--max-games <n>           # Stop after N games
--bet-strategy <name>     # flat, martingale, fibonacci, dalembert, reverse-martingale
--max-bet <ape>           # Cap maximum bet (for progressive strategies)
--json                    # Machine-readable output
```

---

## Notes

- All amounts are in APE
- Manual `play` for stateless games accepts any positive APE amount; built-in strategy presets usually floor auto-sized bets at `1 APE`
- VRF fees are automatically calculated and added; some games also expose percentage fees or payout-side commissions, so check `Accepted Wagers` and the per-game verification note before comparing raw stake sizes
- Stateful games can be called directly or through `play`; `apechurch-cli play --help` separates stateless game options from stateful game options
- Stateful games use `--auto simple` by default; `blackjack`, `cash-dash`, `hi-lo-nebula`, and `video-poker` also accept `--auto best`; `blackjack` also accepts `--auto max`; `hi-lo-nebula` also accepts `--auto winston-ladder`
- `hi-lo-nebula --display full` uses the boxed multi-panel layout with current card, action keys, and streak info
- `hi-lo-nebula --loop` supports the common `--max-balance`, `--min-balance`, `--max-games`, `--bet-strategy`, and related session controls
- `video-poker --solver` shows a best-EV hold suggestion in interactive mode
- `video-poker --display full` uses the boxed ASCII table renderer; `simple` stays compact
- Use `apechurch-cli game <name>` for detailed in-CLI help

---

## RTP Comparison

This section keeps exact or formula-derived RTP separate from public `Running RTP` snapshots. Use it as a sanity check, not as proof of edge. Values are rounded to `2` decimals in this document even where the underlying constants keep more precision in code.

### Exact Calculated RTP by Game and Mode

Ordering: game sections are sorted by descending maximum fixed exact RTP documented here; ties are alphabetical by game title. Formula-derived jackpot uplift rows stay within their game section and do not affect inter-game ordering. Within each game section, rows are sorted by descending exact RTP; ties keep the game's native mode order.

#### Blackjack ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Main Only | Yes | **`100.05%`** | Statistical H17 main-game model from the repo simulator | `96.84%` |
| Dealer Side Only | Yes | `82.02%` | Exact EV from the published dealer-side conditions | `96.84%` |
| Side Only | Yes | `79.88%` | Exact EV from the published player-side table | `96.84%` |

#### Baccarat ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| BANKER | Yes | **`98.94%`** | Exact weighted sum on the verified 6-rank draw tree | **`98.12%`** |
| PLAYER | Yes | **`98.77%`** | Exact weighted sum on the verified 6-rank draw tree | **`98.12%`** |
| TIE | Yes | `85.88%` | Exact weighted sum on the verified 6-rank draw tree | **`98.12%`** |

#### Blocks ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| 3x3 / Low / 1 roll | Yes | **`97.97%`** | Exact selected-grid max-of-a-kind enumeration, compounded across the configured roll count | `n/a` |
| 4x4 / High / 1 roll | Yes | **`97.91%`** | Same | `n/a` |
| 3x3 / High / 1 roll | Yes | **`97.86%`** | Same | `n/a` |
| 4x4 / Low / 1 roll | Yes | **`97.85%`** | Same | `n/a` |
| 2x2 / Low / 1 roll | Yes | **`97.69%`** | Same | `n/a` |
| 2x2 / High / 1 roll | Yes | **`97.69%`** | Same | `n/a` |
| 3x3 / Low / 2 rolls | Yes | `95.97%` | Same | `n/a` |
| 4x4 / High / 2 rolls | Yes | `95.86%` | Same | `n/a` |
| 3x3 / High / 2 rolls | Yes | `95.77%` | Same | `n/a` |
| 4x4 / Low / 2 rolls | Yes | `95.75%` | Same | `n/a` |
| 2x2 / Low / 2 rolls | Yes | `95.42%` | Same | `n/a` |
| 2x2 / High / 2 rolls | Yes | `95.42%` | Same | `n/a` |
| 3x3 / Low / 3 rolls | Yes | `94.02%` | Same | `n/a` |
| 4x4 / High / 3 rolls | Yes | `93.85%` | Same | `n/a` |
| 3x3 / High / 3 rolls | Yes | `93.72%` | Same | `n/a` |
| 4x4 / Low / 3 rolls | Yes | `93.69%` | Same | `n/a` |
| 2x2 / Low / 3 rolls | Yes | `93.22%` | Same | `n/a` |
| 2x2 / High / 3 rolls | Yes | `93.22%` | Same | `n/a` |
| 3x3 / Low / 4 rolls | Yes | `92.11%` | Same | `n/a` |
| 4x4 / High / 4 rolls | Yes | `91.89%` | Same | `n/a` |
| 3x3 / High / 4 rolls | Yes | `91.72%` | Same | `n/a` |
| 4x4 / Low / 4 rolls | Yes | `91.67%` | Same | `n/a` |
| 2x2 / Low / 4 rolls | Yes | `91.06%` | Same | `n/a` |
| 2x2 / High / 4 rolls | Yes | `91.06%` | Same | `n/a` |
| 3x3 / Low / 5 rolls | Yes | `90.23%` | Same | `n/a` |
| 4x4 / High / 5 rolls | Yes | `89.97%` | Same | `n/a` |
| 3x3 / High / 5 rolls | Yes | `89.76%` | Same | `n/a` |
| 4x4 / Low / 5 rolls | Yes | `89.70%` | Same | `n/a` |
| 2x2 / Low / 5 rolls | Yes | `88.95%` | Same | `n/a` |
| 2x2 / High / 5 rolls | Yes | `88.95%` | Same | `n/a` |

#### Monkey Match ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| High | Yes | **`98.29%`** | Exact combinatorial EV over the verified on-chain 5-draw paytable | `97.34%` |
| Low | Yes | **`97.99%`** | Exact combinatorial EV over the verified on-chain 5-draw paytable | `97.34%` |

#### Video Poker ✔︎ / Gimboz Poker

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| `400 APE` bet with known jackpot pool | Yes | `98.16% + jackpot_ape / 160,000` | Exact parametric jackpot uplift from `jackpotTotal` | `89.53%` |
| Base paytable at any fixed bet | Yes | **`98.16%`** | Exact weighted sum over verified on-chain paytable and final-hand odds | `89.53%` |

#### Primes ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Extreme | Yes | **`98.04%`** | Exact weighted sum over verified on-chain `gameModes` and prime mapping | **`105.64%`** |
| `Easy` / `Medium` / `Hard` | Yes | **`98.00%`** | Exact weighted sum over verified on-chain `gameModes` and prime mapping | **`105.64%`** |

#### Reel Pirates

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Any base spin count `1-15` | Yes | Not verified | Public docs + supplied gameplay tx confirm mechanics and play payload; exact symbol-frequency model is not available from verified source | **`100.07%`** |

#### Jungle Plinko ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Risk 0 / Low | Yes | **`98.00%`** | Exact weighted sum over on-chain bucket tables | **`98.42%`** |
| Risk 4 / Ultra Degen | Yes | **`97.99%`** | Exact weighted sum over on-chain bucket tables | **`98.42%`** |
| `Risk 1 / Moderate` / `Risk 2 / High` | Yes | **`97.97%`** | Exact weighted sum over on-chain bucket tables | **`98.42%`** |
| Risk 3 / Degen | Yes | **`97.94%`** | Exact weighted sum over on-chain bucket tables | **`98.42%`** |

#### Bear-A-Dice ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Difficulty / roll matrix | Yes | `97.25% - 97.94%` | Exact weighted sum over verified on-chain `payouts[difficulty][numRuns][diceSum]` and the true 2d6 distribution | **`97.56%`** |

#### Dino Dough ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Any spin count `1-15` | Yes | **`97.90%`** | Exact weighted sum over the verified live reel-stop tables and ordered paytable getters | **`97.80%`** |

#### Sushi Showdown ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Any spin count `1-15` | Yes | **`97.87%`** | Exact weighted sum over the verified live reel-stop tables and ordered paytable getters | `95.99%` |

#### Speed Keno ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Picks 5 | Yes | **`97.84%`** | Exact hypergeometric EV | `93.36%` |
| Picks 3 | Yes | **`97.81%`** | Exact hypergeometric EV | `93.36%` |
| Picks 1 | Yes | `97.50%` | Exact hypergeometric EV | `93.36%` |
| Picks 4 | Yes | `97.42%` | Exact hypergeometric EV | `93.36%` |
| Picks 2 | Yes | `97.37%` | Exact hypergeometric EV | `93.36%` |

#### Bubblegum Heist ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Any spin count `1-15` | Yes | **`97.80%`** | Exact weighted sum over the verified live reel-stop tables and ordered paytable getters | `97.26%` |

#### Cosmic Plinko ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Mode 2 / High | Yes | **`97.80%`** | Exact weighted sum over on-chain bucket tables | `97.32%` |
| Risk 1 / Modest | Yes | **`97.76%`** | Exact weighted sum over on-chain bucket tables | `97.32%` |
| Risk 0 / Low | Yes | **`97.73%`** | Exact weighted sum over on-chain bucket tables | `97.32%` |

#### Geez Diggerz ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Any spin count `1-15` | Yes | **`97.69%`** | Exact weighted sum over the verified live reel-stop tables and ordered paytable getters | `97.25%` |

#### Gimboz Smash ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Any supported cover count `1-95` | Yes | `97.4918% - 97.50%` | Exact EV from verified ABI + live `getPayoutFromRange(range)` getter snapshot read on `2026-04-20` | **`97.70%`** |

#### ApeStrong ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Any supported `range` (`5-95`) | Yes | `97.38% - 97.50%` | Exact EV from verified contract source + live `edgeFlipRangeToPayout(range)` table read on `2026-04-09` | **`98.53%`** |

#### Roulette ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| All verified bet classes | Yes | `97.11%` | Exact weighted sum on 38 pockets | `97.05%` |

#### Keno ✔︎

| Mode | CLI Support | Exact RTP | Method | Public Running RTP |
|------|-------------|-----------|--------|--------------------|
| Picks 5 | Yes | `94.68%` | Exact hypergeometric EV | `86.35%` |
| Picks 7 | Yes | `94.29%` | Exact hypergeometric EV | `86.35%` |
| Picks 8 | Yes | `94.19%` | Exact hypergeometric EV | `86.35%` |
| Picks 6 | Yes | `93.90%` | Exact hypergeometric EV | `86.35%` |
| Picks 10 | Yes | `93.83%` | Exact hypergeometric EV | `86.35%` |
| `Picks 1` / `Picks 2` | Yes | `93.75%` | Exact hypergeometric EV | `86.35%` |
| Picks 3 | Yes | `93.67%` | Exact hypergeometric EV | `86.35%` |
| Picks 4 | Yes | `93.39%` | Exact hypergeometric EV | `86.35%` |
| Picks 9 | Yes | `93.32%` | Exact hypergeometric EV | `86.35%` |

### Win Rate vs Max X Cross-Check

These two tables are intentionally **game-level** and use **one single supported mode per row**. In the first table, each game is represented by the mode with its highest exact `win rate`; in the second, each game is represented by the mode with its highest exact `max X`. In both tables, `win rate`, `RTP`, and `max X` therefore refer to the **same game and the same mode**.

`Win rate` in these static paytable comparisons means **profit frequency before additional execution costs** (`payout > wager`). Actual history win rates use net PnL Profit and can differ when costs turn a small gross gain into a net loss. `RTP` is the exact expected return for that same selected mode, and `max X` is the exact gross multiplier for that same selected mode. Equivalent tied modes may be represented by one documented mode label. For `Video Poker`, the ordering uses the fixed `250x` royal-flush base and excludes the live progressive jackpot uplift. These tables exclude `Blackjack`, `Cash Dash`, and `Hi-Lo Nebula` because the local repo does not currently keep a comparable exact profit-before-additional-costs frequency surface for them in reusable form. The complete Bubblegum Heist matrix is now stored in [lib/payout-tables.js](../lib/payout-tables.js); neither Bubblegum Heist nor Dino Dough has been folded into these fixed top-10 summaries.

For the complete all-mode version of both comparisons, see [GAMES_PAYOUTS_VS_ODDS.md](./GAMES_PAYOUTS_VS_ODDS.md).

#### Top 10 Games by Win Rate, Ordered by Max X

| Game | Selected Mode | Win Rate | Min X | Mode X | Max X | RTP |
|------|---------------|----------|-------|-------|-------|-----|
| Glyde or Crash ✔︎ | `Target 1.01x` | `96.04%` | `1.01x` @ `96.04%` | `1.01x` @ `96.04%` | `1.01x` @ `96.04%` | `97.00%` |
| Keno ✔︎ | `Picks 5` | `58.35%` | `1.1x` @ `27.77%` | `1.1x` @ `27.77%` | `200x` @ `0.04%` | `94.68%` |
| Blocks ✔︎ | `3x3 / Low / 1 roll` | `84.25%` | `1.01x` @ `55.85%` | `1.01x` @ `55.85%` | `2500x` @ `0.00%` | **`97.97%`** |
| Jungle Plinko ✔︎ | `Risk 0 / Low` | `53.33%` | `1.2x` @ `38.10%` | `1.2x` @ `38.10%` | `2.2x` @ `15.24%` | **`98.00%`** |
| Primes ✔︎ | `Easy` | `50.00%` | `1.9x` @ `40.00%` | `1.9x` @ `40.00%` | `2.2x` @ `10.00%` | **`98.00%`** |
| Roulette ✔︎ | `Red / Black` | `47.37%` | `2.05x` @ `47.37%` | `2.05x` @ `47.37%` | `2.05x` @ `47.37%` | `97.11%` |
| Baccarat ✔︎ | `BANKER` | `45.84%` | `1.95x` @ `45.84%` | `1.95x` @ `45.84%` | `1.95x` @ `45.84%` | **`98.94%`** |
| Bear-A-Dice ✔︎ | `Easy / 1 roll` | `83.33%` | `1.01x` @ `27.78%` | `1.01x` @ `27.78%` | `1.83x` @ `5.56%` | **`97.89%`** |
| Gimboz Smash ✔︎ | `Cover 95` | `95.00%` | `1.0263x` @ `95.00%` | `1.0263x` @ `95.00%` | `1.0263x` @ `95.00%` | `97.50%` |
| ApeStrong ✔︎ | `Range 95` | `95.00%` | `1.025x` @ `95.00%` | `1.025x` @ `95.00%` | `1.025x` @ `95.00%` | `97.38%` |

#### Top 10 Games by Max X, Ordered by Win Rate

| Game | Selected Mode | Win Rate | Min X | Mode X | Max X | RTP |
|------|---------------|----------|-------|-------|-------|-----|
| Speed Keno ✔︎ | `Picks 5` | `26.63%` | `1.25x` @ `19.37%` | `1.25x` @ `19.37%` | `2000x` @ `0.01%` | **`97.84%`** |
| Glyde or Crash ✔︎ | `Target 10000x` | `0.0097%` | `10000x` @ `0.0097%` | `10000x` @ `0.0097%` | `10000x` @ `0.0097%` | `97.00%` |
| Video Poker ✔︎ / Gimboz Poker | `Base paytable` | `23.99%` | `1x` @ `21.46%` | `1x` @ `21.46%` | `250x` @ `0.00%` | **`98.16%`** |
| Sushi Showdown ✔︎ | `Any spin count 1-15` | `23.91%` | `1.25x` @ `3.97%` | `1.75x` @ `5.31%` | `500x` @ `0.01%` | **`97.87%`** |
| Keno ✔︎ | `Picks 10` | `23.23%` | `1.2x` @ `14.71%` | `1.2x` @ `14.71%` | `1000000x` @ `0.00%` | `93.83%` |
| Jungle Plinko ✔︎ | `Risk 4 / Ultra Degen` | `22.18%` | `1.4x` @ `9.87%` | `1.4x` @ `9.87%` | `1000x` @ `0.00%` | **`97.99%`** |
| Cosmic Plinko ✔︎ | `Mode 2 / High` | `14.37%` | `1.5x` @ `6.19%` | `1.5x` @ `6.19%` | `250x` @ `0.03%` | **`97.80%`** |
| Primes ✔︎ | `Extreme` | `12.30%` | `7.57x` @ `12.29%` | `7.57x` @ `12.29%` | `500x` @ `0.01%` | **`98.04%`** |
| Blocks ✔︎ | `4x4 / High / 5 rolls` | `0.0560%` | `118.81x` @ `0.01%` | `301.60x` @ `0.02%` | `9,765,625,000,000,000,000,000x` @ `0.00%` | `89.97%` |
| Bear-A-Dice ✔︎ | `Master / 5 rolls` | `0.000053%` | `1,847,949.19x` @ `0.00%` | `1,847,949.19x` @ `0.00%` | `1,847,949.19x` @ `0.00%` | **`97.80%`** |

### Still Not Exactly Calculable from Local Sources

The local source set is still insufficient for a defensible closed-form RTP on `Cult Quest`, `Reel Pirates`, and `Rico's Revenge`.

For `Blackjack ✔︎`, the main hand still remains a statistical H17 model rather than a closed-form proof, while the isolated player-side and dealer-side lanes are recoverable from the published side-bet tables and the public rule surface now matches the repo solver assumptions, including dealer hits soft 17.

For `Cash Dash ✔︎`, the row sizes, row payout table, and state transitions are verified, but whole-run RTP is policy-dependent because the player can cash out after any safe row or intentionally continue into deeper rows.

For `Hi-Lo Nebula ✔︎`, the contract-backed rank model, paytable, and jackpot getter are now verified, but the repo still treats whole-run RTP as policy-dependent because the player can cash out after any winning guess and the jackpot pool is live.

---

## GP Farming Considerations

From a more academic perspective, GP farming is a volume-optimization problem under negative expected value. If `V` is eligible wager volume in APE, `m` is the weekly GP multiplier (`0.5` on half weeks, `1.0` on standard weeks, `2.0` on double weeks), and `B(V)` is the cumulative-wager bonus at that milestone, then:

- `GP_total(V, m) = 5mV + B(V)`
- `effective GP/APE ratio = 5m + B(V) / V`
- `level equivalent = GP_total(V, m) / 10,000`
- `expected loss (best case) = V x (1 - RTP_best)` when a defensible theoretical RTP exists
- `expected loss (worst case) = 0.05V` under a flat 5% house edge assumption over long samples

Every `10,000 GP` equals `1 Level`, so GP optimization is also level-progression optimization. Two consequences follow. First, progressive betting does **not** improve GP efficiency, because GP accrues on wagered volume rather than on profitability; it only changes variance and bankroll stress. Second, cumulative-wager bonuses raise the effective GP/APE ratio only gradually, but over large volume they materially reduce the implied APE cost per GP and the implied APE cost per level.

### Working Assumptions

- The bonus figures below are treated as **total cumulative bonus GP** at each threshold, not as incremental add-ons.
- The repo does not currently surface level conversion directly in commands, so this section makes the progression rule explicit: every `10,000 GP = 1 Level`.
- For intermediate volumes between published thresholds, the examples conservatively carry forward the latest published cumulative bonus already unlocked.
- The examples assume the selected games are eligible for the current GP campaign.
- Best-case RTP inputs used below are:
  - `ApeStrong ✔︎` at `range 75`: `97.49%` from the verified live `edgeFlipRangeToPayout[75] = 12,999` table entry
  - `Roulette ✔︎` hedge (`RED,BLACK`): `97.1%` from the public transparency header
  - `Bubblegum Heist ✔︎`: **`97.80%`** from the verified live reel and ordered-paytable snapshot read on `2026-04-09`
- The commands below omit `--min-balance` so the wager-volume math stays exact. In real play, bankroll limits should still be imposed.

### Published Cumulative Wager Bonus Schedule

| Wager Volume | Cumulative Bonus GP | Bonus Levels | Standard-Week Total GP | Standard-Week Levels | Standard GP/APE |
|-------------|---------------------|--------------|------------------------|----------------------|-----------------|
| `1,000 APE` | `1,000 GP` | `0.1` | `6,000 GP` | `0.6` | `6.00` |
| `10,000 APE` | `15,000 GP` | `1.5` | `65,000 GP` | `6.5` | `6.50` |
| `50,000 APE` | `80,000 GP` | `8.0` | `330,000 GP` | `33.0` | `6.60` |
| `100,000 APE` | `180,000 GP` | `18.0` | `680,000 GP` | `68.0` | `6.80` |
| `250,000 APE` | `475,000 GP` | `47.5` | `1,725,000 GP` | `172.5` | `6.90` |
| `500,000 APE` | `1,000,000 GP` | `100.0` | `3,500,000 GP` | `350.0` | `7.00` |
| `1,000,000 APE` | `2,250,000 GP` | `225.0` | `7,250,000 GP` | `725.0` | `7.25` |

The ladder matters because the bonus GP is not small relative to the early levels. Crossing the `10,000 APE` threshold on a standard week already yields `65,000 GP`, which is `6.5 Levels`, while the `1,000,000 APE` threshold lifts the standard-week effective ratio to `7.25 GP/APE`.

### Worked Examples

1. **Level 0 bootstrap**
   Command: `apechurch-cli play ape-strong 10 --cover 75 --loop --bet-strategy flat --delay 3 --max-games 100`
   Volume: `1,000 APE`
   Expected Loss (`Best ~ Worst`): `25 ~ 50 APE`
   GP Obtained (`Half / Std / Double`): `3,500 / 6,000 / 11,000 GP`
   Levels Gained (`Half / Std / Double`): `0.35 / 0.6 / 1.1`
   GP/APE Ratio (`Half / Std / Double`): `3.5 / 6.0 / 11.0`

2. **Reach Level 5 conservatively**
   Command: `apechurch-cli play roulette 50 RED,BLACK --loop --bet-strategy flat --delay 3 --max-games 100`
   Volume: `5,000 APE`
   Expected Loss (`Best ~ Worst`): `145 ~ 250 APE`
   GP Obtained (`Half / Std / Double`): `13,500 / 26,000 / 51,000 GP`
   Levels Gained (`Half / Std / Double`): `1.35 / 2.6 / 5.1`
   GP/APE Ratio (`Half / Std / Double`): `2.7 / 5.2 / 10.2`

3. **Clear Level 10 with better RTP**
   Command: `apechurch-cli play bubblegum-heist 100 10 --loop --bet-strategy flat --delay 3 --max-games 100`
   Volume: `10,000 APE`
   Expected Loss (`Best ~ Worst`): `220 ~ 500 APE`
   GP Obtained (`Half / Std / Double`): `40,000 / 65,000 / 115,000 GP`
   Levels Gained (`Half / Std / Double`): `4.0 / 6.5 / 11.5`
   GP/APE Ratio (`Half / Std / Double`): `4.0 / 6.5 / 11.5`

4. **Clear Level 15**
   Command: `apechurch-cli play ape-strong 75 --cover 75 --loop --bet-strategy flat --delay 3 --max-games 200`
   Volume: `15,000 APE`
   Expected Loss (`Best ~ Worst`): `376 ~ 750 APE`
   GP Obtained (`Half / Std / Double`): `52,500 / 90,000 / 165,000 GP`
   Levels Gained (`Half / Std / Double`): `5.25 / 9.0 / 16.5`
   GP/APE Ratio (`Half / Std / Double`): `3.5 / 6.0 / 11.0`

5. **50k bonus tier baseline**
   Command: `apechurch-cli play ape-strong 50 --cover 75 --loop --bet-strategy flat --delay 3 --max-games 1000`
   Volume: `50,000 APE`
   Expected Loss (`Best ~ Worst`): `1,254 ~ 2,500 APE`
   GP Obtained (`Half / Std / Double`): `205,000 / 330,000 / 580,000 GP`
   Levels Gained (`Half / Std / Double`): `20.5 / 33.0 / 58.0`
   GP/APE Ratio (`Half / Std / Double`): `4.1 / 6.6 / 11.6`

6. **100k bonus tier RTP-leaning**
   Command: `apechurch-cli play bubblegum-heist 100 10 --loop --bet-strategy flat --delay 3 --max-games 1000`
   Volume: `100,000 APE`
   Expected Loss (`Best ~ Worst`): `2,200 ~ 5,000 APE`
   GP Obtained (`Half / Std / Double`): `430,000 / 680,000 / 1,180,000 GP`
   Levels Gained (`Half / Std / Double`): `43.0 / 68.0 / 118.0`
   GP/APE Ratio (`Half / Std / Double`): `4.3 / 6.8 / 11.8`

7. **250k marathon tier**
   Command: `apechurch-cli play ape-strong 100 --cover 75 --loop --bet-strategy flat --delay 3 --max-games 2500`
   Volume: `250,000 APE`
   Expected Loss (`Best ~ Worst`): `6,269 ~ 12,500 APE`
   GP Obtained (`Half / Std / Double`): `1,100,000 / 1,725,000 / 2,975,000 GP`
   Levels Gained (`Half / Std / Double`): `110.0 / 172.5 / 297.5`
   GP/APE Ratio (`Half / Std / Double`): `4.4 / 6.9 / 11.9`

### Interpretation

These examples suggest a fairly stable conclusion. If the objective is **GP per unit of expected loss**, then high-RTP eligible games dominate, but the margin between a roughly `97.49%` ApeStrong baseline and a **`97.8%`** baseline is smaller than many players intuit. By contrast, volatility and bankroll path-dependence can differ substantially, which is why `ApeStrong ✔︎` at a relatively wide range or `Roulette ✔︎` with `RED,BLACK` remain attractive operational baselines even when a slot-like game has a slightly better published RTP.

Equally important, the cumulative bonus system means the relevant metric is not just raw RTP but **expected loss per effective GP** and, by extension, **expected loss per level**. Under the standard ratio, the bonus ladder shifts the effective return from `6.0 GP/APE` at `1,000 APE` volume to `7.25 GP/APE` at `1,000,000 APE` volume. On double weeks the same ladder becomes markedly more favorable, while on half weeks the economics deteriorate enough that conservative flat-volume loops become more important than promotional optimism.

---

## Public Games Still Outside The Main Verified Catalog

These titles appear in Ape Church public docs or the Transparency section, but they are still outside the main exact-and-verified supported set discussed above. Some are not playable in this CLI yet; `Reel Pirates` is playable but still not promoted to `ABI verified`. The numbers below are descriptive only. Running RTP values are public snapshots, not guaranteed long-run returns.

### Public Overview

Ordering: alphabetical by game title.

| Game | Publicly described as | Running RTP | Coverage | Notes |
|------|------------------------|-------------|----------|-------|
| Cult Quest | gem / trap grid cash-out game | 96.67% | aggregate only | Docs + transparency; fewer safe spots means higher risk |
| Reel Pirates | match-anywhere cascade slot | 100.07% | aggregate only | Now playable; exact odds remain unverified because the live contract source is not verified |
| Rico's Revenge | undocumented in current official source set | 90.94% | aggregate only | Transparency only in the material archived here |

### Richer Public Mechanics

Ordering: alphabetical by game title.

| Game | Useful public detail |
|------|----------------------|

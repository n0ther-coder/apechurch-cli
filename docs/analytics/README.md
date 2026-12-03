# Exact Analytics Notes

> Summary: Index for compact, exact analytics notes meant to help humans and agents choose variants against hit-rate, tail-risk, and target-payout constraints.

These notes belong under `docs/analytics/` when the repo has a defensible exact model, an exact sub-surface, or a useful limitation note that prevents humans and agents from treating incomplete data as exact.

## Available

| Game | File | Why it belongs here |
|------|------|---------------------|
| ApeStrong ✔︎ | [APESTRONG_ANALYTICS.md](./APESTRONG_ANALYTICS.md) | Exact two-outcome surface; best documented as formula plus a compressed all-range table. |
| Roulette ✔︎ | [ROULETTE_ANALYTICS.md](./ROULETTE_ANALYTICS.md) | Every supported single-leg bet class collapses to a compact American-wheel distribution. |
| Baccarat ✔︎ | [BACCARAT_ANALYTICS.md](./BACCARAT_ANALYTICS.md) | Simple lanes are exact; combined tie overlays are captured by a compact parameterized formula. |
| Blackjack ✔︎ | [BLACKJACK_ANALYTICS.md](./BLACKJACK_ANALYTICS.md) | Exact side-bet surfaces are documented separately from the strategy-dependent main H17 game. |
| Jungle Plinko ✔︎ | [JUNGLE_PLINKO_ANALYTICS.md](./JUNGLE_PLINKO_ANALYTICS.md) | Weighted-bucket modes produce exact finite payout tables once mirrored buckets are aggregated. |
| Cosmic Plinko ✔︎ | [COSMIC_PLINKO_ANALYTICS.md](./COSMIC_PLINKO_ANALYTICS.md) | Same weighted-bucket structure as Jungle, with only three exact mode surfaces. |
| Keno ✔︎ | [KENO_ANALYTICS.md](./KENO_ANALYTICS.md) | Hypergeometric hit distributions stay readable across all verified pick counts. |
| Speed Keno ✔︎ | [SPEED_KENO_ANALYTICS.md](./SPEED_KENO_ANALYTICS.md) | Smaller hypergeometric state space than Keno, with exact hit-count tables by picks. |
| Monkey Match ✔︎ | [MONKEY_MATCH_ANALYTICS.md](./MONKEY_MATCH_ANALYTICS.md) | Two verified modes and seven multiplicity classes make the full distribution compact. |
| Bear-A-Dice ✔︎ | [BEAR_DICE_ANALYTICS.md](./BEAR_DICE_ANALYTICS.md) | Fully exact `2d6` survival distributions across `5 x 5` verified difficulty/roll variants. |
| Blocks ✔︎ | [BLOCKS_ANALYTICS.md](./BLOCKS_ANALYTICS.md) | Exact `2x2`, `3x3`, and `4x4` max-of-a-kind distributions cover independent `--split` and compounding `--survive` play across all `36` grid/risk/settlement variants. |
| Bubblegum Heist ✔︎ | [BUBBLEGUM_HEIST_ANALYTICS.md](./BUBBLEGUM_HEIST_ANALYTICS.md) | Exact per-spin distribution, summary stats, RTP, and variance from the complete checked-in paytable. |
| Cash Dash ✔︎ | [CASH_DASH_ANALYTICS.md](./CASH_DASH_ANALYTICS.md) | Exact row-level and fixed-depth cash-out analytics; whole-run RTP remains policy-dependent. |
| Dino Dough ✔︎ | [DINO_DOUGH_ANALYTICS.md](./DINO_DOUGH_ANALYTICS.md) | Complete ordered paytable, exact per-spin distribution, summary stats, exact RTP, and variance. |
| Primes ✔︎ | [PRIMES_ANALYTICS.md](./PRIMES_ANALYTICS.md) | Each difficulty has only three exact outcome classes: zero, prime, or dead run. |
| Geez Diggerz ✔︎ | [GEEZ_DIGGERZ_ANALYTICS.md](./GEEZ_DIGGERZ_ANALYTICS.md) | The checked-in ordered-triple matrix compresses cleanly to `16` payout rows after the symmetric reel snapshot. |
| Gimboz Smash ✔︎ | [GIMBOZ_SMASH_ANALYTICS.md](./GIMBOZ_SMASH_ANALYTICS.md) | Exact one-or-two interval play collapses to a compact cover-count table because interval placement does not change EV. |
| Glyde or Crash ✔︎ | [GLYDE_OR_CRASH_ANALYTICS.md](./GLYDE_OR_CRASH_ANALYTICS.md) | Exact fixed-target crash EV stays compact as one closed-form table over representative multipliers. |
| Hi-Lo Nebula ✔︎ | [HI_LO_NEBULA_ANALYTICS.md](./HI_LO_NEBULA_ANALYTICS.md) | The verified rank-only paytable collapses to a compact per-rank branch table with exact hit rates and branch EV. |
| Sushi Showdown ✔︎ | [SUSHI_SHOWDOWN_ANALYTICS.md](./SUSHI_SHOWDOWN_ANALYTICS.md) | The checked-in ordered-triple matrix stays readable as a `45`-row exact per-spin distribution. |
| Video Poker ✔︎ | [VIDEO_POKER_ANALYTICS.md](./VIDEO_POKER_ANALYTICS.md) | Exact documented final-hand/paytable surface plus jackpot formula; pre-draw policy remains strategy-dependent. |
| Gimboz of the Galaxy | [GIMBOZ_GALAXY_ANALYTICS.md](./GIMBOZ_GALAXY_ANALYTICS.md) | Public component awards, per-reel frequencies and historical replay agreement; full base/bonus probabilities, RTP and maximum remain unverified. |
| Blizzard Blitz | [BLIZZARD_BLITZ_ANALYTICS.md](./BLIZZARD_BLITZ_ANALYTICS.md) | Complete visible component awards and live strip counts; full cascade/bonus odds, RTP and maximum remain unverified. |
| Dojo Drop | [DOJO_DROP_ANALYTICS.md](./DOJO_DROP_ANALYTICS.md) | Dated live configuration, block factors and gross cap; complete outcome probabilities remain unverified. |
| Reel Pirates | [REEL_PIRATES_ANALYTICS.md](./REEL_PIRATES_ANALYTICS.md) | Public mechanics and observed running statistics are useful, but exact odds are intentionally not claimed. |
| HV-MTL Scrapyard | [Mode and Vault comparison](../worlds/HV-MTL%20Scrapyard/README.md) | Wagers, fees, drop rates, pull EV, RTP, variance, contracts and Pull Pass. |
| Scrap Crusher | [SCRAP_CRUSHER_ANALYTICS.md](./SCRAP_CRUSHER_ANALYTICS.md) | Tumble paytable, replay-model weights and operator RTP components. |
| Scrap Forge | [SCRAP_FORGE_ANALYTICS.md](./SCRAP_FORGE_ANALYTICS.md) | Dated wager limits, material awards and conditional AMP statistics. Complete odds are unknown. |
| Scrap Magnet | [SCRAP_MAGNET_ANALYTICS.md](./SCRAP_MAGNET_ANALYTICS.md) | Six on-chain drop tables, charge accrual and prize-value versus nominal RTP. |

## Selection Rule

Prefer this folder for games where:

- the repo already stores the exact payout surface or a reproducible closed-form formula;
- the number of materially distinct outcome rows is small enough to read in Markdown;
- the document helps choose a configuration, not just restate RTP;
- or the document clearly states why a complete exact table or variance cannot be recovered from local data.

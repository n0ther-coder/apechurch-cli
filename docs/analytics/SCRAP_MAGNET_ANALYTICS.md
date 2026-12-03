# Scrap Magnet analytics

The six tier tables below come from `getTier(uint8)` on ApeChain mainnet
at block `56422892` (2026-12-01 15:31:23.0 UTC). One round buys 1–10
drops at one stake. Prizes come from the shared AMP Vault. See the
[contract evidence](../verification/SCRAP_MAGNET_CONTRACT.md),
[official rules and odds](https://www.ape.church/games/hv-mtl-scrapyard/magnet),
and [shared Vault analytics](../worlds/HV-MTL%20Scrapyard/README.md).

The shared Vault also serves [Scrap Crusher](SCRAP_CRUSHER_ANALYTICS.md),
which awards pulls on paid spins. Magnet's expected meter redemption
is specific to its drop tables.

## Odds per drop

Each column totals exactly 10,000,000. The contract stores cumulative
boundaries. Each weight is the difference from the preceding boundary,
starting from zero. A dash means the outcome is unavailable in that tier.
Crate rows describe direct grabs and exclude guaranteed meter crates.

| Outcome | 25 APE | 50 APE | 75 APE | 250 APE | 500 APE | 750 APE |
|---|---:|---:|---:|---:|---:|---:|
| 1 target crate | 748,581 | 1,876,501 | 3,585,582 | 952,248 | 2,412,969 | 4,685,654 |
| 2 target crates | 171,104 | 319,927 | 434,615 | 190,449 | 340,480 | 425,969 |
| 3 target crates | 85,552 | 147,659 | 173,846 | 88,876 | 148,035 | 159,738 |
| 5 target crates | 42,776 | 73,829 | 86,923 | 38,090 | 59,214 | 53,246 |
| Standard upgrade to 1 Premium crate | 21,388 | 43,067 | 65,192 | — | — | — |
| Scrap 2× | 44,653 | 37,695 | 28,269 | 43,652 | 35,197 | 23,377 |
| Scrap 1× | 178,612 | 150,780 | 113,077 | 174,607 | 140,786 | 93,508 |
| Scrap 0.5× | 535,836 | 452,341 | 339,231 | 523,820 | 422,358 | 280,524 |
| Scrap 0.2× | 1,786,120 | 1,507,804 | 1,130,769 | 1,746,067 | 1,407,860 | 935,079 |
| Scrap 0× | 6,385,378 | 5,390,397 | 4,042,496 | 6,242,191 | 5,033,101 | 3,342,905 |

Standard uses stakes 25, 50 and 75 APE. Premium uses 250, 500 and 750 APE.
For each stake the base wager is stake × drops. The total range is
25–7,500 APE before VRF and sender gas.

## Charge and finite runs

Standard and Premium have independent charge balances. Every miss adds
20% of the stake to the active balance, including misses with scrap cash.
Direct grabs preserve charge. A Standard balance reaching 100 APE or a
Premium balance reaching 1,000 APE awards a crate and carries over the
excess. The contract exposes one last-play timestamp, one expiry and an
eligibility flag per wallet. The published inactivity period is 30 days.

For a fixed tier, let `q` be the miss probability and `M` the number of
misses in `n` drops. In a model with independent uniform bucket draws,
`M ~ Binomial(n, q)`. For eligible opening charge `C`, credit per miss
`a` and threshold `T`, the guaranteed crate count and closing charge are
`floor((C + aM) / T)` and `(C + aM) mod T`. This model assumes the charge
is valid throughout the round. The chance of a direct crate is `1 − qⁿ`
for at least one drop in the batch. The event that a miss produces positive
scrap and a meter crate must be counted once when computing the chance of
any award. A crate can be cash or an NFT, so crate, cash payout, push, and
positive net PnL probabilities answer different questions.

## Return models

| Stake (APE) | Direct crate per drop | Scrap cash EV / stake | Player prize-value RTP | Nominal tracker RTP |
|---:|---:|---:|---:|---:|
| 25 | 10.69401% | 8.93060% | 88.91306% | ≈97.80% |
| 50 | 24.60983% | 7.53901% | 88.77389% | ≈97.80% |
| 75 | 43.46158% | 5.65384% | 88.58538% | ≈97.80% |
| 250 | 12.69663% | 8.73034% | 88.89301% | ≈97.80% |
| 500 | 29.60698% | 7.03931% | 88.72393% | ≈97.80% |
| 750 | 53.24607% | 4.67540% | 88.48754% | ≈97.80% |

Player RTP sums scrap cash, direct crate EV, and
`0.20 × stake × q × 0.90` per drop in meter accrual. It uses expected
prize values of 90 and 900 APE per Standard and Premium crate, based on
the site's 90% prize-return assumption, with eventual redemption and no
expiry. The nominal tracker values crates at 100 and 1,000 APE and counts
meter awards when the meter fires. Its long-run equivalent values
each unit of charge at par. Both figures are before transaction costs.
For a given round quote, divide the expected gross return by
`base wager + VRF fee + sender gas` to obtain the modeled all-in RTP.

Keep realized APE, NFT marks, and later sale proceeds separate. When an
NFT is sold, realized return uses the proceeds once. Unredeemed meter
charge has no cash payout. The shared Vault snapshot establishes
single-capsule odds and moments at this block. Correlations, inventory
depletion, and intervening state changes between multiple draws remain
unverified. Exact cash-only and marked full-round distributions,
variance, maximum combined payout, and net-profit probabilities are
therefore unavailable. Report variance in APE² and divide by the
squared total wager for multiplier variance. [Vault snapshot](../worlds/HV-MTL%20Scrapyard/README.md#aggregate-prize-snapshot)

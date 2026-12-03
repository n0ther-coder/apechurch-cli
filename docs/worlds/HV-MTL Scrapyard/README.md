# HV-MTL Scrapyard

Scrap Forge, Scrap Crusher and Scrap Magnet are three wagering modes on
ApeChain. They share the AMP Prize Vault with Pull Pass redemption. Each
game defines its own wager, randomness, awards and fees. Start at the
[Scrapyard](https://www.ape.church/games/hv-mtl-scrapyard) or open the
[AMP Vault](https://www.ape.church/games/hv-mtl-scrapyard/vault) directly.

## Modes and wager limits

| Mode | APE per paid play | Paid plays per session | Base wager range (APE) | Vault access |
|---|---|---|---:|---|
| [Scrap Forge](https://www.ape.church/games/hv-mtl-scrapyard/forge) | 10, 50, 100, 500, 1,000 | Up to 15, 15, 15, 8, 4 respectively | 10–4,000 | AMP can award 1, 5 or 10 Standard capsules or 5 or 10 Premium capsules, according to stake |
| [Scrap Crusher](https://www.ape.church/games/hv-mtl-scrapyard/crusher) | 2.5, 5, 10, 25, 50, 100 | 1–20 at the reference block | 2.5–2,000 | Paid spins can award both classes of pull. The session banks them for delivery. |
| [Scrap Magnet](https://www.ape.church/games/hv-mtl-scrapyard/magnet) | 25, 50, 75, 250, 500, 750 | 1–10 at the reference block | 25–7,500 | Direct grabs, Standard-to-Premium upgrades and guaranteed meter crates |
| [Pull Pass](https://www.ape.church/games/hv-mtl-scrapyard/vault) | No APE wager | One capsule per redeemed pass | — | Redeem a Standard or Premium pass for its corresponding capsule |

Game sessions use one denomination. In the CLI, `--bet-split` / `--bet`
sets the denomination and `--split` sets the paid count. The count aliases
are `--forges`, `--spins` and `--drops`. A budget with a denomination and
no count buys whole paid plays up to that tier's limit and leaves the rest
available. Use `game <name> --quote` for current cost and `--round <id>`
for settlement. Magnet also exposes both persistent charge balances via
`game magnet --meter`. Pull Pass redemption is available through the website.
[Command reference](../../COMMAND_REFERENCE.md#scrap-forge)

| Mode | APE paid above the wager | Allocation within the wager |
|---|---|---|
| Forge | Game-specific live VRF quote plus sender gas | 2.5% platform allocation observed in transfer traces |
| Crusher | 0.045 APE VRF at block 56,535,991, tier base executor fee of 0.04, 0.05 or 0.10 APE, plus 0.005 APE per paid spin and sender gas | Game getter returned 3.2% at the same block |
| Magnet | 0.130 APE plus 0.002 APE per drop for VRF at block 56,422,892, plus sender gas | 2% platform allocation observed in a trace |
| Pull Pass | The official redemption call is nonpayable. The owner's network gas still applies. | The pass is consumed. Its existing escrow must cover the open capsule's price. |

## AMP Vault and Pull Pass

Each delivered capsule contains one prize. The Vault exposes Standard and
Premium pools over shared inventory, with class-specific cash bundles,
eligible NFTs and weights. The website displays per-capsule odds. Game
histories and My Vault Pulls expose draw and delivery status, including
requests that are queued or owed. A game can finish before its Vault
delivery completes.

Pull Pass provides direct entry to the Vault. Ape Church describes
distribution through its campaigns, HV-MTL events and giveaways,
without direct sales. Connect the wallet holding the pass, choose the
available class, then use **Pull**. The official
frontend checks ownership, capsule availability and the pass's escrow
before submitting the nonpayable redemption. A successful redemption
burns the pass for one capsule of the same class. Gas and any acquisition
cost affect the holder's net result. Redemption has no wager denominator
for an RTP calculation. [Official Pull Pass rules](https://www.ape.church/_next/static/chunks/34829-7c3a50ea8ec3c952.js) ·
[Public Pull Pass ABI](https://www.ape.church/_next/static/chunks/97003-0d6135f94e2d58a5.js)

| Capsule | Nominal price (APE) | Prize-value EV (APE) | Prize-value Var (APE²) | Cash-only EV (APE) | Cash-only Var (APE²) |
|---|---:|---:|---:|---:|---:|
| Standard | 100 | 90.0000 | 90,863.05 | 6.1821 | 563.65 |
| Premium | 1,000 | 900.0000 | 3,270,172.63 | 68.2071 | 19,665.63 |

These are per-capsule moments of the [dated snapshot](#aggregate-prize-snapshot).
Prize value includes listing marks, while the cash-only column includes APE
prizes and assigns zero cash to NFT awards. A mark of an NFT is indicative.
The website describes the displayed mark as the lower of floor and best
offer. An available sell-back quote is time-limited. Use actual APE proceeds
for a sale and account for the original award only once.

### Vault Pulls: probabilità e Expected Value

Each wagering row is **per paid forge, spin or drop**. The first two numeric
columns give the chance of at least one immediate pull of that class.
`E[S]` and `E[P]` count expected immediate Standard and Premium pulls.
Gross EV values immediate pulls at the dated prize means of 90 and 900 APE.
Only Magnet has a separate persistent meter. Its credit EV assumes eventual
redemption without expiry. Pull Pass rows are conditional on a successful
redemption of the indicated class.

| Mode | Stake (APE) or pass class | P(Standard ≥ 1) | P(Premium ≥ 1) | E[S] | E[P] | Immediate Vault EV (APE) | Meter credit EV (APE) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Forge | 10 | 1% | 0% | 0.01 | 0 | 0.90 | — |
| Forge | 50 | 1% | 0% | 0.05 | 0 | 4.50 | — |
| Forge | 100 | 1% | 0% | 0.10 | 0 | 9.00 | — |
| Forge | 500 | 0% | 1% | 0 | 0.05 | 45.00 | — |
| Forge | 1,000 | 0% | 1% | 0 | 0.10 | 90.00 | — |
| Crusher | 2.5 | ≈0.09009% | ≈0.00756% | 0.0012870 | 0.0000858 | 0.19305 | — |
| Crusher | 5 | ≈0.18018% | ≈0.01513% | 0.0025740 | 0.0001716 | 0.38610 | — |
| Crusher | 10 | ≈0.36101% | ≈0.03026% | 0.0051480 | 0.0003432 | 0.77220 | — |
| Crusher | 25 | ≈0.90090% | ≈0.07564% | 0.0128700 | 0.0008580 | 1.93050 | — |
| Crusher | 50 | ≈1.80180% | ≈0.15129% | 0.0257400 | 0.0017160 | 3.86100 | — |
| Crusher | 100 | ≈3.61011% | ≈0.30211% | 0.0514800 | 0.0034320 | 7.72200 | — |
| Magnet | 25 | 10.48013% | 0.21388% | 0.1561325 | 0.0021388 | 15.97684 | 4.01877 |
| Magnet | 50 | 24.17916% | 0.43067% | 0.3328477 | 0.0043067 | 33.83232 | 6.78512 |
| Magnet | 75 | 42.80966% | 0.65192% | 0.5410965 | 0.0065192 | 54.56596 | 7.63269 |
| Magnet | 250 | 0% | 12.69663% | 0 | 0.1790224 | 161.12016 | 39.28652 |
| Magnet | 500 | 0% | 29.60698% | 0 | 0.3834104 | 345.06936 | 63.35372 |
| Magnet | 750 | 0% | 53.24607% | 0 | 0.6283036 | 565.47324 | 63.11781 |
| Pull Pass | Standard | 100% | 0% | 1 | 0 | 90.00 | — |
| Pull Pass | Premium | 0% | 100% | 0 | 1 | 900.00 | — |

Forge uses the frontend's 1% AMP marginal and the full advertised
allocation on a hit. For `n` independent forges, the chance of any AMP
would be `1 − 0.99ⁿ`. Independence remains open.

Crusher's incidence columns are reciprocals of the rounded Analytics
denominators. The expected counts use the replay model's 7.722% target
for Vault prize value with its 60/40 Standard/Premium split, before
32-bit probability rounding. After a successful class trigger, each
extra pull continues with probability 30% for Standard or 12% for
Premium, capped at eight or three pulls respectively. Both classes can
hit on the same paid spin. Their joint incidence cannot be obtained
by adding the two columns.

Magnet uses the pinned tier weights. Each miss adds 20% of the stake
to the meter for that denomination's class, including misses with cash
scrap. A Standard meter fires at 100 APE and a Premium meter at
1,000 APE, carrying excess charge forward. A direct grab preserves
charge. The UI publishes a 30-day inactivity period. Meter payout
probability depends on valid opening charge, the threshold and batch
size. The expected credit column values accrual and does not count
a guaranteed crate as already delivered.

## RTP components and variance

RTP below is expected gross return over the base wager. For a fixed quote,
all-in RTP uses the full paid cost including the additional fees and
sender gas. The prize-value column counts expected NFT value; realized
cash can differ. The nominal column values capsules at their nominal
prices. These models do not establish profit probability.

| Mode / APE per paid play | Game cash | Immediate Vault | Meter credit | Player prize-value RTP | Nominal valuation |
|---|---:|---:|---:|---:|---:|
| Forge / all tiers | 87.30% materials | 9.00% | — | **96.30%** | 97.30% implied by nominal capsule prices |
| Crusher / all tiers | 88.72% slot cash | 7.72% | — | **96.44%** | ≈97.30% |
| Magnet / 25 | 8.93060% scrap | 63.90738% | 16.07508% | **88.91306%** | ≈97.80% |
| Magnet / 50 | 7.53901% scrap | 67.66465% | 13.57023% | **88.77389%** | ≈97.80% |
| Magnet / 75 | 5.65384% scrap | 72.75462% | 10.17692% | **88.58538%** | ≈97.80% |
| Magnet / 250 | 8.73034% scrap | 64.44806% | 15.71461% | **88.89301%** | ≈97.80% |
| Magnet / 500 | 7.03931% scrap | 69.01387% | 12.67074% | **88.72393%** | ≈97.80% |
| Magnet / 750 | 4.67540% scrap | 75.39643% | 8.41571% | **88.48754%** | ≈97.80% |
| Pull Pass | — | EV per capsule | — | — | Capsule price |

The Crusher slot estimate splits into 59.77% base, 10.57% Jumpstart
and 18.38% Rift Shift. The operator publishes these simulation results
without a sample size or error bounds. Free spins contribute to the
triggering paid spin's slot cash and generate no pulls. Applying the
dated cash-only Vault means to the same pull model suggests another
0.55% in Vault cash, for ≈89.27% before fees. Forge's corresponding
cash-only proxy is ≈87.92% for Standard tiers and ≈87.98% for Premium.
Both calculations assume the cash means stay constant across draws.

| Mode | Available variance | Remaining limit |
|---|---|---|
| Forge | Material-only variance is 3.7039964 in squared wager units per forge. Under the exclusive material-or-AMP model with conditional AMP mean 9×, full variance is `4.3487564 + 0.01 × Var(AMP payout / stake given AMP)`. | Conditional multi-capsule variance and correlations between forges remain open. |
| Crusher | No established slot or full-round variance. The slot cash cap is 2,500× per paid spin including Rift. | The complete slot distribution, joint pull counts and conditional Vault values are required. |
| Magnet | Scrap-only variance by increasing stake is 0.0482872, 0.0418121, 0.0324226, 0.0473794, 0.0393926 and 0.0272691 in squared wager units per drop. | Full variance depends on the opening meter, draw dependencies and delivery values. |
| Pull Pass | A single successfully redeemed pass uses the corresponding capsule variance in APE² from the snapshot above. | Inventory updates can change the next draw. |

For a batch with total wager `W`, multiplier variance is
`Var(total payout) ⁄ W²`. A cash-only or marked variance must keep
the same return definition throughout. Batch variance includes covariances
between plays and between Vault draws. Exact combined bounds, push and
profit frequencies remain open for all three wagering modes.

## Drop rates and mechanics

### Scrap Forge

One VRF word determines a session of forges. The published frontend
weights below describe unconditional material awards and AMP incidence
per forge. The 50× award applies to the material component.
[Forge analytics](../../analytics/SCRAP_FORGE_ANALYTICS.md)

| Material or trigger | Gross multiplier | Probability |
|---|---:|---:|
| Cast Iron | 0.2× | 37.0835% |
| Steel | 0.5× | 28.9164% |
| Zinc | 1× | 14.2001% |
| Lead | 1.5× | 9.3400% |
| Aluminum | 2× | 5.9000% |
| Stainless Steel | 4× | 2.5600% |
| Brass | 10× | 0.7500% |
| Copper | 25× | 0.1930% |
| Tungsten Carbide | 50× | 0.0570% |
| AMP | Vault allocation by tier | 1.0000% |

### Scrap Crusher

The 6×5 board pays by count anywhere. Wins craft upgraded pieces.
Crafted parts can make HV Core wilds, which apply to orthogonally
adjacent symbol types. One paying tumble advances Overclock through
1×, 1.25×, 1.5×, 2×, 3×, 5×, 10× and 14×. Jumpstart has a 15%
conditional chance after a dead base chain with no Rift trigger and
replaces one biased column. Three, four or at least five Shards start
six, eight or ten Rift spins. Rift has a 5× bonus floor within the
2,500× slot cap. EVO removes Tyre at three crafted HV Cores, then
removes Steel Beam and grants two spins at six. Rift does not retrigger.
[Crusher analytics](../../analytics/SCRAP_CRUSHER_ANALYTICS.md)

Rates below describe one symbol draw, before Jumpstart bias or Rift EVO.
The integer replay-client denominators are 9,837 base and 9,800 Rift.
Symbol awards are multiples of one paid spin before Overclock.

| Symbol | Base drop | Rift drop | 8–9 | 10–11 | 12+ | Crafts |
|---|---:|---:|---:|---:|---:|---|
| Copper Coil | 12.70713% | 17.34694% | 1× | 1.2× | 2.5× | Power Cell |
| Steel Beam | 17.28169% | 14.28571% | 0.5× | 1.2× | 2.5× | Gear |
| Circuit Board | 14.74027% | 17.34694% | 1× | 1.2× | 2.5× | Chip |
| Tyre | 14.74027% | 14.28571% | 1× | 1.2× | 2.5× | Piston |
| Gear | 10.77564% | 10.20408% | 1× | 1.5× | 3× | HV Core |
| Piston | 10.77564% | 10.20408% | 1× | 1.8× | 4× | HV Core |
| Chip | 9.86073% | 9.18367% | 1× | 2.2× | 6× | HV Core |
| Power Cell | 7.82759% | 7.14286% | 1.25× | 3× | 10× | HV Core |
| HV Core | 0% | 0% | — | — | — | — |
| Shard | 1.29104% | 0% | — | — | — | — |

### Scrap Magnet

The target class is Standard at 25–75 APE and Premium at 250–750 APE.
Each row gives a bucket's weight divided by 10,000,000 at block
56,422,892. Scrap buckets also credit the applicable meter.
[Magnet analytics](../../analytics/SCRAP_MAGNET_ANALYTICS.md)

| Per-drop outcome | 25 APE | 50 APE | 75 APE | 250 APE | 500 APE | 750 APE |
|---|---:|---:|---:|---:|---:|---:|
| 1 target crate | 7.48581% | 18.76501% | 35.85582% | 9.52248% | 24.12969% | 46.85654% |
| 2 target crates | 1.71104% | 3.19927% | 4.34615% | 1.90449% | 3.40480% | 4.25969% |
| 3 target crates | 0.85552% | 1.47659% | 1.73846% | 0.88876% | 1.48035% | 1.59738% |
| 5 target crates | 0.42776% | 0.73829% | 0.86923% | 0.38090% | 0.59214% | 0.53246% |
| Standard upgrade to 1 Premium crate | 0.21388% | 0.43067% | 0.65192% | — | — | — |
| Scrap 2× | 0.44653% | 0.37695% | 0.28269% | 0.43652% | 0.35197% | 0.23377% |
| Scrap 1× | 1.78612% | 1.50780% | 1.13077% | 1.74607% | 1.40786% | 0.93508% |
| Scrap 0.5× | 5.35836% | 4.52341% | 3.39231% | 5.23820% | 4.22358% | 2.80524% |
| Scrap 0.2× | 17.86120% | 15.07804% | 11.30769% | 17.46067% | 14.07860% | 9.35079% |
| Scrap 0× | 63.85378% | 53.90397% | 40.42496% | 62.42191% | 50.33101% | 33.42905% |

## Aggregate prize snapshot

At ApeChain block 56,422,892 (2026-12-01 15:31:23.0 UTC), the snapshot
includes every active positive-weight NFT per class and combines
repeated APE amounts across the two cash bundles. Rarity follows the
frontend thresholds of 200 APE for Uncommon, 1,000 APE for Rare,
5,000 APE for Epic and 50,000 APE for Legendary. The snapshot contains
no Legendary entries.

| Capsule | Rarity | Entries | NFT entries | Probability | EV contribution (APE) | Second moment contribution (APE²) |
|---|---|---:|---:|---:|---:|---:|
| Standard | Common | 110 | 106 | 88.299340% | 47.8892 | 6,166.96 |
| Standard | Uncommon | 71 | 70 | 11.061313% | 24.7301 | 5,694.74 |
| Standard | Rare | 40 | 38 | 0.550689% | 11.4339 | 28,697.25 |
| Standard | Epic | 19 | 19 | 0.088658% | 5.9468 | 58,404.10 |
| **Standard total** | | **240** | **233** | **100%** | **90.0000** | **98,963.05** |
| Premium | Common | 3 | 1 | 51.441373% | 39.6440 | 3,857.93 |
| Premium | Uncommon | 4 | 2 | 19.563184% | 63.0205 | 24,543.87 |
| Premium | Rare | 39 | 38 | 25.011593% | 525.8186 | 1,329,879.51 |
| Premium | Epic | 21 | 19 | 3.983851% | 271.5170 | 2,721,891.31 |
| **Premium total** | | **67** | **60** | **100%** | **900.0000** | **4,080,172.63** |

Inventory share is the entry count in a rarity divided by the total
entry count. Draw probability sums its individual probabilities.
For each capsule, EV is `Σ pᵢVᵢ`, and variance is
`Σ pᵢVᵢ² − (Σ pᵢVᵢ)²`. Values use the pinned `listingValue` for NFTs.
The cash-only second moments are 601.87 and 24,317.84 APE², respectively.

In the public model the effective NFT weight is
`floor(10^45 ⁄ configuredWeight)`. A cash weight within its bundle
is normalized by that bundle's weight sum. Both contributions use the
capsule denominator `xLow + xHigh + sNft`, applying the respective
bundle weight to cash. The enumerated NFT weights match `sNft` for
both classes at the pinned block. Replenishment, removal and earlier
draws can change the distribution.
[Vault ABI](https://www.ape.church/_next/static/chunks/96963-a8a743512a550ba5.js) ·
[Frontend probability model](https://www.ape.church/_next/static/chunks/34829-7c3a50ea8ec3c952.js)

## Contracts and ABI verification

All addresses below are public deployments on ApeChain mainnet
(chain ID 33,139). At block 56,535,991 the three games, Pull Pass and
the Vault Lens returned the same address from `vault()`.

| Component | Address and source | Evidence |
|---|---|---|
| Forge | [Game](https://apescan.io/address/0x4992Ad0cBc2B6320d8986B5a5d995125bF4AD95d) · [Lens](https://apescan.io/address/0x93dbEEE1E93dA2f1BEf8FFeF00F7bc8410e0656d) | Public payload, tier and quote reads, ordered round and Vault draws. Full deployed source, RNG and payout coverage remain open. |
| Crusher | [Game](https://apescan.io/address/0xEa5d612eD6a02bDE185cd9DFEc49bC8b257c694C) · [Lens](https://apescan.io/address/0x35c3f57671BcC91B47d802EcB20eab26ab370601) | Public payload and replay, live limit and fee getters, boundary simulations and settled payout parity. Full source and exceptional settlement paths remain open. |
| Magnet | [Game](https://apescan.io/address/0x4EF4eD3BbA5CbF865D5D1D513806AE8B3CA7Ef4B) · [Lens](https://apescan.io/address/0x3B3db205b739489ebD1af466b11c543598094461) | On-chain cumulative weights, meter and quote getters, simulations and seed replay. Full source and exact meter expiry behavior remain open. |
| Shared AMP Vault | [Vault](https://apescan.io/address/0xc7C9276ED86ce559029C5a6b25760b3DDf3273d7) · [Vault Lens](https://apescan.io/address/0x41F6679e80F888C0280A9611EaEa6F751B4196D9) | Request and delivery reads plus the dated aggregate weight model. Draw dependencies and exceptional settlement remain open. |
| Pull Pass | [AMP Vault Pull Pass](https://apescan.io/address/0xA016d8942a4f51cf4Ad8a98BFA3069E5B5DD1fa1) | Public frontend exposes per-pass kind and escrow and uses nonpayable `redeem(uint256)`. This route is outside the CLI game catalog. |

The three wagering adapters remain `abiVerified: false` under the
[ABI verification standard](../../ABI_VERIFICATION.md). The contract
notes cover the available evidence for
[Forge](../../verification/SCRAP_FORGE_CONTRACT.md),
[Crusher](../../verification/SCRAP_CRUSHER_CONTRACT.md) and
[Magnet](../../verification/SCRAP_MAGNET_CONTRACT.md).

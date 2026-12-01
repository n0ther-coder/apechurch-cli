# HV-MTL Scrapyard and AMP Prize Vault

HV-MTL Scrapyard offers Scrap Forge, Scrap Crusher and Scrap Magnet with
a shared AMP Prize Vault. The Vault also accepts Pull Pass redemption.
Forge awards materials and can trigger AMP capsules. Crusher uses a
spin-based crate game. Magnet awards scrap cash, direct crates, and
meter crates. Each game has its own wagers, fees, and settlement rules.
[Scrapyard](https://www.ape.church/games/hv-mtl-scrapyard) ·
[Scrap Forge](SCRAP_FORGE_ANALYTICS.md) ·
[Scrap Magnet](SCRAP_MAGNET_ANALYTICS.md)

## Capsule snapshots

Each capsule awards a prize. Standard and Premium use different odds and
eligibility, including different ranges of ApeCoin prizes. The UI's odds
are per capsule. Its inventory lists NFT and APE entries under Common,
Uncommon, Rare, and Epic. The inventory can change with replenishment and
awards. Exact sampling, depletion and the treatment of multiple capsules
require contract evidence.

The UI describes an NFT's displayed value as the lower of floor and best
offer. An indicative mark can differ from realized proceeds. Keep APE
prizes and NFT transfers separate, and record a mark's source and timestamp
when calculating a marked return. My Vault Pulls can present a time-limited
sell-back offer. The quoted amount and clock belong to the offer. Use the
confirmed APE transfer for realized sale proceeds. The CLI reports gameplay
and Vault delivery and leaves the sale to the wallet owner.

Given a complete timestamped snapshot of prize entries with probability
`p_i` and value `V_i` in the same unit:

```text
Inventory share by rarity = count of that rarity / count of all entries
Drop probability by rarity = sum(p_i) in that rarity
Capsule EV = sum(p_i × V_i)
Capsule variance = sum(p_i × V_i²) − EV²
```

Sum the reciprocals of displayed “1 in N” denominators to get approximate
rarity odds when every eligible entry in that category has been captured.
Report missing probability mass and rounding. A partial EV is the measured
contribution of its entries, not the EV of the capsule.

Magnet uses capsule prices of 100 APE (Standard) and 1,000 APE (Premium)
for its nominal tracker. Its player RTP model values prizes at 90 APE
and 900 APE respectively. The published player RTP already includes
that ratio. The Vault inventory changes over time. Each game accounts
for crate payouts according to its own settlement rules.
[Forge rules](https://www.ape.church/games/hv-mtl-scrapyard/forge) ·
[Magnet return models](SCRAP_MAGNET_ANALYTICS.md#return-models)

## Aggregate prize snapshot

The table uses ApeChain block `56422892` (2026-12-01 15:31:23.0 UTC).
It includes every positive-weight active NFT in each capsule and
combines repeated amounts across the two cash bundles. Rarity follows
the frontend's APE value thresholds of 200 for Uncommon, 1,000 for Rare,
5,000 for Epic and 50,000 for Legendary. There were no Legendary
entries in this snapshot.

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

Weights follow the official frontend model. Each cash amount's share
within its bundle is its weight divided by the bundle's weight sum.
Each NFT's effective weight is `floor(10^45 / configuredWeight)`.
Both use the same capsule denominator `xLow + xHigh + sNft`, applying
the appropriate bundle weight to cash. The enumerated NFT weights
reconcile exactly with `sNft` for both capsules. Counts and probabilities
are per capsule. Prices use `listingValue` at the pinned block.
[Vault ABI](https://www.ape.church/_next/static/chunks/96963-a8a743512a550ba5.js) ·
[Frontend probability model](https://www.ape.church/_next/static/chunks/34829-7c3a50ea8ec3c952.js)

Value variance per capsule is 90,863.05 APE² for Standard and
3,270,172.63 APE² for Premium. Counting only delivered APE, the
single-capsule EV is 6.1821 APE for Standard and 68.2071 APE for Premium.
Cash-only second moments are 601.87 APE² and 24,317.84 APE² respectively.
These are snapshot moments. Multiple draws can change inventory and
weights, so the moments do not establish the variance of a multi-crate
play.

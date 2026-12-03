# Scrap Crusher analytics

Scrap Crusher is a 6-column × 5-row tumble slot. Crusher's rules and
transparency panel publish component awards and aggregate RTP. The dated
public replay client supplies the integer model below. Live limits and
fees come from ApeChain. See the [official game](https://www.ape.church/games/hv-mtl-scrapyard/crusher),
[contract evidence](../verification/SCRAP_CRUSHER_CONTRACT.md), and
[shared AMP Vault](../worlds/HV-MTL%20Scrapyard/README.md).

## Wager and fees

A session buys 1–20 paid spins at a single denomination. Bonus spins
have no separate wager. The six playable tiers span 2.5–2,000 APE in
base wager. The executor fee uses a tier-specific base plus 0.005 APE
per paid spin. The VRF fee was 0.045 APE per session at block
`56535991`. The 3.2% platform fee came from within the stake.
Network gas is additional.

| APE per spin | Base wager range (APE) | Executor base (APE) | Executor range (APE) | Value sent before gas (APE) |
|---:|---:|---:|---:|---:|
| 2.5 | 2.5–50 | 0.04 | 0.045–0.14 | 2.59–50.185 |
| 5 | 5–100 | 0.04 | 0.045–0.14 | 5.09–100.185 |
| 10 | 10–200 | 0.05 | 0.055–0.15 | 10.1–200.195 |
| 25 | 25–500 | 0.10 | 0.105–0.20 | 25.15–500.245 |
| 50 | 50–1,000 | 0.10 | 0.105–0.20 | 50.15–1,000.245 |
| 100 | 100–2,000 | 0.10 | 0.105–0.20 | 100.15–2,000.245 |

Use the live Lens quote for current fees. At this snapshot, a 2.5 APE
single-spin transaction carries 0.09 APE in contract fees, or 3.60%
of the stake. Twenty spins at that stake carry 0.185 APE in contract
fees, or 0.37% of the stake. Under the published 96.44% prize-value
model and before sender gas, these give approximately 93.09% and 96.08%
return on the amount sent, respectively. The calculation uses
`0.9644 × base wager ÷ (base wager + contract fees)`.

## Paytable and board rules

The multipliers are gross awards relative to the paid spin bet before
Overclock. Match counts include qualifying wild contributions.

| Symbol | 8–9 | 10–11 | 12+ | Base weight | Rift weight | Crafts |
|---|---:|---:|---:|---:|---:|---|
| Copper Coil | 1× | 1.2× | 2.5× | 1,250 | 1,700 | Power Cell |
| Steel Beam | 0.5× | 1.2× | 2.5× | 1,700 | 1,400 | Gear |
| Circuit Board | 1× | 1.2× | 2.5× | 1,450 | 1,700 | Chip |
| Tyre | 1× | 1.2× | 2.5× | 1,450 | 1,400 | Piston |
| Gear | 1× | 1.5× | 3× | 1,060 | 1,000 | HV Core |
| Piston | 1× | 1.8× | 4× | 1,060 | 1,000 | HV Core |
| Chip | 1× | 2.2× | 6× | 970 | 900 | HV Core |
| Power Cell | 1.25× | 3× | 10× | 770 | 700 | HV Core |
| HV Core | — | — | — | 0 | 0 | — |
| Shard | — | — | — | 127 | 0 | — |
| **Weight total** | | | | **9,837** | **9,800** | |

- Regular symbols pay by count anywhere on the board. An HV Core adds
  one to every regular symbol type it touches orthogonally. That can
  qualify a group with fewer than eight regular symbols. Simultaneous
  groups share the board evaluation and the multiplier. A shared
  Core contributes to each touched group and is removed once.
- Each winning group leaves one crafted symbol in its lowest regular
  winning cell, breaking row ties by the first column. Surviving
  symbols fall. Replacements fill the empty cells from top to bottom,
  processing columns in order. Shards remain in the board until the
  chain ends. The client evaluates up to 40 paying tumbles per chain.
- Overclock advances once per paying tumble through
  `1×, 1.25×, 1.5×, 2×, 3×, 5×, 10×, 14×` and holds at `14×`.
  The published replay starts a new ladder for each paid spin and at
  entry to Rift Shift. The Rift ladder carries between free spins.
- Jumpstart (Bot Kick) has a 15% conditional chance after a dead base
  chain with no Rift trigger. It replaces one randomly selected
  column. The bias adds 60% of the original pool weight to the most
  frequent paying symbol type outside the selected column, breaking
  ties in table order. There is at most one kick and its replacement
  can still produce no win.
- After base tumbles, 3, 4 or 5+ Shards start 6, 8 or 10 free spins.
  At three HV Cores crafted in the bonus, subsequent free spins omit
  Tyre. At six, subsequent free spins also omit Steel Beam and the
  bonus gains two spins. The corresponding pooled weights are 8,400
  and 7,000. Free spins neither retrigger Rift nor generate Vault pulls.
  At the end, the bonus cash alone is topped up to 5× when needed
  within the cap.
- The replay model caps base and Rift cash together at 2,500× per paid
  spin. At 100 APE this is 250,000 APE per paid spin. The cap applies to
  slot cash. The complete session payout including Vault prizes has
  no verified public upper bound.

The replay consumes separate deterministic board and pull streams per
paid spin. Overclock awards use units of 1 ⁄ 10,000 of the spin wager.
The [verification record](../verification/SCRAP_CRUSHER_CONTRACT.md)
describes the seed replay and its validation scope.

## Vault pull counts

The Standard and Premium incidence values are the denominators shown
in the operator's Analytics panel. They describe at least one pull of
that class in one paid spin. The model samples Premium first and
Standard second, and can award both in one spin. Each trigger awards
one pull. Each continuation uses 30% nominal probability for Standard
or 12% for Premium until the maximum of 8 or 3. The client rounds
probability thresholds into a 32-bit integer space. Its unrounded
parameter model allocates 60% of Vault prize-value EV to Standard and
40% to Premium. The client then marks separate board positions for
the awarded pulls.

| APE per paid spin | Standard, 1 in | Premium, 1 in |
|---:|---:|---:|
| 2.5 | 1,110 | 13,221 |
| 5 | 555 | 6,611 |
| 10 | 277 | 3,305 |
| 25 | 111 | 1,322 |
| 50 | 55.5 | 661 |
| 100 | 27.7 | 331 |

Ignoring integer rounding, the continuation model gives
`E[N] = p × (1 − q^m) ⁄ (1 − q)` with trigger probability `p`,
continuation probability `q` and maximum `m`. Applying class prize
means of 90 and 900 APE to just the displayed incidence values yields
approximately 5.97% of the spin wager. Including the additional pulls
explains the model's 7.72%. The published source does not establish
independence between streams or between spins. The UI banks pulls
until the session ends.

## Return and accounting

| Operator model component | Percentage of base wager |
|---|---:|
| Base game | 59.77% |
| Jumpstart | 10.57% |
| Rift Shift | 18.38% |
| Slot cash | 88.72% |
| Vault prize value | 7.72% |
| **Total player RTP** | **96.44%** |
| Nominal tracker | ≈97.30% |

The operator describes the slot components as simulation estimates and
does not publish the sample size or error bounds. The player model
already values the Standard/Premium capsules at 90/900 APE in expected
prizes. The nominal tracker uses their 100/1,000 APE capsule prices,
which raises the projected Vault contribution to 8.58%. These are
before-fee ratios across the six stakes.

Using the [dated shared Vault snapshot](../worlds/HV-MTL%20Scrapyard/README.md#aggregate-prize-snapshot),
the model's 60/40 class split and the snapshot's cash prize means of
6.1821 and 68.2071 APE suggest about 0.55% in additional Vault cash
return. Combined with the operator's slot cash estimate, that gives
approximately 89.27% before fees. This estimate assumes the dated
cash means apply to each pull regardless of the other draws and does
not include later NFT sales.

Settled cash PnL uses slot cash plus delivered Vault APE less the
wager and actual costs. NFT assets and available Vault marks are
separate. A later sale is a distinct transaction. Exact variance,
cash-only RTP including Vault prizes, win/push/profit frequencies,
probability of a payout of at least 2×, and exact batch distributions
require an independently verified slot distribution and complete
conditional Vault prize distributions.

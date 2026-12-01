# Scrap Magnet contract evidence

## Deployment

Scrap Magnet is deployed on ApeChain mainnet (chain ID 33139). At block
`56422892` the game runtime had 24,074 bytes with Keccak-256 hash
`0x9804f7549c4946768e8f5882b521d12f36b83d5427bc913969302cb23df3d357`.
The EIP-1967 implementation and beacon slots were empty. The deployment
is in the ABI verification backlog. The ABI used by the CLI comes from
the public frontend, with wire types corroborated by the reads and
simulations below.

- [Scrap Magnet deployment](https://apescan.io/address/0x4EF4eD3BbA5CbF865D5D1D513806AE8B3CA7Ef4B)
- [Magnet Lens deployment](https://apescan.io/address/0x3B3db205b739489ebD1af466b11c543598094461)
- [AMP Vault deployment](https://apescan.io/address/0xc7C9276ED86ce559029C5a6b25760b3DDf3273d7)
- [AMP Vault Lens deployment](https://apescan.io/address/0x41F6679e80F888C0280A9611EaEa6F751B4196D9)
- [Frontend play and replay bundle](https://www.ape.church/_next/static/chunks/app/games/hv-mtl-scrapyard/magnet/page-1ae0e7b43d0986ad.js)
- [Frontend ABI and replay helpers](https://www.ape.church/_next/static/chunks/34829-7c3a50ea8ec3c952.js)
- [Frontend Vault ABI and decoding](https://www.ape.church/_next/static/chunks/96963-a8a743512a550ba5.js)

## Play, limits and transaction costs

`play(address,bytes)` uses selector `0xc811ad71`. The inner payload is
`(uint8 tier, uint8 drops, uint256 gameId, address ref, bytes32 userRandomWord)`.
The amount sent is the base wager plus the live VRF fee. The ApeChain
receipt provides sender gas as gas used × effective gas price.

| Tier | Class | APE per drop | Maximum drops | Base maximum |
|---:|---|---:|---:|---:|
| 0 | Standard | 25 | 10 | 250 APE |
| 1 | Standard | 50 | 10 | 500 APE |
| 2 | Standard | 75 | 10 | 750 APE |
| 3 | Premium | 250 | 10 | 2,500 APE |
| 4 | Premium | 500 | 10 | 5,000 APE |
| 5 | Premium | 750 | 10 | 7,500 APE |

The game `paused()` and `getTier(uint8)` and Lens
`maxDropsAllowed(uint8)` and `getPlayValue(uint8,uint8)` are queried at
the same block. The quote verifies the amount, class and `value =
totalBet + vrfFee`. At block `56422892` all 60 supported combinations
quoted 0.130 APE plus 0.002 APE per drop for VRF, from 0.132 to 0.150 APE.
The CLI reads the fee for each transaction. An observed
submission trace routed 2% of the base wager to fee distribution, within
the original wager. A universal 2% schedule has not been established.

Read-only `eth_call` simulations on a synthetic funded account at that
block accepted 1 and 10 drops at the minimum and maximum tiers. They
reverted on zero drops, 11 drops and a tier outside 0–5. The Lens quoted
some invalid counts anyway. The signed path checks the limit locally
and on-chain, requires a successful estimate on the exact payload and
attempts submission once. A failed or ambiguous submission yields the
game ID for inspection.

## Meter and replay

`meters(address)` returns `(standard, premium, lastPlayed, expiresAt,
eligible)`. The first two values are in wei and the timestamps are Unix
seconds. The CLI reports both balances and the shortfall to the published
100 and 1,000 APE thresholds from the same read. A zero expiry means the
contract returned no expiry. The exact expiry boundary and the effect of
switching target classes remain unverified.

`getGameInfo(uint256)` returns ordered buckets, the per-drop stake,
game-side payout and scrap cash, direct and meter crate counts, selected
meter before and after the round, and the linked Vault request. The
frontend RNG replay takes the high 64 bits of
`keccak256(abi.encode(uint256 seed, uint256 dropIndex, uint256(0), uint256(0)))`,
reduces modulo 10,000,000 and selects the first cumulative boundary
greater than the result. The seed comes from `getGameEscrow(uint256)`.
Replay parity uses the tier at the queried block, so a change in weights
can affect reproduction of older rounds. Settled buckets stay authoritative.

## Vault settlement

The submission receipt records the player-indexed game ID and an ApeVRF
request. The inspector matches provider, wrapper, sequence and entropy
when verifying the game reveal. A separate Vault reveal is matched using
the Vault address and request ID on the game record, plus the receipt's
`RandomnessReceived`, `Pulled`, `RequestDone` and provider fulfillment
events. A wallet's later NFT transfer or cash sale is a distinct operation.

The Vault Lens `requestFull(uint256)` returns the request, capsule
groups, and packed results. The CLI validates the request consumer and
player, the direct and meter crate totals by class, and delivery status
per pull. NFT listing IDs can be resolved to a contract and token ID via
`listing(uint256)`. Pushed or claimed APE prizes add to the game's
scrap cash. The marked gross payout is reported when every NFT has a
mark. NFT marks and the price of a crate never enter cash PnL.
Pending requests, owed pulls, unconfirmed refunds and a game-side
cash fallback stay pending while confirmed delivery evidence is missing.
Replaying or polling a round only performs reads.

The checked round reads and replay were corroborated with historical
settlements. Signed CLI submission, retry behavior and uncertain
settlement handling were exercised with synthetic fixtures.
See [paytables and return assumptions](../analytics/SCRAP_MAGNET_ANALYTICS.md).

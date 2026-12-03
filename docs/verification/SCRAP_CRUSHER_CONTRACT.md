# Scrap Crusher contract evidence

## Deployment and source

On 2026-12-02 at ApeChain mainnet block `56535991` (chain ID `33139`),
the contracts matched the [operator's public Crusher game](https://www.ape.church/games/hv-mtl-scrapyard/crusher).

| Component | Address | Runtime bytecode |
|---|---|---:|
| [Game](https://apechain.blockscout.com/address/0xEa5d612eD6a02bDE185cd9DFEc49bC8b257c694C) | `0xEa5d612eD6a02bDE185cd9DFEc49bC8b257c694C` | 23,410 bytes |
| [Crusher Lens](https://apechain.blockscout.com/address/0x35c3f57671BcC91B47d802EcB20eab26ab370601) | `0x35c3f57671BcC91B47d802EcB20eab26ab370601` | 11,791 bytes |
| [AMP Vault](https://apechain.blockscout.com/address/0xc7C9276ED86ce559029C5a6b25760b3DDf3273d7) | `0xc7C9276ED86ce559029C5a6b25760b3DDf3273d7` | Linked by `vault()` |

Blockscout reports both Crusher contracts as unverified, with no proxy
implementations listed. Their EIP-1967 implementation slots read zero.
CLI metadata leaves `abiVerified` false. The deployed call path was
checked with read-only RPC calls and the public client ABI.

## Submission and quotes

The direct native APE path is `play(address player, bytes gameData)`.
Encode the inner bytes as `(uint8 tier, uint8 numSpins, uint256 gameId,
address ref, bytes32 userRandomWord)`. APE uses 18 decimal places.
The direct payer sends native APE and this path requires no token
allowance. Receipt gas is paid by the sender.

- Game `getTier(uint8)` returns stake, configured maximum paid spins,
  executor base fee and executor fee per paid spin. `paused()` gates play.
- Game `platformFee()` returned 320 basis points at the reference
  block. Submission traces show the 3.2% payment coming from within
  the base wager. The quote reports the allocation separately.
- Lens `maxSpinsAllowed(uint8)` reads the live ceiling. At the reference
  block the six CLI tiers (2.5, 5, 10, 25, 50 and 100 APE) each allowed
  20 spins. A configured 250 APE tier had a zero limit and was hidden
  in the production frontend.
- Lens `getPlayValue(uint8 tier, uint8 numSpins)` returns
  `(totalBet, vrfFee, executorFee, value)`. At the reference block
  VRF was 0.045 APE and executor was its tier base plus 0.005 APE per
  paid spin. The Lens computes quotes even for invalid counts and the
  closed tier. Validate the live cap, stake, pause state, quote
  reconciliation, and sender gas before broadcast.
- Read-only `play` simulations on a synthetic funded account at the
  reference block succeeded for 2.5 APE × 1 and 100 APE × 20.
  They reverted for 0 spins, 21 spins and the closed 250 APE tier.

## Round recovery and replay

`getGameInfo(uint256)` returns player, tier, requested and next spin
indexes, per-spin stake, arrays of cash awards and Standard/Premium
pulls, reported total, slot cash, capsule spend, Vault address and
request ID, owed flag, RNG/settlement flags, and timestamp. The CLI
polls this getter and reconciles the submitted wallet and wager before
recording a result. The indexed wallet/session submission log
(topic `0xea32a03505fd9f04d664676d72295a86c5fb0465e69654751907ca305bc1d1c7`)
supports wallet history discovery. The game replay route is
`/games/hv-mtl-scrapyard/crusher?id=<decimal-game-id>`.

The operator's [public replay bundle](https://www.ape.church/_next/static/chunks/5514-12d82b8ffe8ecdb3.js)
reads the seed from game `getGameEscrow(uint256)`. Its stream hashes
the ABI encoding of four `uint256` values: session seed, zero-based
paid-spin index, stream ID (0 for board, 1 for pulls), and a
zero-based word counter. It consumes four big-endian 64-bit draws per
hash. Bounded indexes use the draw modulo the bound. Bernoulli draws
compare the upper 32 bits to the integer threshold. This served as a
cross-check against one settled ten-spin round: each payout and both
pull counts matched, along with the total slot cash. Coverage of the
maximum win, every Rift transition, callback gas and preparatory
provider/seed derivation remains open. See [mechanics and RTP](../analytics/SCRAP_CRUSHER_ANALYTICS.md).

## Vault settlement

Once all paid spins are processed, the round reports aggregate slot cash
and class-specific pull counts. The linked Vault request supplies the
draw results. The CLI checks the consumer, player, grouped class
counts, draw length and delivery status before adding delivered Vault
APE to slot cash. It reports NFT identity and listing marks when
available. For owed draws, unconfirmed refunds, fallback payments
without a linked draw, or incomplete delivery, the CLI retains the
pending record and avoids claiming a final amount. The same read path
serves history, transaction inspection and recovery from timeout.
Read-only checks confirmed slot-only settlement and a linked Vault
settlement containing both an APE prize and an NFT.

The deployed Solidity, complete fee/refund and emergency delivery
paths, exact distribution of Vault prizes, and exhaustive replay
parity remain open for ABI promotion.

import { decodeAbiParameters, decodeFunctionData, encodeAbiParameters, formatEther, getAddress,
  isAddress, keccak256, parseAbi, parseEther, zeroAddress } from 'viem';
import { GAME_CONTRACT_ABI, SCRAP_MAGNET_CONTRACT } from '../constants.js';
import { resolveSpinWager } from '../split-spin.js';
import { getValidRefAddress, randomBytes32, randomUint256 } from '../utils.js';

const MAGNET_LENS = '0x3B3db205b739489ebD1af466b11c543598094461';
const VAULT_LENS = '0x41F6679e80F888C0280A9611EaEa6F751B4196D9';
export const MAGNET_TABLE_BLOCK = 56422892;
const DENOMINATOR = 10_000_000;
const THRESHOLDS = [parseEther('100'), parseEther('1000')];
const CLASSES = ['standard', 'premium'];
const MAX_DROPS = 10;

const TIERS = [
  [25, 0, [748581, 919685, 1005237, 1048013, 1069401, 1114054, 1292666, 1828502, 3614622, DENOMINATOR]],
  [50, 0, [1876501, 2196428, 2344087, 2417916, 2460983, 2498678, 2649458, 3101799, 4609603, DENOMINATOR]],
  [75, 0, [3585582, 4020197, 4194043, 4280966, 4346158, 4374427, 4487504, 4826735, 5957504, DENOMINATOR]],
  [250, 1, [952248, 1142697, 1231573, 1269663, 1313315, 1487922, 2011742, 3757809, DENOMINATOR]],
  [500, 1, [2412969, 2753449, 2901484, 2960698, 2995895, 3136681, 3559039, 4966899, DENOMINATOR]],
  [750, 1, [4685654, 5111623, 5271361, 5324607, 5347984, 5441492, 5722016, 6657095, DENOMINATOR]],
];
const CASH_BPS = [20000, 10000, 5000, 2000, 0];
const DIRECT_COUNTS = [1, 2, 3, 5];

export const SCRAP_MAGNET_GAME = Object.freeze({
  key: 'scrap-magnet', name: 'Scrap Magnet', aliases: Object.freeze(['scrapmagnet', 'magnet']),
  slug: 'hv-mtl-scrapyard/magnet', type: 'slots', contract: SCRAP_MAGNET_CONTRACT,
  abiVerified: false, explicitSelectionOnly: true,
  description: 'Drop for AMP Vault crates, scrap cash, and guaranteed crates from two persistent charge meters.',
  config: Object.freeze({
    spins: Object.freeze({ min: 1, max: MAX_DROPS, default: 1, cliName: 'split', cliAliases: Object.freeze(['drops']),
      description: 'Number of drops in one round. With a budget and --bet-split, an omitted count buys whole drops up to the tier limit.' }),
    betSplit: Object.freeze({ cliName: 'bet-split', cliAliases: Object.freeze(['bet']),
      description: 'APE per drop. Standard accepts 25, 50, or 75. Premium accepts 250, 500, or 750.' }),
  }),
  vrf: Object.freeze({ type: 'scrap-magnet' }),
});

export const SCRAP_MAGNET_BNF = Object.freeze([
  '<magnet-game> ::= "scrap-magnet" | "scrapmagnet" | "magnet"',
  '<magnet-play> ::= "play" ( <magnet-game> | "--game" <magnet-game> ) [ <ape> [ <magnet-count> ] ] ( <magnet-wager-option> | <magnet-stateless-option> | <play-shared-option> )*',
  '<magnet-bet> ::= "bet" "--game" <magnet-game> <magnet-wager-option>+ <magnet-stateless-option>*',
  '<magnet-stateless-option> ::= "--timeout" <integer> | "--x-gameId" <uint256> | "--x-ref" <address> | "--x-userRandomWord" <hash> | "--gp-ape" <points> | "--resilient" | "--no-resilient"',
  '<magnet-command> ::= "game" <magnet-name> [ <magnet-action> ] [ "--json" ]',
  '<magnet-name> ::= <magnet-game> | <game-display-name> | <game-prefix>',
  '<magnet-action> ::= "--meter" | "--limits" | "--paytable" <magnet-wager-option>* | "--quote" <magnet-wager-option>+ [ "--simulate-from" <address> ] | "--round" <uint256> | "--transaction" <hash> [ "--reveal" <hash> [ "--trace" ] ] [ "--vault-reveal" <hash> ]',
  '<magnet-wager-option> ::= "--amount" <ape> | ( "--bet-split" | "--bet" ) <ape-per-drop> | ( "--split" | "--drops" ) <magnet-count>',
  '<ape-per-drop> ::= "25" | "50" | "75" | "250" | "500" | "750"',
  '<magnet-count> ::= <integer> ; 1–10',
  '<uint256> ::= <integer> ; unsigned decimal integer below 2^256',
  '<address> ::= "0x" <hex-digit>{40}',
  '<hash> ::= "0x" <hex-digit>{64}',
  '; A stake alone or total alone means one drop. A total plus an explicit count must divide to a supported stake.',
  '; With a budget and stake but no count, the wager is the cost of the whole drops that fit, up to 10.',
  '; Loops use a fixed round wager with the flat betting strategy.',
]);

const VIEW_ABI = parseAbi([
  'function paused() view returns (bool)',
  'function getTier(uint8 tier) view returns (uint256 bet, uint8 capsule, uint8 nBuckets, uint8 maxDrops, uint16 meterRateBps, uint32 rtpPpb, uint256 maxDropHouseWei, uint24[] cum, uint8[] crates, uint16[] scrapBps)',
  'function maxDropsAllowed(uint8 tier) view returns (uint8)',
  'function getPlayValue(uint8 tier, uint8 drops) view returns (uint256 totalBet, uint256 vrfFee, uint256 value)',
  'function meters(address player) view returns (uint256 standard, uint256 premium, uint256 lastPlayed, uint256 expiresAt, bool eligible)',
  'function getGameInfo(uint256 gameId) view returns ((address player, uint8 tier, uint8 drops, uint256 betAmount, uint8[] bucketIndexes, uint256 totalPayout, uint256 scrapPayout, uint256 capsuleSpend, uint16 standardPulls, uint16 premiumPulls, uint16 meterPulls, uint8 meterKind, uint256 meterBefore, uint256 meterAfter, uint16 meterRateBps, address vault, uint256 vaultRequestId, bool owed, bool hasEnded, uint256 timestamp) info)',
  'function getGameEscrow(uint256 gameId) view returns (uint256 amountForHouse, uint256 capsuleEscrow, uint256 seed)',
  'function vault() view returns (address)',
  'function requestFull(uint256 requestId) view returns ((address consumer, uint64 createdAt, uint8 status, uint8 mask, uint16 totalPulls, address player, uint16 drawn, uint16 cursorGroup, uint16 cursorInGroup, uint16 groupCount, bytes32 ref, bytes32 seed, uint128 paid, uint64 vrfId, uint64 vrfRequestedAt, uint96 price0, uint96 price1) request, (uint8 capsule, uint16 pulls, uint16 tag)[] groups, uint256[] results)',
  'function listing(uint256 listingId) view returns ((address collection, uint32 slot, uint8 party, uint8 status, bool tokenValued, uint256 tokenId, address depositor, uint96 tokenValue, uint128 wS, uint128 wP) item)',
]);
const PAYLOAD = ['uint8', 'uint8', 'uint256', 'address', 'bytes32'].map((type) => ({ type }));
const SEED_INPUT = Array.from({ length: 4 }, () => ({ type: 'uint256' }));

const ape = (wei) => ({ wei: wei.toString(), ape: formatEther(wei) });
const time = (value) => value === 0n ? null : new Date(Number(value) * 1000).toISOString();
const read = (client, blockNumber, address, functionName, args = []) =>
  client.readContract({ address, abi: VIEW_ABI, functionName, args, blockNumber });

export function normalizeScrapMagnetWagerAliases({ amount, split, drops, spin, betSplit, bet }) {
  if (spin !== undefined) throw new Error('Use --bet-split or --bet for Scrap Magnet.');
  if (betSplit !== undefined && bet !== undefined) throw new Error('Use either --bet-split or --bet for Scrap Magnet.');
  if (split !== undefined && drops !== undefined) throw new Error('Use either --split or --drops for Scrap Magnet.');
  return { amount, split: split ?? drops, betSplit: betSplit ?? bet };
}

function positiveInteger(value, label) {
  const text = String(value).trim();
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text)) || Number(text) < 1) {
    throw new Error(`${label} must be a positive whole number.`);
  }
  return Number(text);
}

export function getScrapMagnetSelection(options) {
  const { amount, split, betSplit } = normalizeScrapMagnetWagerAliases(options);
  if (amount === undefined && split === undefined && betSplit === undefined) return null;
  const budget = amount !== undefined && betSplit !== undefined && split === undefined;
  const exactAmount = budget || amount === undefined ? undefined : positiveInteger(String(amount).trim().replace(/\.0+$/, ''), '--amount');
  if (exactAmount === undefined && betSplit === undefined) throw new Error('Specify a Scrap Magnet amount or stake per drop.');
  const count = split === undefined ? 1 : positiveInteger(split, 'Drop count');
  const stake = betSplit === undefined ? exactAmount / count
    : positiveInteger(String(betSplit).trim().replace(/\.0+$/, ''), 'Stake per drop');
  const tier = TIERS.findIndex(([candidate]) => candidate === stake);
  if (tier < 0) throw new Error('Scrap Magnet stake per drop must be 25, 50, 75, 250, 500, or 750 APE.');
  const drops = budget ? resolveSpinWager(SCRAP_MAGNET_GAME, amount, String(stake)).split : count;
  if (drops > MAX_DROPS) throw new Error('Scrap Magnet drop count must be between 1 and 10.');
  if (exactAmount !== undefined && exactAmount !== stake * drops) {
    throw new Error('--amount must equal the stake per drop multiplied by the number of drops.');
  }
  return { tier, drops, stake_per_drop_ape: stake, round_wager_ape: stake * drops, capsule_class: CLASSES[TIERS[tier][1]] };
}

export function getScrapMagnetPlaySelection(options) {
  const selection = getScrapMagnetSelection(options);
  if (!selection) throw new Error('Specify a Scrap Magnet wager with --amount or --bet-split.');
  return selection;
}

export function getScrapMagnetLimits() {
  return {
    game: SCRAP_MAGNET_GAME.key, source: 'contract_snapshot', block_number: String(MAGNET_TABLE_BLOCK),
    minimum_round_wager_ape: 25, maximum_round_wager_ape: 7500,
    tiers: TIERS.map(([stake, capsule], tier) => ({
      tier, stake_per_drop_ape: stake, capsule_class: CLASSES[capsule],
      min_drops: 1, max_drops: MAX_DROPS, max_round_wager_ape: stake * MAX_DROPS,
    })),
  };
}

function outcomes(capsule) {
  return [
    ...DIRECT_COUNTS.map((crates) => ({ outcome: `${crates} ${CLASSES[capsule]} crate(s)`, crates, capsule })),
    ...(capsule === 0 ? [{ outcome: 'Upgrade to Premium', crates: 1, capsule: 1 }] : []),
    ...CASH_BPS.map((bps) => ({ outcome: `Scrap ${bps / 10000}x`, scrap_bps: bps })),
  ];
}

export function getScrapMagnetDropTables(selection) {
  return TIERS.flatMap(([stake, capsule, cumulative], tier) => {
    if (selection && selection.tier !== tier) return [];
    let scrap = 0n;
    let nominalCrates = 0n;
    let crateWeight = 0;
    const rows = outcomes(capsule).map(({ outcome, crates, capsule: prizeCapsule, scrap_bps: bps }, index) => {
      const weight = cumulative[index] - (cumulative[index - 1] ?? 0);
      if (crates) {
        crateWeight += weight;
        nominalCrates += THRESHOLDS[prizeCapsule] * BigInt(crates * weight);
      } else {
        scrap += parseEther(String(stake)) * BigInt(bps * weight) / 10000n;
      }
      return { outcome, bucket_index: index, cumulative_weight: cumulative[index], weight,
        probability_percent: weight / (DENOMINATOR / 100), ...(crates ? { crates, capsule_class: CLASSES[prizeCapsule] } : { scrap_multiplier: bps / 10000 }) };
    });
    const wager = parseEther(String(stake));
    const nominalMeter = wager * BigInt(DENOMINATOR - crateWeight) / 5n;
    const asRtp = (weighted) => Number(weighted * 10_000_000n / wager) / 1e12;
    return [{ tier, stake_per_drop_ape: stake, capsule_class: CLASSES[capsule], rows,
      direct_crate_percent: crateWeight / (DENOMINATOR / 100),
      nominal_rtp_percent: asRtp(scrap + nominalCrates + nominalMeter),
      player_rtp_percent: asRtp(scrap + (nominalCrates + nominalMeter) * 9n / 10n),
    }];
  });
}

export function parseScrapMagnetAddress(address) {
  if (typeof address !== 'string' || !isAddress(address, { strict: false }) || address.toLowerCase() === zeroAddress) {
    throw new Error('Expected a nonzero ApeChain address.');
  }
  return getAddress(address);
}

export async function readScrapMagnetMeter(publicClient, address) {
  const player = parseScrapMagnetAddress(address);
  const blockNumber = await publicClient.getBlockNumber();
  const [standard, premium, lastPlayed, expiresAt, eligible] = await read(
    publicClient, blockNumber, SCRAP_MAGNET_CONTRACT, 'meters', [player]);
  const format = (charge, threshold) => ({
    charge: ape(charge), remaining: ape(threshold > charge ? threshold - charge : 0n), threshold: ape(threshold),
  });
  return { game: SCRAP_MAGNET_GAME.key, player, block_number: blockNumber.toString(),
    standard: format(standard, THRESHOLDS[0]), premium: format(premium, THRESHOLDS[1]),
    eligible, last_played_at_utc: time(lastPlayed), expires_at_utc: time(expiresAt) };
}

export async function quoteScrapMagnet(publicClient, selection) {
  const { tier, drops, round_wager_ape } = selection;
  const blockNumber = await publicClient.getBlockNumber();
  const [paused, currentTier, maxDrops] = await Promise.all([
    read(publicClient, blockNumber, SCRAP_MAGNET_CONTRACT, 'paused'),
    read(publicClient, blockNumber, SCRAP_MAGNET_CONTRACT, 'getTier', [tier]),
    read(publicClient, blockNumber, MAGNET_LENS, 'maxDropsAllowed', [tier]),
  ]);
  if (paused) throw new Error('Scrap Magnet is paused at the quote block.');
  if (drops < 1 || drops > Math.min(MAX_DROPS, maxDrops)) {
    throw new Error(`The live limit for this stake is ${maxDrops} drop(s).`);
  }
  const [stake, capsule] = currentTier;
  if (stake !== parseEther(String(selection.stake_per_drop_ape)) || CLASSES[capsule] !== selection.capsule_class) {
    throw new Error('The live Scrap Magnet tier differs from the selected stake or class.');
  }
  const [wager, fee, value] = await read(publicClient, blockNumber, MAGNET_LENS, 'getPlayValue', [tier, drops]);
  if (wager !== parseEther(String(round_wager_ape)) || value !== wager + fee) {
    throw new Error('Scrap Magnet Lens quote did not reconcile with the wager and VRF fee.');
  }
  return { game: SCRAP_MAGNET_GAME.key, block_number: blockNumber.toString(), tier, drops, max_drops_at_block: maxDrops,
    capsule_class: selection.capsule_class, wager: ape(wager), vrf_fee: ape(fee), transaction_value: ape(value), gas_fee: null };
}

export function encodeScrapMagnetGameData({ tier, drops, gameId, sender, refAddress, userRandomWord }) {
  return encodeAbiParameters(PAYLOAD, [tier, drops, gameId,
    refAddress.toLowerCase() === sender.toLowerCase() ? zeroAddress : refAddress, userRandomWord]);
}

export function decodeScrapMagnetSubmission(data) {
  const { args, functionName } = decodeFunctionData({ abi: GAME_CONTRACT_ABI, data });
  if (functionName !== 'play' || args[1].length !== 322) throw new Error('Unrecognized Scrap Magnet play payload.');
  const [tier, drops, gameId, , entropy] = decodeAbiParameters(PAYLOAD, args[1]);
  return { player: args[0], tier, drops, gameId, entropy };
}

export async function simulateScrapMagnet(publicClient, selection, sender) {
  const account = parseScrapMagnetAddress(sender);
  const quote = await quoteScrapMagnet(publicClient, selection);
  const data = encodeScrapMagnetGameData({ ...quote, gameId: randomUint256(),
    sender: account, refAddress: getValidRefAddress(), userRandomWord: randomBytes32() });
  await publicClient.simulateContract({ account, address: SCRAP_MAGNET_CONTRACT, abi: GAME_CONTRACT_ABI,
    functionName: 'play', args: [account, data], value: BigInt(quote.transaction_value.wei), blockNumber: BigInt(quote.block_number) });
  return { ...quote, simulation: { status: 'success', from: account, rpc_method: 'eth_call' } };
}

export function readScrapMagnetInfo(client, blockNumber, gameId) {
  return read(client, blockNumber, SCRAP_MAGNET_CONTRACT, 'getGameInfo', [gameId]);
}

export function getScrapMagnetBucket(roll, cumulative) {
  return cumulative.findIndex((boundary) => roll < boundary);
}

function getReplayBucket(seed, drop, cumulative) {
  const hash = BigInt(keccak256(encodeAbiParameters(SEED_INPUT, [seed, BigInt(drop), 0n, 0n])));
  return getScrapMagnetBucket(Number((hash >> 192n) % BigInt(DENOMINATOR)), cumulative);
}

const DELIVERY = ['pushed', 'claimable', 'owed', 'claimed'];
const field = (word, shift, width) => word >> BigInt(shift) & ((1n << BigInt(width)) - 1n);

export async function readScrapyardVault(client, blockNumber, info, expected, consumer) {
  const vault = await read(client, blockNumber, VAULT_LENS, 'vault');
  if (vault.toLowerCase() !== info.vault.toLowerCase()) return { status: 'unknown_vault', pulls: [] };
  const [request, groups, results] = await read(client, blockNumber, VAULT_LENS, 'requestFull', [info.vaultRequestId]);
  const pulls = await Promise.all(results.map(async (word) => {
    const kind = Number(field(word, 0, 8));
    const delivery = Number(field(word, 8, 8));
    const capsule = Number(field(word, 16, 8));
    const group = Number(field(word, 24, 16));
    const listingId = field(word, 40, 32);
    const value = field(word, 72, 96);
    let asset = null;
    if (kind === 1 && listingId > 0n) {
      const listing = await read(client, blockNumber, vault, 'listing', [listingId]).catch(() => null);
      if (listing?.collection && listing.collection.toLowerCase() !== zeroAddress) {
        asset = { contract: listing.collection, token_id: listing.tokenId.toString() };
      }
    }
    return { kind_code: kind, delivery_code: delivery, delivery: DELIVERY[delivery] ?? null, group, capsule,
      ...(kind === 1 ? { listing_id: listingId.toString(), asset, mark: value > 0n ? ape(value) : null } : { cash: ape(value) }) };
  }));
  const counts = [0, 0];
  const pulledByGroup = Array(groups.length).fill(0);
  const validGroups = groups.every(({ capsule, pulls }) => {
    if (capsule !== 0 && capsule !== 1) return false;
    counts[capsule] += pulls;
    return true;
  });
  const validPulls = pulls.every(({ kind_code, delivery_code, group, capsule }) => {
    if (groups[group]?.capsule !== capsule || ![1, 2, 3].includes(kind_code) || ![0, 3].includes(delivery_code)) return false;
    pulledByGroup[group] += 1;
    return true;
  });
  const complete = request.status === 4 && request.player.toLowerCase() === info.player.toLowerCase()
    && request.consumer.toLowerCase() === consumer.toLowerCase()
    && request.totalPulls === expected[0] + expected[1] && request.totalPulls === request.drawn
    && request.totalPulls === pulls.length && validGroups && validPulls
    && counts.every((count, index) => count === expected[index])
    && groups.every(({ pulls }, index) => pulls === pulledByGroup[index]);
  return { status: complete ? 'complete' : request.status === 5 ? 'refund_unconfirmed' : 'pending',
    status_code: request.status, total_pulls: request.totalPulls, drawn: request.drawn, pulls };
}

export async function readScrapMagnetSettlement(client, gameId) {
  const blockNumber = await client.getBlockNumber();
  const info = await readScrapMagnetInfo(client, blockNumber, gameId);
  if (info.player.toLowerCase() === zeroAddress) return { player: null, hasEnded: false };
  const buyInWei = info.betAmount * BigInt(info.drops);
  const capsule = TIERS[info.tier]?.[1];
  const table = capsule === undefined ? [] : outcomes(capsule);
  const drops = info.bucketIndexes.map((bucket, index) => ({ drop: index + 1, bucket_index: bucket,
    outcome: table[bucket]?.outcome ?? null }));
  const round = { round_id: gameId.toString(), replay_url: `https://www.ape.church/games/${SCRAP_MAGNET_GAME.slug}?id=${gameId}`,
    block_number: blockNumber.toString(), tier: info.tier, drops: info.drops, stake_per_drop: ape(info.betAmount),
    capsule_class: CLASSES[capsule] ?? null, wager: ape(buyInWei), outcomes: drops, has_ended: info.hasEnded,
    reported_total_payout: ape(info.totalPayout), scrap_cash: ape(info.scrapPayout), capsule_spend: ape(info.capsuleSpend),
    direct_crates: { standard: info.standardPulls, premium: info.premiumPulls },
    meter_crates: info.meterPulls, meter_class: CLASSES[info.meterKind] ?? null, meter_before: ape(info.meterBefore),
    meter_after: ape(info.meterAfter), meter_rate_bps: info.meterRateBps, vault: info.vault,
    vault_request_id: info.vaultRequestId.toString(), vault_draw: null, settlement_status: 'pending' };
  const base = { player: info.player, timestamp: Number(info.timestamp), buyInWei, hasEnded: false,
    details: { magnet_round: round } };
  if (!info.hasEnded) return base;
  if (info.owed) { round.settlement_status = 'vault_owed'; return base; }
  if (!drops.length) { round.settlement_status = 'refund_unconfirmed'; return base; }
  if (drops.length !== info.drops || drops.some(({ outcome }) => outcome === null)) return base;
  const replay = await Promise.all([
    read(client, blockNumber, SCRAP_MAGNET_CONTRACT, 'getGameEscrow', [gameId]),
    read(client, blockNumber, SCRAP_MAGNET_CONTRACT, 'getTier', [info.tier]),
  ]).catch(() => null);
  round.replay_parity = replay?.[0][2] && info.bucketIndexes.every((bucket, index) =>
    getReplayBucket(replay[0][2], index, replay[1][7]) === bucket) ? 'matches_live_table' : 'unconfirmed';
  addDropAccounting(round, info, table, capsule);
  const counts = [info.standardPulls, info.premiumPulls];
  if (info.meterPulls > 0) {
    if (info.meterKind !== capsule) return base;
    counts[info.meterKind] += info.meterPulls;
  }
  let vaultCash = 0n;
  if (counts.some(Boolean) || info.vaultRequestId !== 0n) {
    if (info.vaultRequestId === 0n || info.vault.toLowerCase() === zeroAddress) {
      round.settlement_status = 'vault_cash_fallback_unconfirmed';
      return base;
    }
    round.vault_draw = await readScrapyardVault(client, blockNumber, info, counts, SCRAP_MAGNET_CONTRACT);
    round.settlement_status = round.vault_draw.status;
    if (round.vault_draw.status !== 'complete') return base;
    vaultCash = round.vault_draw.pulls.reduce((total, pull) => total + BigInt(pull.cash?.wei ?? 0n), 0n);
  } else if (info.capsuleSpend !== 0n || info.totalPayout !== info.scrapPayout) {
    return base;
  }
  round.settlement_status = 'complete';
  const payoutWei = info.scrapPayout + vaultCash;
  const nftPulls = round.vault_draw?.pulls.filter(({ kind_code }) => kind_code === 1) ?? [];
  const nftMarks = nftPulls.every(({ mark }) => mark !== null)
    ? nftPulls.reduce((sum, { mark }) => sum + BigInt(mark.wei), 0n) : null;
  return { ...base, hasEnded: true, payoutWei,
    details: { ...base.details, vault_cash_payout: ape(vaultCash),
      vault_nft_mark_total: nftMarks === null ? null : ape(nftMarks),
      marked_gross_payout: nftMarks === null ? null : ape(payoutWei + nftMarks) } };
}

function addDropAccounting(round, info, table, capsule) {
  const direct = [0, 0];
  const threshold = THRESHOLDS[capsule];
  let charge = info.meterBefore;
  let meterCrates = 0;
  let totalScrap = 0n;
  const outcomes = round.outcomes.map((item) => {
    const bucket = table[item.bucket_index];
    if (bucket.crates) {
      direct[bucket.capsule] += bucket.crates;
      return { ...item, direct_crate_count: bucket.crates, direct_crate_class: CLASSES[bucket.capsule],
        scrap_cash: ape(0n), meter_crate_count: 0, meter_after: ape(charge) };
    }
    const scrap = info.betAmount * BigInt(bucket.scrap_bps) / 10000n;
    totalScrap += scrap;
    charge += info.betAmount * BigInt(info.meterRateBps) / 10000n;
    const crates = Number(charge / threshold);
    meterCrates += crates;
    charge %= threshold;
    return { ...item, direct_crate_count: 0, scrap_cash: ape(scrap), meter_crate_count: crates, meter_after: ape(charge) };
  });
  if (charge === info.meterAfter && meterCrates === info.meterPulls && totalScrap === info.scrapPayout
    && direct[0] === info.standardPulls && direct[1] === info.premiumPulls) {
    round.outcomes = outcomes;
    round.drop_accounting = 'reconciled';
  } else round.drop_accounting = 'unconfirmed';
}

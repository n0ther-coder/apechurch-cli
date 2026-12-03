import { decodeAbiParameters, decodeFunctionData, encodeAbiParameters, formatEther,
  parseAbi, parseEther, zeroAddress } from 'viem';
import { apechain, GAME_CONTRACT_ABI, SCRAP_CRUSHER_CONTRACT } from '../constants.js';
import { getValidRefAddress, randomBytes32, randomUint256 } from '../utils.js';
import { readScrapyardVault } from './scrap-magnet.js';

const LENS = '0x35c3f57671BcC91B47d802EcB20eab26ab370601';
const MAX_SPINS = 20;
const STAKES = ['2.5', '5', '10', '25', '50', '100'];
const STAKES_WEI = STAKES.map((stake) => parseEther(stake));

export const SCRAP_CRUSHER_GAME = Object.freeze({
  key: 'scrap-crusher', name: 'Scrap Crusher', aliases: Object.freeze(['scrapcrusher', 'crusher']),
  slug: 'hv-mtl-scrapyard/crusher', type: 'slots', contract: SCRAP_CRUSHER_CONTRACT,
  abiVerified: false, explicitSelectionOnly: true,
  description: 'Crush symbols on a 6×5 tumble board, chain Overclock wins, and earn Rift Shift spins and AMP Vault pulls.',
  config: Object.freeze({
    spins: Object.freeze({ min: 1, max: MAX_SPINS, default: 1, cliName: 'split', cliAliases: Object.freeze(['spins']),
      description: 'Paid spins in a session. An omitted count with a budget buys whole spins up to the live tier limit.' }),
    betSplit: Object.freeze({ cliName: 'bet-split', cliAliases: Object.freeze(['bet']),
      description: 'APE per paid spin. Choose 2.5, 5, 10, 25, 50, or 100 APE.' }),
  }),
  vrf: Object.freeze({ type: 'scrap-crusher' }),
});

export const SCRAP_CRUSHER_BNF = Object.freeze([
  '<crusher-game> ::= "scrap-crusher" | "scrapcrusher" | "crusher"',
  '<crusher-play> ::= "play" ( <crusher-game> | "--game" <crusher-game> ) [ <ape> [ <crusher-count> ] ] ( <crusher-wager-option> | <crusher-stateless-option> | <play-shared-option> )*',
  '<crusher-bet> ::= "bet" "--game" <crusher-game> <crusher-wager-option>+ <crusher-stateless-option>*',
  '<crusher-stateless-option> ::= "--timeout" <integer> | "--x-gameId" <uint256> | "--x-ref" <address> | "--x-userRandomWord" <hash> | "--gp-ape" <points> | "--resilient" | "--no-resilient"',
  '<crusher-command> ::= "game" <crusher-name> [ <crusher-action> ] [ "--json" ]',
  '<crusher-name> ::= <crusher-game> | <game-display-name> | <game-prefix>',
  '<crusher-action> ::= "--limits" | "--paytable" <crusher-wager-option>* | "--quote" <crusher-wager-option>+ [ "--simulate-from" <address> ] | "--round" <uint256> | "--transaction" <hash>',
  '<crusher-wager-option> ::= "--amount" <ape> | ( "--bet-split" | "--bet" ) <crusher-stake> | ( "--split" | "--spins" ) <crusher-count>',
  '<crusher-stake> ::= "2.5" | "5" | "10" | "25" | "50" | "100"',
  '<crusher-count> ::= <integer> ; 1–20 paid spins, subject to the live tier limit',
  '<uint256> ::= <integer> ; unsigned decimal integer below 2^256',
  '<address> ::= "0x" <hex-digit>{40}',
  '<hash> ::= "0x" <hex-digit>{64}',
  '; A stake or total alone means one spin. With an explicit count, the total must equal stake × count.',
  '; A budget plus a stake buys whole spins up to the live tier limit. The unused budget stays available.',
  '; Loops repeat the selected fixed session wager with the flat betting strategy.',
]);

const ABI = parseAbi([
  'function paused() view returns (bool)',
  'function platformFee() view returns (uint256)',
  'function getTier(uint8 tier) view returns (uint256 bet, uint8 maxSpins_, uint256 executorBaseFee, uint256 executorFeePerSpin)',
  'function maxSpinsAllowed(uint8 tier) view returns (uint8)',
  'function getPlayValue(uint8 tier, uint8 numSpins) view returns (uint256 totalBet, uint256 vrfFee, uint256 executorFee, uint256 value)',
  'function getGameInfo(uint256 gameId) view returns ((address player, uint8 tier, uint8 numSpins, uint8 nextSpinIndex, uint256 betAmount, uint256[] spinPayouts, uint8[] standardPulls, uint8[] premiumPulls, uint256 totalPayout, uint256 winPayout, uint256 capsuleSpend, address vault, uint256 vaultRequestId, bool owed, bool hasRNGReturned, bool hasEnded, uint256 timestamp) info)',
]);
const PAYLOAD = ['uint8', 'uint8', 'uint256', 'address', 'bytes32'].map((type) => ({ type }));
const ape = (wei) => ({ wei: wei.toString(), ape: formatEther(wei) });
const total = (values) => values.reduce((sum, value) => sum + value, 0n);
const replayUrl = (gameId) => `https://www.ape.church/games/${SCRAP_CRUSHER_GAME.slug}?id=${gameId}`;
const read = (client, blockNumber, address, functionName, args = []) =>
  client.readContract({ address, abi: ABI, functionName, args, blockNumber });

export function normalizeScrapCrusherWagerAliases({ amount, split, spins, spin, betSplit, bet, drops, forges }) {
  if (spin !== undefined) throw new Error('Use --bet-split or --bet for Scrap Crusher.');
  if (drops !== undefined || forges !== undefined) throw new Error('Use --split or --spins for Scrap Crusher.');
  if (split !== undefined && spins !== undefined) throw new Error('Use either --split or --spins for Scrap Crusher.');
  if (betSplit !== undefined && bet !== undefined) throw new Error('Use either --bet-split or --bet for Scrap Crusher.');
  return { amount, split: split ?? spins, betSplit: betSplit ?? bet };
}

function parseWager(value, label) {
  const text = String(value).trim();
  if (!/^(?:\d+(?:\.\d{0,18})?|\.\d{1,18})$/.test(text)) {
    throw new Error(`${label} must be a positive decimal APE amount with at most 18 fractional digits.`);
  }
  const wei = parseEther(text);
  if (wei <= 0n) throw new Error(`${label} must be greater than zero.`);
  return wei;
}

export function getScrapCrusherSelection(options) {
  const { amount, split, betSplit } = normalizeScrapCrusherWagerAliases(options);
  if (amount === undefined && split === undefined && betSplit === undefined) return null;
  if (amount === undefined && betSplit === undefined) throw new Error('Specify a Scrap Crusher amount or stake per spin.');
  const count = split === undefined ? 1 : Number(split);
  if ((split !== undefined && !/^\d+$/.test(String(split).trim())) || count < 1 || count > MAX_SPINS) {
    throw new Error('Scrap Crusher spin count must be between 1 and 20.');
  }
  const amountWei = amount === undefined ? null : parseWager(amount, '--amount');
  const stake = betSplit === undefined ? amountWei / BigInt(count) : parseWager(betSplit, 'Stake per spin');
  const tier = STAKES_WEI.indexOf(stake);
  if (tier < 0) throw new Error('Scrap Crusher stake per spin must be 2.5, 5, 10, 25, 50, or 100 APE.');
  const budget = amountWei !== null && betSplit !== undefined && split === undefined;
  const spins = budget ? Number(amountWei / stake < BigInt(MAX_SPINS) ? amountWei / stake : BigInt(MAX_SPINS)) : count;
  if (spins === 0) throw new Error('The budget cannot buy one Scrap Crusher spin at the selected stake.');
  if (!budget && amountWei !== null && amountWei !== stake * BigInt(count)) {
    throw new Error('--amount must equal the stake per spin multiplied by the number of spins.');
  }
  return { tier, spins, stake_per_spin_ape: Number(STAKES[tier]), round_wager_ape: Number(STAKES[tier]) * spins,
    ...(budget ? { budget_ape: formatEther(amountWei), unspent_ape: formatEther(amountWei - stake * BigInt(spins)) } : {}) };
}

export function getScrapCrusherPlaySelection(options) {
  const selection = getScrapCrusherSelection(options);
  if (!selection) throw new Error('Specify a Scrap Crusher wager with --amount or --bet-split.');
  return selection;
}

async function getQuoteBlock(client) {
  const [chainId, blockNumber] = await Promise.all([client.getChainId(), client.getBlockNumber()]);
  if (chainId !== apechain.id) throw new Error(`Scrap Crusher requires ApeChain mainnet (chain ID ${apechain.id}).`);
  return blockNumber;
}

async function readTier(client, blockNumber, tier) {
  const [[stake, tierMax, base, perSpin], liveMax] = await Promise.all([
    read(client, blockNumber, SCRAP_CRUSHER_CONTRACT, 'getTier', [tier]),
    read(client, blockNumber, LENS, 'maxSpinsAllowed', [tier]),
  ]);
  if (stake !== STAKES_WEI[tier]) throw new Error('The live Scrap Crusher tier differs from the selected stake.');
  return { stake, maxSpins: Math.min(MAX_SPINS, tierMax, liveMax), base, perSpin };
}

export async function getScrapCrusherLimits(client) {
  const blockNumber = await getQuoteBlock(client);
  const [paused, ...tiers] = await Promise.all([
    read(client, blockNumber, SCRAP_CRUSHER_CONTRACT, 'paused'),
    ...STAKES.map((_, tier) => readTier(client, blockNumber, tier)),
  ]);
  return { game: SCRAP_CRUSHER_GAME.key, block_number: blockNumber.toString(), paused,
    tiers: tiers.map(({ maxSpins }, tier) => ({
      tier, stake_per_spin_ape: Number(STAKES[tier]), max_spins: maxSpins, max_wager_ape: maxSpins * Number(STAKES[tier]),
    })) };
}

export async function quoteScrapCrusher(client, selection) {
  const { tier, budget_ape: budget } = selection;
  const blockNumber = await getQuoteBlock(client);
  const [paused, platformFeeBps, { stake, maxSpins, base, perSpin }] = await Promise.all([
    read(client, blockNumber, SCRAP_CRUSHER_CONTRACT, 'paused'),
    read(client, blockNumber, SCRAP_CRUSHER_CONTRACT, 'platformFee'),
    readTier(client, blockNumber, tier),
  ]);
  if (paused) throw new Error('Scrap Crusher is paused at the quote block.');
  if (maxSpins === 0) throw new Error('The selected Scrap Crusher stake is closed.');
  const spins = budget === undefined ? selection.spins : Math.min(selection.spins, maxSpins);
  if (!Number.isInteger(spins) || spins < 1 || spins > maxSpins) {
    throw new Error(`The live limit for this stake is ${maxSpins} paid spin(s).`);
  }
  const [wager, vrf, executor, value] = await read(client, blockNumber, LENS, 'getPlayValue', [tier, spins]);
  if (wager !== stake * BigInt(spins) || executor !== base + perSpin * BigInt(spins) || value !== wager + vrf + executor) {
    throw new Error('Scrap Crusher Lens quote did not reconcile with the wager and fees.');
  }
  if (platformFeeBps > 10000n) throw new Error('The live Scrap Crusher platform fee exceeds the base wager.');
  return { game: SCRAP_CRUSHER_GAME.key, block_number: blockNumber.toString(), tier, spins, max_spins_at_block: maxSpins,
    stake_per_spin: ape(stake), wager: ape(wager), vrf_fee: ape(vrf), executor_fee: ape(executor),
    platform_fee_bps: Number(platformFeeBps), platform_fee_in_wager: ape(wager * platformFeeBps / 10000n),
    transaction_value: ape(value), gas_fee: null,
    ...(budget === undefined ? {} : { budget_ape: budget, unspent_ape: formatEther(parseEther(budget) - wager) }) };
}

export function encodeScrapCrusherGameData({ tier, spins, gameId, sender, refAddress, userRandomWord }) {
  return encodeAbiParameters(PAYLOAD, [tier, spins, gameId,
    refAddress.toLowerCase() === sender.toLowerCase() ? zeroAddress : refAddress, userRandomWord]);
}

export async function simulateScrapCrusher(client, selection, sender) {
  const quote = await quoteScrapCrusher(client, selection);
  const data = encodeScrapCrusherGameData({ ...quote, gameId: randomUint256(),
    sender, refAddress: getValidRefAddress(), userRandomWord: randomBytes32() });
  const transaction = { account: sender, address: SCRAP_CRUSHER_CONTRACT, abi: GAME_CONTRACT_ABI,
    functionName: 'play', args: [sender, data], value: BigInt(quote.transaction_value.wei) };
  await client.simulateContract({ ...transaction, blockNumber: BigInt(quote.block_number) });
  const [gas, gasPrice] = await Promise.all([
    client.estimateContractGas(transaction), client.getGasPrice(),
  ]);
  const gasFee = gas * gasPrice;
  return { ...quote, gas_fee: ape(gasFee), estimated_total_cost: ape(transaction.value + gasFee),
    simulation: { status: 'success', from: sender, rpc_method: 'eth_call' } };
}

export async function readScrapCrusherSettlement(client, gameId) {
  const blockNumber = await client.getBlockNumber();
  const info = await read(client, blockNumber, SCRAP_CRUSHER_CONTRACT, 'getGameInfo', [gameId]);
  if (info.player.toLowerCase() === zeroAddress) return { player: null, hasEnded: false };
  const buyInWei = info.betAmount * BigInt(info.numSpins);
  const outcomes = Array.from({ length: info.nextSpinIndex }, (_, i) => ({
    spin: i + 1,
    slot_cash: info.spinPayouts[i] === undefined ? null : ape(info.spinPayouts[i]),
    standard_pulls: info.standardPulls[i] ?? null,
    premium_pulls: info.premiumPulls[i] ?? null,
  }));
  const counts = [info.standardPulls, info.premiumPulls].map((pulls) => pulls.reduce((sum, count) => sum + count, 0));
  const round = { round_id: gameId.toString(), replay_url: replayUrl(gameId), block_number: blockNumber.toString(),
    tier: info.tier, spins: info.numSpins, processed_spins: info.nextSpinIndex, stake_per_spin: ape(info.betAmount),
    wager: ape(buyInWei), outcomes, pulls: { standard: counts[0], premium: counts[1] },
    has_rng_returned: info.hasRNGReturned, has_ended: info.hasEnded, slot_cash: ape(info.winPayout),
    reported_total_payout: ape(info.totalPayout), capsule_spend: ape(info.capsuleSpend), vault: info.vault,
    vault_request_id: info.vaultRequestId.toString(), vault_draw: null, settlement_status: 'pending' };
  const base = { player: info.player, timestamp: Number(info.timestamp), buyInWei, hasEnded: false,
    details: { crusher_round: round } };
  if (!info.hasEnded) return base;
  if (info.owed) { round.settlement_status = 'vault_owed'; return base; }
  const { numSpins } = info;
  if (!info.hasRNGReturned || numSpins < 1 || numSpins > MAX_SPINS || info.nextSpinIndex !== numSpins
    || [info.spinPayouts, info.standardPulls, info.premiumPulls].some((values) => values.length !== numSpins)
    || info.standardPulls.some((count) => count > 8) || info.premiumPulls.some((count) => count > 3)
    || total(info.spinPayouts) !== info.winPayout) {
    round.settlement_status = 'round_payout_unconfirmed';
    return base;
  }
  if (counts.some(Boolean)) {
    if (info.vaultRequestId === 0n || info.vault.toLowerCase() === zeroAddress) {
      round.settlement_status = 'vault_cash_fallback_unconfirmed';
      return base;
    }
    round.vault_draw = await readScrapyardVault(client, blockNumber, info, counts, SCRAP_CRUSHER_CONTRACT);
    round.settlement_status = round.vault_draw.status;
    if (round.vault_draw.status !== 'complete') return base;
  } else if (info.vaultRequestId !== 0n || info.capsuleSpend !== 0n || info.totalPayout !== info.winPayout) {
    round.settlement_status = 'round_payout_unconfirmed';
    return base;
  }
  const vaultCash = total(round.vault_draw?.pulls.flatMap(({ cash }) => cash ? [BigInt(cash.wei)] : []) ?? []);
  const nfts = round.vault_draw?.pulls.filter(({ kind_code }) => kind_code === 1) ?? [];
  const marks = nfts.some(({ mark }) => mark === null) ? null : total(nfts.map(({ mark }) => BigInt(mark.wei)));
  const payoutWei = info.winPayout + vaultCash;
  round.settlement_status = 'complete';
  return { ...base, hasEnded: true, payoutWei, details: { ...base.details, vault_cash_payout: ape(vaultCash),
    vault_nft_mark_total: marks === null ? null : ape(marks),
    marked_gross_payout: marks === null ? null : ape(payoutWei + marks) } };
}

export async function inspectScrapCrusherSubmission(client, hash) {
  const tx = await client.getTransaction({ hash });
  if (tx.to?.toLowerCase() !== SCRAP_CRUSHER_CONTRACT.toLowerCase()) {
    throw new Error('Transaction does not target the Scrap Crusher deployment.');
  }
  const { args, functionName } = decodeFunctionData({ abi: GAME_CONTRACT_ABI, data: tx.input });
  if (functionName !== 'play' || args[1].length !== 322) throw new Error('Unrecognized Scrap Crusher play payload.');
  const [player, data] = args;
  const [tier, spins, gameId] = decodeAbiParameters(PAYLOAD, data);
  const result = { transaction_hash: hash, submission_status: 'pending', round_id: gameId.toString(),
    replay_url: replayUrl(gameId), tier, spins, transaction_value: ape(tx.value) };
  if (tx.blockNumber == null) return result;
  const receipt = await client.getTransactionReceipt({ hash });
  result.block_number = receipt.blockNumber.toString();
  result.gas_fee = ape(receipt.gasUsed * receipt.effectiveGasPrice);
  result.submission_status = receipt.status === 'success' ? 'accepted' : 'reverted';
  if (receipt.status !== 'success') return result;
  const settlement = await readScrapCrusherSettlement(client, gameId);
  const round = settlement.details?.crusher_round;
  if (settlement.player?.toLowerCase() === player.toLowerCase() && round?.tier === tier && round.spins === spins
    && settlement.buyInWei <= tx.value) {
    result.contract_fees = ape(tx.value - settlement.buyInWei);
    result.round = round;
  }
  return result;
}

// Integer drop weights and symbol awards from the operator's published replay client.
export const SCRAP_CRUSHER_SYMBOLS = Object.freeze([
  ['Copper Coil', [1, 1.2, 2.5], 1250, 1700, 'Power Cell'],
  ['Steel Beam', [0.5, 1.2, 2.5], 1700, 1400, 'Gear'],
  ['Circuit Board', [1, 1.2, 2.5], 1450, 1700, 'Chip'],
  ['Tyre', [1, 1.2, 2.5], 1450, 1400, 'Piston'],
  ['Gear', [1, 1.5, 3], 1060, 1000, 'HV Core'],
  ['Piston', [1, 1.8, 4], 1060, 1000, 'HV Core'],
  ['Chip', [1, 2.2, 6], 970, 900, 'HV Core'],
  ['Power Cell', [1.25, 3, 10], 770, 700, 'HV Core'],
  ['HV Core', [0, 0, 0], 0, 0, null],
  ['Shard', [0, 0, 0], 127, 0, null],
]);
export const SCRAP_CRUSHER_RTP = Object.freeze({
  base: 59.77, jumpstart: 10.57, rift_shift: 18.38, slot_cash: 88.72, vault_prize_value: 7.72,
  player: 96.44, nominal_tracker: 97.30,
});

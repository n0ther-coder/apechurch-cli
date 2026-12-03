import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decodeAbiParameters, parseEther, zeroAddress } from 'viem';
import { SCRAP_CRUSHER_CONTRACT } from '../../lib/constants.js';
import { prepareGameTransaction } from '../../lib/games/index.js';
import { playSlots } from '../../lib/games/slots.js';
import {
  getScrapCrusherPlaySelection, quoteScrapCrusher, readScrapCrusherSettlement, SCRAP_CRUSHER_GAME,
} from '../../lib/games/scrap-crusher.js';

const player = '0x1000000000000000000000000000000000000001';
const vault = '0x2000000000000000000000000000000000000002';
const asset = '0x3000000000000000000000000000000000000003';
const stakes = ['2.5', '5', '10', '25', '50', '100'];
const gameId = 24n;
const vrf = parseEther('0.045');

function quoteClient({ max = 20, paused = false, chainId = 33139, badFee = false } = {}) {
  return {
    getChainId: async () => chainId,
    getBlockNumber: async () => 10n,
    readContract: async ({ functionName, args, blockNumber }) => {
      assert.equal(blockNumber, 10n);
      if (functionName === 'paused') return paused;
      if (functionName === 'platformFee') return 320n;
      const [tier, spins] = args;
      const stake = parseEther(stakes[tier]);
      const base = parseEther(tier < 2 ? '0.04' : tier === 2 ? '0.05' : '0.1');
      const perSpin = parseEther('0.005');
      if (functionName === 'getTier') return [stake, 20, base, perSpin];
      if (functionName === 'maxSpinsAllowed') return max;
      if (functionName === 'getPlayValue') {
        const wager = stake * BigInt(spins);
        const executor = base + perSpin * BigInt(spins);
        return [wager, vrf, executor, wager + vrf + executor + BigInt(badFee)];
      }
      assert.fail(`unexpected read: ${functionName}`);
    },
  };
}

function roundClient(overrides = {}, { hasVault = false, status = 4, missingMark = false } = {}) {
  return {
    getBlockNumber: async () => 10n,
    readContract: async ({ functionName }) => {
      if (functionName === 'getGameInfo') return {
        player, tier: 0, numSpins: 2, nextSpinIndex: 2, betAmount: parseEther('2.5'),
        spinPayouts: [0n, parseEther('3.125')], standardPulls: hasVault ? [1, 0] : [0, 0],
        premiumPulls: hasVault ? [1, 0] : [0, 0], totalPayout: parseEther('3.125'),
        winPayout: parseEther('3.125'), capsuleSpend: hasVault ? parseEther('1100') : 0n,
        vault, vaultRequestId: hasVault ? 1n : 0n,
        owed: false, hasRNGReturned: true, hasEnded: true, timestamp: 100n, ...overrides,
      };
      if (functionName === 'vault') return vault;
      if (functionName === 'listing') return { collection: asset, tokenId: 7n };
      if (functionName === 'requestFull') return [
        { status, player, consumer: SCRAP_CRUSHER_CONTRACT, totalPulls: 2, drawn: 2 },
        [{ capsule: 0, pulls: 1 }, { capsule: 1, pulls: 1 }],
        [
          2n | (parseEther('5') << 72n),
          1n | (1n << 16n) | (1n << 24n) | (3n << 40n) | ((missingMark ? 0n : parseEther('20')) << 72n),
        ],
      ];
      assert.fail(`unexpected read: ${functionName}`);
    },
  };
}

describe('Scrap Crusher', () => {
  it('accepts each tier and exact fractional wagers at both count boundaries', () => {
    for (const bet of stakes) {
      for (const spins of [1, 20]) {
        const selection = getScrapCrusherPlaySelection({ bet, spins });
        assert.equal(selection.round_wager_ape, Number(bet) * spins);
        assert.deepEqual(getScrapCrusherPlaySelection({ amount: String(selection.round_wager_ape), split: spins }), selection);
      }
    }
    assert.throws(() => getScrapCrusherPlaySelection({ bet: '2.500000000000000001' }), /stake per spin/);
    assert.throws(() => getScrapCrusherPlaySelection({ bet: '2.5000000000000000001' }), /18 fractional/);
    assert.throws(() => getScrapCrusherPlaySelection({ bet: '2.5', amount: '5.000000000000000001', spins: 2 }), /must equal/);
    for (const spins of [0, 21, 1.5, '2e0']) {
      assert.throws(() => getScrapCrusherPlaySelection({ bet: '2.5', spins }), /between 1 and 20/);
    }
    assert.throws(() => getScrapCrusherPlaySelection({ bet: '250' }), /stake per spin/);
    assert.throws(() => getScrapCrusherPlaySelection({ bet: '2.5', split: 1, spins: 1 }), /either --split or --spins/);
  });

  it('leaves the live-limit remainder unspent and rejects an over-limit exact count', async () => {
    const client = quoteClient({ max: 3 });
    const quote = await quoteScrapCrusher(client, getScrapCrusherPlaySelection({ amount: '12.3', bet: '2.5' }));
    assert.equal(quote.spins, 3);
    assert.equal(quote.unspent_ape, '4.8');
    assert.equal(quote.wager.ape, '7.5');
    assert.equal(quote.vrf_fee.ape, '0.045');
    assert.equal(quote.executor_fee.ape, '0.055');
    assert.equal(quote.platform_fee_bps, 320);
    assert.equal(quote.platform_fee_in_wager.ape, '0.24');
    assert.equal(quote.transaction_value.ape, '7.6');
    const exact = getScrapCrusherPlaySelection({ bet: '2.5', spins: 4 });
    await assert.rejects(quoteScrapCrusher(client, exact), /live limit/);
    await assert.rejects(quoteScrapCrusher(quoteClient({ max: 0 }), exact), /closed/);
    await assert.rejects(quoteScrapCrusher(quoteClient({ paused: true }), exact), /paused/);
    await assert.rejects(quoteScrapCrusher(quoteClient({ chainId: 1 }), exact), /ApeChain mainnet/);
    await assert.rejects(quoteScrapCrusher(quoteClient({ badFee: true }), exact), /reconcile/);
  });

  it('prepares the live-sized play payload with both contract fees', async () => {
    const result = await prepareGameTransaction({ game: 'crusher', account: { address: player },
      amountApe: '20', betSplit: '2.5', publicClient: quoteClient({ max: 3 }), xGameId: String(gameId) });
    assert.equal(result.request.address, SCRAP_CRUSHER_CONTRACT);
    assert.equal(result.request.value, parseEther('7.6'));
    assert.equal(result.transactionFeeWei, parseEther('0.1'));
    assert.equal(result.config.split, 3);
    const fields = ['uint8', 'uint8', 'uint256', 'address', 'bytes32'].map((type) => ({ type }));
    assert.deepEqual(decodeAbiParameters(fields, result.request.args[1]).slice(0, 3), [0, 3, gameId]);
  });

  it('stops before broadcast on an insufficient sender balance or failed gas preflight', async () => {
    const publicClient = { ...quoteClient(), estimateContractGas: async () => 100n,
      getBalance: async () => parseEther('2.59'), getGasPrice: async () => 1n };
    const inputs = { gameEntry: SCRAP_CRUSHER_GAME, gameId, account: { address: player }, publicClient,
      wager: parseEther('2.5'), split: 1, walletClient: { writeContract: () => assert.fail('broadcast') } };
    await assert.rejects(playSlots(inputs), /Insufficient APE/);
    publicClient.estimateContractGas = async () => { throw new Error('test revert'); };
    await assert.rejects(playSlots(inputs), /failed contract preflight/);
  });

  it('keeps Vault marks separate from cash and keeps incomplete delivery pending', async () => {
    const cashOnly = await readScrapCrusherSettlement(roundClient(), gameId);
    assert.equal(cashOnly.payoutWei, parseEther('3.125'));
    const mixed = await readScrapCrusherSettlement(roundClient({}, { hasVault: true }), gameId);
    assert.equal(mixed.hasEnded, true);
    assert.equal(mixed.payoutWei, parseEther('8.125'));
    assert.equal(mixed.details.marked_gross_payout.ape, '28.125');
    const missingMark = await readScrapCrusherSettlement(roundClient({}, { hasVault: true, missingMark: true }), gameId);
    assert.equal(missingMark.payoutWei, mixed.payoutWei);
    assert.equal(missingMark.details.marked_gross_payout, null);
    for (const client of [
      roundClient({ hasEnded: false, nextSpinIndex: 0 }),
      roundClient({ vaultRequestId: 0n }, { hasVault: true }),
      roundClient({}, { hasVault: true, status: 3 }),
      roundClient({ owed: true }, { hasVault: true }),
      roundClient({ spinPayouts: [0n] }),
    ]) {
      const pending = await readScrapCrusherSettlement(client, gameId);
      assert.equal(pending.hasEnded, false);
      assert.equal(pending.payoutWei, undefined);
    }
    assert.equal((await readScrapCrusherSettlement(roundClient({ player: zeroAddress }), gameId)).player, null);
  });
});

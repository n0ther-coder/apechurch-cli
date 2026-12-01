import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { encodeAbiParameters, encodeFunctionData, parseEther } from 'viem';
const configRoot = await mkdtemp(join(tmpdir(), 'apechurch-magnet-accounting-'));
process.env.APECHURCH_CLI_CONFIG_DIR = configRoot;
after(() => rm(configRoot, { recursive: true, force: true }));
const { resolveGame } = await import('../../registry.js');
const { GAME_CONTRACT_ABI, SCRAP_MAGNET_CONTRACT } = await import('../../lib/constants.js');
const { getGamePaytable } = await import('../../lib/game-paytable.js');
const { prepareGameTransaction } = await import('../../lib/games/index.js');
const { reconcilePendingPlay } = await import('../../lib/games/pending.js');
const { playSlots } = await import('../../lib/games/slots.js');
const {
  decodeScrapMagnetSubmission, getScrapMagnetBucket, getScrapMagnetLimits, getScrapMagnetPlaySelection,
  quoteScrapMagnet, readScrapMagnetMeter, readScrapMagnetSettlement, SCRAP_MAGNET_GAME,
} = await import('../../lib/games/scrap-magnet.js');

const PLAYER = '0x1111111111111111111111111111111111111111';
const OTHER = '0x2222222222222222222222222222222222222222';
const VAULT = '0x3333333333333333333333333333333333333333';
const ID = 2n ** 255n + 4n;
const ENTROPY = `0x${'12'.repeat(32)}`;
const FEE = parseEther('0.132');

test('resolves Scrap Magnet aliases, each denomination, and whole drops within a budget', () => {
  for (const name of ['scrap-magnet', 'scrapmagnet', 'magnet']) assert.equal(resolveGame(name), SCRAP_MAGNET_GAME);
  for (const { tier, stake_per_drop_ape: stake, capsule_class: capsule } of getScrapMagnetLimits().tiers) {
    assert.deepEqual(getScrapMagnetPlaySelection({ bet: stake }), {
      tier, drops: 1, stake_per_drop_ape: stake, round_wager_ape: stake, capsule_class: capsule,
    });
    assert.equal(getScrapMagnetPlaySelection({ amount: stake * 10, drops: 10 }).round_wager_ape, stake * 10);
    assert.equal(getScrapMagnetPlaySelection({ betSplit: stake, amount: stake * 11 + 0.125 }).drops, 10);
    assert.throws(() => getScrapMagnetPlaySelection({ bet: stake, drops: 11 }), /1 and 10/);
    assert.throws(() => getScrapMagnetPlaySelection({ bet: stake, drops: 0 }), /whole number/);
  }
  assert.equal(getScrapMagnetPlaySelection({ amount: '62.50', betSplit: '25' }).round_wager_ape, 50);
  assert.throws(() => getScrapMagnetPlaySelection({ amount: '24.99', bet: '25' }), /requires at least 1/);
  assert.throws(() => getScrapMagnetPlaySelection({ amount: 25, split: '1.0' }), /whole number/);
  assert.throws(() => getScrapMagnetPlaySelection({ amount: 49, split: 2 }), /per drop/);
  assert.throws(() => getScrapMagnetPlaySelection({ amount: 75, bet: 25, split: 2 }), /must equal/);
  assert.throws(() => getScrapMagnetPlaySelection({ bet: 25, betSplit: 25 }), /either/);
  assert.throws(() => getScrapMagnetPlaySelection({ bet: 25, split: 1, drops: 1 }), /either/);
});

test('checks every half-open bucket boundary and reconciles each published RTP model', () => {
  const { drop_paytables: tables, probability_weight_denominator: denominator } = getGamePaytable(SCRAP_MAGNET_GAME);
  assert.equal(tables.length, 6);
  assert.deepEqual(tables.map((tier) => tier.player_rtp_percent.toFixed(2)),
    ['88.91', '88.77', '88.59', '88.89', '88.72', '88.49']);
  for (const { rows, nominal_rtp_percent } of tables) {
    const cumulative = rows.map((row) => row.cumulative_weight);
    assert.equal(rows.reduce((sum, { weight }) => sum + weight, 0), denominator);
    assert.equal(nominal_rtp_percent.toFixed(2), '97.80');
    let lower = 0;
    for (const [index, boundary] of cumulative.entries()) {
      assert.equal(getScrapMagnetBucket(lower, cumulative), index);
      assert.equal(getScrapMagnetBucket(boundary - 1, cumulative), index);
      lower = boundary;
    }
    assert.equal(getScrapMagnetBucket(denominator, cumulative), -1);
  }
  assert.equal(getGamePaytable(SCRAP_MAGNET_GAME, { bet: 250 }).drop_paytables[0].rows.length, 9);
});

function quoteClient({ maxDrops = 10, paused = false, fee = FEE, mismatch = 0n } = {}) {
  return {
    getBlockNumber: async () => 55n,
    async readContract({ functionName, blockNumber, args }) {
      assert.equal(blockNumber, 55n);
      if (functionName === 'paused') return paused;
      if (functionName === 'maxDropsAllowed') return maxDrops;
      if (functionName === 'getTier') return [parseEther('25'), 0];
      assert.equal(functionName, 'getPlayValue');
      const wager = parseEther('25') * BigInt(args[1]);
      return [wager, fee, wager + fee + mismatch];
    },
  };
}

test('quotes and prepares the exact request, failing before broadcast on inconsistent contract reads', async () => {
  const selection = getScrapMagnetPlaySelection({ bet: 25, drops: 2 });
  const quote = await quoteScrapMagnet(quoteClient(), selection);
  assert.equal(quote.transaction_value.wei, (parseEther('50') + FEE).toString());
  await assert.rejects(quoteScrapMagnet(quoteClient({ maxDrops: 1 }), selection), /live limit/);
  await assert.rejects(quoteScrapMagnet(quoteClient({ paused: true }), selection), /paused/);
  await assert.rejects(quoteScrapMagnet(quoteClient({ mismatch: 1n }), selection), /did not reconcile/);
  const prepared = await prepareGameTransaction({ game: 'magnet', amountApe: '62.50', betSplit: '25',
    account: { address: PLAYER }, publicClient: quoteClient(), xGameId: String(ID), xRef: PLAYER,
    xUserRandomWord: ENTROPY });
  assert.equal(prepared.wagerWei, parseEther('50'));
  assert.equal(prepared.request.value, BigInt(quote.transaction_value.wei));
  assert.deepEqual(prepared.config, { split: 2, tier: 0, stake_per_drop_ape: 25, capsule_class: 'standard' });
  const data = encodeFunctionData({ abi: GAME_CONTRACT_ABI, functionName: 'play', args: prepared.request.args });
  assert.deepEqual(decodeScrapMagnetSubmission(data), { player: PLAYER, tier: 0, drops: 2, gameId: ID, entropy: ENTROPY });
});

test('requires gas preflight and never rebroadcasts an ambiguous or reverted wager', async () => {
  let submissions = 0;
  const chain = quoteClient();
  const play = (writeContract) => playSlots({ account: { address: PLAYER }, publicClient: chain,
    gameEntry: SCRAP_MAGNET_GAME, wager: parseEther('25'), split: '1', resilient: true,
    xGameId: String(ID), xRef: PLAYER, xUserRandomWord: ENTROPY,
    walletClient: { async writeContract(request) { submissions++; return writeContract(request); } } });
  chain.estimateContractGas = async () => { throw new Error('preflight rejected'); };
  await assert.rejects(play(() => assert.fail()), /Scrap Magnet wager failed contract preflight/);
  assert.equal(submissions, 0);
  chain.estimateContractGas = async () => 700000n;
  await assert.rejects(play(() => { throw new Error('RPC connection closed during broadcast'); }),
    (error) => error.gameId === String(ID) && /connection closed/.test(error.message));
  assert.equal(submissions, 1);
  const hash = `0x${'ab'.repeat(32)}`;
  chain.waitForTransactionReceipt = async () => ({ status: 'reverted' });
  await assert.rejects(play(() => hash), (error) => error.tx === hash);
  assert.equal(submissions, 2);
});

test('keeps Vault marks separate and reconciles a positive scrap miss with a guaranteed crate', async () => {
  const info = {
    player: PLAYER, tier: 1, drops: 2, betAmount: parseEther('50'), bucketIndexes: [4, 8],
    totalPayout: parseEther('1110'), scrapPayout: parseEther('10'), capsuleSpend: parseEther('1100'),
    standardPulls: 0, premiumPulls: 1, meterPulls: 1, meterKind: 0, meterBefore: parseEther('90'),
    meterAfter: 0n, meterRateBps: 2000, vault: VAULT, vaultRequestId: 7n, owed: false, hasEnded: true,
    timestamp: 100n,
  };
  let delivery = 1;
  let vaultStatus = 4;
  let recipient = PLAYER;
  const makePull = ({ kind, delivery, group, capsule, listing = 0n, value }) =>
    BigInt(kind) | BigInt(delivery) << 8n | BigInt(capsule) << 16n | BigInt(group) << 24n
      | listing << 40n | parseEther(value) << 72n;
  const chain = {
    getBlockNumber: async () => 55n,
    async readContract({ functionName, blockNumber }) {
      assert.equal(blockNumber, 55n);
      switch (functionName) {
        case 'getGameInfo': return info;
        case 'getGameEscrow': return [0n, 0n, 0n];
        case 'getTier': return [];
        case 'vault': return VAULT;
        case 'listing': return { collection: OTHER, tokenId: 42n };
        case 'requestFull': return [
          { consumer: SCRAP_MAGNET_CONTRACT, player: recipient, status: vaultStatus, totalPulls: 2, drawn: 2 },
          [{ capsule: 1, pulls: 1 }, { capsule: 0, pulls: 1 }],
          [makePull({ kind: 1, delivery: 0, group: 0, capsule: 1, listing: 8n, value: '800' }),
            makePull({ kind: 2, delivery, group: 1, capsule: 0, value: '40' })],
        ];
        default: assert.fail(functionName);
      }
    },
  };
  const payload = { status: 'pending', game: 'scrap-magnet', contract: SCRAP_MAGNET_CONTRACT,
    gameId: ID.toString(), wager_wei: parseEther('100').toString() };
  const saved = [];
  const reconcile = (value) => reconcilePendingPlay(value, {
    publicClient: chain, walletAddress: PLAYER, saveHistoryFn: (row) => saved.push(row),
  });
  const pending = await reconcile(payload);
  assert.equal(pending.status, 'pending');
  const { outcomes } = pending.details.magnet_round;
  assert.equal(outcomes[0].direct_crate_class, 'premium');
  assert.equal(outcomes[0].meter_after.ape, '90');
  assert.equal(outcomes[1].meter_crate_count, 1);
  assert.equal(outcomes[1].scrap_cash.ape, '10');
  assert.equal(outcomes[1].meter_after.ape, '0');
  assert.equal(saved.length, 0);
  delivery = 3;
  recipient = OTHER;
  assert.equal((await readScrapMagnetSettlement(chain, ID)).hasEnded, false);
  recipient = PLAYER;
  const settled = await reconcile(payload);
  assert.equal(settled.status, 'complete');
  assert.equal(settled.result.payout_ape, '50');
  assert.equal(settled.result.details.marked_gross_payout.ape, '850');
  const nft = settled.result.details.magnet_round.vault_draw.pulls[0];
  assert.deepEqual(nft.asset, { contract: OTHER, token_id: '42' });
  assert.equal(nft.mark.ape, '800');
  assert.equal(await reconcile(settled), settled);
  assert.equal(saved.length, 1);
  vaultStatus = 5;
  assert.equal((await readScrapMagnetSettlement(chain, ID)).details.magnet_round.settlement_status, 'refund_unconfirmed');
});

test('reports independent charge balances and one shared expiry', async () => {
  const chain = {
    getBlockNumber: async () => 55n,
    async readContract({ functionName, args }) {
      assert.equal(functionName, 'meters');
      assert.deepEqual(args, [PLAYER]);
      return [parseEther('95'), parseEther('50'), 50n, 2592050n, true];
    },
  };
  const meter = await readScrapMagnetMeter(chain, PLAYER);
  assert.deepEqual([meter.standard.charge.ape, meter.standard.remaining.ape], ['95', '5']);
  assert.deepEqual([meter.premium.charge.ape, meter.premium.remaining.ape], ['50', '950']);
  assert.equal(meter.expires_at_utc, '1970-01-31T00:00:50.000Z');
  await assert.rejects(readScrapMagnetMeter(chain, 'invalid'), /ApeChain address/);
});

test('reports Premium crate at its threshold and preserves overshoot', async () => {
  for (const [tier, stake, bucket, remaining] of [[3, '250', 8, '0'], [5, '750', 8, '100']]) {
    const info = {
      player: PLAYER, tier, drops: 1, betAmount: parseEther(stake), bucketIndexes: [bucket],
      totalPayout: parseEther('1000'), scrapPayout: 0n, capsuleSpend: parseEther('1000'),
      standardPulls: 0, premiumPulls: 0, meterPulls: 1, meterKind: 1, meterBefore: parseEther('950'),
      meterAfter: parseEther(remaining), meterRateBps: 2000, vault: VAULT, vaultRequestId: 7n,
      owed: false, hasEnded: true, timestamp: 100n,
    };
    const chain = { getBlockNumber: async () => 55n, async readContract({ functionName }) {
      if (functionName === 'getGameInfo') return info;
      if (functionName === 'getGameEscrow') return [0n, 0n, 0n];
      if (functionName === 'getTier') return [];
      if (functionName === 'vault') return VAULT;
      if (functionName === 'requestFull') return [
        { status: 1, totalPulls: 1, drawn: 0 }, [{ capsule: 1, pulls: 1 }], [],
      ];
      return assert.fail(functionName);
    } };
    const { details, hasEnded } = await readScrapMagnetSettlement(chain, ID);
    const { outcomes, meter_class } = details.magnet_round;
    assert.equal(hasEnded, false);
    assert.equal(meter_class, 'premium');
    assert.equal(outcomes[0].meter_crate_count, 1);
    assert.equal(outcomes[0].meter_after.ape, remaining);
  }
});

test('charge meter uses the selected wallet by default and keeps the optional override out of the BNF', async (t) => {
  const config = await mkdtemp(join(tmpdir(), 'apechurch-magnet-selected-wallet-'));
  t.after(() => rm(config, { recursive: true, force: true }));
  const wallets = join(config, 'wallets');
  await mkdir(wallets);
  await writeFile(join(wallets, `${PLAYER}.json`), JSON.stringify({ address: PLAYER }));
  await writeFile(join(wallets, 'current.json'), JSON.stringify({ version: 1, address: PLAYER, wallet_file: `${PLAYER}.json` }));
  const seen = [];
  const server = createServer(async (req, res) => {
    const body = [];
    for await (const chunk of req) body.push(chunk);
    const message = JSON.parse(Buffer.concat(body));
    let result = '0x37';
    if (message.method === 'eth_call') {
      seen.push(message.params[0].data.slice(-40));
      result = encodeAbiParameters(['uint256', 'uint256', 'uint256', 'uint256', 'bool'].map((type) => ({ type })),
        [parseEther('95'), parseEther('5'), 100n, 2592100n, true]);
    }
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ id: message.id, jsonrpc: '2.0', result }));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const cli = fileURLToPath(new URL('../../bin/cli.js', import.meta.url));
  const run = async (...args) => (await promisify(execFile)(process.execPath, [cli, 'game', 'magnet', ...args], {
    timeout: 5000,
    env: { ...process.env, CI: '1', APECHURCH_CLI_CONFIG_DIR: config,
      APECHAIN_RPC_URL: `http://127.0.0.1:${server.address().port}` },
  })).stdout;
  const current = JSON.parse(await run('--meter', '--json'));
  assert.equal(current.player, PLAYER);
  assert.equal(current.standard.remaining.ape, '5');
  assert.equal(current.premium.remaining.ape, '995');
  assert.equal(current.expires_at_utc, '1970-01-31T00:01:40.000Z');
  assert.equal(JSON.parse(await run('--meter', OTHER, '--json')).player, OTHER);
  assert.deepEqual(seen, [PLAYER.slice(2), OTHER.slice(2)]);
  assert.doesNotMatch(await run('--bnf'), /"--meter"\s+[<\[]/);
});

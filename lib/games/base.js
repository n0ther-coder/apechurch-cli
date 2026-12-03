/**
 * @fileoverview Base game utilities - shared logic for all game types
 *
 * Provides the common infrastructure used by all game handlers:
 * - VRF (Verifiable Random Function) fee retrieval
 * - Transaction execution with retry logic
 * - Result polling via contract reads
 * - History tracking
 *
 * Architecture Note:
 * We poll game state instead of watching events.
 * Public RPCs have unreliable WebSocket filter persistence, causing
 * "filter not found" errors. Polling is more reliable for our use case.
 *
 * @module lib/games/base
 */
import { formatEther } from 'viem';
import { EXECUTOR_FEE_ABI, GAME_CONTRACT_ABI, PLINKO_VRF_ABI, SCRAP_CRUSHER_CONTRACT, SCRAP_FORGE_CONTRACT, SCRAP_MAGNET_CONTRACT,
  SLOTS_VRF_ABI } from '../constants.js';
import { sanitizeError, randomBytes32, randomUint256, getValidRefAddress, formatApeAmount } from '../utils.js';
import { estimateGpFromWagerApe, resolveGpPerApe, saveGameToHistory } from '../profile.js';
import { resolveConfiguredGameVariant } from '../rtp.js';
import { logTransactionRetry, submitAndConfirmWithRetry } from '../tx-resilience.js';
import { createGameCostObserver, getGameEconomicsFields } from '../game-costs.js';
import { getActiveWagerLossCondition, hasWagerLossLimits } from '../result-thresholds.js';
import { getGameDisplayName } from '../../registry.js';
import { readScrapForgeSettlement } from './scrap-forge.js';
import { readScrapMagnetSettlement } from './scrap-magnet.js';
import { readScrapCrusherSettlement } from './scrap-crusher.js';

const UINT256_MAX = (1n << 256n) - 1n;
const GAS_BUFFER_BPS = 11500n;
const BPS_DENOMINATOR = 10000n;

function isGenericTransactionFailure(message) {
  return !message
    || message === 'Unknown error'
    || /unknown error occurred while executing the contract function/i.test(message);
}

function parseUint256Override(value, label) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }

  const text = String(value).trim();
  let parsed;
  try {
    if (/^0x[0-9a-fA-F]+$/.test(text)) {
      parsed = BigInt(text);
    } else if (/^\d+$/.test(text)) {
      parsed = BigInt(text);
    } else {
      throw new Error('invalid');
    }
  } catch {
    throw new Error(`${label} must be a uint256 decimal or 0x-prefixed hex value.`);
  }

  if (parsed < 0n || parsed > UINT256_MAX) {
    throw new Error(`${label} must be within uint256 range.`);
  }

  return parsed;
}

function parseAddressOverride(value, label) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }

  const text = String(value).trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(text)) {
    throw new Error(`${label} must be a valid 0x-prefixed address.`);
  }

  return text;
}

function parseBytes32Override(value, label) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }

  const text = String(value).trim();
  if (!/^0x[a-fA-F0-9]{64}$/.test(text)) {
    throw new Error(`${label} must be a 0x-prefixed bytes32 value.`);
  }

  return text;
}

export function parseGamePayloadOverrides({ xGameId, xRef, xUserRandomWord } = {}) {
  return {
    gameId: parseUint256Override(xGameId, '--x-gameId'),
    refAddress: parseAddressOverride(xRef, '--x-ref'),
    userRandomWord: parseBytes32Override(xUserRandomWord, '--x-userRandomWord'),
  };
}

export function resolveGamePayloadInputs({ referral, ...options } = {}) {
  const { gameId, refAddress, userRandomWord } = parseGamePayloadOverrides(options);
  return {
    gameId: gameId ?? randomUint256(),
    refAddress: refAddress ?? getValidRefAddress(referral),
    userRandomWord: userRandomWord ?? randomBytes32(),
  };
}

// ============================================================================
// VRF FEE RETRIEVAL
// ============================================================================

/**
 * Get VRF fee from contract (static type)
 *
 * Used by games that have fixed VRF costs (Roulette, Baccarat, ApeStrong, etc.)
 * These games need only one random number regardless of parameters.
 *
 * @param {import('viem').PublicClient} publicClient - viem public client
 * @param {string} contractAddress - Game contract address
 * @returns {Promise<bigint>} VRF fee in wei
 * @throws {Error} If contract read fails
 *
 * @example
 * const vrfFee = await getStaticVrfFee(publicClient, '0x...');
 * // Returns: 1000000000000000n (example: 0.001 APE)
 */
export async function getStaticVrfFee(publicClient, contractAddress) {
  try {
    return await publicClient.readContract({
      address: contractAddress,
      abi: SLOTS_VRF_ABI,
      functionName: 'getVRFFee',
    });
  } catch (error) {
    throw new Error(`Failed to read VRF fee: ${sanitizeError(error)}`);
  }
}

/**
 * Get VRF fee from contract (plinko type with custom gas limit)
 *
 * Used by games where VRF cost scales with parameters (Plinko, Speed Keno, Bear-A-Dice).
 * More balls/games/rolls = more random numbers = higher gas = higher fee.
 *
 * Formula: baseGas + (units * perUnitGas)
 *
 * @param {import('viem').PublicClient} publicClient - viem public client
 * @param {string} contractAddress - Game contract address
 * @param {number} customGasLimit - Calculated gas limit based on game parameters
 * @returns {Promise<bigint>} VRF fee in wei
 * @throws {Error} If contract read fails
 *
 * @example
 * // Plinko with 50 balls: baseGas=289000, perUnit=11000
 * const gasLimit = 289000 + (50 * 11000); // 839000
 * const vrfFee = await getPlinkoVrfFee(publicClient, '0x...', gasLimit);
 */
export async function getPlinkoVrfFee(publicClient, contractAddress, customGasLimit) {
  try {
    return await publicClient.readContract({
      address: contractAddress,
      abi: PLINKO_VRF_ABI,
      functionName: 'getVRFFee',
      args: [customGasLimit],
    });
  } catch (error) {
    throw new Error(`Failed to read VRF fee: ${sanitizeError(error)}`);
  }
}

export async function getExecutorFee(publicClient, contractAddress) {
  try {
    return await publicClient.readContract({
      address: contractAddress,
      abi: EXECUTOR_FEE_ABI,
      functionName: 'EXECUTOR_FEE',
    });
  } catch (error) {
    throw new Error(`Failed to read executor fee: ${sanitizeError(error)}`);
  }
}

// ============================================================================
// GAME EXECUTION
// ============================================================================

const SCRAPYARD_SETTLEMENTS = new Map([
  [SCRAP_FORGE_CONTRACT.toLowerCase(), readScrapForgeSettlement],
  [SCRAP_MAGNET_CONTRACT.toLowerCase(), readScrapMagnetSettlement],
  [SCRAP_CRUSHER_CONTRACT.toLowerCase(), readScrapCrusherSettlement],
]);

export function hasScrapyardSettlement(contract) {
  return SCRAPYARD_SETTLEMENTS.has(contract.toLowerCase());
}

export async function readStatelessSettlement(publicClient, contract, gameId) {
  const readScrapyard = SCRAPYARD_SETTLEMENTS.get(contract.toLowerCase());
  if (readScrapyard) return readScrapyard(publicClient, gameId);
  const [players, buyIns, payouts, , hasEndeds] = await publicClient.readContract({
    address: contract, abi: GAME_CONTRACT_ABI, functionName: 'getEssentialGameInfo', args: [[gameId]],
  });
  return { player: players?.[0], buyInWei: buyIns?.[0], payoutWei: payouts?.[0], hasEnded: hasEndeds?.[0] };
}

/**
 * Send game transaction and wait for result
 *
 * Main entry point for executing any game. Handles:
 * 1. Transaction submission with automatic retry and optional resilient backoff
 * 2. History tracking (saves game to local history file)
 * 3. Result polling via contract reads
 *
 * Flow:
 * 1. Submit play() transaction with encoded game data
 * 2. Retry once in legacy mode, or use the finite resilient policy queues
 * 3. Save game to history for later verification
 * 4. Poll the on-chain settlement state until completion or timeout
 * 5. Return response with status and results
 *
 * @param {Object} params - Game execution parameters
 * @param {import('viem/accounts').PrivateKeyAccount} params.account - Player's account
 * @param {import('viem').PublicClient} params.publicClient - viem public client
 * @param {import('viem').WalletClient} params.walletClient - viem wallet client
 * @param {string} params.contractAddress - Game contract address
 * @param {string} params.encodedData - ABI-encoded game parameters
 * @param {bigint} params.wager - Bet amount in wei
 * @param {bigint} params.vrfFee - VRF fee in wei
 * @param {bigint} params.gameId - Unique game identifier
 * @param {Object} params.gameEntry - Game registry entry
 * @param {Object} params.config - Game configuration (for response)
 * @param {Function} [params.fetchSettledResult] - Optional per-game hook to enrich settled results
 * @param {number} params.timeoutMs - How long to wait for result (0 = don't wait)
 *
 * @returns {Promise<Object>} Response object with status, tx hash, and result
 *
 * @example
 * const response = await executeGame({
 *   account,
 *   publicClient,
 *   walletClient,
 *   contractAddress: '0x...',
 *   encodedData: encodedParams,
 *   wager: parseEther('10'),
 *   vrfFee: vrfFeeWei,
 *   gameId: randomUint256(),
 *   gameEntry: rouletteEntry,
 *   config: { bet: 'RED' },
 *   timeoutMs: 30000,
 * });
 *
 * // Response structure:
 * // {
 * //   status: 'complete' | 'pending',
 * //   action: 'bet',
 * //   game: 'roulette',
 * //   tx: '0x...',
 * //   gameId: '12345...',
 * //   game_url: 'https://ape.church/games/roulette?id=...',
 * //   wager_ape: '10.000000',
 * //   result: { buy_in_ape: '10.0', payout_ape: '20.5' }
 * // }
 */
export async function executeGame({
  account,
  publicClient,
  walletClient,
  contractAddress,
  encodedData,
  wager,
  vrfFee,
  feeComponentsWei = null,
  gameId,
  gameEntry,
  config,
  fetchSettledResult = null,
  timeoutMs,
  gpPerApe = null,
  resilient = false,
  strictPreflight = false,
  prepareOnly = false,
}) {
  const isScrapyard = hasScrapyardSettlement(contractAddress);
  // Total transaction value = bet amount + VRF fee
  const totalValue = wager + vrfFee;
  const request = { account: account.address, address: contractAddress,
    abi: GAME_CONTRACT_ABI, functionName: 'play',
    args: [account.address, encodedData], value: totalValue };
  if (prepareOnly) return { request, config, wagerWei: wager, transactionFeeWei: vrfFee };
  if (hasWagerLossLimits()) {
    const { getMinimumGamePayoutWei } = await import('../game-paytable.js');
    const minimumPayoutWei = getMinimumGamePayoutWei(gameEntry, wager, config);
    const loopControl = getActiveWagerLossCondition(wager, minimumPayoutWei);
    if (loopControl) return { status: 'loop_control_reached', loop_control: loopControl };
  }
  let gas;
  let gasEstimateError = null;

  try {
    const gasEstimate = await publicClient.estimateContractGas({
      account: account.address,
      address: contractAddress,
      abi: GAME_CONTRACT_ABI,
      functionName: 'play',
      args: [account.address, encodedData],
      value: totalValue,
    });

    gas = (gasEstimate * GAS_BUFFER_BPS) / BPS_DENOMINATOR;
  } catch (error) {
    if (strictPreflight) {
      const label = isScrapyard ? `${gameEntry.name} wager` : 'Exact wager (--bet-split)';
      throw new Error(`${label} failed contract preflight: ${sanitizeError(error)}`);
    }
    gasEstimateError = error;
    // Fall back to the wallet/provider gas estimation path if RPC estimation fails.
  }
  if (gameEntry.key === 'scrap-crusher') {
    const [balance, gasPrice] = await Promise.all([
      publicClient.getBalance({ address: account.address }),
      publicClient.getGasPrice(),
    ]);
    if (balance < totalValue + gas * gasPrice) {
      throw new Error('Insufficient APE for the Scrap Crusher wager, contract fees, and estimated sender gas.');
    }
  }

  // Build game URL for verification on ape.church
  const gameUrl = `https://www.ape.church/games/${gameEntry.slug}?id=${gameId.toString()}`;

  // -------------------------------------------------------------------------
  // TRANSACTION SUBMISSION (legacy retry, with optional resilient backoff)
  // -------------------------------------------------------------------------
  let lastError;
  const costObserver = createGameCostObserver({ contract: contractAddress, gameId,
    walletAddress: account.address, componentsWei: feeComponentsWei ?? { vrf: vrfFee },
    chainId: publicClient.chain?.id, config });

  let txHash;
  try {
    const submitted = await submitAndConfirmWithRetry({
      retryReverted: !isScrapyard,
      retrySubmission: !isScrapyard,
      onTransaction: costObserver,
      wait: (hash) => publicClient.waitForTransactionReceipt({ hash, timeout: 90000 }),
      resilient,
      legacyDelayMs: 2_000,
      send: () => walletClient.writeContract({
        address: contractAddress,
        abi: GAME_CONTRACT_ABI,
        functionName: 'play',
        args: [account.address, encodedData],
        value: totalValue,
        ...(gas ? { gas } : {}),
      }),
      onRetry: logTransactionRetry,
    });
    txHash = submitted.hash;
  } catch (error) {
    lastError = error;
  }

  if (!txHash) {
    const writeError = sanitizeError(lastError);
    const estimateError = gasEstimateError ? sanitizeError(gasEstimateError) : null;
    const message = isGenericTransactionFailure(writeError) && estimateError
      ? estimateError
      : writeError;
    throw Object.assign(new Error(`Transaction failed: ${message}`), {
      accounting: lastError?.accounting,
      ...(isScrapyard ? { gameId: gameId.toString(), game_url: gameUrl, tx: lastError?.txHash ?? null } : {}),
    });
  }

  // -------------------------------------------------------------------------
  // HISTORY TRACKING
  // -------------------------------------------------------------------------
  const variant = resolveConfiguredGameVariant({
    game: gameEntry.key,
    config,
  });
  const effectiveGpPerApe = gpPerApe ?? resolveGpPerApe({ walletAddress: account.address });
  const estimatedGpRaw = estimateGpFromWagerApe({
    wagerApe: parseFloat(formatEther(wager)),
    gpPerApe: effectiveGpPerApe,
  });

  saveGameToHistory({
    contract: contractAddress,
    gameId: gameId.toString(),
    timestamp: Date.now(),
    tx: txHash,
    game: getGameDisplayName(gameEntry),
    game_key: gameEntry.key,
    abi_verified: Boolean(gameEntry.abiVerified),
    config,
    ...(isScrapyard ? { settled: false } : {}),
    variant_key: variant.variantKey,
    variant_label: variant.variantLabel,
    rtp_game: variant.rtpGame,
    rtp_config: variant.rtpConfig,
    wager_wei: wager.toString(),
    contract_fee_wei: vrfFee.toString(),
    gp_received_raw: estimatedGpRaw,
    gp_source: 'local-estimate',
    walletAddress: account.address,
  });

  // -------------------------------------------------------------------------
  // BUILD RESPONSE
  // -------------------------------------------------------------------------
  const response = {
    accounting_version: 2,
    status: 'pending',
    action: 'bet',
    game: gameEntry.key,
    game_name: getGameDisplayName(gameEntry),
    abi_verified: Boolean(gameEntry.abiVerified),
    contract: contractAddress,
    tx: txHash,
    gameId: gameId.toString(),
    game_url: gameUrl,
    config,
    wager_wei: wager.toString(),
    wager_ape: formatEther(wager),
    vrf_fee_wei: (feeComponentsWei?.vrf ?? vrfFee).toString(),
    vrf_fee_ape: formatEther(feeComponentsWei?.vrf ?? vrfFee),
    contract_fee_wei: vrfFee.toString(),
    contract_fee_ape: formatEther(vrfFee),
    total_value_wei: totalValue.toString(),
    total_value_ape: formatEther(totalValue),
    result: null,
  };
  const submittedCosts = costObserver.getFailureAccounting()?.costs;
  if (submittedCosts) Object.assign(response, { costs: submittedCosts,
    cost_wei: submittedCosts.total_wei, cost_ape: submittedCosts.total_ape });

  // -------------------------------------------------------------------------
  // RESULT POLLING
  // -------------------------------------------------------------------------
  // If timeoutMs is 0, return immediately without waiting for result
  if (timeoutMs === 0) {
    response.reconciliation = {
      status: 'pending',
      attempts: 0,
      read_errors: 0,
      last_checked_at_utc: null,
      last_success_at_utc: null,
      last_error: null,
      last_error_at_utc: null,
      history_error: null,
    };
    return response;
  }

  // Poll contract every second until game completes or timeout
  const pollInterval = 1000; // 1 second
  const maxPollAttempts = Math.ceil(timeoutMs / pollInterval);
  let pollAttempts = 0;
  let pollReadErrors = 0;
  let lastPollError = null;
  let lastPollErrorAt = null;
  let lastPollCheckedAt = null;
  let lastPollSuccessAt = null;
  let lastPollStatus = 'pending';

  for (let pollAttempt = 0; pollAttempt < maxPollAttempts; pollAttempt++) {
    await new Promise(r => setTimeout(r, pollInterval));
    pollAttempts += 1;
    lastPollCheckedAt = new Date().toISOString();

    try {
      // Query game state via contract read (more reliable than events)
      const { player, buyInWei, payoutWei, hasEnded, details } = await readStatelessSettlement(publicClient, contractAddress, gameId);
      if (isScrapyard && player && (player.toLowerCase() !== account.address.toLowerCase() || buyInWei !== wager)) {
        throw new Error(`${gameEntry.name} settlement does not match the submitted wallet and wager.`);
      }
      if (details) response.details = details;
      lastPollSuccessAt = lastPollCheckedAt;
      lastPollStatus = 'pending';

      if (hasEnded) {
        // Game complete - VRF has resolved
        response.status = 'complete';
        const settledResult = {
          buy_in_wei: buyInWei.toString(),
          buy_in_ape: formatEther(buyInWei),
          payout_wei: payoutWei.toString(),
          payout_ape: formatEther(payoutWei),
          ...(details ? { details } : {}),
        };

        if (typeof fetchSettledResult === 'function') {
          try {
            const extraSettledResult = await fetchSettledResult({
              publicClient,
              contractAddress,
              gameId,
              gameEntry,
              config,
            });

            if (extraSettledResult && typeof extraSettledResult === 'object') {
              Object.assign(settledResult, extraSettledResult);
            }
          } catch {
            // Non-essential detail fetch failed. Keep the core settlement response.
          }
        }

        const economics = getGameEconomicsFields({ contract: contractAddress, gameId, walletAddress: account.address, wagerWei: buyInWei, payoutWei });
        Object.assign(response, economics);
        response.result = { ...settledResult, ...economics };
        saveGameToHistory({
          contract: contractAddress,
          gameId: gameId.toString(),
          timestamp: Date.now(),
          game_key: gameEntry.key,
          config,
          details,
          settled: true,
          wager_wei: buyInWei.toString(),
          payout_wei: payoutWei.toString(),
          contract_fee_wei: vrfFee.toString(),
          gas_fee_wei: economics.costs.gas_wei,
          last_sync_on: new Date().toISOString(),
          last_sync_msg: 'ok',
          walletAddress: account.address,
        });
        break;
      }
    } catch (error) {
      // Polling failed (RPC issue) - continue trying
      // Will eventually timeout if persistent
      pollReadErrors += 1;
      lastPollError = sanitizeError(error);
      lastPollErrorAt = lastPollCheckedAt;
      lastPollStatus = 'read_error';
    }
  }

  if (response.status === 'pending') {
    response.reconciliation = {
      status: lastPollStatus,
      attempts: pollAttempts,
      read_errors: pollReadErrors,
      last_checked_at_utc: lastPollCheckedAt,
      last_success_at_utc: lastPollSuccessAt,
      last_error: lastPollError,
      last_error_at_utc: lastPollErrorAt,
      history_error: null,
    };
  }

  return response;
}

// ============================================================================
// RE-EXPORTED UTILITIES
// ============================================================================

/**
 * Re-export commonly used utilities for game handlers
 *
 * This allows game handlers to import everything from base.js
 * instead of importing from multiple modules.
 */
export {
  randomBytes32,      // Generate random 32 bytes for userRandomWord
  randomUint256,      // Generate random uint256 for gameId
  getValidRefAddress, // Validate referral address (returns default team address if invalid)
  formatApeAmount,    // Format APE to 6 decimal places
  sanitizeError,      // Clean error messages for JSON output
};

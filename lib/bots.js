/**
 * @fileoverview External bot loader for private gameplay automation.
 *
 * Bots are discovered from a filesystem directory and exposed through the
 * `apechurch-cli bot <name> ...` surface.
 * Each bot receives a narrow context whose main capability is `play()`, which
 * re-invokes the public CLI `play` command.
 *
 * @module lib/bots
 */
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { spawn } from 'child_process';
import { randomUUID } from 'crypto';
import { formatEther, parseEther } from 'viem';
import { resolveGame } from './games/index.js';
import { estimatePlayCosts as estimateCosts } from './play-cost-estimate.js';
import { aggregateEconomicsPayloads, pickEconomicsFields } from './economics.js';
import { formatMaxLossStop, inheritedWagerLossLimits, isInheritedMaxLoss,
  wagerLossLimitEnvironment, withWagerLossTotals } from './result-thresholds.js';

import {
  APECHURCH_DIR,
  BOT_PLAIN_OUTPUT_ENV_VAR,
  BOTS_DIR,
  BINARY_NAME,
  FORCE_CHIME_ENV_VAR,
  FORCE_COLOR_ENV_VAR,
  LOG_DIR,
  RESUMABLE_PENDING_EXIT_CODE,
  CONFIGURATION_ERROR_EXIT_CODE,
  SUPPRESS_CHIME_ENV_VAR,
  SUPPRESS_VERSION_BANNER_ENV_VAR,
  WATCH_CYCLE_ID_ENV_VAR,
  WATCH_PREVIOUS_CYCLE_COMPLETED_ENV_VAR,
  WATCH_PREVIOUS_CYCLE_ID_ENV_VAR,
  WATCH_RESUME_ENV_VAR,
  WATCH_SCRIPT_NAME_ENV_VAR,
} from './constants.js';
import {
  createClients,
  getBalanceWithRetry,
  getWallet,
  getWalletAddress,
} from './wallet.js';
import { createR2LogMirror } from './r2.js';
import {
  loadProfile,
  resolveGpPerApeInfo,
} from './profile.js';
import { queueWinChime } from './chime.js';
import * as botSession from './bots/session.js';
import { writeRunFailure } from './terminal-summary.js';
import {
  getPendingPlayReference,
  reconcilePendingPlay as reconcilePendingPlayResult,
} from './games/pending.js';

const BOT_MANIFEST_FILE = 'bot.json';
const DEFAULT_BOT_ENTRY = './index.js';
const BOT_COMMAND_TOKEN_RE = /^[a-z0-9][a-z0-9-]*$/;
const ANSI_RE = /\x1b\[[0-9;]*m/g;
const BOT_TERMINATION_SIGNALS = ['SIGINT', 'SIGTERM'];
const BOT_ROOT_RUN_ID_ENV_VAR = 'APECHURCH_CLI_BOT_ROOT_RUN_ID';
const BOT_PARENT_RUN_ID_ENV_VAR = 'APECHURCH_CLI_BOT_PARENT_RUN_ID';
const BOT_PARENT_CALL_ID_ENV_VAR = 'APECHURCH_CLI_BOT_PARENT_CALL_ID';
const BOT_PARENT_BOT_ENV_VAR = 'APECHURCH_CLI_BOT_PARENT_BOT';
const BOT_CALL_DEPTH_ENV_VAR = 'APECHURCH_CLI_BOT_CALL_DEPTH';
const BOT_SIGNAL_R2_FLUSH_TIMEOUT_MS = 1_500;
const TRANSACTION_HASH_RE = /^0x[a-fA-F0-9]{64}$/;
const TOTAL_WAGER_KEYS = [
  'total_wager_ape',
  'total_wager_wei',
  'totalWagerApe',
  'totalWagerWei',
];
const TRANSACTION_RETRY_LINE_RE = /^\s*⚠️\s+.+, Rechecking in .+ \(at .+\)\.\s*$/;

function normalizeBotCommandToken(value, fallback = '') {
  return String(value || fallback).trim().toLowerCase();
}

function validateBotCommandToken(value, fieldName) {
  const normalized = normalizeBotCommandToken(value);
  if (!normalized || !BOT_COMMAND_TOKEN_RE.test(normalized)) {
    throw new Error(`Invalid ${fieldName}: expected lowercase letters, numbers, or hyphens.`);
  }
  return normalized;
}

function parseBotManifest(manifestPath) {
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(`Failed to parse ${BOT_MANIFEST_FILE}: ${error.message}`);
  }

  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error(`Invalid ${BOT_MANIFEST_FILE}: expected a JSON object.`);
  }

  if (!manifest.name || typeof manifest.name !== 'string') {
    throw new Error(`Invalid ${BOT_MANIFEST_FILE}: "name" is required.`);
  }

  if (manifest.description !== undefined && typeof manifest.description !== 'string') {
    throw new Error(`Invalid ${BOT_MANIFEST_FILE}: "description" must be a string when present.`);
  }

  if (manifest.entry !== undefined && typeof manifest.entry !== 'string') {
    throw new Error(`Invalid ${BOT_MANIFEST_FILE}: "entry" must be a string when present.`);
  }

  if (manifest.command !== undefined && typeof manifest.command !== 'string') {
    throw new Error(`Invalid ${BOT_MANIFEST_FILE}: "command" must be a string when present.`);
  }

  return manifest;
}

export function resolveBotsDir() {
  return BOTS_DIR;
}

export function discoverBotDefinitions() {
  const botsDir = resolveBotsDir();
  const bots = [];
  const errors = [];
  const seenCommands = new Set();

  if (!fs.existsSync(botsDir)) {
    return { botsDir, bots, errors };
  }

  const entries = fs.readdirSync(botsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const botDir = path.join(botsDir, entry.name);
    const manifestPath = path.join(botDir, BOT_MANIFEST_FILE);
    if (!fs.existsSync(manifestPath)) {
      continue;
    }

    try {
      const manifest = parseBotManifest(manifestPath);
      const command = validateBotCommandToken(manifest.command ?? entry.name, 'command');
      if (seenCommands.has(command)) {
        throw new Error(`Duplicate bot command: "${command}".`);
      }
      seenCommands.add(command);

      const entryPath = path.resolve(botDir, manifest.entry || DEFAULT_BOT_ENTRY);
      if (!fs.existsSync(entryPath)) {
        throw new Error(`Bot entry file not found: ${path.relative(botDir, entryPath)}`);
      }

      bots.push({
        name: String(manifest.name).trim(),
        description: String(manifest.description || '').trim(),
        command,
        directory: botDir,
        manifestPath,
        entryPath,
      });
    } catch (error) {
      errors.push({
        botDirectory: botDir,
        manifestPath,
        message: error.message,
      });
    }
  }

  return { botsDir, bots, errors };
}

async function importBotModule(entryPath) {
  const mod = await import(pathToFileURL(entryPath).href);
  return mod;
}

async function importBotHandler(entryPath) {
  const mod = await importBotModule(entryPath);
  const handler = mod.default || mod.run;
  if (typeof handler !== 'function') {
    throw new Error('Bot entry must export a default function or named "run" function.');
  }
  return handler;
}

function runChildProcess(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      env,
    });

    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) {
        reject(new Error(`Child process exited via signal ${signal}.`));
        return;
      }
      resolve(Number.isInteger(code) ? code : 1);
    });
  });
}

function runChildProcessCapture(command, args, env, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env,
    });

    let stdout = '';
    let stderr = '';
    let forwardedStderrRemainder = '';

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
      if (options.forwardStderr) {
        forwardedStderrRemainder = forwardNestedBotStderrChunk(chunk, forwardedStderrRemainder, {
          colorOutput: process.stderr.isTTY || botSession.shouldForcePlainColorOutput(),
          lineFilter: options.forwardStderrFilter,
        });
      }
      forwardTerminalBells(chunk, env);
    });

    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (signal) {
        reject(new Error(`Child process exited via signal ${signal}.`));
        return;
      }
      if (options.forwardStderr && forwardedStderrRemainder) {
        if (!options.forwardStderrFilter || options.forwardStderrFilter(forwardedStderrRemainder)) {
          forwardNestedBotStderrLine(forwardedStderrRemainder, {
            colorOutput: process.stderr.isTTY || botSession.shouldForcePlainColorOutput(),
          });
        }
      }
      resolve({
        code: Number.isInteger(code) ? code : 1,
        stdout,
        stderr,
      });
    });
  });
}

function stripAnsi(value) {
  return String(value || '').replace(ANSI_RE, '');
}

function forwardNestedBotStderrChunk(chunk, remainder, { colorOutput = false, lineFilter = null } = {}) {
  const text = `${remainder || ''}${chunk}`;
  const lines = text.split('\n');
  const nextRemainder = lines.pop() || '';

  for (const line of lines) {
    if (typeof lineFilter === 'function' && !lineFilter(line)) continue;
    forwardNestedBotStderrLine(line, { colorOutput, newline: true });
  }

  return nextRemainder;
}

function isTransactionRetryStderrLine(line) {
  return TRANSACTION_RETRY_LINE_RE.test(stripAnsi(line));
}

function forwardNestedBotStderrLine(line, { colorOutput = false, newline = false } = {}) {
  const lineWithoutBells = String(line || '').replace(/\x07/g, '');
  const normalized = stripAnsi(lineWithoutBells).replace(/\r$/, '');
  if (!normalized.trim() || normalized.startsWith('#')) {
    return;
  }

  const output = `${lineWithoutBells}${newline ? '\n' : ''}`;
  process.stderr.write(botSession.colorNestedBotOutput(output, colorOutput));
}

function forwardTerminalBells(chunk, env = {}) {
  if (env[FORCE_CHIME_ENV_VAR] !== '1') return;
  if (env[SUPPRESS_CHIME_ENV_VAR] === '1') return;

  const bellCount = (String(chunk).match(/\x07/g) || []).length;
  if (bellCount > 0) {
    if (!process.stderr?.isTTY && typeof process.stderr?.write === 'function') {
      try {
        process.stderr.write('\x07'.repeat(bellCount));
      } catch {
        // Ignore terminal write errors: sound must never impact gameplay.
      }
      return;
    }

    queueWinChime(bellCount, { isJson: false, stream: process.stderr });
  }
}

function normalizePlayArgs(args) {
  if (!Array.isArray(args) || args.length === 0) {
    throw new Error('ctx.play(...) expects a non-empty array of CLI tokens.');
  }

  return args.map((arg) => String(arg));
}

function normalizeJsonPlayArgs(args) {
  const tokens = normalizePlayArgs(args);
  return tokens.includes('--json') ? tokens : [...tokens, '--json'];
}

function getBooleanArgFlag(args = [], optionName, negatedOptionName = null) {
  const tokens = Array.isArray(args) ? args.map((arg) => String(arg)) : [];
  let result = false;
  for (const token of tokens) {
    if (token === optionName) {
      result = true;
      continue;
    }
    if (negatedOptionName && token === negatedOptionName) {
      result = false;
      continue;
    }
  }
  return result;
}

function appendInheritedBooleanArg(tokens, optionName, enabled, negatedOptionName = null) {
  const normalized = tokens.map((arg) => String(arg));
  if (!enabled) return normalized;
  if (normalized.some((token) => (
    token === optionName
    || (negatedOptionName && token === negatedOptionName)
  ))) {
    return normalized;
  }
  return [...normalized, optionName];
}

function createNestedPlayEnv(options = {}) {
  const extraEnv = options && typeof options === 'object' && options.env && typeof options.env === 'object'
    ? { ...options.env }
    : {};
  if (process.env.APECHURCH_RETAINED_BALANCE_WEI !== undefined) {
    const inherited = BigInt(process.env.APECHURCH_RETAINED_BALANCE_WEI);
    const requested = BigInt(extraEnv.APECHURCH_RETAINED_BALANCE_WEI ?? inherited);
    extraEnv.APECHURCH_RETAINED_BALANCE_WEI = (requested > inherited ? requested : inherited).toString();
  }
  const suppressChime = options.suppressChime === true
    ? '1'
    : (options.suppressChime === false
      ? ''
      : (extraEnv[SUPPRESS_CHIME_ENV_VAR] ?? process.env[SUPPRESS_CHIME_ENV_VAR] ?? ''));
  const forceChime = suppressChime === '1'
    ? ''
    : (options.forceChime === false
      ? ''
      : (options.forceChime === true
        ? '1'
        : (extraEnv[FORCE_CHIME_ENV_VAR] ?? process.env[FORCE_CHIME_ENV_VAR] ?? '')));

  const env = {
    ...process.env,
    ...extraEnv,
    [FORCE_CHIME_ENV_VAR]: forceChime,
    [FORCE_COLOR_ENV_VAR]: extraEnv[FORCE_COLOR_ENV_VAR] ?? process.env[FORCE_COLOR_ENV_VAR] ?? '',
    [SUPPRESS_CHIME_ENV_VAR]: suppressChime,
    [SUPPRESS_VERSION_BANNER_ENV_VAR]: '1',
    [BOT_PLAIN_OUTPUT_ENV_VAR]: options.streamPlainOutput ? '1' : (extraEnv[BOT_PLAIN_OUTPUT_ENV_VAR] || ''),
  };

  // Resume is a one-hop capability. A resumed parent may continue with fresh
  // child calls, which must not accidentally inherit its checkpoint. Callers
  // can opt in for the specific nested bot that owns a pending summary.
  if (options.resumeRequested === true) {
    env[WATCH_RESUME_ENV_VAR] = '1';
  } else {
    delete env[WATCH_RESUME_ENV_VAR];
  }
  delete env[WATCH_SCRIPT_NAME_ENV_VAR];
  delete env[WATCH_CYCLE_ID_ENV_VAR];
  delete env[WATCH_PREVIOUS_CYCLE_ID_ENV_VAR];
  delete env[WATCH_PREVIOUS_CYCLE_COMPLETED_ENV_VAR];

  return env;
}

function createNestedBotEnv(metadata) {
  if (!metadata) return {};

  return {
    [BOT_ROOT_RUN_ID_ENV_VAR]: metadata.rootRunId,
    [BOT_PARENT_RUN_ID_ENV_VAR]: metadata.parentRunId,
    [BOT_PARENT_CALL_ID_ENV_VAR]: metadata.parentCallId,
    [BOT_PARENT_BOT_ENV_VAR]: metadata.parentBot,
    [BOT_CALL_DEPTH_ENV_VAR]: String(metadata.callDepth),
  };
}

function tryParseJsonPayload(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    return extractLastJsonPayload(trimmed);
  }
}

function extractLastJsonPayload(text) {
  let lastPayload = null;

  for (let start = 0; start < text.length; start += 1) {
    const opener = text[start];
    if (opener !== '{' && opener !== '[') continue;

    const closer = opener === '{' ? '}' : ']';
    const stack = [closer];
    let inString = false;
    let escaped = false;

    for (let index = start + 1; index < text.length; index += 1) {
      const char = text[index];

      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (char === '\\') {
          escaped = true;
        } else if (char === '"') {
          inString = false;
        }
        continue;
      }

      if (char === '"') {
        inString = true;
        continue;
      }

      if (char === '{') {
        stack.push('}');
        continue;
      }
      if (char === '[') {
        stack.push(']');
        continue;
      }

      if (char !== '}' && char !== ']') continue;
      if (stack.pop() !== char) break;
      if (stack.length > 0) continue;

      try {
        lastPayload = JSON.parse(text.slice(start, index + 1));
        start = index;
      } catch {
        // Keep scanning: stateful game output may contain non-JSON card text.
      }
      break;
    }
  }

  return lastPayload;
}

function formatPlayJsonErrorMessage(result) {
  const parsedError = tryParseJsonPayload(result.stderr) || tryParseJsonPayload(result.stdout);
  if (parsedError?.error) return String(parsedError.error);
  const fallback = String(result.stderr || result.stdout || '').trim();
  return fallback || `play --json exited with code ${result.code}`;
}

function formatCommandJsonErrorMessage(commandName, result) {
  const parsedError = tryParseJsonPayload(result.stderr) || tryParseJsonPayload(result.stdout);
  if (parsedError?.error) return String(parsedError.error);
  const fallback = String(result.stderr || result.stdout || '').trim();
  return fallback || `${commandName} --json exited with code ${result.code}`;
}

function getPayloadErrorMessage(payload) {
  const message = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? payload.error
    : null;
  return message === undefined || message === null || message === '' ? null : String(message);
}

function getPayloadFailureAccounting(payload) {
  if (!payload?.costs) return null;
  return { ...pickEconomicsFields(payload),
    failed_transaction_only: payload.failed_transaction_only === true,
    counts_as_game: false, contract: payload.contract, gameId: payload.gameId };
}

function throwJsonPayloadError(commandName, payload, result) {
  const error = new Error(getPayloadErrorMessage(payload));
  error.code = result.code;
  error.stdout = result.stdout;
  error.stderr = result.stderr;
  error.payload = payload;
  error.commandName = commandName;
  error.accounting = getPayloadFailureAccounting(payload);
  throw error;
}

async function runCliJson(cliPath, commandName, args = [], options = {}) {
  const tokens = Array.isArray(args) ? args.map((arg) => String(arg)) : [];
  const env = createNestedPlayEnv(options);
  const result = await runChildProcessCapture(process.execPath, [cliPath, commandName, ...tokens, '--json'], env);
  const payload = tryParseJsonPayload(result.stdout);

  if (result.code !== 0) {
    const error = new Error(formatCommandJsonErrorMessage(commandName, result));
    error.code = result.code;
    error.stdout = result.stdout;
    error.stderr = result.stderr;
    error.payload = payload || tryParseJsonPayload(result.stderr);
    error.accounting = getPayloadFailureAccounting(error.payload);
    throw error;
  }

  if (!payload) {
    const error = new Error(`${commandName} --json did not return valid JSON.`);
    error.code = result.code;
    error.stdout = result.stdout;
    error.stderr = result.stderr;
    throw error;
  }
  if (getPayloadErrorMessage(payload)) {
    throwJsonPayloadError(commandName, payload, result);
  }

  return payload;
}

async function runBotJson(cliPath, botName, args = [], options = {}) {
  const command = normalizeBotCommandToken(botName);
  if (!command) {
    throw new Error('ctx.botJson(...) requires a bot name.');
  }

  const tokens = Array.isArray(args) ? args.map((arg) => String(arg)) : [];
  const env = createNestedPlayEnv(options);
  const result = await runChildProcessCapture(
    process.execPath,
    [cliPath, 'bot', command, ...tokens, '--json'],
    env,
    { forwardStderr: options.streamPlainOutput === true },
  );
  const payload = tryParseJsonPayload(result.stdout);

  if (result.code !== 0) {
    const error = new Error(formatCommandJsonErrorMessage(`bot ${command}`, result));
    error.code = result.code;
    error.stdout = result.stdout;
    error.stderr = result.stderr;
    error.payload = payload || tryParseJsonPayload(result.stderr);
    error.accounting = getPayloadFailureAccounting(error.payload);
    throw error;
  }

  if (!payload) {
    const error = new Error(`bot ${command} --json did not return valid JSON.`);
    error.code = result.code;
    error.stdout = result.stdout;
    error.stderr = result.stderr;
    throw error;
  }
  if (getPayloadErrorMessage(payload)) {
    throwJsonPayloadError(`bot ${command}`, payload, result);
  }

  return payload;
}

export async function validateBotInvocation(bot, args = [], {
  session = botSession,
  cliPath = null,
  gameResolver = null,
  botResolver = null,
  ancestry = [],
} = {}) {
  if (!bot?.entryPath) {
    throw new Error('Bot validation requires a resolved bot definition.');
  }

  const tokens = Array.isArray(args) ? args.map((arg) => String(arg)) : [];
  if (isHelpBotInvocation(tokens)) {
    return {
      status: 'valid',
      command: 'bot',
      bot: bot.command,
      args: tokens,
      help: true,
    };
  }

  const identity = JSON.stringify([fs.realpathSync(bot.entryPath), tokens]);
  if (ancestry.includes(identity)) {
    throw new Error(`Recursive bot validation cycle at "${bot.command}".`);
  }
  if (ancestry.length >= 32) {
    throw new Error('Bot validation nesting exceeds the maximum depth of 32.');
  }
  const childAncestry = [...ancestry, identity];

  const mod = await importBotModule(bot.entryPath);
  const validator = typeof mod.validateArgs === 'function'
    ? mod.validateArgs
    : (typeof mod.parseArgs === 'function' ? mod.parseArgs : null);

  if (!validator) {
    throw new Error(`Bot "${bot.command}" does not expose startup argument validation.`);
  }

  // Keep validation separate from the runtime context: no wallet, execution,
  // timing, reconciliation or run-log capabilities are exposed here.
  const context = {
    session,
    resolveGame: async (name) => typeof gameResolver === 'function' ? gameResolver(name) : null,
    resolveBot: async (name) => typeof botResolver === 'function' ? botResolver(name) : null,
    async validatePlayArgs(args) {
      if (!cliPath) throw new Error('Play argument validation requires cliPath.');
      const childTokens = Array.isArray(args) ? args.map(String) : [];
      return runCliJson(cliPath, 'play', [...childTokens, '--validate-only']);
    },
    async validateBotArgs(name, args = []) {
      const command = normalizeBotCommandToken(name);
      const child = command && typeof botResolver === 'function' ? await botResolver(command) : null;
      if (!child) throw new Error(`Unknown bot command "${command || name}".`);
      return validateBotInvocation(child, args, {
        session, cliPath, gameResolver, botResolver, ancestry: childAncestry,
      });
    },
  };
  try {
    await validator(tokens, session, context);
  } catch (error) {
    error.botUsageError = true;
    error.exitCode = CONFIGURATION_ERROR_EXIT_CODE;
    throw error;
  }
  return {
    status: 'valid',
    command: 'bot',
    bot: bot.command,
    args: tokens,
  };
}

function normalizeOptionalEnvValue(value) {
  const text = String(value || '').trim();
  return text || null;
}

function parseBotCallDepth(value) {
  const parsed = Number.parseInt(String(value || ''), 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

function parsePositiveNumberOption(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function extractGpPerApeArg(rawArgs = []) {
  const tokens = Array.isArray(rawArgs) ? rawArgs.map((arg) => String(arg)) : [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === '--gp-ape') {
      return parsePositiveNumberOption(tokens[index + 1]);
    }
    if (token.startsWith('--gp-ape=')) {
      return parsePositiveNumberOption(token.slice('--gp-ape='.length));
    }
  }
  return null;
}

function resolveBotRunGpRate(metadata = {}) {
  try {
    const cliGpPerApe = extractGpPerApeArg(metadata.rawArgs);
    const profile = loadProfile();
    const info = resolveGpPerApeInfo({ cliGpPerApe, profile });
    return {
      base_gp_per_ape: info.baseGpPerApe,
      current_gp_per_ape: info.currentGpPerApe,
      effective_gp_per_ape: info.gpPerApe,
      source: info.source,
      source_label: info.sourceLabel,
    };
  } catch {
    return null;
  }
}

function createBotRunMetadata(bot, runtimeOptions = {}) {
  const rawArgs = Array.isArray(runtimeOptions.rawArgs)
    ? runtimeOptions.rawArgs.map((arg) => String(arg))
    : [];
  const runId = randomUUID();
  const parentRunId = normalizeOptionalEnvValue(process.env[BOT_PARENT_RUN_ID_ENV_VAR]);
  const rootRunId = normalizeOptionalEnvValue(process.env[BOT_ROOT_RUN_ID_ENV_VAR]) || runId;
  const watchCycleId = !parentRunId && process.env[WATCH_SCRIPT_NAME_ENV_VAR]
    ? normalizeOptionalEnvValue(process.env[WATCH_CYCLE_ID_ENV_VAR])
    : null;

  return {
    runId,
    rootRunId,
    parentRunId,
    watchCycleId,
    previousWatchCycleId: watchCycleId && process.env[WATCH_PREVIOUS_CYCLE_COMPLETED_ENV_VAR] === '1'
      ? normalizeOptionalEnvValue(process.env[WATCH_PREVIOUS_CYCLE_ID_ENV_VAR])
      : null,
    parentCallId: normalizeOptionalEnvValue(process.env[BOT_PARENT_CALL_ID_ENV_VAR]),
    parentBot: normalizeOptionalEnvValue(process.env[BOT_PARENT_BOT_ENV_VAR]),
    callDepth: parseBotCallDepth(process.env[BOT_CALL_DEPTH_ENV_VAR]),
    startedAt: new Date().toISOString(),
    rawArgs,
    botCommand: bot.command,
    botName: bot.name,
  };
}

function buildBotRunSummaryFields(metadata, {
  endedAt = new Date().toISOString(),
  includeEndedAt = true,
} = {}) {
  const fields = {
    run_id: metadata.runId,
    root_run_id: metadata.rootRunId,
    parent_run_id: metadata.parentRunId,
    parent_call_id: metadata.parentCallId,
    parent_bot: metadata.parentBot,
    call_depth: metadata.callDepth,
    args: metadata.rawArgs,
    started_at_utc: metadata.startedAt,
  };

  if (includeEndedAt) {
    fields.ended_at_utc = endedAt;
  }

  return fields;
}

function serializeNestedBotCallError(error) {
  return serializeBotRunError(error);
}

function getSummaryRunId(payload) {
  return normalizeOptionalEnvValue(payload?.run_id);
}

function getSummaryStatus(payload) {
  return normalizeOptionalEnvValue(payload?.status);
}

function tryParseApeToWei(value) {
  try {
    return botSession.parseApeToWei(value);
  } catch {
    return null;
  }
}

function normalizeWeiField(value) {
  if (value === undefined || value === null) return null;
  try {
    return BigInt(value);
  } catch {
    return null;
  }
}

function addIfPresent(target, key, value) {
  if (value !== undefined && value !== null) {
    target[key] = value;
  }
}

export function createBotRuntimeContext(bot, {
  cliPath,
  rawArgs = [],
  runMetadata = null,
  runLogger = null,
  gameResolver = null,
  botResolver = null,
  resumeRequested = false,
  resumeSummary = null,
} = {}) {
  if (!cliPath) {
    throw new Error('createBotRuntimeContext requires cliPath.');
  }

  let runtimeAccount = null;
  let runtimePublicClient = null;
  let balanceStartWei = null;
  let balanceBaselineWei = null;
  let nestedBotCallSequence = 0;
  const runtimeArgs = rawArgs.map((arg) => String(arg));
  const strategyPrecision = botSession.resolveStrategyPrecisionResume(runtimeArgs, resumeSummary);
  let metadata = runMetadata || createBotRunMetadata(bot, { rawArgs: runtimeArgs });
  let watchWalletAddress = metadata.watchCycleId && resumeSummary?.watch_cycle_id === metadata.watchCycleId
    ? resumeSummary.watch_wallet_address
    : null;
  let watchWalletChanged = false;
  const watcherPid = metadata.watchCycleId ? process.ppid : null;
  const previousWatchCycleId = resumeRequested ? null : metadata.previousWatchCycleId;
  const previousPnlByWallet = new Map();
  const inheritedLossLimits = inheritedWagerLossLimits();
  const lossLimitOwner = metadata.runId;
  let ownMaxLoss = null;
  const settledGrossTotals = { totalWagerWei: 0n, totalPayoutWei: 0n };
  let getGrossTotals = null;
  let wagerLossStop = null;

  function stopForWagerLoss() {
    return Object.assign(new Error(formatMaxLossStop(wagerLossStop)), { wagerLossStop });
  }

  function wagerLossOptions(options, plain = false) {
    if (wagerLossStop) throw stopForWagerLoss();
    const limits = ownMaxLoss === null ? inheritedLossLimits
      : [...inheritedLossLimits, { maxLoss: ownMaxLoss, owner: lossLimitOwner }];
    if (!limits.length) return options;
    if (plain && !getGrossTotals) throw new Error('A bot using plain child calls under a loss limit must provide settled gross totals.');
    return { ...options, env: { ...options.env,
      ...wagerLossLimitEnvironment(withWagerLossTotals(limits, getGrossTotals?.() ?? settledGrossTotals)) } };
  }

  function acceptWagerLossResult(payload) {
    if (inheritedLossLimits.length && !getGrossTotals) {
      settledGrossTotals.totalWagerWei += BigInt(payload.wager_wei ?? parseEther(String(payload.total_wager_ape ?? payload.wager_ape ?? '0')));
      settledGrossTotals.totalPayoutWei += BigInt(payload.payout_wei ?? parseEther(String(payload.total_payout_ape ?? payload.payout_ape ?? '0')));
    }
    const condition = payload?.loop_control;
    if (!isInheritedMaxLoss(condition)) return;
    wagerLossStop = condition;
    if (!summaryHasPositiveTotalWager(payload) && !isPositiveRecordedWager(payload.wager_wei)
        && !isPositiveRecordedWager(payload.wager_ape)) throw stopForWagerLoss();
  }


  function getPreviousWatchPnlWei(walletAddress) {
    if (!previousWatchCycleId || !walletAddress) return null;
    if (!previousPnlByWallet.has(walletAddress)) {
      const summary = findBotLogSummary(bot.command, (entry) =>
        entry?.watch_cycle_id === previousWatchCycleId && entry.watch_cycle_summary
        && !entry.parent_run_id && entry.ended_at_utc);
      previousPnlByWallet.set(walletAddress, summary?.watch_wallet_address === walletAddress
        ? tryParseApeToWei(summary.watch_cycle_summary.total_pnl_ape)
        : null);
    }
    return previousPnlByWallet.get(walletAddress);
  }

  const scopedSession = { ...botSession,
    extractStrategyPrecisionArgs: (args) => botSession.extractStrategyPrecisionArgs(args, strategyPrecision),
    parseStandardBotArgs: (args) => botSession.parseStandardBotArgs(args, strategyPrecision),
    getStandardBotLoopCondition: (options) => wagerLossStop || botSession.getStandardBotLoopCondition(options),
    getStandardBotPreflightDelayMs(controls, defaultSeconds) {
      const pnlWei = controls?.preflight === 'pnl' && previousWatchCycleId
        ? getPreviousWatchPnlWei(getWalletAddress()?.toLowerCase())
        : null;
      return botSession.getStandardBotPreflightDelayMs(controls, defaultSeconds, pnlWei);
    },
    async waitForStandardBotPreflight(controls, options) {
      if (watcherPid > 1) {
        options = {
          ...options,
          onInterrupt: () => {
            if (process.ppid === watcherPid) {
              try {
                process.kill(watcherPid, 'SIGINT');
                return;
              } catch { /* The watcher may already have exited. */ }
            }
            process.kill(process.pid, 'SIGINT');
          },
        };
      }
      if (controls?.preflight !== 'pnl' || !previousWatchCycleId) {
        return botSession.waitForStandardBotPreflight(controls, options);
      }

      let walletAddress;
      let result;
      do {
        walletAddress = getWalletAddress()?.toLowerCase();
        result = await botSession.waitForStandardBotPreflight(controls, {
          ...options,
          previousPnlWei: getPreviousWatchPnlWei(walletAddress),
        });
      } while (result !== 'skipped' && walletAddress !== getWalletAddress()?.toLowerCase());
      return result;
    },
  };
  const inheritedResilient = getBooleanArgFlag(runtimeArgs, '--resilient', '--no-resilient');
  const balanceSnapshots = [];
  const nestedBotCalls = [];
  let latestPlay = resumeSummary?.latest_play ?? null;
  let firstWagerWei = botSession.getFirstSettledWagerWei(resumeSummary, { aggregate: true });
  let sawSettledWager = firstWagerWei !== null || summaryHasSettledWager(resumeSummary);
  const plainOutputEnabled = botSession.shouldPrintPlainOutput({
    json: runtimeArgs.includes('--json'),
  });
  const botLogDir = resolveBotSummaryLogDir(bot.command);
  fs.mkdirSync(botLogDir, { recursive: true });

  function recordFirstSettledWager(payload, { aggregate = false, settled = false } = {}) {
    if (sawSettledWager) return;
    firstWagerWei = botSession.getFirstSettledWagerWei(payload, { aggregate });
    sawSettledWager = firstWagerWei !== null || settled;
  }

  function getRuntimeAccount() {
    if (!runtimeAccount) {
      runtimeAccount = getWallet();
      observeWatchWallet(runtimeAccount.address);
    }
    return runtimeAccount;
  }

  function observeWatchWallet(address) {
    if (!metadata.watchCycleId) return;
    const observed = (address ?? getWalletAddress())?.toLowerCase();
    if (watchWalletAddress && watchWalletAddress !== observed) watchWalletChanged = true;
    watchWalletAddress ??= observed;
  }

  function getRuntimePublicClient() {
    if (!runtimePublicClient) {
      ({ publicClient: runtimePublicClient } = createClients());
    }
    return runtimePublicClient;
  }

  async function readRuntimeBalanceJson({ resilient = inheritedResilient } = {}) {
    const account = getRuntimeAccount();
    const publicClient = getRuntimePublicClient();
    const balance = await getBalanceWithRetry(publicClient, account.address, { resilient });
    const balanceApeExact = formatEther(balance);
    const balanceApeDisplay = Number.parseFloat(balanceApeExact);

    return {
      address: account.address,
      balance: Number.isFinite(balanceApeDisplay) ? balanceApeDisplay.toFixed(4) : balanceApeExact,
      balance_ape: balanceApeExact,
      balance_wei: balance.toString(),
    };
  }

  function createNestedBotCall(command, tokens, mode) {
    nestedBotCallSequence += 1;
    const call = {
      call_id: randomUUID(),
      sequence: nestedBotCallSequence,
      mode,
      parent_run_id: metadata.runId,
      root_run_id: metadata.rootRunId,
      child_bot: command,
      args: tokens,
      started_at_utc: new Date().toISOString(),
      status: 'running',
    };
    nestedBotCalls.push(call);
    return call;
  }

  function getNestedBotCallEnv(call) {
    return createNestedBotEnv({
      rootRunId: metadata.rootRunId,
      parentRunId: metadata.runId,
      parentCallId: call.call_id,
      parentBot: bot.command,
      callDepth: metadata.callDepth + 1,
    });
  }

  function shouldForceChildPlayChime() {
    if (process.env[SUPPRESS_CHIME_ENV_VAR] === '1') return false;
    return metadata.callDepth === 0 || process.env[FORCE_CHIME_ENV_VAR] === '1';
  }

  function withInheritedPlayArgs(tokens) {
    return appendInheritedBooleanArg(tokens, '--resilient', inheritedResilient, '--no-resilient');
  }

  function finalizeNestedBotCall(call, status, { payload = null, error = null } = {}) {
    call.status = status;
    call.ended_at_utc = new Date().toISOString();
    if (payload) {
      addIfPresent(call, 'child_run_id', getSummaryRunId(payload));
      addIfPresent(call, 'child_status', getSummaryStatus(payload));
    }
    if (error) {
      call.error = serializeNestedBotCallError(error);
      if (error.payload) {
        addIfPresent(call, 'child_run_id', getSummaryRunId(error.payload));
        addIfPresent(call, 'child_status', getSummaryStatus(error.payload));
      }
    }
  }

  async function recordBalanceSnapshot(details = {}) {
    const balance = await readRuntimeBalanceJson({ resilient: details.resilient });
    const balanceWei = normalizeWeiField(balance.balance_wei) ?? tryParseApeToWei(balance.balance_ape);
    const totalPayoutWei = normalizeWeiField(details.totalPayoutWei);
    const totalWagerWei = normalizeWeiField(details.totalWagerWei);
    const totalPnlWei = normalizeWeiField(details.totalPnlWei);
    const sequence = balanceSnapshots.length + 1;
    const snapshot = {
      sequence,
      timestamp_utc: new Date().toISOString(),
      run_id: metadata.runId,
      label: details.label || null,
      command_kind: details.commandKind || details.command_kind || null,
      command: details.command || null,
      address: balance.address,
      balance_ape: balance.balance_ape,
      balance_display_ape: balance.balance,
      balance_wei: balance.balance_wei,
    };

    addIfPresent(snapshot, 'game', details.game);
    addIfPresent(snapshot, 'child_bot', details.childBot || details.child_bot);
    addIfPresent(snapshot, 'game_n', details.gameNumber ?? details.game_n);
    addIfPresent(snapshot, 'run_n', details.runNumber ?? details.run_n);

    if (totalPayoutWei !== null) {
      snapshot.total_payout_ape = botSession.formatWeiAsApe(totalPayoutWei);
    }
    if (totalWagerWei !== null) {
      snapshot.total_wager_ape = botSession.formatWeiAsApe(totalWagerWei);
    }
    if (totalPnlWei !== null) {
      snapshot.total_pnl_ape = botSession.formatWeiAsApe(totalPnlWei);
    }

    if (balanceWei !== null) {
      if (balanceStartWei === null) {
        balanceStartWei = balanceWei;
      }
      if (balanceBaselineWei === null) {
        balanceBaselineWei = totalPnlWei === null ? balanceWei : balanceWei - totalPnlWei;
      }

      snapshot.balance_delta_from_start_ape = botSession.formatWeiAsApe(balanceWei - balanceStartWei);

      if (totalPnlWei !== null) {
        const expectedBalanceWei = balanceBaselineWei + totalPnlWei;
        snapshot.expected_balance_ape = botSession.formatWeiAsApe(expectedBalanceWei);
        snapshot.untracked_balance_delta_ape = botSession.formatWeiAsApe(balanceWei - expectedBalanceWei);
      }
    }

    balanceSnapshots.push(snapshot);
    return {
      ...balance,
      snapshot,
    };
  }

  const runtimeContext = {
    args: runtimeArgs,
    resumeRequested: Boolean(resumeRequested),
    resumeSummary: resumeSummary && typeof resumeSummary === 'object'
      ? resumeSummary
      : null,
    binaryName: BINARY_NAME,
    signingCapitalCheck: true,
    bot: {
      name: bot.name,
      command: bot.command,
      description: bot.description,
      directory: bot.directory,
      manifestPath: bot.manifestPath,
      entryPath: bot.entryPath,
      logDir: botLogDir,
    },
    paths: {
      configDir: APECHURCH_DIR,
      botsDir: BOTS_DIR,
      logDir: LOG_DIR,
    },
    session: scopedSession,
    setWagerLossLimit(maxLoss, getTotals) {
      ownMaxLoss = maxLoss ?? null;
      getGrossTotals = getTotals;
    },
    getWagerLossStop() {
      if (!wagerLossStop || wagerLossStop.owner !== lossLimitOwner) return wagerLossStop;
      const { owner, ...condition } = wagerLossStop;
      return condition;
    },
    strategyPrecision,
    resolveGame(command) {
      if (typeof gameResolver !== 'function') return null;
      return gameResolver(command) || null;
    },
    resolveBot(command) {
      if (typeof botResolver !== 'function') return null;
      return botResolver(command) || null;
    },
    async play(args, options = {}) {
      options = wagerLossOptions(options, true);
      const tokens = withInheritedPlayArgs(normalizePlayArgs(args));
      const env = createNestedPlayEnv({
        forceChime: shouldForceChildPlayChime(),
        ...options,
      });
      observeWatchWallet();
      return runChildProcess(process.execPath, [cliPath, 'play', ...tokens], env);
    },
    async botRun(name, args = [], options = {}) {
      options = wagerLossOptions(options, true);
      const command = normalizeBotCommandToken(name);
      if (!command) {
        throw new Error('ctx.botRun(...) requires a bot name.');
      }
      const childArgs = Array.isArray(args) ? args.map(String) : [];
      // A pending child restores its own saved setting, not the parent's current one.
      const tokens = options.resumeRequested ? childArgs
        : botSession.inheritStrategyPrecisionArgs(childArgs, strategyPrecision);
      const call = createNestedBotCall(command, tokens, 'plain');
      const env = createNestedPlayEnv({
        forceChime: shouldForceChildPlayChime(),
        ...options,
        env: {
          ...(options.env || {}),
          ...getNestedBotCallEnv(call),
        },
      });
      try {
        observeWatchWallet();
        const code = await runChildProcess(process.execPath, [cliPath, 'bot', command, ...tokens], env);
        finalizeNestedBotCall(call, code === 0 ? 'ok' : 'error');
        return code;
      } catch (error) {
        finalizeNestedBotCall(call, 'error', { error });
        throw error;
      }
    },
    async botJson(name, args = [], options = {}) {
      options = wagerLossOptions(options);
      const command = normalizeBotCommandToken(name);
      if (!command) {
        throw new Error('ctx.botJson(...) requires a bot name.');
      }
      const childArgs = Array.isArray(args) ? args.map(String) : [];
      // A pending child restores its own saved setting, not the parent's current one.
      const tokens = options.resumeRequested ? childArgs
        : botSession.inheritStrategyPrecisionArgs(childArgs, strategyPrecision);
      const call = createNestedBotCall(command, [...tokens, '--json'], 'json');
      try {
        observeWatchWallet();
        const payload = await runBotJson(cliPath, command, tokens, {
          forceChime: shouldForceChildPlayChime(),
          ...options,
          env: {
            ...(options.env || {}),
            ...getNestedBotCallEnv(call),
          },
          streamPlainOutput: plainOutputEnabled,
        });
        if (payload.latest_play) latestPlay = payload.latest_play;
        recordFirstSettledWager(payload, { aggregate: true, settled: summaryHasSettledWager(payload) });
        finalizeNestedBotCall(call, 'ok', { payload });
        acceptWagerLossResult(payload);
        return payload;
      } catch (error) {
        if (!error.wagerLossStop) {
          recordFirstSettledWager(error.payload, { aggregate: true, settled: summaryHasSettledWager(error.payload) });
          finalizeNestedBotCall(call, 'error', { error });
        }
        throw error;
      }
    },
    async validateBotArgs(name, args = [], options = {}) {
      const command = normalizeBotCommandToken(name);
      if (!command) {
        throw new Error('ctx.validateBotArgs(...) requires a bot name.');
      }
      const tokens = botSession.inheritStrategyPrecisionArgs(Array.isArray(args) ? args.map(String) : [], strategyPrecision);
      return runCliJson(cliPath, 'bot', [command, ...tokens, '--validate-only'], options);
    },
    async validatePlayArgs(args, options = {}) {
      const tokens = withInheritedPlayArgs(normalizePlayArgs(args));
      return runCliJson(cliPath, 'play', [...tokens, '--validate-only'], options);
    },
    async estimatePlayCosts(name, options = {}) {
      const gameEntry = resolveGame(String(name));
      if (!gameEntry) throw new Error(`Unknown game: ${name}`);
      const { publicClient } = createClients();
      return estimateCosts({ ...options, publicClient, gameEntry,
        account: getWalletAddress() });
    },
    async gameWagerLimits(name, options = {}) {
      const game = String(name || '').trim();
      if (!game) throw new Error('ctx.gameWagerLimits(...) requires a game name.');
      return runCliJson(cliPath, 'game', [game, '--limits'], options);
    },
    async gamePaytable(name, args = [], options = {}) {
      const game = String(name || '').trim();
      if (!game) {
        throw new Error('ctx.gamePaytable(...) requires a game name.');
      }
      const tokens = Array.isArray(args) ? args.map((arg) => String(arg)) : [];
      return runCliJson(cliPath, 'game', [game, '--paytable', ...tokens], options);
    },
    async playJson(args, options = {}) {
      options = wagerLossOptions(options);
      const tokens = normalizeJsonPlayArgs(withInheritedPlayArgs(normalizePlayArgs(args)));
      const env = createNestedPlayEnv({
        forceChime: shouldForceChildPlayChime(),
        ...options,
      });
      observeWatchWallet();
      const result = await runChildProcessCapture(
        process.execPath,
        [cliPath, 'play', ...tokens],
        env,
        {
          forwardStderr: true,
          forwardStderrFilter: isTransactionRetryStderrLine,
        },
      );
      const payload = tryParseJsonPayload(result.stdout);

      if (result.code !== 0) {
        const error = new Error(formatPlayJsonErrorMessage(result));
        error.code = result.code;
        error.stdout = result.stdout;
        error.stderr = result.stderr;
        error.payload = payload || tryParseJsonPayload(result.stderr);
        error.accounting = getPayloadFailureAccounting(error.payload);
        recordFirstSettledWager(error.payload, { settled: summaryHasPositiveTotalWager(error.payload) });
        throw error;
      }

      if (!payload) {
        const error = new Error('play --json did not return valid JSON.');
        error.code = result.code;
        error.stdout = result.stdout;
        error.stderr = result.stderr;
        throw error;
      }
      if (getPayloadErrorMessage(payload)) {
        throwJsonPayloadError('play', payload, result);
      }

      acceptWagerLossResult(payload);
      const isSettled = (play) => {
        const status = botSession.getPlayStatus(play);
        if (status === 'complete') return true;
        return status === 'unknown' && play?.accounting_version &&
          play?.payout_wei != null && play?.counts_as_game !== false;
      };
      const games = payload.games_detail ?? payload.games;
      const last = payload.latest_play ?? (Array.isArray(games)
        ? games.map(game => game.payload ?? game).filter(isSettled).at(-1) : payload);
      const hasSettledPlay = last && isSettled(last);
      if (hasSettledPlay) latestPlay = last;
      recordFirstSettledWager(payload, {
        settled: summaryHasPositiveTotalWager(payload) || Boolean(hasSettledPlay
          && (isPositiveRecordedWager(last.wager_wei) || isPositiveRecordedWager(last.wager_ape))),
      });
      return payload;
    },
    getFirstSettledWagerWei() { return firstWagerWei; },
    getLatestPlay() { return latestPlay; },
    async reconcilePendingPlay(payload, options = {}) {
      const account = getRuntimeAccount();
      const settled = await reconcilePendingPlayResult(payload, {
        ...options,
        publicClient: getRuntimePublicClient(),
        walletAddress: account.address,
      });
      if (botSession.getPlayStatus(settled) === 'complete') {
        latestPlay = settled;
        recordFirstSettledWager(settled, { settled: true });
      }
      return settled;
    },
    async statusJson(options = {}) {
      return runCliJson(cliPath, 'status', [], options);
    },
    async balanceJson(options) {
      return readRuntimeBalanceJson(options);
    },
    async captureBalanceSnapshot(details = {}) {
      return recordBalanceSnapshot(details);
    },
    updateRunSummary(summary = {}) {
      if (typeof runLogger?.writeProgress !== 'function') {
        return null;
      }
      return runLogger.writeProgress(summary, { ctx: runtimeContext });
    },
    resetRunSummaryLog(summary = {}) {
      if (typeof runLogger?.rotateSummary !== 'function') {
        return null;
      }
      const result = runLogger.rotateSummary(summary, { ctx: runtimeContext });
      if (result?.metadata) {
        metadata = result.metadata;
        balanceStartWei = null;
        balanceBaselineWei = null;
        nestedBotCallSequence = 0;
        firstWagerWei = null;
        sawSettledWager = false;
        balanceSnapshots.length = 0;
        nestedBotCalls.length = 0;
      }
      return result;
    },
    getRuntimeSummaryMetadata() {
      return {
        balanceSnapshots: [...balanceSnapshots],
        nestedBotCalls: nestedBotCalls.map((call) => ({ ...call })),
      };
    },
    getWatchWalletAddress() {
      if (watchWalletAddress) observeWatchWallet();
      return watchWalletChanged ? null : watchWalletAddress ?? null;
    },
  };

  return runtimeContext;
}

function isPendingSummary(summary) {
  return String(summary?.status || '').trim().toLowerCase() === 'pending';
}

function hasSafePendingPlayReference(summary) {
  if (!isPendingSummary(summary)) return false;

  const detail = summary?.pending_play && typeof summary.pending_play === 'object'
    ? summary.pending_play
    : summary;
  const payload = detail?.payload && typeof detail.payload === 'object'
    ? detail.payload
    : detail;
  const reference = detail?.reference && typeof detail.reference === 'object'
    ? detail.reference
    : {};
  const tx = payload?.tx ?? detail?.tx ?? reference.tx;
  const contract = payload?.contract ?? detail?.contract ?? reference.contract;
  const gameId = payload?.gameId
    ?? payload?.game_id
    ?? detail?.gameId
    ?? detail?.game_id
    ?? reference.gameId
    ?? reference.game_id;

  if (!TRANSACTION_HASH_RE.test(String(tx || '').trim())) return false;

  try {
    return Boolean(getPendingPlayReference({ status: 'pending', contract, gameId }));
  } catch {
    return false;
  }
}

export function isResumablePendingSummary(summary) {
  return isPendingSummary(summary) && hasSafePendingPlayReference(summary);
}

export function normalizeBotRuntimeResult(result) {
  const objectResult = result && typeof result === 'object' && !Array.isArray(result)
    ? result
    : null;
  const summary = objectResult?.summary ?? null;
  const requestedExitCode = Number.isInteger(objectResult?.exitCode)
    ? objectResult.exitCode
    : (Number.isInteger(result) ? result : 0);

  const pendingSummary = isPendingSummary(summary);
  const failedSummary = Boolean(summary?.error)
    || ['error', 'failed', 'indeterminate_error'].includes(summary?.status);

  return {
    exitCode: isResumablePendingSummary(summary)
      ? RESUMABLE_PENDING_EXIT_CODE
      : ((pendingSummary || failedSummary) && requestedExitCode === 0 ? 1 : requestedExitCode),
    summary,
    ...(objectResult?.terminalOutputHandled === true ? { terminalOutputHandled: true } : {}),
  };
}

function formatUtcTimestamp(date = new Date()) {
  const year = date.getUTCFullYear().toString().padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const seconds = String(date.getUTCSeconds()).padStart(2, '0');
  return `${year}${month}${day}${hours}${minutes}${seconds}`;
}

function resolveBotSummaryLogDir(botCommand) {
  return path.join(LOG_DIR, normalizeBotCommandToken(botCommand));
}

function summaryArgsMatch(summary, rawArgs) {
  if (!Array.isArray(summary?.args)) return false;
  const saved = botSession.extractStrategyPrecisionArgs(summary.args, 'none');
  const requested = botSession.extractStrategyPrecisionArgs(rawArgs);
  // Match lineage independently of precision; runtime rejects any explicit change.
  return saved.remainingArgs.length === requested.remainingArgs.length
    && saved.remainingArgs.every((arg, index) => arg === requested.remainingArgs[index]);
}

function findBotLogSummary(botCommand, matches, {
  logDir = LOG_DIR,
  failOnUnreadable = false,
} = {}) {
  const botLogDir = path.join(logDir, normalizeBotCommandToken(botCommand));
  let candidates;

  try {
    candidates = fs.readdirSync(botLogDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
      .map((entry) => {
        const filePath = path.join(botLogDir, entry.name);
        return {
          filePath,
          name: entry.name,
          modifiedAt: fs.statSync(filePath).mtimeMs,
        };
      })
      .sort((left, right) => (
        right.modifiedAt - left.modifiedAt || right.name.localeCompare(left.name)
      ));
  } catch {
    return null;
  }

  for (const candidate of candidates) {
    let summary;
    try {
      summary = JSON.parse(fs.readFileSync(candidate.filePath, 'utf8'));
    } catch {
      // A newer unreadable record makes the resume lineage ambiguous. Failing
      // closed is safer than reviving an older pending run.
      if (failOnUnreadable) return null;
      continue;
    }
    if (matches(summary)) return summary;
  }

  return null;
}

export function findLatestBotResumeSummary(botCommand, rawArgs = [], {
  logDir = LOG_DIR,
  watchCycleId = null,
} = {}) {
  const normalizedArgs = Array.isArray(rawArgs) ? rawArgs.map((arg) => String(arg)) : [];
  const summary = findBotLogSummary(botCommand,
    (entry) => (!watchCycleId || (entry?.watch_cycle_id === watchCycleId && !entry.watch_cycle_segment_closed))
      && summaryArgsMatch(entry, normalizedArgs),
    { logDir, failOnUnreadable: !watchCycleId });
  if (watchCycleId && (!summary?.watch_wallet_address
    || summary.watch_wallet_address !== getWalletAddress()?.toLowerCase())) return null;
  return isResumablePendingSummary(summary) ? summary : null;
}

function allocateBotSummaryLogPath(botCommand, date = new Date()) {
  const botLogDir = resolveBotSummaryLogDir(botCommand);
  fs.mkdirSync(botLogDir, { recursive: true });
  const timestamp = formatUtcTimestamp(date);
  const basePath = path.join(botLogDir, `${botCommand}.${timestamp}.json`);
  let filePath = basePath;
  let suffix = 1;

  while (fs.existsSync(filePath)) {
    filePath = path.join(botLogDir, `${botCommand}.${timestamp}.${suffix}.json`);
    suffix += 1;
  }

  return filePath;
}

function writeBotSummaryLogFile(filePath, summary) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
    return null;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tempPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  fs.renameSync(tempPath, filePath);
  return filePath;
}

function writeBotSummaryLogFileSafely(filePath, summary) {
  try {
    return writeBotSummaryLogFile(filePath, summary);
  } catch {
    return null;
  }
}

function summaryContainsTransaction(value, seen = new Set()) {
  if (typeof value === 'string') {
    return TRANSACTION_HASH_RE.test(value.trim());
  }

  if (!value || typeof value !== 'object') {
    return false;
  }

  if (seen.has(value)) {
    return false;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.some((entry) => summaryContainsTransaction(entry, seen));
  }

  return Object.values(value).some((entry) => summaryContainsTransaction(entry, seen));
}

function isPositiveRecordedWager(value) {
  if (typeof value === 'bigint') return value > 0n;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  if (typeof value !== 'string') return false;

  const normalized = value.trim().replace(/^\+/, '');
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return false;
  return /[1-9]/.test(normalized);
}

function summaryHasPositiveTotalWager(summary) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) return false;
  // Stateful games can settle without returning their transaction hashes to
  // the parent bot. A positive aggregate wager is equivalent gameplay evidence
  // while planned/configured bet fields remain intentionally ignored.
  return TOTAL_WAGER_KEYS.some((key) => isPositiveRecordedWager(summary[key]));
}

function summaryHasSettledWager(summary) {
  return summaryHasPositiveTotalWager(summary) || Boolean(summary?.latest_play
    && !TOTAL_WAGER_KEYS.some((key) => summary[key] != null));
}

function serializeBotRunError(error) {
  const serialized = {
    message: String(error?.message || error || 'Unknown bot error.'),
  };

  if (error?.name) {
    serialized.name = String(error.name);
  }
  if (error?.code !== undefined) {
    serialized.code = String(error.code);
  }

  return serialized;
}

function getSignalExitCode(signal) {
  if (signal === 'SIGINT') return 130;
  if (signal === 'SIGTERM') return 143;
  return 1;
}

function enrichBotRunSummary(summary, bot, metadata, ctx = null, options = {}) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
    return summary;
  }

  const runtime = typeof ctx?.getRuntimeSummaryMetadata === 'function'
    ? ctx.getRuntimeSummaryMetadata()
    : {};
  const enriched = {
    ...summary,
    bot: summary.bot || bot.command,
    bot_name: summary.bot_name || bot.name,
    ...buildBotRunSummaryFields(metadata, options),
  };
  if (ctx?.strategyPrecision !== undefined) {
    enriched.args = botSession.inheritStrategyPrecisionArgs(enriched.args, ctx.strategyPrecision);
    if (enriched.resume_state || isResumablePendingSummary(enriched)) {
      enriched.resume_state = { ...enriched.resume_state, strategy_precision: ctx.strategyPrecision };
    }
  }
  const gpRate = summary.gp_rate && typeof summary.gp_rate === 'object' && !Array.isArray(summary.gp_rate)
    ? summary.gp_rate
    : resolveBotRunGpRate(metadata);
  if (gpRate) {
    enriched.gp_rate = gpRate;
  }

  if (Array.isArray(runtime.balanceSnapshots) && runtime.balanceSnapshots.length > 0) {
    enriched.balance_snapshots = Array.isArray(summary.balance_snapshots)
      ? [...summary.balance_snapshots, ...runtime.balanceSnapshots]
      : runtime.balanceSnapshots;
  }

  if (Array.isArray(runtime.nestedBotCalls) && runtime.nestedBotCalls.length > 0) {
    enriched.nested_bot_calls = Array.isArray(summary.nested_bot_calls)
      ? [...summary.nested_bot_calls, ...runtime.nestedBotCalls]
      : runtime.nestedBotCalls;
  }

  return enriched;
}

async function withBestEffortTimeout(promise, timeoutMs) {
  let timeout;
  try {
    await Promise.race([
      promise,
      new Promise((resolve) => {
        timeout = setTimeout(resolve, timeoutMs);
      }),
    ]);
  } catch {
    // Best-effort remote logging must never affect bot execution.
  } finally {
    clearTimeout(timeout);
  }
}

function createBotRunLogFinalizer(bot, metadata, resumeSummary) {
  const scriptName = process.env[WATCH_SCRIPT_NAME_ENV_VAR];
  const scriptFields = !metadata.parentRunId && scriptName && !/[/\\\p{Cc}]/u.test(scriptName)
    ? { script_name: scriptName, script_command: process.argv.slice(2) }
    : null;
  const signalHandlers = [];
  let currentMetadata = metadata;
  let filePath = allocateBotSummaryLogPath(bot.command, new Date(currentMetadata.startedAt));
  let lastRawSummary = null;
  let lastWrittenSummary = null;
  let runtimeContext = null;
  let wroteTerminalLog = false;
  // Undefined represents a cycle with no rotated logs. Null represents an
  // incomplete aggregate that cannot be used for a later preflight.
  let closedWatchPnlWei;
  if (metadata.watchCycleId && resumeSummary?.watch_cycle_id === metadata.watchCycleId
    && Object.hasOwn(resumeSummary, 'watch_closed_pnl_ape')) {
    closedWatchPnlWei = tryParseApeToWei(resumeSummary.watch_closed_pnl_ape);
  }
  const r2Mirror = createR2LogMirror({ logDir: LOG_DIR });

  function setRuntimeContext(ctx) {
    runtimeContext = ctx || null;
  }

  function normalizeRawSummary(summary) {
    if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
      return null;
    }
    return { ...summary };
  }

  function buildWritableSummary(summary, { ctx = runtimeContext, terminal = false } = {}) {
    const rawSummary = normalizeRawSummary(summary) || { status: 'running' };
    const now = new Date().toISOString();
    const enriched = enrichBotRunSummary(rawSummary, bot, currentMetadata, ctx, {
      endedAt: now,
      includeEndedAt: terminal,
    });

    if (!terminal) {
      delete enriched.ended_at_utc;
      enriched.updated_at_utc = now;
    }

    return enriched;
  }

  function writeRemoteSummary(summary) {
    try {
      r2Mirror.write(filePath, summary);
    } catch {
      // Best-effort mirror: local log writes are authoritative.
    }
  }

  function writeRawSummary(summary, {
    ctx = runtimeContext, safe = false, terminal = false, watchCompleted = false, rotated = false,
  } = {}) {
    if (wroteTerminalLog && !terminal) {
      return lastWrittenSummary;
    }

    const rawSummary = normalizeRawSummary(summary);
    if (rawSummary && ctx?.getLatestPlay?.()) rawSummary.latest_play = ctx.getLatestPlay();
    if (!rawSummary) return null;
    const firstWagerWei = ctx?.getFirstSettledWagerWei?.();
    if (firstWagerWei != null) rawSummary.first_wager_wei = firstWagerWei.toString();

    lastRawSummary = rawSummary;
    const writableSummary = buildWritableSummary(rawSummary, { ctx, terminal });
    if (
      !isPendingSummary(writableSummary)
      && !summaryContainsTransaction(writableSummary)
      && !summaryHasPositiveTotalWager(writableSummary)
      && !(watchCompleted && typeof closedWatchPnlWei === 'bigint')
    ) {
      lastWrittenSummary = writableSummary;
      if (terminal) {
        wroteTerminalLog = true;
      }
      return writableSummary;
    }

    const storedSummary = scriptFields ? { ...writableSummary, ...scriptFields } : writableSummary;
    let localSummary = storedSummary;
    if (currentMetadata.watchCycleId) {
      const walletAddress = ctx?.getWatchWalletAddress?.() ?? null;
      const validCompletion = watchCompleted && walletAddress !== null && closedWatchPnlWei !== null
        && !writableSummary.partial && !writableSummary.signal && !writableSummary.dry_run
        && !currentMetadata.rawArgs.includes('--dry-run')
        && !['running', 'pending', 'interrupted'].includes(getSummaryStatus(writableSummary))
        && !writableSummary.pending_play && !(Number(writableSummary.pending_plays) > 0);
      const segmentPnlWei = validCompletion ? tryParseApeToWei(writableSummary.total_pnl_ape) : null;
      localSummary = {
        ...storedSummary,
        watch_cycle_id: currentMetadata.watchCycleId,
        watch_wallet_address: walletAddress,
      };
      if (rotated) localSummary.watch_cycle_segment_closed = true;
      if (isPendingSummary(writableSummary) && closedWatchPnlWei !== undefined) {
        localSummary.watch_closed_pnl_ape = closedWatchPnlWei === null
          ? null : botSession.formatWeiAsApe(closedWatchPnlWei);
      }
      if (segmentPnlWei !== null) {
        localSummary.watch_cycle_summary = {
          total_pnl_ape: botSession.formatWeiAsApe((closedWatchPnlWei ?? 0n) + segmentPnlWei),
        };
      }
    }
    if (safe) {
      writeBotSummaryLogFileSafely(filePath, localSummary);
    } else {
      writeBotSummaryLogFile(filePath, localSummary);
    }
    writeRemoteSummary(storedSummary);

    lastWrittenSummary = writableSummary;
    if (terminal) {
      wroteTerminalLog = true;
    }
    return writableSummary;
  }

  function writeProgress(summary, { ctx = runtimeContext, safe = true } = {}) {
    return writeRawSummary({
      status: 'running',
      ...(normalizeRawSummary(summary) || {}),
    }, { ctx, safe, terminal: false });
  }

  function writeSummary(summary, options = {}) {
    if (summary?.error || ['error', 'failed', 'indeterminate_error'].includes(summary?.status)) {
      summary = { ...(normalizeRawSummary(lastRawSummary) || {}), ...summary, partial: true };
    }
    return writeRawSummary(summary, { ...options, terminal: true });
  }

  function rotateSummary(summary, { ctx = runtimeContext, safe = false } = {}) {
    const writtenSummary = writeSummary(summary, { ctx, safe, rotated: true });
    if (currentMetadata.watchCycleId && closedWatchPnlWei !== null) {
      const segmentPnlWei = writtenSummary?.partial || isPendingSummary(writtenSummary)
        ? null : tryParseApeToWei(writtenSummary?.total_pnl_ape);
      closedWatchPnlWei = segmentPnlWei === null ? null : (closedWatchPnlWei ?? 0n) + segmentPnlWei;
    }
    currentMetadata = createBotRunMetadata(bot, { rawArgs: currentMetadata.rawArgs });
    filePath = allocateBotSummaryLogPath(bot.command, new Date(currentMetadata.startedAt));
    lastRawSummary = null;
    lastWrittenSummary = null;
    wroteTerminalLog = false;
    return {
      previousSummary: writtenSummary,
      metadata: currentMetadata,
      filePath,
    };
  }

  function buildFailureSummary(status, { error = null, signal = null } = {}) {
    const summary = {
      ...(normalizeRawSummary(lastRawSummary) || {}),
      bot: bot.command,
      bot_name: bot.name,
      status,
    };

    if (signal) {
      summary.signal = signal;
    }
    if (error) {
      summary.error = serializeBotRunError(error);
      if (error.accounting) {
        const alreadyIncluded = summary.failed_attempt_accounting === error.accounting;
        summary.failed_attempt_accounting = error.accounting;
        if (!alreadyIncluded && error.accounting.failed_transaction_only && summary.wager_wei != null && summary.payout_wei != null) {
          Object.assign(summary, aggregateEconomicsPayloads([summary, error.accounting]));
        }
      }
    }

    return summary;
  }

  function writeFailure(status, details = {}) {
    return writeSummary(buildFailureSummary(status, details), {
      ctx: details.ctx || runtimeContext,
      safe: true,
    });
  }

  function cleanupSignalHandlers() {
    for (const [signal, handler] of signalHandlers) {
      process.removeListener(signal, handler);
    }
    signalHandlers.length = 0;
  }

  function installSignalHandlers() {
    for (const signal of BOT_TERMINATION_SIGNALS) {
      const handler = () => {
        writeFailure('interrupted', { signal });
        cleanupSignalHandlers();
        withBestEffortTimeout(r2Mirror.flush(), BOT_SIGNAL_R2_FLUSH_TIMEOUT_MS)
          .finally(() => process.exit(getSignalExitCode(signal)));
      };
      process.once(signal, handler);
      signalHandlers.push([signal, handler]);
    }
  }

  return {
    cleanupSignalHandlers,
    async flushRemote() {
      await r2Mirror.flush();
    },
    installSignalHandlers,
    rotateSummary,
    setRuntimeContext,
    writeFailure,
    writeProgress,
    writeSummary,
  };
}

function isHelpBotInvocation(rawArgs = []) {
  const tokens = Array.isArray(rawArgs) ? rawArgs.map((arg) => String(arg)) : [];
  return tokens.includes('--help') || tokens.includes('-h');
}

function isBotUsageError(error) {
  return error?.botUsageError === true || error?.code === 'BOT_USAGE_ERROR'
    || error?.code === CONFIGURATION_ERROR_EXIT_CODE;
}

export async function runBot(bot, runtimeOptions = {}) {
  const runMetadata = createBotRunMetadata(bot, runtimeOptions);
  const resumeRequested = runtimeOptions.resumeRequested === undefined
    ? process.env[WATCH_RESUME_ENV_VAR] === '1'
    : Boolean(runtimeOptions.resumeRequested);
  const resumeSummary = runtimeOptions.resumeSummary === undefined && resumeRequested
    ? findLatestBotResumeSummary(bot.command, runtimeOptions.rawArgs, { watchCycleId: runMetadata.watchCycleId })
    : (runtimeOptions.resumeSummary || null);
  // Validate before allocating a new log that could shadow a pending lineage.
  botSession.resolveStrategyPrecisionResume(runtimeOptions.rawArgs ?? [], resumeSummary);
  const effectiveRuntimeOptions = {
    ...runtimeOptions,
    resumeRequested,
    resumeSummary,
  };
  const logFinalizer = createBotRunLogFinalizer(bot, runMetadata, resumeSummary);
  logFinalizer.installSignalHandlers();
  let ctx = null;

  try {
    const handler = await importBotHandler(bot.entryPath);
    ctx = createBotRuntimeContext(bot, {
      ...effectiveRuntimeOptions,
      runMetadata,
      runLogger: logFinalizer,
    });
    logFinalizer.setRuntimeContext(ctx);
    const result = normalizeBotRuntimeResult(await handler(ctx));

    if (result.summary) {
      const condition = ctx.getWagerLossStop();
      const botSummary = condition && result.exitCode === 0 && !isPendingSummary(result.summary)
        ? { ...result.summary, status: 'loop_control_reached', loop_control: condition }
        : result.summary;
      const summary = logFinalizer.writeSummary(botSummary, { ctx, watchCompleted: result.exitCode === 0 });
      if (effectiveRuntimeOptions.rawArgs?.includes('--json')) {
        process.stdout.write(`${JSON.stringify(summary)}\n`);
      }
      if (result.exitCode !== 0 && !isPendingSummary(summary)
        && !result.terminalOutputHandled && !effectiveRuntimeOptions.rawArgs?.includes('--json')) {
        writeRunFailure({ ...summary, error: summary.error ?? `Bot exited with code ${result.exitCode}` });
      }
    } else if (!isHelpBotInvocation(effectiveRuntimeOptions.rawArgs)) {
      const summary = logFinalizer.writeSummary({
        status: result.exitCode === 0
          ? 'completed'
          : (result.exitCode === RESUMABLE_PENDING_EXIT_CODE ? 'pending' : 'failed'),
      }, { ctx, safe: true });
      if (result.exitCode !== 0 && result.exitCode !== RESUMABLE_PENDING_EXIT_CODE) {
        if (effectiveRuntimeOptions.rawArgs?.includes('--json')) process.stdout.write(`${JSON.stringify(summary)}\n`);
        else writeRunFailure({ ...summary, error: `Bot exited with code ${result.exitCode}` });
      }
    }

    return result.exitCode;
  } catch (error) {
    if (isBotUsageError(error)) error.exitCode = CONFIGURATION_ERROR_EXIT_CODE;
    if (!isBotUsageError(error) && !isHelpBotInvocation(effectiveRuntimeOptions.rawArgs)) {
      const summary = logFinalizer.writeFailure('error', { error, ctx });
      if (effectiveRuntimeOptions.rawArgs?.includes('--json')) process.stdout.write(`${JSON.stringify(summary)}\n`);
      else if (!error.terminalOutputHandled) writeRunFailure(summary);
    }
    throw error;
  } finally {
    await withBestEffortTimeout(logFinalizer.flushRemote(), BOT_SIGNAL_R2_FLUSH_TIMEOUT_MS);
    logFinalizer.cleanupSignalHandlers();
  }
}

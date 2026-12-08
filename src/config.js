import {existsSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import YAML from 'yaml';
import {isSeasonServerConfig} from './screeps-routing.js';

function normalizeServerUrl(server) {
  const protocol = server.protocol || 'https';
  const host = server.host;
  const port = server.port && !((protocol === 'https' && server.port === 443) || (protocol === 'http' && server.port === 80))
    ? `:${server.port}`
    : '';
  const path = (server.path || '/').replace(/\/$/, '');

  if (!host) throw new Error('Screeps server host is required');
  return `${protocol}://${host}${port}${path}`;
}

export function maskSecret(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.length <= 4) return '****';
  return `***${raw.slice(-4)}`;
}

function readOptionalSecretFile(filePath) {
  if (!filePath || !existsSync(filePath)) return '';
  return readFileSync(filePath, 'utf8').trim();
}

function parseBarkEndpoint(endpoint) {
  const raw = String(endpoint || '').trim().replace(/\/+$/, '');
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (!segments.length) return null;
    const deviceKey = segments[segments.length - 1];
    const baseSegments = segments.slice(0, -1);
    const basePath = baseSegments.length ? `/${baseSegments.join('/')}` : '';
    return {
      serverUrl: `${parsed.origin}${basePath}`,
      deviceKey,
    };
  } catch {
    return null;
  }
}

function parsePositiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function loadConfig(configUrl = process.env.SCREEPS_CONFIG_PATH || new URL('../.screeps.yml', import.meta.url)) {
  const path = configUrl instanceof URL ? fileURLToPath(configUrl) : configUrl;
  const parsed = YAML.parse(readFileSync(path, 'utf8')) || {};
  const serverName = process.env.SCREEPS_SERVER || 'main';
  const server = parsed.servers?.[serverName];
  const configName = process.env.SCREEPS_PROFILE || 'default';
  const profile = parsed.configs?.[configName] || {};

  if (!server?.token) throw new Error(`Missing token for server "${serverName}"`);

  const serverUrl = normalizeServerUrl(server);
  const seasonFallbackShard = isSeasonServerConfig({serverName, serverUrl}) ? 'shardSeason' : 'shard0';

  return {
    serverName,
    serverUrl,
    token: server.token,
    defaultShard: process.env.SCREEPS_SHARD || profile.defaultShard || seasonFallbackShard,
  };
}

export function loadHubConfig(env = process.env) {
  const notifierPath = env.NOTIFIER_CONFIG_PATH || (existsSync('/run/secrets/notifier.yml') ? '/run/secrets/notifier.yml' : '');
  let notifierYaml = {};
  if (notifierPath && existsSync(notifierPath)) {
    notifierYaml = YAML.parse(readFileSync(notifierPath, 'utf8')) || {};
  }

  const endpointRaw = env.BARK_ENDPOINT || readOptionalSecretFile(env.BARK_ENDPOINT_FILE);
  const parsedEndpoint = parseBarkEndpoint(endpointRaw);
  const fileKey = readOptionalSecretFile(env.BARK_KEYS_FILE || env.BARK_KEY_FILE);
  const yamlBark = notifierYaml.bark || {};

  const serverUrl = (
    env.BARK_BASE_URL
    || parsedEndpoint?.serverUrl
    || yamlBark.serverUrl
    || 'https://api.day.app'
  ).replace(/\/+$/, '');

  const rawKey = (
    env.BARK_KEY
    || env.BARK_DEVICE_KEY
    || parsedEndpoint?.deviceKey
    || fileKey
    || yamlBark.deviceKey
    || ''
  ).trim();

  const keys = rawKey
    ? rawKey.split(',').map(part => part.trim()).filter(Boolean)
    : [];

  const barkEnabled = yamlBark.enabled !== false && keys.length > 0;
  const criticalLevel = (env.BARK_CRITICAL_LEVEL || yamlBark.criticalLevel || 'timeSensitive') === 'critical'
    ? 'critical'
    : 'timeSensitive';
  const targetLabel = barkEnabled
    ? keys.map(key => `bark (${maskSecret(key)})`).join(', ')
    : 'unconfigured';

  const watchShards = String(env.WATCH_SHARDS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  return {
    bark: {
      enabled: barkEnabled,
      serverUrl,
      deviceKeys: keys,
      criticalLevel,
      groupPrefix: env.BARK_GROUP_PREFIX || yamlBark.groupPrefix || 'Screeps',
      targetLabel,
    },
    notifyDryRun: env.NOTIFY_DRY_RUN === 'true',
    publicBaseUrl: (env.DASHBOARD_PUBLIC_URL || env.PUBLIC_BASE_URL || notifierYaml.publicBaseUrl || '').replace(/\/+$/, ''),
    wsEnabled: env.WS_ENABLED !== 'false',
    watchShards,
    outboxPollIntervalMs: parsePositiveInt(env.OUTBOX_POLL_INTERVAL_MS, 1_800_000),
    outboxDegradedPollIntervalMs: parsePositiveInt(env.OUTBOX_DEGRADED_POLL_INTERVAL_MS, 300_000),
    outboxMinBackfillIntervalMs: parsePositiveInt(env.OUTBOX_MIN_BACKFILL_INTERVAL_MS, 300_000),
    watchdogStallMs: parsePositiveInt(env.WATCHDOG_STALL_MS, 300_000),
    watchdogSuspectMs: parsePositiveInt(env.WATCHDOG_SUSPECT_MS, 90_000),
    maxConsoleLogs: parsePositiveInt(env.MAX_CONSOLE_LOGS, 3000),
  };
}

export function toPublicConfig(config) {
  return {
    serverName: config.serverName,
    serverUrl: config.serverUrl,
    defaultShard: config.defaultShard,
  };
}

export function toPublicHubConfig(hubConfig) {
  return {
    bark: {
      configured: Boolean(hubConfig?.bark?.enabled),
      targetLabel: hubConfig?.bark?.targetLabel || 'unconfigured',
      criticalLevel: hubConfig?.bark?.criticalLevel || 'timeSensitive',
      dryRun: Boolean(hubConfig?.notifyDryRun),
    },
    wsEnabled: Boolean(hubConfig?.wsEnabled),
    watchShards: hubConfig?.watchShards || [],
    outboxPollIntervalMs: hubConfig?.outboxPollIntervalMs ?? 1_800_000,
    outboxDegradedPollIntervalMs: hubConfig?.outboxDegradedPollIntervalMs ?? 300_000,
    outboxMinBackfillIntervalMs: hubConfig?.outboxMinBackfillIntervalMs ?? 300_000,
    watchdogStallMs: hubConfig?.watchdogStallMs ?? 300_000,
    publicBaseUrl: hubConfig?.publicBaseUrl || '',
  };
}

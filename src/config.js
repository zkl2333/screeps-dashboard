import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import YAML from 'yaml';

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

export function loadConfig(configUrl = process.env.SCREEPS_CONFIG_PATH || new URL('../.screeps.yml', import.meta.url)) {
  const path = configUrl instanceof URL ? fileURLToPath(configUrl) : configUrl;
  const parsed = YAML.parse(readFileSync(path, 'utf8')) || {};
  const serverName = process.env.SCREEPS_SERVER || 'main';
  const server = parsed.servers?.[serverName];
  const configName = process.env.SCREEPS_PROFILE || 'default';
  const profile = parsed.configs?.[configName] || {};

  if (!server?.token) throw new Error(`Missing token for server "${serverName}"`);

  return {
    serverName,
    serverUrl: normalizeServerUrl(server),
    token: server.token,
    defaultShard: process.env.SCREEPS_SHARD || profile.defaultShard || 'shard0',
  };
}

export function toPublicConfig(config) {
  return {
    serverName: config.serverName,
    serverUrl: config.serverUrl,
    defaultShard: config.defaultShard,
  };
}

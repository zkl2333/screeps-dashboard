import test from 'node:test';
import assert from 'node:assert/strict';
import {loadConfig, loadHubConfig, maskSecret, toPublicConfig, toPublicHubConfig} from '../src/config.js';

test('loads SS3 credentials and normalizes server URL', () => {
  const config = loadConfig(new URL('./fixtures/screeps.yml', import.meta.url));
  assert.equal(config.serverUrl, 'https://screeps.com');
  assert.equal(config.token, 'test-secret');
  assert.equal(config.defaultShard, 'shard2');
});

test('public config never exposes credentials', () => {
  const config = loadConfig(new URL('./fixtures/screeps.yml', import.meta.url));
  assert.deepEqual(toPublicConfig(config), {
    serverUrl: 'https://screeps.com',
    serverName: 'main',
    defaultShard: 'shard2',
  });
  assert.equal(JSON.stringify(toPublicConfig(config)).includes('test-secret'), false);
});

test('loadHubConfig masks Bark secret and parses endpoints safely', () => {
  const hub = loadHubConfig({
    BARK_ENDPOINT: 'https://bark.example.com/custom/my-secret-device-9999',
    BARK_CRITICAL_LEVEL: 'critical',
    WATCH_SHARDS: 'shard2, shard3, shardX',
    OUTBOX_POLL_INTERVAL_MS: '1800000',
  });

  assert.equal(hub.bark.enabled, true);
  assert.equal(hub.bark.serverUrl, 'https://bark.example.com/custom');
  assert.deepEqual(hub.bark.deviceKeys, ['my-secret-device-9999']);
  assert.equal(hub.bark.criticalLevel, 'critical');
  assert.deepEqual(hub.watchShards, ['shard2', 'shard3', 'shardX']);

  const publicHub = toPublicHubConfig(hub);
  assert.equal(publicHub.bark.configured, true);
  assert.equal(publicHub.bark.targetLabel, 'bark (***9999)');
  assert.equal(JSON.stringify(publicHub).includes('my-secret-device'), false);
  assert.equal(maskSecret('abc'), '****');
});

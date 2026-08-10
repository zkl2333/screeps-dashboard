import test from 'node:test';
import assert from 'node:assert/strict';
import {loadConfig, toPublicConfig} from '../src/config.js';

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

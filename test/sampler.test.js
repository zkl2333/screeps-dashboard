import test from 'node:test';
import assert from 'node:assert/strict';
import {createSampler} from '../src/sampler.js';

test('sampler collects and stores immediately', async () => {
  const events = [];
  const sampler = createSampler({
    dashboard: {collectOverview: async () => ({collectedAt: 'now', rooms: []})},
    store: {saveOverview: value => events.push(value)},
    intervalMs: 60_000,
  });

  await sampler.sample();
  assert.deepEqual(events, [{collectedAt: 'now', rooms: []}]);
  sampler.stop();
});

test('sampler keeps last successful overview and records errors safely', async () => {
  const sampler = createSampler({
    dashboard: {collectOverview: async () => { throw new Error('offline'); }},
    store: {saveOverview: () => assert.fail('must not save failures')},
    intervalMs: 60_000,
    logger: {error: () => {}},
  });

  await sampler.sample();
  assert.equal(sampler.getLatest(), null);
  assert.equal(sampler.getLastError(), 'offline');
  sampler.stop();
});

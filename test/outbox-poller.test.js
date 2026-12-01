import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {AlertStore} from '../src/alert-store.js';
import {OutboxIngestor} from '../src/outbox-ingestor.js';
import {decodeMemoryValue, OutboxPoller} from '../src/outbox-poller.js';

test('decodeMemoryValue decodes gz: base64 payloads and plain JSON', () => {
  const sample = {v: 1, seq: 5, items: [{id: 5, t: 100, sh: 'shard2', lv: 'info', cat: 'test', k: 'k1', msg: 'hello'}]};
  const gzEncoded = 'gz:' + gzipSync(Buffer.from(JSON.stringify(sample), 'utf8')).toString('base64');

  assert.deepEqual(decodeMemoryValue(gzEncoded), sample);
  assert.deepEqual(decodeMemoryValue(JSON.stringify(sample)), sample);
  assert.equal(decodeMemoryValue('undefined'), null);
  assert.equal(decodeMemoryValue(null), null);
});

test('OutboxPoller backfills missed seq idempotently and enforces rate limits', async () => {
  const store = new AlertStore(':memory:');
  const notified = [];
  const ingestor = new OutboxIngestor({
    store,
    notifier: {notify: async ev => notified.push(ev)},
  });

  // Pre-seed seq 10 via WS
  await ingestor.ingestConsoleFrame({
    shard: 'shard2',
    logs: ['[HM_OUTBOX_V1]{"id":10,"t":100,"sh":"shard2","lv":"info","cat":"a","k":"k10","msg":"m10"}'],
    receivedAt: '2026-12-01T10:00:00.000Z',
  });

  const payload = {
    v: 1,
    seq: 12,
    items: [
      {id: 10, t: 100, sh: 'shard2', lv: 'info', cat: 'a', k: 'k10', msg: 'm10'},
      {id: 11, t: 101, sh: 'shard2', lv: 'warning', cat: 'b', k: 'k11', msg: 'm11'},
      {id: 12, t: 102, sh: 'shard2', lv: 'critical', cat: 'c', k: 'k12', msg: 'm12'},
    ],
  };

  let apiCalls = 0;
  const api = {
    get: async (endpoint, query) => {
      apiCalls++;
      assert.equal(endpoint, '/api/user/memory');
      assert.deepEqual(query, {path: 'hivemind.outbox', shard: 'shard2'});
      return {ok: 1, data: 'gz:' + gzipSync(Buffer.from(JSON.stringify(payload))).toString('base64')};
    },
  };

  const poller = new OutboxPoller({
    api,
    ingestor,
    getShards: () => ['shard2'],
    minBackfillIntervalMs: 300_000,
  });

  const baseMs = Date.parse('2026-12-01T10:05:00.000Z');
  const first = await poller.requestBackfill('shard2', 'seq_gap', baseMs);
  assert.equal(first.ok, true);
  assert.equal(first.insertedCount, 2); // seq 11 and 12 only; seq 10 deduped
  assert.equal(notified.length, 3);
  assert.equal(apiCalls, 1);

  // Second backfill within 5m is rate-limited
  const second = await poller.requestBackfill('shard2', 'seq_gap', baseMs + 60_000);
  assert.equal(second.skipped, true);
  assert.equal(second.reason, 'rate_limited');
  assert.equal(apiCalls, 1);
  assert.equal(poller.getStatus(baseMs + 60_000).dailyMemoryCalls, 1);
  store.close();
});

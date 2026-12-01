import test from 'node:test';
import assert from 'node:assert/strict';
import {AlertStore} from '../src/alert-store.js';
import {ShardWatchdog} from '../src/watchdog.js';

test('ShardWatchdog detects stall -> down critical alert, suppresses repeat spam, and emits recovery info', async () => {
  const store = new AlertStore(':memory:');
  const delivered = [];
  const watchdog = new ShardWatchdog({
    store,
    notifier: {notify: async (ev, opts) => delivered.push({ev, opts})},
    getTrackedShards: () => ['shard2'],
    stallThresholdMs: 300_000,
    suspectThresholdMs: 90_000,
    repeatAlertMs: 3_600_000,
  });

  const t0 = new Date('2026-12-01T10:00:00.000Z');
  await watchdog.recordWsActivity('shard2', {now: t0, cpu: 12.5, bucket: 9800});
  await watchdog.recordTickSample('shard2', 5000, t0);

  // At +2m: enters suspect without alerting
  const t2m = new Date(t0.getTime() + 120_000);
  const suspectRes = await watchdog.evaluate({now: t2m});
  assert.equal(suspectRes[0].to, 'suspect');
  assert.equal(delivered.length, 0);

  // At +6m: both WS and tick stalled >= 5m -> down + 1 critical alert
  const t6m = new Date(t0.getTime() + 360_000);
  const downRes = await watchdog.evaluate({now: t6m});
  assert.equal(downRes[0].to, 'down');
  assert.equal(downRes[0].event.level, 'critical');
  assert.equal(downRes[0].event.source, 'watchdog');
  assert.equal(delivered.length, 1);

  // At +10m: still down, within repeatAlertMs -> no repeat spam
  const t10m = new Date(t0.getTime() + 600_000);
  const stillDown = await watchdog.evaluate({now: t10m});
  assert.equal(stillDown.length, 0);
  assert.equal(delivered.length, 1);

  // At +11m: tick advances -> recovers to healthy + info alert
  const t11m = new Date(t0.getTime() + 660_000);
  await watchdog.recordTickSample('shard2', 5005, t11m);
  const hb = store.getHeartbeat('shard2');
  assert.equal(hb.state, 'healthy');
  assert.equal(hb.downSince, null);
  assert.equal(delivered.length, 2);
  assert.equal(delivered[1].ev.level, 'info');
  assert.match(delivered[1].ev.message, /心跳已恢复/);
  store.close();
});

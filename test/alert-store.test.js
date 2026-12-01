import test from 'node:test';
import assert from 'node:assert/strict';
import {AlertStore} from '../src/alert-store.js';
import {SnapshotStore} from '../src/snapshot-store.js';

test('AlertStore migrates cleanly alongside existing SnapshotStore schema and enforces (shard, seq) idempotency', () => {
  const snapshotStore = new SnapshotStore(':memory:');
  const alertStore = new AlertStore({db: snapshotStore.db, maxConsoleLogs: 5});

  const first = alertStore.insertOutboxEvent({
    source: 'outbox',
    shard: 'shard2',
    seq: 101,
    gameTick: 5000,
    level: 'critical',
    category: 'nuke',
    room: 'E1N1',
    dedupeKey: 'nuke:E1N1',
    message: 'Nuke incoming!',
    createdAt: '2026-12-01T00:00:00.000Z',
  });
  assert.equal(first.inserted, true);
  assert.equal(first.event.seq, 101);

  const duplicate = alertStore.insertOutboxEvent({
    source: 'outbox',
    shard: 'shard2',
    seq: 101,
    gameTick: 5000,
    level: 'critical',
    category: 'nuke',
    room: 'E1N1',
    dedupeKey: 'nuke:E1N1',
    message: 'Nuke incoming duplicate!',
    createdAt: '2026-12-01T00:00:05.000Z',
  });
  assert.equal(duplicate.inserted, false);
  assert.equal(duplicate.event.id, first.event.id);

  // Same seq on different shard is allowed
  const otherShard = alertStore.insertOutboxEvent({
    source: 'outbox',
    shard: 'shard3',
    seq: 101,
    gameTick: 1200,
    level: 'warning',
    category: 'defense',
    room: 'W2S2',
    dedupeKey: 'defense:W2S2',
    message: 'Hostile spotted',
    createdAt: '2026-12-01T00:01:00.000Z',
  });
  assert.equal(otherShard.inserted, true);

  // Ack & summary
  const summaryBefore = alertStore.getAlertsSummary();
  assert.equal(summaryBefore.unackedByLevel.critical, 1);
  assert.equal(summaryBefore.unackedByLevel.warning, 1);

  const acked = alertStore.ackAlert(first.event.id, '2026-12-01T00:02:00.000Z');
  assert.equal(acked.ackedAt, '2026-12-01T00:02:00.000Z');
  assert.equal(alertStore.getAlertsSummary().unackedByLevel.critical, 0);

  snapshotStore.close();
});

test('AlertStore caps console_logs ring window and supports filtering', () => {
  const store = new AlertStore({path: ':memory:', maxConsoleLogs: 50});
  for (let i = 1; i <= 60; i++) {
    store.appendConsoleLog({
      shard: i % 2 === 0 ? 'shard2' : 'shard3',
      gameTick: 100 + i,
      isError: i === 55,
      message: `line-${i}`,
      createdAt: new Date(1_700_000_000_000 + i * 1000).toISOString(),
    });
  }

  const all = store.listConsoleLogs({limit: 100});
  assert.equal(all.length, 50);
  assert.equal(all[0].message, 'line-11');
  assert.equal(all[49].message, 'line-60');

  const errors = store.listConsoleLogs({isError: true});
  assert.equal(errors.length, 1);
  assert.equal(errors[0].message, 'line-55');
  store.close();
});

test('AlertStore mute rules respect expiration and critical penetration flag', () => {
  const store = new AlertStore(':memory:');
  const now = '2026-12-01T10:00:00.000Z';

  const normalRule = store.createMuteRule({
    name: 'Mute E1N1 warning',
    shard: 'shard2',
    room: 'E1N1',
    durationMinutes: 60,
    bypassCritical: false,
    createdAt: now,
  });

  assert.equal(
    store.findMatchingMuteRule({shard: 'shard2', room: 'E1N1', level: 'warning', category: 'defense', dedupeKey: 'x'}, now)?.id,
    normalRule.id,
  );
  // Critical penetrates normal mute rule
  assert.equal(
    store.findMatchingMuteRule({shard: 'shard2', room: 'E1N1', level: 'critical', category: 'defense', dedupeKey: 'x'}, now),
    null,
  );
  // Expired rule does not match
  assert.equal(
    store.findMatchingMuteRule({shard: 'shard2', room: 'E1N1', level: 'warning', category: 'defense', dedupeKey: 'x'}, '2026-12-01T11:30:00.000Z'),
    null,
  );

  // Explicit bypassCritical rule blocks critical too
  const critRule = store.createMuteRule({
    name: 'Force mute shard3',
    shard: 'shard3',
    bypassCritical: true,
    createdAt: now,
  });
  assert.equal(
    store.findMatchingMuteRule({shard: 'shard3', room: null, level: 'critical', category: 'nuke', dedupeKey: 'nuke'}, now)?.id,
    critRule.id,
  );
  store.close();
});

test('AlertStore downsamples old metrics_points and prunes expired events', () => {
  const store = new AlertStore(':memory:');
  const oldDate = '2026-11-20T10:15:00.000Z';
  const oldDate2 = '2026-11-20T10:45:00.000Z';
  const recentDate = '2026-12-01T09:00:00.000Z';

  store.recordMetricPoints([
    {shard: 'shard2', scope: 'cpu', target: '', metric: 'cpu_used', value: 10, resolutionSec: 60, recordedAt: oldDate},
    {shard: 'shard2', scope: 'cpu', target: '', metric: 'cpu_used', value: 20, resolutionSec: 60, recordedAt: oldDate2},
    {shard: 'shard2', scope: 'cpu', target: '', metric: 'cpu_used', value: 15, resolutionSec: 60, recordedAt: recentDate},
  ]);

  const result = store.pruneOldData({now: new Date('2026-12-01T12:00:00.000Z'), detailRetentionDays: 7});
  assert.equal(result.deletedDetail, 2);

  const metrics = store.queryMetrics({shard: 'shard2', scope: 'cpu', metric: 'cpu_used'});
  assert.equal(metrics.length, 2);
  assert.equal(metrics[0].resolutionSec, 3600);
  assert.equal(metrics[0].value, 15);
  assert.equal(metrics[1].resolutionSec, 60);
  assert.equal(metrics[1].value, 15);
  store.close();
});

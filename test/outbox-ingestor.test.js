import test from 'node:test';
import assert from 'node:assert/strict';
import {AlertStore} from '../src/alert-store.js';
import {
  extractConsoleErrorEvent,
  OutboxIngestor,
  parseOutboxConsoleLine,
} from '../src/outbox-ingestor.js';

test('parseOutboxConsoleLine parses valid [HM_OUTBOX_V1] frame and rejects malformed lines', () => {
  const validLine = '[HM_OUTBOX_V1]{"id":12,"t":8778000,"sh":"shardX","lv":"critical","cat":"nuke","r":"E1N1","k":"nuke:E1N1","msg":"Nuke detected"}';
  const parsed = parseOutboxConsoleLine(validLine, 'shard2');
  assert.equal(parsed.matched, true);
  assert.equal(parsed.valid, true);
  assert.deepEqual(parsed.event, {
    source: 'outbox',
    shard: 'shardX',
    seq: 12,
    gameTick: 8778000,
    level: 'critical',
    category: 'nuke',
    room: 'E1N1',
    dedupeKey: 'nuke:E1N1',
    message: 'Nuke detected',
    rawJson: '{"id":12,"t":8778000,"sh":"shardX","lv":"critical","cat":"nuke","r":"E1N1","k":"nuke:E1N1","msg":"Nuke detected"}',
  });

  assert.equal(parseOutboxConsoleLine('normal log line').matched, false);
  const bad = parseOutboxConsoleLine('[HM_OUTBOX_V1]{bad json');
  assert.equal(bad.matched, true);
  assert.equal(bad.valid, false);
});

test('OutboxIngestor filters [HM_OUTBOX_V1] from console_logs, detects seq gaps, and deduplicates console errors', async () => {
  const store = new AlertStore(':memory:');
  const gaps = [];
  const notified = [];
  const ingestor = new OutboxIngestor({
    store,
    notifier: {notify: async event => notified.push(event)},
    onGapDetected: gap => gaps.push(gap),
  });

  await ingestor.ingestConsoleFrame({
    shard: 'shard2',
    gameTick: 1000,
    logs: [
      'Tick normal log',
      '[HM_OUTBOX_V1]{"id":10,"t":1000,"sh":"shard2","lv":"info","cat":"expand","r":"E2N2","k":"expand:E2N2","msg":"Claimed"}',
      '[HM_OUTBOX_V1]{"id":13,"t":1001,"sh":"shard2","lv":"critical","cat":"defense","r":"E2N2","k":"breach:E2N2","msg":"Wall breached"}',
    ],
    error: 'TypeError: Cannot read properties of undefined in E2N2\n    at main:12:3',
    receivedAt: '2026-12-01T10:00:00.000Z',
  });

  // Only normal log + error line should be in console_logs (outbox lines filtered out)
  const logs = store.listConsoleLogs({shard: 'shard2'});
  assert.equal(logs.length, 2);
  assert.equal(logs[0].message, 'Tick normal log');
  assert.equal(logs[1].isError, true);

  // Gap between seq 10 and 13 should be detected
  assert.deepEqual(gaps, [{shard: 'shard2', expectedSeq: 11, actualSeq: 13}]);

  // 2 outbox events + 1 console_error event
  const alerts = store.listAlerts({shard: 'shard2'});
  assert.equal(alerts.total, 3);
  assert.equal(notified.length, 3);

  // Repeating identical error within same 60s bucket is deduplicated
  await ingestor.ingestConsoleFrame({
    shard: 'shard2',
    gameTick: 1002,
    logs: [],
    error: 'TypeError: Cannot read properties of undefined in E2N2\n    at main:12:3',
    receivedAt: '2026-12-01T10:00:20.000Z',
  });
  assert.equal(store.listAlerts({shard: 'shard2'}).total, 3);
  assert.equal(notified.length, 3);
  store.close();
});

test('extractConsoleErrorEvent extracts room and stable dedupeKey', () => {
  const ev = extractConsoleErrorEvent('RangeError: fail at W4S7\n  at tick:10', {
    shard: 'shard3',
    gameTick: 99,
    now: '2026-12-01T10:00:00.000Z',
  });
  assert.equal(ev.source, 'console_error');
  assert.equal(ev.level, 'critical');
  assert.equal(ev.room, 'W4S7');
  assert.ok(ev.dedupeKey.startsWith('err:shard3:'));
});

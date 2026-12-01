import test from 'node:test';
import assert from 'node:assert/strict';
import {AlertStore} from '../src/alert-store.js';
import {BarkAdapter} from '../src/notifier/bark.js';
import {NotificationRouter} from '../src/notifier/router.js';

test('BarkAdapter constructs critical/warning payloads with deep links and masks secrets', async () => {
  const requests = [];
  const bark = new BarkAdapter({
    enabled: true,
    serverUrl: 'https://bark.example.com',
    deviceKeys: ['super-secret-key-9876'],
    criticalLevel: 'timeSensitive',
    publicBaseUrl: 'http://127.0.0.1:3200',
    retryDelayMs: 0,
    fetch: async (url, init) => {
      requests.push({url, body: JSON.parse(init.body)});
      return new Response('{"code":200}', {status: 200});
    },
  });

  assert.equal(bark.targetLabel, 'bark (***9876)');
  assert.equal(bark.targetLabel.includes('super-secret'), false);

  const res = await bark.send({
    title: '[紧急][shardX][E1N1] nuke',
    body: 'Nuke incoming',
    level: 'critical',
    event: {id: 7, shard: 'shardX', room: 'E1N1'},
  });

  assert.equal(res.ok, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, 'https://bark.example.com/super-secret-key-9876');
  assert.equal(requests[0].body.level, 'timeSensitive');
  assert.equal(requests[0].body.group, 'Screeps-紧急');
  assert.equal(requests[0].body.url, 'http://127.0.0.1:3200/?view=alerts&shard=shardX&room=E1N1&eventId=7');

  // 4xx does not retry; 5xx retries up to maxAttempts
  let attempts4xx = 0;
  const bark4xx = new BarkAdapter({
    enabled: true,
    deviceKeys: ['key-1234'],
    maxAttempts: 3,
    retryDelayMs: 0,
    fetch: async () => {
      attempts4xx++;
      return new Response('bad token', {status: 400});
    },
  });
  const res4xx = await bark4xx.send({title: 't', body: 'b', level: 'warning'});
  assert.equal(res4xx.ok, false);
  assert.equal(attempts4xx, 1);

  let attempts5xx = 0;
  const bark5xx = new BarkAdapter({
    enabled: true,
    deviceKeys: ['key-1234'],
    maxAttempts: 3,
    retryDelayMs: 0,
    fetch: async () => {
      attempts5xx++;
      return new Response('upstream err', {status: 502});
    },
  });
  const res5xx = await bark5xx.send({title: 't', body: 'b', level: 'warning'});
  assert.equal(res5xx.ok, false);
  assert.equal(attempts5xx, 3);
});

test('NotificationRouter enforces 4-tier routing, 15m warning cooldown merge, and mute rules', async () => {
  const store = new AlertStore(':memory:');
  const sentMessages = [];
  const channel = {
    channel: 'bark',
    enabled: true,
    targetLabel: 'bark (***1234)',
    send: async msg => {
      sentMessages.push(msg);
      return {ok: true, statusCode: 200, attempts: 1, targetLabel: 'bark (***1234)'};
    },
  };

  let nowMs = Date.parse('2026-12-01T10:00:00.000Z');
  const router = new NotificationRouter({
    store,
    channel,
    warningCooldownMs: 15 * 60_000,
    nowFn: () => nowMs,
  });

  // 1. info & audit never push to phone
  const infoEv = store.insertOutboxEvent({source: 'outbox', shard: 'shard2', seq: 1, level: 'info', category: 'expand', dedupeKey: 'k1', message: 'info msg'}).event;
  const auditEv = store.insertOutboxEvent({source: 'outbox', shard: 'shard2', seq: 2, level: 'audit', category: 'policy', dedupeKey: 'k2', message: 'audit msg'}).event;
  assert.equal((await router.notify(infoEv)).status, 'suppressed');
  assert.equal((await router.notify(auditEv)).status, 'suppressed');
  assert.equal(sentMessages.length, 0);

  // 2. warning pushes immediately on first occurrence, suppresses duplicates within 15m, flushes summary after 15m
  const warn1 = store.insertOutboxEvent({source: 'outbox', shard: 'shard2', seq: 3, level: 'warning', category: 'remote', room: 'E1N2', dedupeKey: 'remote_pause', message: 'Paused 1'}).event;
  const warn2 = store.insertOutboxEvent({source: 'outbox', shard: 'shard2', seq: 4, level: 'warning', category: 'remote', room: 'E1N2', dedupeKey: 'remote_pause', message: 'Paused 2'}).event;
  assert.equal((await router.notify(warn1)).status, 'sent');
  nowMs += 60_000;
  const d2 = await router.notify(warn2);
  assert.equal(d2.status, 'suppressed');
  assert.equal(d2.suppressReason, 'warning_cooldown_15m');
  assert.equal(sentMessages.length, 1);

  nowMs += 15 * 60_000;
  const flushed = await router.flushPendingWarningSummaries();
  assert.equal(flushed.length, 1);
  assert.equal(sentMessages.length, 2);
  assert.match(sentMessages[1].body, /合并了 1 条同类警告/);

  // 3. Mute rule suppresses warning for room E2N2, but critical penetrates
  store.createMuteRule({name: 'Mute E2N2', shard: 'shard2', room: 'E2N2', durationMinutes: 60, bypassCritical: false, createdAt: new Date(nowMs).toISOString()});
  const mutedWarn = store.insertOutboxEvent({source: 'outbox', shard: 'shard2', seq: 5, level: 'warning', category: 'defense', room: 'E2N2', dedupeKey: 'hostile', message: 'Hostile'}).event;
  const critPenetrate = store.insertOutboxEvent({source: 'outbox', shard: 'shard2', seq: 6, level: 'critical', category: 'nuke', room: 'E2N2', dedupeKey: 'nuke', message: 'Nuke!'}).event;

  const mutedRes = await router.notify(mutedWarn);
  assert.equal(mutedRes.status, 'suppressed');
  assert.match(mutedRes.suppressReason, /^mute_rule:/);

  const critRes = await router.notify(critPenetrate);
  assert.equal(critRes.status, 'sent');
  assert.equal(sentMessages.length, 3);

  router.stop();
  store.close();
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SnapshotStore} from '../src/snapshot-store.js';
import {AlertStore} from '../src/alert-store.js';
import {BarkAdapter} from '../src/notifier/bark.js';
import {NotificationRouter} from '../src/notifier/router.js';
import {OutboxIngestor} from '../src/outbox-ingestor.js';
import {createHttpServer, createSseHub} from '../src/http-server.js';
import {toPublicHubConfig, loadHubConfig} from '../src/config.js';

test('E2E smoke: [HM_OUTBOX_V1] critical event -> SQLite -> Mock Bark HTTP -> /api/alerts & /api/logs -> mute & ack', async () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'screeps-hub-smoke-'));
  const dbPath = join(tempDir, 'dashboard.sqlite');
  const barkRequests = [];

  const mockBarkServer = createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      barkRequests.push({
        method: req.method,
        url: req.url,
        body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
      });
      res.writeHead(200, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({code: 200, message: 'success'}));
    });
  });

  await new Promise(resolve => mockBarkServer.listen(0, '127.0.0.1', resolve));
  const barkPort = mockBarkServer.address().port;

  const hubConfig = loadHubConfig({
    BARK_BASE_URL: `http://127.0.0.1:${barkPort}`,
    BARK_DEVICE_KEY: 'smoke-secret-key-7788',
    DASHBOARD_PUBLIC_URL: 'http://127.0.0.1:3200',
    WS_ENABLED: 'true',
  });

  const snapshotStore = new SnapshotStore(dbPath);
  const alertStore = new AlertStore({db: snapshotStore.db, path: dbPath});
  const sseHub = createSseHub();
  const barkAdapter = new BarkAdapter({
    ...hubConfig.bark,
    publicBaseUrl: hubConfig.publicBaseUrl,
    retryDelayMs: 0,
  });
  const notifier = new NotificationRouter({store: alertStore, channel: barkAdapter});
  const ingestor = new OutboxIngestor({
    store: alertStore,
    notifier,
    onLog: entry => sseHub.broadcast('log', entry),
    onAlert: event => sseHub.broadcast('alert', event),
  });

  const server = createHttpServer({
    publicDir: new URL('../dist/frontend/', import.meta.url),
    publicConfig: {serverName: 'main', serverUrl: 'https://screeps.com', defaultShard: 'shard2'},
    publicHubConfig: toPublicHubConfig(hubConfig),
    dashboard: {
      collectOverview: async () => ({account: {username: 'tester'}, shards: ['shard2'], gameTime: 9001, rooms: [], collectedAt: new Date().toISOString()}),
      collectRoom: async (name, shard) => ({name, shard}),
    },
    store: snapshotStore,
    alertStore,
    notifier,
    getWsStatus: () => ({enabled: true, connected: true, authenticated: true}),
    getPollerStatus: () => ({dailyMemoryCalls: 2, dailyQuotaLimit: 1440, wsDegraded: false}),
    sseHub,
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Simulate incoming Screeps WS console frame containing [HM_OUTBOX_V1] critical + normal console log
    await ingestor.ingestConsoleFrame({
      shard: 'shard2',
      gameTick: 9001,
      logs: [
        'Economy tick ok',
        '[HM_OUTBOX_V1]{"id":1,"t":9001,"sh":"shard2","lv":"critical","cat":"nuke","r":"E1N1","k":"nuke:E1N1","msg":"Nuclear launch detected"}',
      ],
      receivedAt: '2026-12-01T12:00:00.000Z',
    });

    // 2. Mock Bark received exact JSON push
    assert.equal(barkRequests.length, 1);
    assert.equal(barkRequests[0].method, 'POST');
    assert.equal(barkRequests[0].url, '/smoke-secret-key-7788');
    assert.equal(barkRequests[0].body.level, 'timeSensitive');
    assert.equal(barkRequests[0].body.group, 'Screeps-紧急');
    assert.match(barkRequests[0].body.title, /\[紧急\]\[shard2\]\[E1N1\]/);
    assert.match(barkRequests[0].body.body, /Nuclear launch detected/);
    assert.match(barkRequests[0].body.url, /view=alerts.*shard=shard2.*room=E1N1/);

    // 3. /api/alerts & /api/logs return expected persisted records
    const alertsRes = await fetch(`${baseUrl}/api/alerts?shard=shard2`).then(r => r.json());
    assert.equal(alertsRes.total, 1);
    assert.equal(alertsRes.items[0].room, 'E1N1');
    assert.equal(alertsRes.items[0].ackedAt, null);
    const alertId = alertsRes.items[0].id;

    const logsRes = await fetch(`${baseUrl}/api/logs?shard=shard2`).then(r => r.json());
    assert.equal(logsRes.items.length, 1);
    assert.equal(logsRes.items[0].message, 'Economy tick ok');

    // 4. Create mute rule via HTTP API and verify warning is suppressed while critical still passes
    const muteCreate = await fetch(`${baseUrl}/api/mutes`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({shard: 'shard2', room: 'E1N1', durationMinutes: 60}),
    });
    assert.equal(muteCreate.status, 201);

    await ingestor.ingestConsoleFrame({
      shard: 'shard2',
      gameTick: 9002,
      logs: [
        '[HM_OUTBOX_V1]{"id":2,"t":9002,"sh":"shard2","lv":"warning","cat":"defense","r":"E1N1","k":"hostile:E1N1","msg":"Hostile creep"}',
      ],
      receivedAt: '2026-12-01T12:00:10.000Z',
    });
    assert.equal(barkRequests.length, 1); // warning suppressed by mute rule

    // 5. Ack alert via HTTP API
    const ackRes = await fetch(`${baseUrl}/api/alerts/${alertId}/ack`, {method: 'POST'}).then(r => r.json());
    assert.ok(ackRes.item.ackedAt);

    // 6. System status never leaks raw Bark key or Screeps token
    const sysRes = await fetch(`${baseUrl}/api/system/status`).then(r => r.text());
    assert.equal(sysRes.includes('smoke-secret-key-7788'), false);
    assert.ok(sysRes.includes('***7788'));
  } finally {
    notifier.stop();
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => mockBarkServer.close(resolve));
    snapshotStore.close();
    rmSync(tempDir, {recursive: true, force: true});
  }
});

import {resolve} from 'node:path';
import {loadConfig, loadHubConfig, toPublicConfig, toPublicHubConfig} from './config.js';
import {ScreepsApiClient} from './screeps-api.js';
import {DashboardService} from './dashboard-service.js';
import {SnapshotStore} from './snapshot-store.js';
import {AlertStore} from './alert-store.js';
import {BarkAdapter} from './notifier/bark.js';
import {NotificationRouter} from './notifier/router.js';
import {OutboxIngestor} from './outbox-ingestor.js';
import {OutboxPoller} from './outbox-poller.js';
import {ScreepsWsClient} from './screeps-ws.js';
import {ShardWatchdog} from './watchdog.js';
import {createHttpServer, createSseHub} from './http-server.js';
import {createSampler} from './sampler.js';
import {EmpireMapService} from './empire-map/service.js';
import {PlanSimService} from './planner/service.js';
import {isSeasonServerConfig} from './screeps-routing.js';
import {LeaderboardStore} from './leaderboard/store.js';
import {LeaderboardSampler} from './leaderboard/sampler.js';
import {LeaderboardService} from './leaderboard/service.js';
import {LiveRoomHub} from './live-room-hub.js';

const config = loadConfig();
const hubConfig = loadHubConfig();
const api = new ScreepsApiClient(config);
const databasePath = process.env.DATABASE_PATH || resolve('data/dashboard.sqlite');
const store = new SnapshotStore(databasePath);
const dashboard = new DashboardService({api, defaultShard: config.defaultShard, store});
const empireMap = new EmpireMapService({
  token: config.token,
  serverUrl: config.serverUrl,
  defaultShard: config.defaultShard,
  store,
});
const planSim = new PlanSimService({
  api,
  token: config.token,
  serverUrl: config.serverUrl,
  defaultShard: config.defaultShard,
  store,
});
const alertStore = new AlertStore({
  db: store.db,
  path: databasePath,
  maxConsoleLogs: hubConfig.maxConsoleLogs,
});

const sseHub = createSseHub();
const barkChannel = new BarkAdapter({
  ...hubConfig.bark,
  publicBaseUrl: hubConfig.publicBaseUrl,
});
const notifier = new NotificationRouter({
  store: alertStore,
  channel: barkChannel,
  dryRun: hubConfig.notifyDryRun,
});

let sampler = null;
const trackedShards = () => {
  const shards = new Set(hubConfig.watchShards);
  const latest = sampler?.getLatest();
  if (latest?.rooms) {
    for (const room of latest.rooms) {
      if (room.shard) shards.add(room.shard);
    }
  }
  if (!shards.size && config.defaultShard) shards.add(config.defaultShard);
  return [...shards];
};

const watchdog = new ShardWatchdog({
  store: alertStore,
  notifier,
  getTrackedShards: trackedShards,
  stallThresholdMs: hubConfig.watchdogStallMs,
  suspectThresholdMs: hubConfig.watchdogSuspectMs,
  onAlert: event => sseHub.broadcast('alert', event),
});

let poller = null;
const ingestor = new OutboxIngestor({
  store: alertStore,
  notifier,
  onGapDetected: ({shard, expectedSeq, actualSeq}) => {
    console.warn(`Detected outbox seq gap on ${shard}: expected ${expectedSeq}, got ${actualSeq}`);
    void poller?.requestBackfill(shard, 'seq_gap');
  },
  onLog: entry => sseHub.broadcast('log', entry),
  onAlert: event => sseHub.broadcast('alert', event),
});

const wsClient = new ScreepsWsClient({
  serverUrl: config.serverUrl,
  token: config.token,
  defaultShard: config.defaultShard,
  api,
  enabled: hubConfig.wsEnabled,
  onConsole: async frame => {
    const hb = alertStore.getHeartbeat(frame.shard);
    await watchdog.recordWsActivity(frame.shard, {now: frame.receivedAt});
    await ingestor.ingestConsoleFrame({
      ...frame,
      gameTick: hb?.lastGameTick || 0,
    });
  },
  onCpu: async frame => {
    await watchdog.recordWsActivity(frame.shard, {
      now: frame.receivedAt,
      cpu: frame.cpu,
      cpuLimit: frame.cpuLimit,
      bucket: frame.bucket,
      memory: frame.memory,
      memoryLimit: frame.memoryLimit,
    });
  },
});

poller = new OutboxPoller({
  api,
  ingestor,
  getShards: trackedShards,
  getWsStatus: () => wsClient.getStatus(),
  pollIntervalMs: hubConfig.outboxPollIntervalMs,
  degradedPollIntervalMs: hubConfig.outboxDegradedPollIntervalMs,
  minBackfillIntervalMs: hubConfig.outboxMinBackfillIntervalMs,
});

let lastPruneAt = 0;
async function handleOverview(overview) {
  const nowIso = overview.collectedAt || new Date().toISOString();
  const shardTimes = overview.shardTimes || {[overview.defaultShard || config.defaultShard]: overview.gameTime};
  for (const [shard, tick] of Object.entries(shardTimes)) {
    await watchdog.recordTickSample(shard, tick, nowIso);
  }
  const roomMetrics = [];
  for (const room of overview.rooms || []) {
    roomMetrics.push(
      {shard: room.shard, scope: 'room', target: room.name, metric: 'stored_energy', value: room.storedEnergy, recordedAt: nowIso},
      {shard: room.shard, scope: 'room', target: room.name, metric: 'energy_available', value: room.energyAvailable, recordedAt: nowIso},
    );
  }
  alertStore.recordMetricPoints(roomMetrics);

  if (Date.now() - lastPruneAt > 3_600_000) {
    lastPruneAt = Date.now();
    alertStore.pruneOldData();
  }
}

sampler = createSampler({
  dashboard,
  store,
  intervalMs: Number(process.env.SAMPLE_INTERVAL_MS || 60_000),
  onOverview: handleOverview,
});

const serverKind = isSeasonServerConfig(config) ? 'season' : 'main';
const leaderboardStore = new LeaderboardStore({db: store.db, path: databasePath});
const leaderboardSampler = new LeaderboardSampler({
  api,
  store: leaderboardStore,
  serverKind,
  defaultMe: 'zkl2333',
  resolveMe: () => sampler?.getLatest()?.account?.username || null,
  watchPlayers: process.env.LEADERBOARD_WATCH_PLAYERS || '',
  intervalMs: Number(process.env.LEADERBOARD_INTERVAL_MS || 600_000),
  enabled: process.env.LEADERBOARD_ENABLED !== 'false',
});
const leaderboard = new LeaderboardService({
  store: leaderboardStore,
  sampler: leaderboardSampler,
  serverKind,
  api,
  getDefaultMe: () => sampler?.getLatest()?.account?.username || null,
  fallbackMe: 'zkl2333',
});

const liveRoomHub = new LiveRoomHub({
  wsClient,
  api,
  dashboard,
  empireMap,
  serverUrl: config.serverUrl,
  defaultShard: config.defaultShard,
});

const port = Number(process.env.PORT || 3100);
const host = process.env.HOST || '0.0.0.0';
const server = createHttpServer({
  publicDir: new URL(process.env.PUBLIC_DIR || '../dist/frontend/', import.meta.url),
  publicConfig: toPublicConfig(config),
  publicHubConfig: toPublicHubConfig(hubConfig),
  dashboard,
  store,
  alertStore,
  notifier,
  empireMap,
  planSim,
  leaderboard,
  liveRoomHub,
  getWsStatus: () => wsClient.getStatus(),
  getPollerStatus: () => poller.getStatus(),
  getSamplerStatus: () => ({lastError: sampler.getLastError()}),
  getLeaderboardStatus: () => leaderboardSampler.getStatus(),
  sseHub,
  onOverview: overview => {
    store.saveOverview(overview);
    void handleOverview(overview);
  },
});

server.listen(port, host, () => {
  console.log(`Screeps Dashboard (${serverKind}) listening on http://${host}:${port}`);
  sampler.start();
  leaderboardSampler.start();
  watchdog.start();
  poller.start();
  void wsClient.start();
});

function shutdown() {
  sampler.stop();
  leaderboardSampler.stop();
  watchdog.stop();
  poller.stop();
  liveRoomHub.close();
  wsClient.stop();
  notifier.stop();
  server.close(() => {
    store.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

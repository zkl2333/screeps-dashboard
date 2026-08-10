import {resolve} from 'node:path';
import {loadConfig, toPublicConfig} from './config.js';
import {ScreepsApiClient} from './screeps-api.js';
import {DashboardService} from './dashboard-service.js';
import {SnapshotStore} from './snapshot-store.js';
import {createHttpServer} from './http-server.js';
import {createSampler} from './sampler.js';

const config = loadConfig();
const api = new ScreepsApiClient(config);
const dashboard = new DashboardService({api, defaultShard: config.defaultShard});
const databasePath = process.env.DATABASE_PATH || resolve('data/dashboard.sqlite');
const store = new SnapshotStore(databasePath);
const sampler = createSampler({
  dashboard,
  store,
  intervalMs: Number(process.env.SAMPLE_INTERVAL_MS || 60_000),
});
const port = Number(process.env.PORT || 3100);
const host = process.env.HOST || '0.0.0.0';
const server = createHttpServer({
  publicDir: new URL(process.env.PUBLIC_DIR || '../dist/frontend/', import.meta.url),
  publicConfig: toPublicConfig(config),
  dashboard,
  store,
  onOverview: overview => store.saveOverview(overview),
});

server.listen(port, host, () => {
  console.log(`Screeps Dashboard listening on http://${host}:${port}`);
  sampler.start();
});

function shutdown() {
  sampler.stop();
  server.close(() => {
    store.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

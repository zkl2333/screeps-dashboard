import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {existsSync, mkdtempSync, rmSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {SnapshotStore} from '../src/snapshot-store.js';
import {AlertStore} from '../src/alert-store.js';
import {BarkAdapter} from '../src/notifier/bark.js';
import {NotificationRouter} from '../src/notifier/router.js';
import {OutboxIngestor} from '../src/outbox-ingestor.js';
import {createHttpServer, createSseHub} from '../src/http-server.js';
import {loadHubConfig, toPublicHubConfig} from '../src/config.js';
import {summarizeRoom} from '../src/room-summary.js';

const artifactDir = process.env.SMOKE_ARTIFACT_DIR || 'artifacts';
await mkdir(artifactDir, {recursive: true});

const USER_ID = 'smoke-user-1';
const NOW = Date.now();
const MOCK_ROOMS = {
  shard2: {
    E43N29: [
      {type: 'controller', user: USER_ID, level: 8, progress: 0, downgradeTime: 78_517_000, safeMode: 0, safeModeAvailable: 3},
      {type: 'spawn', user: USER_ID, name: 'Spawn1', store: {energy: 300}, storeCapacityResource: {energy: 300}, spawning: {name: 'T_14', spawnTime: 78_497_230}},
      {type: 'extension', user: USER_ID, store: {energy: 50}, storeCapacityResource: {energy: 50}},
      {type: 'storage', user: USER_ID, store: {energy: 145_000, L: 36_241, XKHO2: 12_400}},
      {type: 'terminal', user: USER_ID, store: {energy: 42_000, H: 8_200, O: 5_400}},
      {type: 'tower', user: USER_ID, store: {energy: 900}, storeCapacityResource: {energy: 1000}},
      {type: 'rampart', user: USER_ID, hits: 4_500_000},
      {type: 'constructedWall', user: USER_ID, hits: 3_200_000},
      {type: 'mineral', mineralType: 'L', mineralAmount: 54_000},
      {type: 'lab', user: USER_ID, mineralType: 'XKHO2', mineralAmount: 2400, store: {energy: 2000}, cooldown: 0},
      {type: 'lab', user: USER_ID, mineralType: 'X', mineralAmount: 1800, store: {energy: 2000}, cooldown: 2},
      {type: 'nuker', user: USER_ID, store: {energy: 300_000, G: 5_000}, cooldown: 0},
      {type: 'factory', user: USER_ID, level: 2, cooldown: 0},
      {type: 'creep', user: USER_ID, name: 'C_1'},
      {type: 'source'},
      {type: 'source'},
    ],
    E44N28: [
      {type: 'controller', user: USER_ID, level: 7, progress: 2_500_000, downgradeTime: 78_510_000, safeModeAvailable: 2},
      {type: 'spawn', user: USER_ID, name: 'Spawn1', store: {energy: 250}, storeCapacityResource: {energy: 300}},
      {type: 'storage', user: USER_ID, store: {energy: 82_000, K: 24_000}},
      {type: 'tower', user: USER_ID, store: {energy: 650}, storeCapacityResource: {energy: 1000}},
      {type: 'rampart', user: USER_ID, hits: 1_200_000},
      {type: 'mineral', mineralType: 'K', mineralAmount: 65_000},
      {type: 'creep', user: USER_ID, name: 'C_2'},
      {type: 'source'},
    ],
  },
  shardX: {
    E49N32: [
      {type: 'controller', user: USER_ID, level: 6, progress: 840_000, downgradeTime: 8_785_100, safeModeAvailable: 1},
      {type: 'spawn', user: USER_ID, name: 'Spawn1', store: {energy: 300}, storeCapacityResource: {energy: 300}},
      {type: 'storage', user: USER_ID, store: {energy: 22_000, H: 1_200, OH: 3_500}},
      {type: 'tower', user: USER_ID, store: {energy: 180}, storeCapacityResource: {energy: 1000}},
      {type: 'rampart', user: USER_ID, hits: 320_000},
      {type: 'nuke', landTime: 8_783_200},
      {type: 'creep', user: USER_ID, name: 'Guard_1'},
      {type: 'creep', user: 'invader', body: [{type: 'attack', hits: 100}, {type: 'ranged_attack', hits: 100}, {type: 'heal', hits: 100}]},
      {type: 'mineral', mineralType: 'H', mineralAmount: 31_000},
      {type: 'source'},
    ],
  },
};

const SHARD_TIMES = {shard2: 78_497_170, shardX: 8_781_905};

const tempDir = mkdtempSync(join(tmpdir(), 'screeps-ui-smoke-'));
const dbPath = join(tempDir, 'dashboard.sqlite');
const snapshotStore = new SnapshotStore(dbPath);
const alertStore = new AlertStore({db: snapshotStore.db, path: dbPath});
const sseHub = createSseHub();

// Mock Bark Server
const mockBark = createServer((req, res) => {
  req.resume();
  req.on('end', () => {
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify({code: 200, message: 'success'}));
  });
});
await new Promise(resolve => mockBark.listen(0, '127.0.0.1', resolve));
const barkPort = mockBark.address().port;

const hubConfig = loadHubConfig({
  BARK_BASE_URL: `http://127.0.0.1:${barkPort}`,
  BARK_DEVICE_KEY: 'smoke-bark-key-9999',
  WS_ENABLED: 'true',
});
const barkAdapter = new BarkAdapter({...hubConfig.bark, retryDelayMs: 0});
const notifier = new NotificationRouter({store: alertStore, channel: barkAdapter});
const ingestor = new OutboxIngestor({
  store: alertStore,
  notifier,
  onLog: entry => sseHub.broadcast('log', entry),
  onAlert: event => sseHub.broadcast('alert', event),
});

// Seed initial SQLite snapshots, heartbeats, metrics, logs, alerts
const overviewFixture = {
  account: {id: USER_ID, username: 'smokeCommander', gcl: 11_140_000, power: 12_500, money: 599_100_000, cpu: 110},
  shards: ['shard2', 'shardX'],
  gameTime: SHARD_TIMES.shard2,
  shardTimes: SHARD_TIMES,
  defaultShard: 'shard2',
  collectedAt: new Date(NOW).toISOString(),
  rooms: [
    {
      ...summarizeRoom('E43N29', MOCK_ROOMS.shard2.E43N29, USER_ID, SHARD_TIMES.shard2),
      shard: 'shard2',
      officialStats: {energyHarvested: 42_000, energyControl: 18_000, energyConstruction: 4_500},
    },
    {
      ...summarizeRoom('E44N28', MOCK_ROOMS.shard2.E44N28, USER_ID, SHARD_TIMES.shard2),
      shard: 'shard2',
      officialStats: {energyHarvested: 28_000, energyControl: 12_000},
    },
    {
      ...summarizeRoom('E49N32', MOCK_ROOMS.shardX.E49N32, USER_ID, SHARD_TIMES.shardX),
      shard: 'shardX',
      officialStats: {energyHarvested: 19_000, energyConstruction: 6_200},
    },
  ],
};

for (let i = 5; i >= 0; i--) {
  const ts = new Date(NOW - i * 600_000).toISOString();
  snapshotStore.saveOverview({
    ...overviewFixture,
    gameTime: SHARD_TIMES.shard2 - i * 200,
    collectedAt: ts,
    rooms: overviewFixture.rooms.map(r => ({
      ...r,
      storedEnergy: r.storedEnergy - i * 800,
      energyAvailable: Math.max(50, r.energyAvailable - i * 10),
    })),
  });
  alertStore.recordMetricPoints([
    {shard: 'shard2', scope: 'cpu', target: '', metric: 'cpu_used', value: 48 + i, recordedAt: ts},
    {shard: 'shard2', scope: 'cpu', target: '', metric: 'cpu_bucket', value: 7800 + i * 100, recordedAt: ts},
    {shard: 'shardX', scope: 'cpu', target: '', metric: 'cpu_used', value: 26 + i, recordedAt: ts},
    {shard: 'shardX', scope: 'cpu', target: '', metric: 'cpu_bucket', value: 6400 + i * 80, recordedAt: ts},
    {shard: 'shard2', scope: 'room', target: 'E43N29', metric: 'stored_energy', value: 187_000 - i * 1000, recordedAt: ts},
    {shard: 'shard2', scope: 'room', target: 'E43N29', metric: 'energy_available', value: 350 - i * 5, recordedAt: ts},
  ]);
}

alertStore.upsertHeartbeat({
  shard: 'shard2',
  state: 'healthy',
  lastWsAt: new Date(NOW).toISOString(),
  lastGameTick: SHARD_TIMES.shard2,
  lastTickAdvancedAt: new Date(NOW).toISOString(),
  lastCpuUsed: 52.4,
  lastCpuLimit: 64,
  lastCpuBucket: 8420,
  lastMemUsed: 420_000,
  lastMemLimit: 2_097_152,
  updatedAt: new Date(NOW).toISOString(),
});
alertStore.upsertHeartbeat({
  shard: 'shardX',
  state: 'healthy',
  lastWsAt: new Date(NOW).toISOString(),
  lastGameTick: SHARD_TIMES.shardX,
  lastTickAdvancedAt: new Date(NOW).toISOString(),
  lastCpuUsed: 31.2,
  lastCpuLimit: 46,
  lastCpuBucket: 7110,
  lastMemUsed: 310_000,
  lastMemLimit: 2_097_152,
  updatedAt: new Date(NOW).toISOString(),
});

await ingestor.ingestConsoleFrame({
  shard: 'shardX',
  gameTick: SHARD_TIMES.shardX,
  logs: [
    '[E49N32] 守卫队压制敌方部队中',
    '[HM_OUTBOX_V1]{"id":1,"t":8781900,"sh":"shardX","lv":"critical","cat":"defense","r":"E49N32","k":"defense:E49N32","msg":"E49N32 检测到敌方部队与在途核弹"}',
    '[HM_OUTBOX_V1]{"id":2,"t":8781902,"sh":"shard2","lv":"warning","cat":"lab","r":"E43N29","k":"lab:E43N29","msg":"E43N29 实验室准备补充反应原料"}',
  ],
  receivedAt: new Date(NOW - 30_000).toISOString(),
});

const dashboard = {
  collectOverview: async () => overviewFixture,
  collectRoom: async (name, shard = 'shard2') => {
    const found = overviewFixture.rooms.find(r => r.name === name && r.shard === shard)
      || overviewFixture.rooms.find(r => r.name === name);
    if (found) return found;
    return {
      ...summarizeRoom(name, [{type: 'controller', level: 0}, {type: 'source'}], USER_ID, SHARD_TIMES[shard] || 0),
      shard,
      officialStats: {},
    };
  },
};

const httpServer = createHttpServer({
  publicDir: new URL('../dist/frontend/', import.meta.url),
  publicConfig: {serverName: 'main', serverUrl: 'https://screeps.com', defaultShard: 'shard2'},
  publicHubConfig: toPublicHubConfig(hubConfig),
  dashboard,
  store: snapshotStore,
  alertStore,
  notifier,
  getWsStatus: () => ({
    enabled: true,
    connected: true,
    authenticated: true,
    reconnectAttempts: 0,
    lastConnectedAt: new Date(NOW - 120_000).toISOString(),
    lastMessageAt: new Date(NOW).toISOString(),
  }),
  getPollerStatus: () => ({
    dailyMemoryCalls: 12,
    totalMemoryCalls: 48,
    dailyQuotaLimit: 1440,
    wsDegraded: false,
    lastPollAt: new Date(NOW - 60_000).toISOString(),
    lastReason: 'scheduled_reconcile',
  }),
  getSamplerStatus: () => ({lastError: null}),
  sseHub,
});

await new Promise(resolve => httpServer.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${httpServer.address().port}`;

async function launchBrowser() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) {
    return chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH});
  }
  try {
    return await chromium.launch({headless: true});
  } catch (err) {
    const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    if (existsSync(macChrome)) {
      return chromium.launch({headless: true, executablePath: macChrome});
    }
    throw err;
  }
}

const browser = await launchBrowser();
const errors = [];

try {
  // ========== 1. Desktop (1440x900) Full Flow ==========
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));

  await page.goto(baseUrl, {waitUntil: 'networkidle', timeout: 60_000});

  // Assert no Hivemind branding anywhere in rendered DOM
  const initialBodyText = await page.locator('body').textContent();
  assert.equal(/hivemind/i.test(initialBodyText || ''), false, 'UI must not contain Hivemind');
  assert.match(await page.title(), /帝国指挥台/);

  // View 1: Overview
  await page.locator('[data-room-card="shard2:E43N29"]').waitFor({timeout: 15_000});
  assert.equal(await page.locator('[data-room-card]').count(), 3);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await page.screenshot({path: join(artifactDir, 'smoke-overview.png'), fullPage: true});

  // Open RoomDetailDrawer by clicking room card and switch all 3 drawer tabs
  await page.locator('[data-room-card="shard2:E43N29"]').click();
  await page.waitForSelector('[role="dialog"]', {timeout: 10_000});
  await page.getByText('防线与防御设施').waitFor({timeout: 10_000});
  await page.locator('[data-drawer-tab="resources"]').click();
  await page.getByText('仓库与终端完整资源清单').waitFor({timeout: 10_000});
  await page.locator('[data-drawer-tab="trends"]').click();
  await page.getByText('近期能量储备曲线').waitFor({timeout: 10_000});
  await page.waitForTimeout(200);
  await page.screenshot({path: join(artifactDir, 'smoke-drawer.png'), fullPage: true});
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="dialog"]', {state: 'detached', timeout: 10_000});

  // Cmd+K / Ctrl+K Command Palette search & jump to room
  await page.locator('[data-cmdk-trigger="true"]').click();
  await page.waitForSelector('[role="dialog"]', {timeout: 10_000});
  await page.locator('[role="dialog"] input').fill('E49N32');
  await page.keyboard.press('Enter');
  await page.waitForSelector('[role="dialog"][aria-label*="E49N32"]', {timeout: 10_000});
  await page.keyboard.press('Escape');
  await page.waitForSelector('[role="dialog"]', {state: 'detached', timeout: 10_000});

  // View 2: Alerts Center (Ack, Mute create & delete, Test Push, Live SSE Alert)
  await page.locator('[data-nav="alerts"]').click();
  await page.getByText('E49N32 检测到敌方部队与在途核弹').waitFor({timeout: 10_000});

  // Live SSE Alert broadcast while on Alerts view
  await ingestor.ingestConsoleFrame({
    shard: 'shard2',
    gameTick: SHARD_TIMES.shard2 + 5,
    logs: [
      '[HM_OUTBOX_V1]{"id":3,"t":78497175,"sh":"shard2","lv":"warning","cat":"economy","r":"E44N28","k":"econ:E44N28","msg":"SSE实时推送测试告警"}',
    ],
    receivedAt: new Date().toISOString(),
  });
  await page.getByText('SSE实时推送测试告警').waitFor({timeout: 10_000});

  // Ack first alert
  await page.locator('[data-alert-id]').first().getByRole('button', {name: '确认'}).click();
  await page.locator('[data-alert-id]').first().getByText('已确认', {exact: true}).waitFor({timeout: 10_000});

  // Create and delete a mute rule
  await page.locator('[data-alert-subtab="mutes"]').click();
  await page.getByPlaceholder('房间（如 E43N29）').fill('E44N28');
  await page.getByRole('button', {name: '添加静默规则'}).click();
  await page.locator('[data-mute-id]').first().waitFor({timeout: 10_000});
  await page.locator('[data-mute-id] button').first().click();
  await page.getByText('暂无静默规则').waitFor({timeout: 10_000});

  // Test Push button
  await page.getByRole('button', {name: '测试推送'}).click();
  await page.getByText(/测试推送结果/).waitFor({timeout: 10_000});
  await page.screenshot({path: join(artifactDir, 'smoke-alerts.png'), fullPage: true});

  // View 3: Strategy & Resources (4 sub-tabs)
  await page.locator('[data-nav="strategy"]').click();
  await page.getByText('全房防线对比表').waitFor({timeout: 10_000});
  await page.locator('[data-strategy-tab="resources"]').click();
  await page.getByText('全帝国资源库存矩阵').waitFor({timeout: 10_000});
  await page.locator('[data-strategy-tab="economy"]').click();
  await page.getByText('母巢孵化与房间经济统计').waitFor({timeout: 10_000});
  await page.locator('[data-strategy-tab="shards"]').click();
  await page.getByText('tick #78,497,170').waitFor({timeout: 10_000});
  await page.waitForTimeout(200);
  await page.screenshot({path: join(artifactDir, 'smoke-strategy.png'), fullPage: true});

  // View 4: Live Console + SSE live log append
  await page.locator('[data-nav="console"]').click();
  await page.getByText('只读观测终端').waitFor({timeout: 10_000});
  await page.getByText('守卫队压制敌方部队中').waitFor({timeout: 10_000});
  await ingestor.ingestConsoleFrame({
    shard: 'shard2',
    gameTick: SHARD_TIMES.shard2 + 8,
    logs: ['SSE_LIVE_CONSOLE_PING_OK'],
    receivedAt: new Date().toISOString(),
  });
  await page.getByText('SSE_LIVE_CONSOLE_PING_OK').waitFor({timeout: 10_000});
  await page.waitForTimeout(200);
  await page.screenshot({path: join(artifactDir, 'smoke-console.png'), fullPage: true});

  // View 5: Trends & System (also test keyboard 1-5 view switching)
  await page.keyboard.press('5');
  await page.getByText('CPU 与 Bucket 历史趋势').waitFor({timeout: 10_000});
  await page.locator('[data-time-window="7d"]').click();
  await page.getByText('SQLite 存储引擎状态').waitFor({timeout: 10_000});
  await page.waitForTimeout(200);
  await page.screenshot({path: join(artifactDir, 'smoke-trends.png'), fullPage: true});

  // Check zero Hivemind in final DOM text as well
  const finalBodyText = await page.locator('body').textContent();
  assert.equal(/hivemind/i.test(finalBodyText || ''), false, 'UI must not contain Hivemind');
  await page.close();

  // ========== 2. Mobile (390x844) Viewport Check ==========
  const mobile = await browser.newPage({viewport: {width: 390, height: 844}});
  mobile.on('console', msg => {
    if (msg.type() === 'error') errors.push(`mobile console: ${msg.text()}`);
  });
  mobile.on('pageerror', err => errors.push(`mobile pageerror: ${err.message}`));

  await mobile.goto(baseUrl, {waitUntil: 'networkidle', timeout: 60_000});
  await mobile.locator('[data-room-card="shard2:E43N29"]').waitFor({timeout: 15_000});
  const mobileOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(mobileOverflow, 0, `Mobile horizontal overflow detected: ${mobileOverflow}`);
  await mobile.screenshot({path: join(artifactDir, 'smoke-mobile.png'), fullPage: true});

  await mobile.locator('[data-mobile-nav="strategy"]').click();
  await mobile.getByText('全房防线对比表').waitFor({timeout: 10_000});
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await mobile.close();

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    ok: true,
    viewsChecked: 5,
    drawerTabsChecked: 3,
    cmdKChecked: true,
    sseLiveAlertAndLogChecked: true,
    muteCrudAndAckChecked: true,
    mobileOverflow: 0,
    errors: [],
  }));
} finally {
  await browser.close();
  notifier.stop();
  await new Promise(resolve => httpServer.close(resolve));
  await new Promise(resolve => mockBark.close(resolve));
  snapshotStore.close();
  rmSync(tempDir, {recursive: true, force: true});
}

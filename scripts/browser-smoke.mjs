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
import {EmpireMapService} from '../src/empire-map/service.js';
import {encodeTerrainToPng} from '../src/empire-map/terrain-png.js';
import {PlanSimService} from '../src/planner/service.js';
import {encodeTerrainGrid} from '../src/planner/fixture.js';
import {installScreepsRuntimeShim} from '../src/planner/runtime-shim.js';
import {LeaderboardStore} from '../src/leaderboard/store.js';
import {LeaderboardService} from '../src/leaderboard/service.js';
import {LiveRoomHub} from '../src/live-room-hub.js';

const artifactDir =
  process.env.SMOKE_ARTIFACT_DIR
  || process.env.CANVAS_TASK_ARTIFACTS
  || process.env.TSPACE_ARTIFACT_DIR
  || 'artifacts';
await mkdir(artifactDir, {recursive: true});

// Load real Screeps terrain & room fixture from compiled planner bundle
installScreepsRuntimeShim({shardName: 'shard2', buildTarget: 'official'});
const officialBundle = await import('../src/planner/bundles/official.mjs');
const builtinFixture = officialBundle.w3n16StripmineFixture;
const REAL_TERRAIN = typeof builtinFixture.terrain === 'string'
  ? builtinFixture.terrain
  : encodeTerrainGrid(builtinFixture.terrainGrid);

const USER_ID = 'smoke-user-1';
const NOW = Date.now();
const SHARD_TIMES = {shard2: 78_497_170, shardX: 8_781_905};

function makeOwnedRoomObjects(roomName, {rcl = 8, mineralType = 'L', hostile = false, nuke = false, spawnX = 25, spawnY = 25} = {}) {
  const objects = [
    {_id: `${roomName}-c`, type: 'controller', user: USER_ID, x: builtinFixture.controller.x, y: builtinFixture.controller.y, level: rcl, progress: rcl < 8 ? 1_250_000 : 0, downgradeTime: 78_517_000, safeMode: 0, safeModeAvailable: 3},
    {_id: `${roomName}-sp1`, type: 'spawn', user: USER_ID, name: 'Spawn1', x: spawnX, y: spawnY, store: {energy: 300}, storeCapacityResource: {energy: 300}, spawning: {name: 'T_14', spawnTime: 78_497_230}},
    {type: 'extension', user: USER_ID, x: spawnX + 1, y: spawnY, store: {energy: 50}, storeCapacityResource: {energy: 50}},
    {type: 'extension', user: USER_ID, x: spawnX - 1, y: spawnY, store: {energy: 50}, storeCapacityResource: {energy: 50}},
    {type: 'storage', user: USER_ID, x: spawnX, y: spawnY + 2, store: {energy: 145_000, [mineralType]: 36_241, XKHO2: 12_400}},
    {type: 'terminal', user: USER_ID, x: spawnX + 2, y: spawnY + 2, store: {energy: 42_000, H: 8_200, O: 5_400}},
    {type: 'tower', user: USER_ID, x: spawnX - 2, y: spawnY - 2, store: {energy: 900}, storeCapacityResource: {energy: 1000}},
    {type: 'rampart', user: USER_ID, x: spawnX - 3, y: spawnY - 3, hits: 4_500_000},
    {type: 'rampart', user: USER_ID, x: spawnX + 3, y: spawnY - 3, hits: 4_500_000},
    {type: 'constructedWall', user: USER_ID, x: spawnX - 3, y: spawnY - 2, hits: 3_200_000},
    {type: 'road', x: spawnX, y: spawnY + 1},
    {type: 'lab', user: USER_ID, x: spawnX - 1, y: spawnY + 3, mineralType: 'XKHO2', mineralAmount: 2400, store: {energy: 2000}, cooldown: 0},
    {type: 'nuker', user: USER_ID, x: spawnX + 3, y: spawnY + 1, store: {energy: 300_000, G: 5_000}, cooldown: 0},
    {type: 'factory', user: USER_ID, x: spawnX + 1, y: spawnY + 2, level: 2, cooldown: 0},
    {type: 'creep', user: USER_ID, name: 'C_1', x: spawnX + 1, y: spawnY + 1},
    ...builtinFixture.sources.map((s, idx) => ({_id: `${roomName}-src-${idx}`, type: 'source', x: s.x, y: s.y})),
    ...builtinFixture.minerals.map((m, idx) => ({
      _id: `${roomName}-min-${idx}`,
      type: 'mineral',
      mineralType,
      mineralAmount: 54_000,
      x: m.x,
      y: m.y,
    })),
  ];
  if (hostile) {
    objects.push({
      type: 'creep',
      user: 'invader',
      x: 12,
      y: 12,
      body: [{type: 'attack', hits: 100}, {type: 'ranged_attack', hits: 100}, {type: 'heal', hits: 100}],
    });
  }
  if (nuke) {
    objects.push({type: 'nuke', x: spawnX, y: spawnY, landTime: SHARD_TIMES.shardX + 1300});
  }
  return objects;
}

// Seed 18 rooms so desktop 1440x900 <main> overflows vertically >= 500px and is scrollable!
const ROOM_SPECS = [
  {name: 'E43N29', shard: 'shard2', rcl: 8, mineralType: 'L'},
  {name: 'E44N28', shard: 'shard2', rcl: 7, mineralType: 'K'},
  {name: 'E49N32', shard: 'shardX', rcl: 6, mineralType: 'H', hostile: true, nuke: true},
  {name: 'E41N29', shard: 'shard2', rcl: 8, mineralType: 'O'},
  {name: 'E42N27', shard: 'shard2', rcl: 8, mineralType: 'U'},
  {name: 'E45N29', shard: 'shard2', rcl: 8, mineralType: 'Z'},
  {name: 'E46N28', shard: 'shard2', rcl: 7, mineralType: 'X'},
  {name: 'E47N29', shard: 'shard2', rcl: 8, mineralType: 'H'},
  {name: 'E48N30', shard: 'shardX', rcl: 7, mineralType: 'L'},
  {name: 'E47N31', shard: 'shardX', rcl: 8, mineralType: 'O'},
  {name: 'E46N32', shard: 'shardX', rcl: 6, mineralType: 'U'},
  {name: 'E45N30', shard: 'shard2', rcl: 8, mineralType: 'K'},
  {name: 'E41N28', shard: 'shard2', rcl: 8, mineralType: 'Z'},
  {name: 'E42N28', shard: 'shard2', rcl: 8, mineralType: 'X'},
  {name: 'E44N27', shard: 'shard2', rcl: 7, mineralType: 'L'},
  {name: 'E45N27', shard: 'shard2', rcl: 8, mineralType: 'O'},
  {name: 'E46N27', shard: 'shard2', rcl: 8, mineralType: 'U'},
  {name: 'E47N27', shard: 'shardX', rcl: 7, mineralType: 'K'},
];

const ROOM_OBJECTS_MAP = new Map();
const overviewRooms = ROOM_SPECS.map((spec, idx) => {
  const spawnX = 22 + (idx % 5);
  const spawnY = 22 + Math.floor(idx / 5);
  const objects = makeOwnedRoomObjects(spec.name, {...spec, spawnX, spawnY});
  ROOM_OBJECTS_MAP.set(`${spec.shard}/${spec.name}`, objects);
  return {
    ...summarizeRoom(spec.name, objects, USER_ID, SHARD_TIMES[spec.shard] || SHARD_TIMES.shard2),
    shard: spec.shard,
    officialStats: {energyHarvested: 42_000 - idx * 1200, energyControl: 18_000, energyConstruction: 4_500},
  };
});

const tempDir = mkdtempSync(join(tmpdir(), 'screeps-ui-smoke-'));
const dbPath = join(tempDir, 'dashboard.sqlite');
const snapshotStore = new SnapshotStore(dbPath);
const alertStore = new AlertStore({db: snapshotStore.db, path: dbPath});
const leaderboardStore = new LeaderboardStore({db: snapshotStore.db, path: dbPath});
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

const overviewFixture = {
  account: {id: USER_ID, username: 'smokeCommander', gcl: 11_140_000, power: 12_500, money: 599_100_000, cpu: 110},
  shards: ['shard2', 'shardX'],
  gameTime: SHARD_TIMES.shard2,
  shardTimes: SHARD_TIMES,
  defaultShard: 'shard2',
  collectedAt: new Date(NOW).toISOString(),
  rooms: overviewRooms,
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

// Seed multi-frame season leaderboard snapshots for View 8 (竞速排行)
const RACE_PLAYERS = [
  {userId: 'race-1', username: 'Kalgen', rank: 1, base: 16_800_000, rate: 395},
  {userId: 'race-2', username: 'Xerxes_2', rank: 2, base: 13_000_000, rate: 165},
  {userId: 'race-3', username: 'Harabi', rank: 3, base: 12_850_000, rate: 148},
  {userId: 'race-4', username: 'DroidFreak', rank: 4, base: 12_500_000, rate: 112},
  {userId: 'race-5', username: 'Elrohim', rank: 5, base: 11_900_000, rate: 96},
  {userId: 'race-6', username: 'ExtraRacer', rank: 6, base: 10_400_000, rate: 138},
  {userId: USER_ID, username: 'TheLastPiece', rank: 9, base: 9_350_000, rate: 142},
];

const runningScores = RACE_PLAYERS.map(p => p.base);
for (let i = 11; i >= 0; i--) {
  const ts = new Date(NOW - i * 600_000).toISOString();
  const gameTime = 154_335 - i * 180;
  const frameIdx = 11 - i;
  if (frameIdx > 0) {
    RACE_PLAYERS.forEach((p, idx) => {
      runningScores[idx] += Math.round(180 * Math.max(20, p.rate + Math.sin(frameIdx * 0.7 + idx) * 28));
    });
  }
  leaderboardStore.saveSnapshot({
    serverKind: 'season',
    mode: 'world',
    season: '2026-12',
    collectedAt: ts,
    gameTime,
    entries: RACE_PLAYERS.map((p, idx) => ({
      userId: p.userId,
      username: p.username,
      rank: p.rank,
      score: runningScores[idx],
    })),
  });
}

const leaderboardService = new LeaderboardService({
  store: leaderboardStore,
  serverKind: 'season',
  getDefaultMe: () => 'TheLastPiece',
});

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
      ...summarizeRoom(name, makeOwnedRoomObjects(name, {rcl: 0}), USER_ID, SHARD_TIMES[shard] || 0),
      shard,
      officialStats: {},
    };
  },
  getRoomTerrain: async (roomName, shard = 'shard2') => {
    snapshotStore.saveRoomTerrain(shard, roomName, REAL_TERRAIN);
    return {shard, room: roomName, terrain: REAL_TERRAIN, cached: false};
  },
};

const empireMap = new EmpireMapService({
  defaultShard: 'shard2',
  store: snapshotStore,
  fetchSnapshot: async shard => ({
    version: 1,
    shard,
    fetchedAt: new Date(NOW).toISOString(),
    gameTime: SHARD_TIMES[shard] || SHARD_TIMES.shard2,
    username: 'smokeCommander',
    userId: USER_ID,
    availableShards: ['shard2', 'shardX', 'shardSeason'],
    ownedRooms: ['E43N29', 'E44N28'],
    memory: {
      strategy: {
        remoteHarvesting: {
          rooms: ['E43N28', 'E44N29'],
          candidateEconomics: {
            E43N28: {netValuePerTick: 14.5, score: 120},
            E44N29: {netValuePerTick: 11.2, score: 98},
          },
        },
        roomList: {
          E43N28: {origin: 'E43N29', range: 1},
          E44N29: {origin: 'E44N28', range: 1},
          E42N29: {origin: 'E43N29', range: 1, expansionScore: 84.5},
          E45N28: {origin: 'E44N28', range: 1, expansionScore: 72.1},
        },
        expand: {
          currentTarget: {roomName: 'E42N29', spawnRoom: 'E43N29', supportingRooms: ['E44N28']},
        },
        enemySquads: {
          sq1: {id: 'sq1', roomName: 'E43N28', owner: 'Invader', damage: 450, heal: 200, lastSeen: SHARD_TIMES.shard2},
        },
        power: {
          rooms: {E40N30: {amount: 4500, hits: 1_200_000, decays: SHARD_TIMES.shard2 + 3000, isActive: true, freeTiles: 3}},
        },
      },
      rooms: {},
      missions: {},
      assault: {plans: [], history: []},
      squads: {},
      tradeRoutes: [],
      requests: {trade: {}, defense: {}},
      operations: {},
      nav: {rooms: {}},
    },
    mapStats: {
      stats: {
        E43N29: {own: {user: USER_ID, level: 8}, minerals0: {type: 'L', density: 3}, status: 'normal'},
        E44N28: {own: {user: USER_ID, level: 7}, minerals0: {type: 'K', density: 2}, status: 'normal'},
        E42N29: {minerals0: {type: 'O', density: 3}, status: 'normal'},
        E45N28: {minerals0: {type: 'X', density: 2}, status: 'normal'},
        E41N29: {own: {user: 'enemy1', level: 8}, minerals0: {type: 'U', density: 3}, status: 'normal'},
      },
      users: {
        [USER_ID]: {username: 'smokeCommander'},
        enemy1: {username: 'HostileBot'},
      },
    },
  }),
  fetchTerrainTile: async () => encodeTerrainToPng(REAL_TERRAIN),
  fetchViewportStats: async ({roomNames, statName}) => {
    const stats = {};
    const users = {
      [USER_ID]: {_id: USER_ID, username: 'smokeCommander'},
      enemy1: {_id: 'enemy1', username: 'HostileBot'},
      reserver1: {_id: 'reserver1', username: 'Jasper_185'},
    };
    for (const r of roomNames) {
      if (r === 'E43N29') {
        stats[r] = {
          status: 'normal',
          own: {user: USER_ID, level: 8},
          minerals0: {type: 'L', density: 3},
          isPowerEnabled: true,
          sign: {user: USER_ID, text: 'Home base E43N29', datetime: new Date(2026, 3, 30).getTime()},
          [statName]: [{user: USER_ID, value: 145_000}],
        };
      } else if (r === 'E44N28') {
        stats[r] = {
          status: 'normal',
          own: {user: USER_ID, level: 7},
          minerals0: {type: 'K', density: 2},
          [statName]: [{user: USER_ID, value: 92_000}],
        };
      } else if (r === 'E41N29') {
        stats[r] = {
          status: 'normal',
          own: {user: 'enemy1', level: 8},
          minerals0: {type: 'U', density: 3},
          sign: {user: 'reserver1', text: 'Signed by Jasper_185', datetime: new Date(2026, 3, 30).getTime()},
          [statName]: [{user: 'enemy1', value: 118_000}],
        };
      } else if (r === 'E43N28') {
        stats[r] = {
          status: 'normal',
          own: {user: 'reserver1', level: 0},
          minerals0: {type: 'H', density: 2},
        };
      } else {
        stats[r] = {status: 'normal'};
      }
    }
    return {stats, users, statsMax: 145_000};
  },
  fetchRoomDetail: async ({shard, roomName}) => ({
    roomName,
    shard,
    fetchedAt: new Date(NOW).toISOString(),
    terrain: REAL_TERRAIN,
    objects: [
      {x: 25, y: 25, type: 'spawn', own: true},
      {x: 22, y: 22, type: 'tower', own: true},
      {x: 25, y: 27, type: 'storage', own: true},
      {x: builtinFixture.controller.x, y: builtinFixture.controller.y, type: 'controller', own: true},
      ...builtinFixture.sources.map(s => ({x: s.x, y: s.y, type: 'source'})),
    ],
    stats: {spawns: 1, towers: 1, sources: builtinFixture.sources.length, ramparts: 4, walls: 2, hasStorage: true},
  }),
});

// Real PlanSimService running real RoomPlanGenerator in worker_threads!
const planSim = new PlanSimService({
  defaultShard: 'shard2',
  store: snapshotStore,
  api: {
    async get(endpoint, query) {
      if (endpoint === '/api/game/room-terrain') {
        return {ok: 1, terrain: [{terrain: REAL_TERRAIN}]};
      }
      if (endpoint === '/api/game/room-objects') {
        const objects = ROOM_OBJECTS_MAP.get(`${query.shard}/${query.room}`) || makeOwnedRoomObjects(query.room);
        return {ok: 1, objects};
      }
      throw new Error(`Unexpected mock API call: ${endpoint}`);
    },
  },
});

const liveChannelListeners = new Map();
const mockWsClient = {
  authenticated: true,
  userId: USER_ID,
  subscribeChannel(channel, fn) {
    let set = liveChannelListeners.get(channel);
    if (!set) {
      set = new Set();
      liveChannelListeners.set(channel, set);
    }
    set.add(fn);
    return () => {
      set.delete(fn);
      if (set.size === 0) liveChannelListeners.delete(channel);
    };
  },
  emitRoomMap(shard, room, payload) {
    const channel = `roomMap2:${shard}/${room}`;
    for (const fn of liveChannelListeners.get(channel) || []) {
      fn({channel, payload, receivedAt: new Date().toISOString()});
    }
  },
  emitRoom(shard, room, payload) {
    const channel = `room:${shard}/${room}`;
    for (const fn of liveChannelListeners.get(channel) || []) {
      fn({channel, payload, receivedAt: new Date().toISOString()});
    }
  },
  emitMapVisual(shard, payload) {
    const channel = `mapVisual:${USER_ID}/${shard}`;
    for (const fn of liveChannelListeners.get(channel) || []) {
      fn({channel, payload, receivedAt: new Date().toISOString()});
    }
  },
};

function makeLiveRoomWsObjects(roomName, spawnX = 25, spawnY = 25) {
  return {
    [`${roomName}-ctrl`]: {
      _id: `${roomName}-ctrl`,
      room: roomName,
      type: 'controller',
      user: USER_ID,
      x: builtinFixture.controller.x,
      y: builtinFixture.controller.y,
      level: 8,
      downgradeTime: SHARD_TIMES.shard2 + 195_000,
      safeModeAvailable: 3,
    },
    [`${roomName}-sp1`]: {
      _id: `${roomName}-sp1`,
      room: roomName,
      type: 'spawn',
      user: USER_ID,
      name: 'Spawn1',
      x: spawnX,
      y: spawnY,
      hits: 5000,
      hitsMax: 5000,
      store: {energy: 300},
      storeCapacityResource: {energy: 300},
      spawning: {name: 'H_14', spawnTime: SHARD_TIMES.shard2 + 18},
    },
    [`${roomName}-ext1`]: {_id: `${roomName}-ext1`, room: roomName, type: 'extension', user: USER_ID, x: spawnX + 1, y: spawnY, hits: 1000, hitsMax: 1000, store: {energy: 200}, storeCapacityResource: {energy: 200}},
    [`${roomName}-tw1`]: {_id: `${roomName}-tw1`, room: roomName, type: 'tower', user: USER_ID, x: spawnX - 2, y: spawnY - 2, hits: 3000, hitsMax: 3000, store: {energy: 950}, storeCapacityResource: {energy: 1000}, actionLog: {repair: {x: spawnX - 3, y: spawnY - 3}}},
    [`${roomName}-st1`]: {_id: `${roomName}-st1`, room: roomName, type: 'storage', user: USER_ID, x: spawnX, y: spawnY + 2, hits: 10000, hitsMax: 10000, store: {energy: 145000, L: 36241}},
    [`${roomName}-tm1`]: {_id: `${roomName}-tm1`, room: roomName, type: 'terminal', user: USER_ID, x: spawnX + 2, y: spawnY + 2, hits: 3000, hitsMax: 3000, store: {energy: 42000, H: 8200}},
    [`${roomName}-ram1`]: {_id: `${roomName}-ram1`, room: roomName, type: 'rampart', user: USER_ID, x: spawnX, y: spawnY, hits: 4_500_000, hitsMax: 300_000_000, isPublic: false},
    [`${roomName}-wall1`]: {_id: `${roomName}-wall1`, room: roomName, type: 'constructedWall', x: spawnX - 3, y: spawnY - 2, hits: 3_200_000, hitsMax: 300_000_000},
    [`${roomName}-road1`]: {_id: `${roomName}-road1`, room: roomName, type: 'road', x: spawnX + 1, y: spawnY + 1, hits: 5000, hitsMax: 5000},
    [`${roomName}-src0`]: {_id: `${roomName}-src0`, room: roomName, type: 'source', x: builtinFixture.sources[0].x, y: builtinFixture.sources[0].y, energy: 3000, energyCapacity: 3000},
    [`${roomName}-min0`]: {_id: `${roomName}-min0`, room: roomName, type: 'mineral', x: builtinFixture.minerals[0].x, y: builtinFixture.minerals[0].y, mineralType: 'L', mineralAmount: 54000},
    [`${roomName}-c1`]: {
      _id: `${roomName}-c1`,
      room: roomName,
      type: 'creep',
      name: 'C_Worker_1',
      user: USER_ID,
      x: spawnX + 1,
      y: spawnY + 1,
      hits: 1500,
      hitsMax: 1500,
      ageTime: SHARD_TIMES.shard2 + 1200,
      store: {energy: 100},
      storeCapacity: 150,
      body: [
        {type: 'work', hits: 100, boost: 'XGH2O'},
        {type: 'carry', hits: 100},
        {type: 'carry', hits: 100},
        {type: 'move', hits: 100},
      ],
      say: {message: '搬运中', isPublic: false},
    },
    [`${roomName}-hostile1`]: {
      _id: `${roomName}-hostile1`,
      room: roomName,
      type: 'creep',
      name: 'Raider_X',
      user: 'enemy1',
      x: 14,
      y: 14,
      hits: 500,
      hitsMax: 500,
      ageTime: SHARD_TIMES.shard2 + 900,
      store: {},
      storeCapacity: 0,
      body: [{type: 'attack', hits: 100}, {type: 'move', hits: 100}],
    },
  };
}

const MOCK_BADGE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#10b981" stroke="#0f172a" stroke-width="4"/><circle cx="32" cy="32" r="10" fill="#f8fafc"/></svg>';

const liveRoomHub = new LiveRoomHub({
  wsClient: mockWsClient,
  dashboard,
  empireMap,
  serverUrl: 'https://screeps.com',
  defaultShard: 'shard2',
  unsubscribeGraceMs: 0,
  fetchImpl: async () => ({
    ok: true,
    status: 200,
    headers: {get: () => 'image/svg+xml'},
    text: async () => MOCK_BADGE_SVG,
  }),
});

const httpServer = createHttpServer({
  publicDir: new URL('../dist/frontend/', import.meta.url),
  publicConfig: {serverName: 'main', serverUrl: 'https://screeps.com', defaultShard: 'shard2'},
  publicHubConfig: toPublicHubConfig(hubConfig),
  dashboard,
  store: snapshotStore,
  alertStore,
  notifier,
  empireMap,
  planSim,
  leaderboard: leaderboardService,
  liveRoomHub,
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
const terrainRequests = [];
const planSimRequests = [];

try {
  // ========== 1. Desktop (1440x900) Full Flow ==========
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
    if (msg.type() === 'warning' && msg.text().includes('[Resolver] already has key')) {
      errors.push(`resolver-warning: ${msg.text()}`);
    }
  });
  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('response', res => {
    if (res.url().includes('/api/rooms/') && res.url().includes('/terrain')) {
      terrainRequests.push({url: res.url(), status: res.status()});
    }
    if (res.url().includes('/api/plan-sim')) {
      planSimRequests.push({url: res.url(), status: res.status()});
    }
  });

  await page.goto(baseUrl, {waitUntil: 'networkidle', timeout: 60_000});

  const initialBodyText = await page.locator('body').textContent();
  assert.equal(/hivemind/i.test(initialBodyText || ''), false, 'UI must not contain Hivemind');
  assert.match(await page.title(), /帝国指挥台/);

  // View 1: Overview + 18 rooms + Real Terrain + Fixed Sidebar Scroll Hard Assertion
  await page.locator('[data-room-card="shard2:E43N29"]').waitFor({timeout: 15_000});
  assert.equal(await page.locator('[data-room-card]').count(), 18);
  await page.locator('[data-room-card="shard2:E43N29"] [data-terrain-ready="true"]').waitFor({timeout: 10_000});
  assert.ok(terrainRequests.some(r => r.status === 200), 'Terrain API must return 200');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);

  // Verify thumbnail canvas has non-uniform drawn pixels (real terrain + structures)
  const thumbVariance = await page.evaluate(() => {
    const canvas = document.querySelector('[data-room-card="shard2:E43N29"] canvas');
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const colors = new Set();
    for (let i = 0; i < data.length; i += 40) {
      colors.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      if (colors.size >= 4) return colors.size;
    }
    return colors.size;
  });
  assert.ok(thumbVariance >= 3, `Expected real terrain & building colors in thumbnail canvas, got ${thumbVariance}`);

  // Hard assertion: Sidebar locked at 900px and does NOT move when <main> scrolls 500px!
  const scrollMetrics = await page.evaluate(async () => {
    const aside = document.querySelector('aside');
    const main = document.querySelector('main');
    const bottomBlock = aside.lastElementChild;
    const asideBefore = aside.getBoundingClientRect();
    const bottomBefore = bottomBlock.getBoundingClientRect();
    const mainScrollable = main.scrollHeight > main.clientHeight;
    main.scrollTop = 500;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const asideAfter = aside.getBoundingClientRect();
    const bottomAfter = bottomBlock.getBoundingClientRect();
    return {
      mainScrollable,
      mainScrollTop: main.scrollTop,
      asideHeight: Math.round(asideBefore.height),
      asideTopDelta: Math.round(asideAfter.top - asideBefore.top),
      asideBottomDelta: Math.round(asideAfter.bottom - asideBefore.bottom),
      bottomTopDelta: Math.round(bottomAfter.top - bottomBefore.top),
      bottomBottomDelta: Math.round(bottomAfter.bottom - bottomBefore.bottom),
    };
  });
  assert.equal(scrollMetrics.mainScrollable, true, 'main must be scrollable with 18 rooms');
  assert.equal(scrollMetrics.mainScrollTop, 500, `main.scrollTop should equal 500, got ${scrollMetrics.mainScrollTop}`);
  assert.equal(scrollMetrics.asideHeight, 900, `aside height must equal 900, got ${scrollMetrics.asideHeight}`);
  assert.equal(scrollMetrics.asideTopDelta, 0, 'aside top must not move on scroll');
  assert.equal(scrollMetrics.asideBottomDelta, 0, 'aside bottom must not move on scroll');
  assert.equal(scrollMetrics.bottomTopDelta, 0, 'sidebar bottom status top must not move on scroll');
  assert.equal(scrollMetrics.bottomBottomDelta, 0, 'sidebar bottom status bottom must not move on scroll');

  await page.evaluate(() => { document.querySelector('main').scrollTop = 0; });
  await page.waitForTimeout(100);
  await page.screenshot({path: join(artifactDir, 'shadcn-overview-dark.png')});

  // Toggle to light theme and verify contrast/layout, then switch back to dark
  await page.getByRole('button', {name: '切换主题'}).click();
  await page.waitForTimeout(150);
  const lightThemeState = await page.evaluate(() => document.documentElement.classList.contains('dark'));
  assert.equal(lightThemeState, false, 'Theme toggle must switch to light mode');
  await page.screenshot({path: join(artifactDir, 'shadcn-overview-light.png')});
  await page.getByRole('button', {name: '切换主题'}).click();
  await page.waitForTimeout(120);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), true, 'Theme toggle must restore dark mode');

  // Open RoomDetailDrawer and verify interactive 50x50 real map + hover probe
  await page.evaluate(() => { document.querySelector('main').scrollTop = 0; });
  await page.locator('[data-room-card="shard2:E43N29"]').click();
  await page.waitForSelector('[role="dialog"]', {timeout: 10_000});
  await page.locator('[data-interactive-map="true"][data-terrain-ready="true"]').waitFor({timeout: 10_000});
  await page.waitForTimeout(260);
  const mapBox = await page.locator('[data-interactive-map="true"] canvas').boundingBox();
  await page.mouse.move(mapBox.x + mapBox.width * 0.45, mapBox.y + mapBox.height * 0.45);
  await page.getByText(/\(\d+, \d+\)/).waitFor({timeout: 5_000});
  await page.screenshot({path: join(artifactDir, 'shadcn-drawer.png')});

  await page.locator('[data-drawer-tab="resources"]').click();
  await page.getByText('仓库与终端完整资源清单').waitFor({timeout: 10_000});
  await page.locator('[data-drawer-tab="trends"]').click();
  await page.getByText('近期能量储备曲线').waitFor({timeout: 10_000});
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

  // View 2: Alerts Center
  await page.locator('[data-nav="alerts"]').click();
  await page.getByText('E49N32 检测到敌方部队与在途核弹').waitFor({timeout: 10_000});
  await ingestor.ingestConsoleFrame({
    shard: 'shard2',
    gameTick: SHARD_TIMES.shard2 + 5,
    logs: [
      '[HM_OUTBOX_V1]{"id":3,"t":78497175,"sh":"shard2","lv":"warning","cat":"economy","r":"E44N28","k":"econ:E44N28","msg":"SSE实时推送测试告警"}',
    ],
    receivedAt: new Date().toISOString(),
  });
  await page.getByText('SSE实时推送测试告警').waitFor({timeout: 10_000});
  await page.locator('[data-alert-id]').first().getByRole('button', {name: '确认'}).click();
  await page.locator('[data-alert-id]').first().getByText('已确认', {exact: true}).waitFor({timeout: 10_000});
  await page.screenshot({path: join(artifactDir, 'shadcn-alerts.png')});
  await page.locator('[data-alert-subtab="mutes"]').click();
  await page.getByPlaceholder('房间（如 E43N29）').fill('E44N28');
  await page.getByRole('button', {name: '添加静默规则'}).click();
  await page.locator('[data-mute-id]').first().waitFor({timeout: 10_000});
  await page.locator('[data-mute-id] button').first().click();
  await page.getByText('暂无静默规则').waitFor({timeout: 10_000});
  await page.getByRole('button', {name: '测试推送'}).click();
  await page.getByText(/测试推送结果/).waitFor({timeout: 10_000});

  // View 3: Strategy & Resources (4 sub-tabs)
  await page.locator('[data-nav="strategy"]').click();
  await page.getByText('全房防线对比表').waitFor({timeout: 10_000});
  await page.locator('[data-strategy-tab="resources"]').click();
  await page.getByText('全帝国资源库存矩阵').waitFor({timeout: 10_000});
  await page.locator('[data-strategy-tab="economy"]').click();
  await page.getByText('母巢孵化与房间经济统计').waitFor({timeout: 10_000});
  await page.locator('[data-strategy-tab="shards"]').click();
  await page.getByText('tick #78,497,170').waitFor({timeout: 10_000});

  // View 4: Empire Map (Real Snapshot + Tile + Zoom + Live roomMap2 SSE Overlay + Layer Toggle + Jump to PlanSim)
  let empireSnapshotRequests = 0;
  const countEmpireSnapshot = req => {
    if (req.url().includes('/api/empire-map/snapshot')) empireSnapshotRequests++;
  };
  page.on('request', countEmpireSnapshot);

  await page.locator('[data-nav="empire-map"]').click();
  await page.locator('[data-view="empire-map"]').waitFor({timeout: 10_000});
  await page.locator('[data-empire-room-detail="E43N29"]').waitFor({timeout: 10_000});
  const zoomBefore = await page.locator('[data-empire-zoom-label="true"]').textContent();
  await page.locator('[data-empire-zoom="in"]').click();
  await page.locator('[data-empire-zoom="in"]').click();
  const zoomAfter = await page.locator('[data-empire-zoom-label="true"]').textContent();
  assert.notEqual(zoomBefore, zoomAfter, 'Empire map zoom must update scale label');

  // Wait for 350ms debounced /api/live/map-stream SSE connection
  await page.locator('[data-empire-live-status="active"]').waitFor({timeout: 10_000});
  const snapshotReqsAfterZoom = empireSnapshotRequests;

  // Inject mock roomMap2 + MapVisual updates for E43N29 and verify live units render without refetching snapshot
  mockWsClient.emitRoomMap('shard2', 'E43N29', {
    w: [[10, 10], [10, 11]],
    r: [[24, 24], [24, 25], [25, 24]],
    s: [[15, 15]],
    c: [[20, 20]],
    [USER_ID]: [[25, 25], [26, 25], [27, 25]],
    '2': [[12, 12]],
    enemy1: [[30, 30]],
  });
  mockWsClient.emitMapVisual('shard2', '{"t":"t","text":"母巢压力58%","x":2,"y":45,"n":"E43N29","s":{"fontSize":5,"align":"left","color":"#80ff80"}}\n{"t":"c","x":25,"y":25,"n":"E43N29","s":{"fill":"#facc15","radius":4}}\n');
  await page.locator('[data-empire-map-visual-status="active"]').waitFor({timeout: 10_000});
  await page.waitForTimeout(250);
  assert.equal(empireSnapshotRequests, snapshotReqsAfterZoom, 'Live zoom/SSE updates must not refetch empire snapshot');

  // Verify topbar independent overlay switches (Game MapVisual vs Panel Overlays)
  await page.locator('[data-toggle-panel-overlay="true"]').click();
  assert.equal(await page.locator('[data-toggle-panel-overlay="true"]').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('[data-empire-layer="roomLabels"]').isDisabled(), true);
  await page.locator('[data-toggle-game-overlay="map"]').click();
  assert.equal(await page.locator('[data-toggle-game-overlay="map"]').getAttribute('aria-pressed'), 'false');
  await page.locator('[data-toggle-game-overlay="map"]').click();
  await page.locator('[data-empire-map-visual-status="active"]').waitFor({timeout: 10_000});
  await page.locator('[data-toggle-panel-overlay="true"]').click();
  assert.equal(await page.locator('[data-toggle-panel-overlay="true"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('[data-empire-layer="roomLabels"]').isDisabled(), false);

  // Verify official display mode selector & hover tooltip card
  assert.equal(await page.locator('[data-empire-display-mode]').getAttribute('data-empire-display-mode'), 'owner0');
  await page.locator('[data-empire-display-mode]').click();
  await page.locator('[data-display-mode-option="minerals0"]').click();
  assert.equal(await page.locator('[data-empire-display-mode]').getAttribute('data-empire-display-mode'), 'minerals0');
  await page.locator('[data-empire-display-mode]').click();
  await page.locator('[data-display-mode-option="owner0"]').click();
  assert.equal(await page.locator('[data-empire-display-mode]').getAttribute('data-empire-display-mode'), 'owner0');

  await page.waitForTimeout(220);
  const empireCanvasBox = await page.locator('[data-empire-canvas="true"]').boundingBox();
  await page.mouse.move(empireCanvasBox.x + empireCanvasBox.width * 0.5, empireCanvasBox.y + empireCanvasBox.height * 0.5, {steps: 4});
  await page.locator('[data-empire-hover-card="true"]').waitFor({timeout: 5_000});

  await page.locator('[data-empire-layer="resources"]').click();
  await page.waitForTimeout(200);
  await page.screenshot({path: join(artifactDir, 'shadcn-empire-map.png')});

  // Toggle liveUnits off -> badge shows paused immediately
  await page.locator('[data-empire-layer="liveUnits"]').click();
  await page.locator('[data-empire-live-status="paused"]').waitFor({timeout: 5_000});
  await page.locator('[data-empire-layer="liveUnits"]').click();
  await page.locator('[data-empire-live-status="active"]').waitFor({timeout: 10_000});
  page.off('request', countEmpireSnapshot);

  // Enter same-canvas 1:1 Live Room focus mode from Empire Map for E43N29
  await page.locator('[data-empire-live-room="E43N29"]').click();
  await page.locator('[data-view="empire-map"][data-live-room="E43N29"]').waitFor({timeout: 15_000});
  await page.locator('[data-live-stage-layer="true"]').waitFor({timeout: 15_000});

  // Wait for SSE room-stream subscription then emit initial frame (without gameTime, with decorations) + tick delta
  await page.waitForTimeout(250);
  mockWsClient.emitRoom('shard2', 'E43N29', {
    objects: makeLiveRoomWsObjects('E43N29', 22, 22),
    users: {
      [USER_ID]: {_id: USER_ID, username: 'smokeCommander', badge: {type: 1}},
      enemy1: {_id: 'enemy1', username: 'HostileBot', badge: {type: 2}},
    },
    flags: 'Rally~1~6~20~20',
    info: {mode: 'world'},
    decorations: [{type: 'landscape'}],
  });
  await page.locator('[data-live-connection="active"]').waitFor({timeout: 10_000});
  await page.waitForTimeout(150);
  mockWsClient.emitRoom('shard2', 'E43N29', {
    gameTime: SHARD_TIMES.shard2 + 1,
    objects: {
      'E43N29-c1': {x: 24, y: 23, store: {energy: 120}},
    },
    visual: '{"t":"c","x":24,"y":23,"s":{"radius":0.45,"stroke":"#38bdf8","fill":"transparent"}}\n{"t":"l","x1":22,"y1":22,"x2":24,"y2":23,"s":{"color":"#34d399","width":0.12}}\n{"t":"t","x":24,"y":21.8,"text":"搬运中","s":{"color":"#f8fafc"}}\n',
  });
  await page.locator('[data-live-tick="true"]').getByText(/78,497,171/).waitFor({timeout: 10_000});
  await page.waitForFunction(() => {
    const mode = document.querySelector('[data-live-render-mode]')?.getAttribute('data-live-render-mode');
    return mode === 'webgl' || mode === 'error';
  }, null, {timeout: 15_000});
  const liveRenderInfo = await page.evaluate(() => ({
    mode: document.querySelector('[data-live-render-mode]')?.getAttribute('data-live-render-mode'),
    error: document.querySelector('[data-live-render-mode]')?.getAttribute('data-live-render-error'),
    stageDirectCanvasCount: document.querySelectorAll('[data-live-stage-layer="true"] > canvas').length,
  }));
  console.log('LIVE_RENDER_INFO:', liveRenderInfo);
  assert.equal(liveRenderInfo.mode, 'webgl', `Expected WebGL 1:1 mode, got ${liveRenderInfo.mode}: ${liveRenderInfo.error}`);
  assert.equal(liveRenderInfo.error, '');
  assert.equal(liveRenderInfo.stageDirectCanvasCount, 1);

  // Verify 1:1 topbar overlay switches
  await page.locator('[data-toggle-game-overlay="room"]').click();
  assert.equal(await page.locator('[data-toggle-game-overlay="room"]').getAttribute('aria-pressed'), 'false');
  await page.locator('[data-toggle-game-overlay="room"]').click();
  assert.equal(await page.locator('[data-toggle-game-overlay="room"]').getAttribute('aria-pressed'), 'true');
  await page.locator('[data-toggle-panel-overlay="true"]').click();
  assert.equal(await page.locator('[data-toggle-panel-overlay="true"]').getAttribute('aria-pressed'), 'false');
  await page.locator('[data-toggle-panel-overlay="true"]').click();
  assert.equal(await page.locator('[data-toggle-panel-overlay="true"]').getAttribute('aria-pressed'), 'true');

  // Click tile (24, 23) where C_Worker_1 creep stands -> verify right inspector shows creep detail
  const tileClickPt = await page.evaluate(() => {
    const vp = document.querySelector('[data-empire-canvas="true"]').parentElement;
    const rect = vp.getBoundingClientRect();
    const ox = Number(vp.dataset.cameraOffsetX);
    const oy = Number(vp.dataset.cameraOffsetY);
    const tp = Number(vp.dataset.cameraTilePx);
    return {x: rect.left + ox + 24.5 * tp, y: rect.top + oy + 23.5 * tp};
  });
  await page.mouse.click(tileClickPt.x, tileClickPt.y);
  await page.locator('[data-live-object-detail="creep"]').waitFor({timeout: 10_000});
  await page.locator('[data-live-inspector="true"]').getByText('C_Worker_1').waitFor({timeout: 5_000});
  await page.waitForTimeout(250);
  await page.screenshot({path: join(artifactDir, 'live-room-mock-dark.png')});

  // Light theme screenshot in 1:1 Live Room View, then restore dark mode
  await page.getByRole('button', {name: '切换主题'}).click();
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), false);
  await page.screenshot({path: join(artifactDir, 'live-room-mock-light.png')});
  await page.getByRole('button', {name: '切换主题'}).click();
  await page.waitForTimeout(120);

  // Jump to East neighbor room E44N29 on the same canvas
  await page.locator('[data-live-neighbor="E"]').click();
  await page.locator('[data-view="empire-map"][data-live-room="E44N29"]').waitFor({timeout: 10_000});
  await page.waitForTimeout(200);
  mockWsClient.emitRoom('shard2', 'E44N29', {
    gameTime: SHARD_TIMES.shard2 + 2,
    objects: makeLiveRoomWsObjects('E44N29', 25, 25),
    users: {[USER_ID]: {_id: USER_ID, username: 'smokeCommander'}},
    flags: [],
    info: {mode: 'world'},
  });
  await page.locator('[data-live-tick="true"]').getByText(/78,497,172/).waitFor({timeout: 10_000});

  // Press Esc to return to Empire Map and verify pan/zoom state preserved & stage hidden (kept warm for instant re-entry)
  await page.keyboard.press('Escape');
  await page.locator('[data-live-stage-layer="true"][data-live-stage-active="false"]').waitFor({state: 'hidden', timeout: 10_000});
  assert.equal(await page.locator('[data-empire-zoom-label="true"]').textContent(), zoomAfter);

  // Click "在规划器中模拟此房" (currently E44N29 after neighbor jump) to jump to View 5 (Plan Sim)
  await page.locator('[data-empire-sim-room="E44N29"]').click();
  await page.locator('[data-view="plan-sim"]').waitFor({timeout: 10_000});
  await page.locator('[data-plan-winner-badge="true"]').waitFor({timeout: 30_000});
  assert.ok(planSimRequests.some(r => r.status === 200), 'Real /api/plan-sim must succeed');

  const varRowsCount = await page.locator('[data-plan-variation-row]').count();
  assert.ok(varRowsCount >= 2, `Expected multiple candidate variations, got ${varRowsCount}`);

  // Switch variation by clicking second row
  await page.locator('[data-plan-variation-row]').nth(1).click();

  // Click tile on plan-sim canvas to pin/lock it
  const planCanvasBox = await page.locator('[data-plan-canvas="true"]').boundingBox();
  await page.mouse.click(planCanvasBox.x + planCanvasBox.width * 0.5, planCanvasBox.y + planCanvasBox.height * 0.5);
  await page.locator('[data-plan-unpin="true"]').waitFor({timeout: 5_000});

  // Click "仅防线" preset and assert core checkbox unchecks while rampart stays checked
  await page.locator('[data-plan-preset="defense"]').click();
  assert.equal(await page.locator('[data-plan-layer="core"]').isChecked(), false);
  assert.equal(await page.locator('[data-plan-layer="rampart"]').isChecked(), true);
  await page.waitForTimeout(150);
  await page.screenshot({path: join(artifactDir, 'shadcn-plan-sim.png')});

  // View 6: Live Console + SSE live log append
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

  // View 7: Trends & System (test keyboard '7' view switching)
  await page.keyboard.press('7');
  await page.getByText('CPU 与 Bucket 历史趋势').waitFor({timeout: 10_000});
  await page.locator('[data-time-window="7d"]').click();
  await page.getByText('SQLite 存储引擎状态').waitFor({timeout: 10_000});
  await page.waitForTimeout(150);
  await page.screenshot({path: join(artifactDir, 'shadcn-trends.png')});

  // View 8: Leaderboard Race (test keyboard '8', pills, focus highlight, unit switch, table toggle)
  await page.keyboard.press('8');
  await page.locator('[data-view="leaderboard"]').waitFor({timeout: 10_000});
  await page.locator('[data-server-kind-badge="season"]').waitFor({timeout: 10_000});
  await page.locator('[data-leaderboard-card="Kalgen"]').waitFor({timeout: 10_000});
  await page.locator('[data-leaderboard-chart="true"] .recharts-line-curve').first().waitFor({timeout: 10_000});
  assert.ok(
    (await page.locator('[data-leaderboard-card]').count()) >= 6,
    'Expected at least 6 default race cards (Top 5 + me)',
  );

  // Click pill to focus-highlight Kalgen
  await page.locator('[data-player-pill="Kalgen"]').click();
  assert.equal(await page.locator('[data-player-pill="Kalgen"]').getAttribute('data-focused'), 'true');
  const lineOpacities = await page.evaluate(() =>
    [...document.querySelectorAll('[data-leaderboard-chart="true"] .recharts-line-curve')]
      .map(el => Number(el.getAttribute('stroke-opacity') || el.style.strokeOpacity || 1)),
  );
  assert.ok(lineOpacities.some(o => o === 1), 'Focused line must have opacity 1');
  assert.ok(lineOpacities.some(o => o < 0.5), 'Non-focused lines must dim');
  await page.screenshot({path: join(artifactDir, 'shadcn-leaderboard.png')});

  // Unfocus & switch units (/h and score)
  await page.locator('[data-player-pill="Kalgen"]').click();
  assert.equal(await page.locator('[data-player-pill="Kalgen"]').getAttribute('data-focused'), 'false');
  await page.locator('[data-race-unit="per_hour"]').click();
  await page.getByText('GCL 实时速率趋势 (/小时 · 逐点)').waitFor({timeout: 5_000});
  await page.locator('[data-race-unit="score"]').click();
  await page.getByText('GCL 总量累计趋势').waitFor({timeout: 5_000});
  await page.locator('[data-race-unit="per_tick"]').click();

  // Add & remove player from leaderboard table
  await page.locator('[data-toggle-player="ExtraRacer"]').click();
  await page.locator('[data-leaderboard-card="ExtraRacer"]').waitFor({timeout: 5_000});
  await page.locator('[data-toggle-player="ExtraRacer"]').click();
  await page.locator('[data-leaderboard-card="ExtraRacer"]').waitFor({state: 'detached', timeout: 5_000});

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
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
  await mobile.screenshot({path: join(artifactDir, 'shadcn-mobile.png')});

  for (const navId of ['strategy', 'empire-map', 'plan-sim', 'leaderboard']) {
    await mobile.locator(`[data-mobile-nav="${navId}"]`).click();
    await mobile.waitForTimeout(200);
    const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.equal(overflow, 0, `Mobile horizontal overflow on ${navId}: ${overflow}`);
    if (navId === 'leaderboard') {
      await mobile.locator('[data-leaderboard-card="Kalgen"]').waitFor({timeout: 10_000});
      await mobile.screenshot({path: join(artifactDir, 'shadcn-leaderboard-mobile.png')});
    }
  }

  // Mobile deep-link check for same-canvas 1:1 live room view
  await mobile.goto(`${baseUrl}/?view=empire-map&shard=shard2&liveRoom=E43N29`, {waitUntil: 'networkidle', timeout: 60_000});
  await mobile.locator('[data-view="empire-map"][data-live-room="E43N29"]').waitFor({timeout: 15_000});
  await mobile.locator('[data-live-stage-layer="true"]').waitFor({timeout: 15_000});
  await mobile.waitForTimeout(200);
  const liveMobileOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(liveMobileOverflow, 0, `Mobile horizontal overflow on live-room: ${liveMobileOverflow}`);
  await mobile.close();

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    ok: true,
    viewsChecked: 8,
    scrollMetrics,
    terrainRequestsCount: terrainRequests.length,
    planSimRequestsCount: planSimRequests.length,
    planSimVariationsCount: varRowsCount,
    mobileOverflow: 0,
    artifactDir,
    errors: [],
  }));
} catch (err) {
  if (errors.length) {
    console.error('BROWSER_ERRORS:', errors);
  }
  throw err;
} finally {
  await browser.close();
  liveRoomHub.close();
  notifier.stop();
  await new Promise(resolve => httpServer.close(resolve));
  await new Promise(resolve => mockBark.close(resolve));
  snapshotStore.close();
  rmSync(tempDir, {recursive: true, force: true});
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {SnapshotStore} from '../src/snapshot-store.js';
import {AlertStore} from '../src/alert-store.js';
import {LeaderboardStore} from '../src/leaderboard/store.js';
import {buildLeaderboardRacePayload, computePlayerRateSeries} from '../src/leaderboard/calculator.js';
import {LeaderboardSampler} from '../src/leaderboard/sampler.js';
import {LeaderboardService} from '../src/leaderboard/service.js';
import {createHttpServer} from '../src/http-server.js';

test('LeaderboardStore shares SnapshotStore db, skips duplicate season ticks, and survives AlertStore pruning', () => {
  const snapshotStore = new SnapshotStore(':memory:');
  const alertStore = new AlertStore({db: snapshotStore.db});
  const store = new LeaderboardStore({db: snapshotStore.db});

  const first = store.saveSnapshot({
    serverKind: 'season',
    mode: 'world',
    season: '2026-12',
    collectedAt: '2026-01-01T00:00:00.000Z',
    gameTime: 1000,
    entries: [
      {userId: 'u1', username: 'Kalgen', rank: 1, score: 100_000},
      {userId: 'u2', username: 'zkl2333', rank: 2, score: 50_000},
    ],
  });
  assert.equal(first.skippedDuplicateTick, false);

  // Duplicate season gameTime must be skipped
  const dupTick = store.saveSnapshot({
    serverKind: 'season',
    mode: 'world',
    season: '2026-12',
    collectedAt: '2026-01-01T00:10:00.000Z',
    gameTime: 1000,
    entries: [
      {userId: 'u1', username: 'Kalgen', rank: 1, score: 100_000},
    ],
  });
  assert.equal(dupTick.skippedDuplicateTick, true);

  // Main server allows null gameTime across distinct collectedAt timestamps
  store.saveSnapshot({
    serverKind: 'main',
    mode: 'world',
    season: '2026-12',
    collectedAt: '2026-01-01T00:00:00.000Z',
    gameTime: null,
    entries: [{userId: 'u1', username: 'M1', rank: 1, score: 500_000}],
  });
  store.saveSnapshot({
    serverKind: 'main',
    mode: 'world',
    season: '2026-12',
    collectedAt: '2026-01-01T01:00:00.000Z',
    gameTime: null,
    entries: [{userId: 'u1', username: 'M1', rank: 1, score: 536_000}],
  });

  // AlertStore pruning must NOT touch leaderboard_snapshots
  alertStore.pruneOldData({now: new Date('2026-12-08T00:00:00.000Z')});

  const seasonList = store.listSeasons('season', 'world');
  assert.equal(seasonList.length, 1);
  assert.equal(seasonList[0].sampleCount, 1);

  const mainRows = store.getSnapshotRows({serverKind: 'main', mode: 'world', season: '2026-12'});
  assert.equal(mainRows.length, 2);

  snapshotStore.close();
});

test('computePlayerRateSeries handles tick & time rates, skips duplicate/non-increasing ticks/timestamps, and avoids NaN/Infinity', () => {
  const points = [
    {collectedAt: '2026-12-06T00:00:00.000Z', gameTime: 1000, score: 1000},
    {collectedAt: '2026-12-06T00:00:00.000Z', gameTime: 1000, score: 1100}, // duplicate timestamp & tick
    {collectedAt: '2026-12-06T00:30:00.000Z', gameTime: 950, score: 1300},  // backwards tick, +300/0.5h = 600/h
    {collectedAt: '2026-12-06T01:00:00.000Z', gameTime: 1200, score: 1400}, // +400 / 200 ticks = 2/t; +100 / 0.5h = 200/h
    {collectedAt: '2026-12-06T02:00:00.000Z', gameTime: 1500, score: 2300}, // +900 / 300 ticks = 3/t; +900 / 1h = 900/h
  ];

  const series = computePlayerRateSeries(points);
  assert.equal(series[0].ratePerTick, null);
  assert.equal(series[0].ratePerHour, null);

  // Backwards tick point has null ratePerTick, valid ratePerHour
  const backwards = series.find(p => p.gameTime === 950);
  assert.equal(backwards.ratePerTick, null);
  assert.equal(backwards.ratePerHour, 600);

  const pt1200 = series.find(p => p.gameTime === 1200);
  assert.equal(pt1200.ratePerTick, 2);
  assert.equal(pt1200.ratePerHour, 200);

  const pt1500 = series.find(p => p.gameTime === 1500);
  assert.equal(pt1500.ratePerTick, 3);
  assert.equal(pt1500.ratePerHour, 900);
  assert.equal(pt1500.ratePerDay, 21_600);

  for (const pt of series) {
    for (const val of [pt.ratePerTick, pt.ratePerHour, pt.ratePerDay]) {
      if (val !== null) assert.ok(Number.isFinite(val));
    }
  }
});

test('buildLeaderboardRacePayload computes season tick/hour averages, main hour/day averages, deltaFromMe, and defaultPlayers', () => {
  const baseMs = Date.parse('2026-12-06T00:00:00.000Z');
  const players = [
    {userId: 'u1', username: 'P1', rank: 1, base: 10_000_000, step: 40_000},
    {userId: 'u2', username: 'P2', rank: 2, base: 9_000_000, step: 30_000},
    {userId: 'u3', username: 'P3', rank: 3, base: 8_000_000, step: 25_000},
    {userId: 'u4', username: 'P4', rank: 4, base: 7_000_000, step: 20_000},
    {userId: 'u5', username: 'P5', rank: 5, base: 6_000_000, step: 15_000},
    {userId: 'u6', username: 'TheLastPiece', rank: 9, base: 4_000_000, step: 18_000},
    {userId: 'u7', username: 'zkl2333', rank: 12, base: 3_000_000, step: 12_000},
  ];

  // Frames at t=0h, 18h, 23h, 24h (100 ticks per hour)
  const rows = [];
  for (const h of [0, 18, 23, 24]) {
    const collectedAt = new Date(baseMs + h * 3_600_000).toISOString();
    const gameTime = 100_000 + h * 100;
    for (const p of players) {
      rows.push({
        serverKind: 'season',
        mode: 'world',
        season: '2026-12',
        collectedAt,
        gameTime,
        userId: p.userId,
        username: p.username,
        rank: p.rank,
        score: p.base + h * p.step,
      });
    }
  }

  const seasonPayload = buildLeaderboardRacePayload(rows, {
    serverKind: 'season',
    mode: 'world',
    season: '2026-12',
    window: '6h',
    me: 'zkl2333',
  });

  assert.equal(seasonPayload.serverKind, 'season');
  assert.equal(seasonPayload.defaultUnit, 'per_tick');
  assert.deepEqual(seasonPayload.supportedUnits, ['per_tick', 'per_hour', 'score']);
  assert.deepEqual(seasonPayload.defaultPlayers, ['P1', 'P2', 'P3', 'P4', 'P5', 'TheLastPiece', 'zkl2333']);
  assert.equal(seasonPayload.series.length, 3);
  assert.equal(seasonPayload.series[0].ratePerTick.P1, 400);
  assert.equal(seasonPayload.series[0].ratePerHour.P1, 40_000);

  const p1 = seasonPayload.allPlayers.find(p => p.username === 'P1');
  const me = seasonPayload.allPlayers.find(p => p.username === 'zkl2333');
  assert.equal(p1.latestRatePerTick, 400);
  assert.equal(p1.latestRatePerHour, 40_000);
  assert.equal(p1.avg1h, 400);
  assert.equal(p1.avg6h, 400);
  assert.equal(p1.avg24h, 400);
  assert.equal(p1.gain24h, 24 * 40_000);
  assert.equal(p1.deltaFromMe, p1.score - me.score);
  assert.equal(me.isMe, true);

  // Main server mode uses per_hour default and no gameTime
  const mainRows = rows.map(r => ({...r, serverKind: 'main', mode: 'power', gameTime: null}));
  const mainPayload = buildLeaderboardRacePayload(mainRows, {
    serverKind: 'main',
    mode: 'power',
    season: '2026-12',
    window: '24h',
    me: 'zkl2333',
  });
  assert.equal(mainPayload.defaultUnit, 'per_hour');
  assert.deepEqual(mainPayload.supportedUnits, ['per_hour', 'per_day', 'score']);
  const mainP1 = mainPayload.allPlayers.find(p => p.username === 'P1');
  assert.equal(mainP1.latestRatePerTick, null);
  assert.equal(mainP1.latestRatePerHour, 40_000);
  assert.equal(mainP1.latestRatePerDay, 960_000);
  assert.equal(mainP1.avg24h, 40_000);
});

test('LeaderboardSampler season mode paginates <=20 entries, skips duplicate ticks, and records errors safely', async () => {
  const store = new LeaderboardStore(':memory:');
  const totalUsers = 45;
  const allEntries = Array.from({length: totalUsers}, (_, idx) => ({
    _id: `row-${idx}`,
    season: '2026-12',
    user: `u-${idx}`,
    score: 10_000_000 - idx * 50_000,
    rank: idx,
  }));

  let currentTick = 190_500;
  const api = {
    async get(endpoint, query = {}, options = {}) {
      if (endpoint === '/api/leaderboard/seasons') {
        assert.equal(options.shard, 'shardSeason');
        assert.equal('shard' in query, false);
        return {ok: 1, seasons: [{_id: '2026-12'}]};
      }
      if (endpoint === '/api/game/time') {
        assert.equal(query.shard, 'shardSeason');
        return {ok: 1, time: currentTick};
      }
      if (endpoint === '/api/leaderboard/list') {
        assert.equal(options.shard, 'shardSeason');
        assert.ok(query.limit <= 20);
        const slice = allEntries.slice(query.offset, query.offset + query.limit);
        const users = Object.fromEntries(slice.map((entry, i) => [entry.user, {_id: entry.user, username: `Player_${query.offset + i}`}]));
        return {ok: 1, count: totalUsers, list: slice, users};
      }
      throw new Error(`Unexpected ${endpoint}`);
    },
  };

  const sampler = new LeaderboardSampler({
    api,
    store,
    serverKind: 'season',
    logger: {error() {}},
  });

  const res1 = await sampler.sample();
  assert.equal(res1.season, '2026-12');
  assert.equal(res1.modes.world.count, 45);
  assert.equal(res1.modes.world.skippedDuplicateTick, false);

  // Same tick again -> skipped without pagination writes
  const res2 = await sampler.sample();
  assert.equal(res2.modes.world.skippedDuplicateTick, true);

  const rows = store.getSnapshotRows({serverKind: 'season', mode: 'world', season: '2026-12'});
  assert.equal(rows.length, 45);
  assert.equal(rows[0].rank, 1);

  const failingSampler = new LeaderboardSampler({
    api: {async get() { throw new Error('upstream 502'); }},
    store,
    serverKind: 'season',
    logger: {error() {}},
  });
  assert.equal(await failingSampler.sample(), null);
  assert.equal(failingSampler.getStatus().lastError, 'upstream 502');

  store.close();
});

test('LeaderboardSampler main mode fetches lightweight Top 20 + me window + watchPlayers for world and power', async () => {
  const store = new LeaderboardStore(':memory:');
  const calls = [];
  const api = {
    async get(endpoint, query = {}) {
      calls.push({endpoint, query});
      if (endpoint === '/api/leaderboard/seasons') {
        return {ok: 1, seasons: [{_id: '2026-12'}]};
      }
      if (endpoint === '/api/leaderboard/list') {
        if (query.offset === 0) {
          const list = Array.from({length: 20}, (_, i) => ({user: `top-${i}`, rank: i, score: 1_000_000 - i * 10_000}));
          const users = Object.fromEntries(list.map((e, i) => [e.user, {username: `Top_${i}`}]));
          return {ok: 1, count: 1600, list, users};
        }
        // Me window around rank 206 (0-indexed)
        const list = [
          {user: 'u-205', rank: 205, score: 160_000},
          {user: 'u-me', rank: 206, score: 158_000},
          {user: 'u-207', rank: 207, score: 155_000},
        ];
        const users = {
          'u-205': {username: 'NeighborBefore'},
          'u-me': {username: 'zkl2333'},
          'u-207': {username: 'NeighborAfter'},
        };
        return {ok: 1, count: 1600, list, users};
      }
      if (endpoint === '/api/leaderboard/find') {
        if (query.username === 'zkl2333') {
          return {ok: 1, user: 'u-me', rank: query.mode === 'world' ? 206 : 5, score: query.mode === 'world' ? 158_000 : 880_000, season: '2026-12'};
        }
        if (query.username === 'FriendOne') {
          return {ok: 1, user: 'u-friend', rank: 42, score: 500_000, season: '2026-12'};
        }
        throw new Error('Screeps API 200: user not found');
      }
      throw new Error(`Unexpected ${endpoint}`);
    },
  };

  const sampler = new LeaderboardSampler({
    api,
    store,
    serverKind: 'main',
    defaultMe: 'zkl2333',
    watchPlayers: ['Top_0', 'FriendOne', 'MissingUser'],
    logger: {error() {}, warn() {}},
  });

  const res = await sampler.sample();
  assert.equal(res.season, '2026-12');
  assert.ok(res.modes.world.count >= 24); // Top 20 + me window + FriendOne
  assert.ok(res.modes.power.count >= 21); // Top 20 (me inside top 20) + FriendOne

  const worldRows = store.getSnapshotRows({serverKind: 'main', mode: 'world', season: '2026-12'});
  assert.equal(worldRows.find(r => r.username === 'zkl2333').rank, 207);
  assert.equal(worldRows.find(r => r.username === 'FriendOne').rank, 43);

  // Confirm we only fetched 1 seasons call + 2 modes lightweight GETs (<< 15 calls total)
  assert.ok(calls.length <= 10, `Expected lightweight GET count, got ${calls.length}`);
  assert.equal(calls.filter(c => c.endpoint === '/api/leaderboard/seasons').length, 1);

  store.close();
});

test('GET /api/leaderboard/race validates params, enforces 60s refresh cooldown, and returns payload', async () => {
  const store = new LeaderboardStore(':memory:');
  store.saveSnapshot({
    serverKind: 'season',
    mode: 'world',
    season: '2026-12',
    collectedAt: '2026-12-07T00:00:00.000Z',
    gameTime: 10_000,
    entries: [
      {userId: 'u1', username: 'Kalgen', rank: 1, score: 15_000_000},
      {userId: 'u2', username: 'zkl2333', rank: 2, score: 9_000_000},
    ],
  });
  store.saveSnapshot({
    serverKind: 'season',
    mode: 'world',
    season: '2026-12',
    collectedAt: '2026-12-07T00:10:00.000Z',
    gameTime: 10_200,
    entries: [
      {userId: 'u1', username: 'Kalgen', rank: 1, score: 15_080_000},
      {userId: 'u2', username: 'zkl2333', rank: 2, score: 9_020_000},
    ],
  });

  let refreshCalls = 0;
  let nowMs = Date.parse('2026-12-07T00:20:00.000Z');
  const sampler = new LeaderboardSampler({
    api: {
      async get(endpoint) {
        if (endpoint === '/api/leaderboard/seasons') return {ok: 1, seasons: [{_id: '2026-12'}]};
        if (endpoint === '/api/game/time') return {ok: 1, time: 10_400};
        if (endpoint === '/api/leaderboard/list') {
          refreshCalls++;
          return {
            ok: 1,
            count: 2,
            list: [
              {user: 'u1', rank: 0, score: 15_160_000},
              {user: 'u2', rank: 1, score: 9_040_000},
            ],
            users: {u1: {username: 'Kalgen'}, u2: {username: 'zkl2333'}},
          };
        }
        throw new Error(`Unexpected ${endpoint}`);
      },
    },
    store,
    serverKind: 'season',
    now: () => nowMs,
    refreshCooldownMs: 60_000,
  });

  const service = new LeaderboardService({
    store,
    sampler,
    serverKind: 'season',
    getDefaultMe: () => 'zkl2333',
  });

  const server = createHttpServer({
    publicDir: new URL('../public/', import.meta.url),
    publicConfig: {serverName: 'season', serverUrl: 'https://screeps.com/season', defaultShard: 'shardSeason'},
    dashboard: {collectOverview: async () => ({}), collectRoom: async () => ({})},
    store: {getRoomHistory: () => []},
    leaderboard: service,
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    assert.equal((await fetch(`${base}/api/leaderboard/race`, {method: 'POST'})).status, 405);
    assert.equal((await fetch(`${base}/api/leaderboard/race?window=99h`)).status, 400);
    assert.equal((await fetch(`${base}/api/leaderboard/race?mode=power`)).status, 400);
    assert.equal((await fetch(`${base}/api/leaderboard/race?season=bad/season`)).status, 400);

    const res1 = await fetch(`${base}/api/leaderboard/race?window=24h`);
    assert.equal(res1.status, 200);
    const body1 = await res1.json();
    assert.equal(body1.ok, true);
    assert.equal(body1.serverKind, 'season');
    assert.equal(body1.me, 'zkl2333');
    assert.equal(body1.series.length, 2);
    assert.equal(body1.allPlayers[0].latestRatePerTick, 400);

    // First refresh=1 triggers sample
    const r1 = await fetch(`${base}/api/leaderboard/race?refresh=1`).then(r => r.json());
    assert.equal(r1.refreshThrottled, false);
    assert.equal(refreshCalls, 1);
    assert.equal(r1.series.length, 3);

    // Second refresh=1 within 60s is throttled
    nowMs += 10_000;
    const r2 = await fetch(`${base}/api/leaderboard/race?refresh=1`).then(r => r.json());
    assert.equal(r2.refreshThrottled, true);
    assert.equal(refreshCalls, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
  }
});

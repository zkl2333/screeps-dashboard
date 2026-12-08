import test from 'node:test';
import assert from 'node:assert/strict';
import {computeGclProgress, classifyResource} from '../frontend/lib/format.js';
import {
  aggregateResources,
  computeEmpireKpis,
  evaluateRoomAlertState,
  filterRooms,
  getActiveShards,
  groupAlertsWithRepeatCount,
} from '../frontend/lib/selectors.js';
import {
  assignPlayerColors,
  buildChartRows,
  formatDeltaScore,
  formatRaceScore,
  formatRaceValue,
  mergeSelectedPlayers,
  resolveServerKind,
  sortLeaderboardPlayers,
} from '../frontend/lib/leaderboard-helpers.js';

test('computeGclProgress calculates level and bounded progress percentage', () => {
  assert.equal(computeGclProgress(0).level, 1);
  assert.equal(computeGclProgress(0).progressPercent, 0);

  const lvl2 = computeGclProgress(1_000_000);
  assert.equal(lvl2.level, 2);
  assert.equal(lvl2.progressPercent, 0);

  const mid = computeGclProgress(11_140_000);
  assert.ok(mid.level >= 3);
  assert.ok(mid.progressPercent >= 0 && mid.progressPercent <= 100);
});

test('filterRooms filters by shard, status, and keyword query', () => {
  const rooms = [
    {name: 'E43N29', shard: 'shard2', rcl: 8, storedEnergy: 100_000, hostileCreeps: 0, incomingNukes: {count: 0}, towerCount: 6, towerMinEnergy: 800, mineral: {type: 'L'}},
    {name: 'E48N32', shard: 'shardX', rcl: 7, storedEnergy: 20_000, progressTotal: 1_000_000, hostileCreeps: 0, incomingNukes: {count: 0}, towerCount: 3, towerMinEnergy: 900, mineral: {type: 'O'}},
    {name: 'E49N32', shard: 'shardX', rcl: 5, storedEnergy: 50_000, progressTotal: 500_000, hostileCreeps: 2, incomingNukes: {count: 1}, towerCount: 2, towerMinEnergy: 100, mineral: {type: 'H'}},
  ];

  assert.equal(filterRooms(rooms, {shard: 'shardX'}).length, 2);
  assert.deepEqual(filterRooms(rooms, {status: 'alert'}).map(r => r.name), ['E49N32']);
  assert.deepEqual(filterRooms(rooms, {status: 'low_energy'}).map(r => r.name), ['E48N32', 'E49N32']);
  assert.deepEqual(filterRooms(rooms, {status: 'upgrading'}).map(r => r.name), ['E48N32', 'E49N32']);
  assert.deepEqual(filterRooms(rooms, {query: 'e43'}).map(r => r.name), ['E43N29']);
  assert.deepEqual(evaluateRoomAlertState(rooms[2]).severity, 'alert');
});

test('aggregateResources groups across rooms and classifies tiers', () => {
  assert.equal(classifyResource('energy'), 'energy');
  assert.equal(classifyResource('H'), 'base');
  assert.equal(classifyResource('OH'), 't1');
  assert.equal(classifyResource('GH2O'), 't2');
  assert.equal(classifyResource('XKHO2'), 't3');

  const agg = aggregateResources([
    {name: 'E1N1', shard: 'shard2', resources: {energy: 50_000, H: 1000, XKHO2: 500}},
    {name: 'E2N2', shard: 'shard2', resources: {energy: 30_000, H: 2000}},
    {name: 'E3N3', shard: 'shard3', resources: {energy: 40_000}},
  ], 'shard2');

  const energy = agg.find(x => x.symbol === 'energy');
  assert.equal(energy.total, 80_000);
  assert.equal(energy.rooms.length, 2);
  assert.equal(agg.find(x => x.symbol === 'H').total, 3000);
});

test('computeEmpireKpis and getActiveShards aggregate overview, heartbeats and alerts', () => {
  const overview = {
    account: {gcl: 1_000_000, money: 500_000, cpu: 50},
    shards: ['shard2'],
    rooms: [
      {name: 'E1N1', shard: 'shard2', creeps: 10, hostileCreeps: 1, storageEnergy: 40_000, terminalEnergy: 10_000, storedEnergy: 52_000, incomingNukes: {count: 1}},
    ],
  };
  const heartbeats = [
    {shard: 'shard2', state: 'healthy', lastCpuUsed: 32.5, lastCpuLimit: 50, lastCpuBucket: 8000},
    {shard: 'shardX', state: 'down', lastCpuUsed: 0, lastCpuLimit: 20, lastCpuBucket: 1200},
  ];
  const summary = {unackedTotal: 3, unackedByLevel: {critical: 1, warning: 2, info: 0, audit: 0}};

  assert.deepEqual(getActiveShards(overview, heartbeats), ['shard2', 'shardX']);
  const kpis = computeEmpireKpis(overview, heartbeats, summary, 'all');
  assert.equal(kpis.roomCount, 1);
  assert.equal(kpis.totalStorageTerminalEnergy, 50_000);
  assert.equal(kpis.hostileRooms, 1);
  assert.equal(kpis.incomingNukeCount, 1);
  assert.equal(kpis.downShards, 1);
  assert.equal(kpis.minBucket, 1200);
  assert.equal(kpis.unackedTotal, 3);
});

test('groupAlertsWithRepeatCount counts identical dedupe keys', () => {
  const grouped = groupAlertsWithRepeatCount([
    {id: 1, dedupeKey: 'defense:E1N1'},
    {id: 2, dedupeKey: 'defense:E1N1'},
    {id: 3, dedupeKey: 'nuke:E2N2'},
  ]);
  assert.equal(grouped[0].repeatCount, 2);
  assert.equal(grouped[1].repeatCount, 2);
  assert.equal(grouped[2].repeatCount, 1);
});

test('leaderboard-helpers resolve serverKind, format rates/deltas, merge selections, and sort players', () => {
  assert.equal(resolveServerKind({serverName: 'season', serverUrl: 'https://screeps.com'}), 'season');
  assert.equal(resolveServerKind({serverName: 'custom', serverUrl: 'https://screeps.com/season'}), 'season');
  assert.equal(resolveServerKind({serverName: 'main', serverUrl: 'https://screeps.com', defaultShard: 'shard2'}), 'main');

  assert.equal(formatRaceValue(401.1429, 'per_tick'), '+401.1429/t');
  assert.equal(formatRaceValue(120, 'per_tick'), '+120/t');
  assert.equal(formatRaceValue(null, 'per_tick'), '待下帧');
  assert.equal(formatRaceValue(25_400, 'per_hour'), '+25.40k/h');
  assert.equal(formatRaceScore(17_510_000), '17.51M');
  assert.equal(formatDeltaScore(5_920_000), '+5.92M');
  assert.equal(formatDeltaScore(-1_200_000), '-1.20M');

  const colors = assignPlayerColors(['Kalgen', 'zkl2333'], 'zkl2333');
  assert.equal(colors.get('zkl2333'), '#f59e0b');
  assert.notEqual(colors.get('Kalgen'), '#f59e0b');

  const merged = mergeSelectedPlayers({
    savedList: ['Kalgen', 'MissingPlayer'],
    defaultPlayers: ['Kalgen', 'zkl2333'],
    allPlayers: [{username: 'Kalgen'}, {username: 'zkl2333'}],
  });
  assert.deepEqual(merged, ['Kalgen']);

  const sorted = sortLeaderboardPlayers([
    {rank: 2, username: 'B', score: 100, latestRatePerTick: 10, avgRates: {per_tick: {h1: 10, h6: 10, h24: 10}}, gain24h: 100},
    {rank: 1, username: 'A', score: 200, latestRatePerTick: null, avgRates: {per_tick: {h1: null, h6: null, h24: null}}, gain24h: null},
  ], {sortKey: 'latestRate', sortDir: 'desc', unit: 'per_tick'});
  assert.equal(sorted[0].username, 'B');

  const rows = buildChartRows([
    {collectedAt: '2026-12-07T01:15:00.000Z', gameTime: 154335, ratePerTick: {Kalgen: 401.1}, scores: {Kalgen: 17510000}},
  ], {unit: 'per_tick', windowId: '24h'});
  assert.equal(rows[0].values.Kalgen, 401.1);
});

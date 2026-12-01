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

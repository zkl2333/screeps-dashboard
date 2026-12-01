import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeRoom} from '../src/room-summary.js';

const USER_ID = 'user-1';
const objects = [
  {type: 'controller', user: USER_ID, level: 4, progress: 1234, progressTotal: 45000, downgradeTime: 9999},
  {type: 'spawn', user: USER_ID, name: 'Spawn1', store: {energy: 200}, storeCapacityResource: {energy: 300}, spawning: {name: 'H_1', needTime: 9, spawnTime: 100}},
  {type: 'extension', user: USER_ID, store: {energy: 50}, storeCapacityResource: {energy: 50}},
  {type: 'storage', user: USER_ID, store: {energy: 12000, H: 500}},
  {type: 'container', store: {energy: 800}},
  {type: 'creep', user: USER_ID, name: 'H_1'},
  {type: 'creep', user: 'enemy', name: 'bad'},
  {type: 'constructionSite', user: USER_ID, structureType: 'road', progress: 20, progressTotal: 300},
  {type: 'source'},
  {type: 'source'},
];

test('summarizes a room using only generic game objects', () => {
  assert.deepEqual(summarizeRoom('E1N1', objects, USER_ID, 90), {
    name: 'E1N1',
    owned: true,
    rcl: 4,
    progress: 1234,
    progressTotal: 45000,
    progressPercent: 2.74,
    downgradeTime: 9999,
    ticksToDowngrade: 9909,
    safeMode: 0,
    safeModeAvailable: 0,
    energyAvailable: 250,
    energyCapacity: 350,
    storedEnergy: 12800,
    storageEnergy: 12000,
    terminalEnergy: 0,
    creeps: 1,
    hostileCreeps: 1,
    sources: 2,
    constructionSites: 1,
    spawns: [{name: 'Spawn1', spawning: 'H_1', remainingTicks: 10}],
    resources: {energy: 12000, H: 500},
    structures: {spawn: 1, extension: 1, storage: 1, container: 1},
    towerCount: 0,
    towerMinEnergy: null,
    towerTotalEnergy: 0,
    rampartCount: 0,
    minRampartHits: null,
    constructedWallCount: 0,
    minWallHits: null,
    mineral: null,
    incomingNukes: {count: 0, minLandingTicks: null},
    labs: [],
    hostilePower: {count: 1, attack: 0, ranged: 0, heal: 0, work: 0},
    nuker: null,
    factory: null,
    mapObjects: {
      spawns: [],
      towers: [],
      storage: null,
      terminal: null,
      labs: [],
      factory: null,
      nuker: null,
      powerSpawn: null,
      observer: null,
      extractor: null,
      links: [],
      containers: [],
      extensions: [],
      ramparts: [],
      walls: [],
      roads: [],
      sources: [],
      mineral: null,
      controller: null,
      ownCreeps: [],
      hostileCreeps: [],
      nukes: [],
    },
  });
});

test('uses official controller level totals when room objects omit progressTotal', () => {
  const summary = summarizeRoom('E2N2', [{type: 'controller', user: USER_ID, level: 3, progress: 6750}], USER_ID, 0);
  assert.equal(summary.progressTotal, 135000);
  assert.equal(summary.progressPercent, 5);
});

test('handles neutral rooms without a controller owner', () => {
  const summary = summarizeRoom('E2N2', [{type: 'controller', level: 0}, {type: 'source'}], USER_ID, 0);
  assert.equal(summary.owned, false);
  assert.equal(summary.rcl, 0);
  assert.equal(summary.energyCapacity, 0);
  assert.equal(summary.ticksToDowngrade, null);
  assert.equal(summary.safeMode, 0);
});

test('reports downgrade countdown and safe mode windows relative to game time', () => {
  const summary = summarizeRoom('E3N3', [
    {type: 'controller', user: USER_ID, level: 8, downgradeTime: 5000, safeMode: 8000, safeModeAvailable: 2},
  ], USER_ID, 3000);
  assert.equal(summary.ticksToDowngrade, 2000);
  assert.equal(summary.safeMode, 5000);
  assert.equal(summary.safeModeAvailable, 2);

  const expired = summarizeRoom('E3N3', [
    {type: 'controller', user: USER_ID, level: 8, downgradeTime: 1000, safeMode: 2000},
  ], USER_ID, 3000);
  assert.equal(expired.ticksToDowngrade, 0);
  assert.equal(expired.safeMode, 0);
});

test('summarizes own towers and ignores hostile towers', () => {
  const summary = summarizeRoom('E4N4', [
    {type: 'controller', user: USER_ID, level: 5},
    {type: 'tower', user: USER_ID, store: {energy: 400}, storeCapacityResource: {energy: 1000}},
    {type: 'tower', user: USER_ID, store: {energy: 150}, storeCapacityResource: {energy: 1000}},
    {type: 'tower', user: 'enemy', store: {energy: 900}, storeCapacityResource: {energy: 1000}},
  ], USER_ID, 0);
  assert.equal(summary.towerCount, 2);
  assert.equal(summary.towerMinEnergy, 150);
  assert.equal(summary.towerTotalEnergy, 550);
});

test('reports null tower minimum when the room has no own towers', () => {
  const summary = summarizeRoom('E4N4', [
    {type: 'controller', user: USER_ID, level: 2},
    {type: 'tower', user: 'enemy', store: {energy: 900}},
  ], USER_ID, 0);
  assert.equal(summary.towerCount, 0);
  assert.equal(summary.towerMinEnergy, null);
  assert.equal(summary.towerTotalEnergy, 0);
});

test('tracks weakest own rampart and constructed wall hits', () => {
  const summary = summarizeRoom('E5N5', [
    {type: 'controller', user: USER_ID, level: 6},
    {type: 'rampart', user: USER_ID, hits: 5_000_000},
    {type: 'rampart', user: USER_ID, hits: 120_000},
    {type: 'rampart', user: 'enemy', hits: 10},
    {type: 'constructedWall', user: USER_ID, hits: 300_000},
    {type: 'constructedWall', user: USER_ID, hits: 80_000},
  ], USER_ID, 0);
  assert.equal(summary.rampartCount, 2);
  assert.equal(summary.minRampartHits, 120_000);
  assert.equal(summary.constructedWallCount, 2);
  assert.equal(summary.minWallHits, 80_000);
});

test('reports null wall minima when no own fortifications exist', () => {
  const summary = summarizeRoom('E5N5', [{type: 'controller', user: USER_ID, level: 1}], USER_ID, 0);
  assert.equal(summary.rampartCount, 0);
  assert.equal(summary.minRampartHits, null);
  assert.equal(summary.constructedWallCount, 0);
  assert.equal(summary.minWallHits, null);
});

test('tracks incoming nukes with earliest landing ticks', () => {
  const summary = summarizeRoom('E6N6', [
    {type: 'controller', user: USER_ID, level: 7},
    {type: 'nuke', landTime: 10_500},
    {type: 'nuke', landTime: 9_800},
  ], USER_ID, 9_000);
  assert.deepEqual(summary.incomingNukes, {count: 2, minLandingTicks: 800});
});

test('reports zero nukes with null landing window when skies are clear', () => {
  const summary = summarizeRoom('E6N6', [{type: 'controller', user: USER_ID, level: 7}], USER_ID, 9_000);
  assert.deepEqual(summary.incomingNukes, {count: 0, minLandingTicks: null});
});

test('aggregates hostile body parts into combat power profile', () => {
  const summary = summarizeRoom('E7N7', [
    {type: 'controller', user: USER_ID, level: 8},
    {type: 'creep', user: 'enemy', body: [
      {type: 'attack', hits: 100},
      {type: 'attack', hits: 100},
      {type: 'ranged_attack', hits: 100},
      {type: 'heal', hits: 0},
      {type: 'move', hits: 100},
    ]},
    {type: 'creep', user: 'enemy2', body: [
      {type: 'work', hits: 100},
      {type: 'heal', hits: 100},
    ]},
    {type: 'creep', user: USER_ID, body: [{type: 'attack', hits: 100}]},
  ], USER_ID, 0);
  assert.deepEqual(summary.hostilePower, {count: 2, attack: 2, ranged: 1, heal: 1, work: 1});
});

test('summarizes own labs, mineral, nuker and factory', () => {
  const summary = summarizeRoom('E8N8', [
    {type: 'controller', user: USER_ID, level: 8},
    {type: 'mineral', mineralType: 'U', mineralAmount: 84_000},
    {type: 'lab', user: USER_ID, mineralType: 'H', mineralAmount: 3000, store: {energy: 1800}, cooldown: 4},
    {type: 'lab', user: USER_ID, store: {energy: 0}, cooldown: 0},
    {type: 'lab', user: 'enemy', mineralType: 'O', mineralAmount: 100, store: {energy: 500}},
    {type: 'nuker', user: USER_ID, store: {energy: 250_000, G: 40_000}, cooldown: 12_000},
    {type: 'factory', user: USER_ID, level: 3, cooldown: 7},
  ], USER_ID, 0);
  assert.deepEqual(summary.mineral, {type: 'U', amount: 84_000});
  assert.deepEqual(summary.labs, [
    {mineralType: 'H', mineralAmount: 3000, energy: 1800, cooldown: 4},
    {mineralType: null, mineralAmount: 0, energy: 0, cooldown: 0},
  ]);
  assert.deepEqual(summary.nuker, {energy: 250_000, ghodium: 40_000, cooldown: 12_000});
  assert.deepEqual(summary.factory, {level: 3, cooldown: 7});
});

test('splits storage and terminal energy while keeping combined stored energy', () => {
  const summary = summarizeRoom('E9N9', [
    {type: 'controller', user: USER_ID, level: 6},
    {type: 'storage', user: USER_ID, store: {energy: 50_000}},
    {type: 'terminal', user: USER_ID, store: {energy: 20_000, K: 100}},
    {type: 'container', store: {energy: 1_500}},
  ], USER_ID, 0);
  assert.equal(summary.storageEnergy, 50_000);
  assert.equal(summary.terminalEnergy, 20_000);
  assert.equal(summary.storedEnergy, 71_500);
});

test('extracts compact mapObjects real coordinates with ownership filtering', () => {
  const summary = summarizeRoom('E10N10', [
    {type: 'controller', user: USER_ID, x: 10, y: 12, level: 8},
    {type: 'spawn', user: USER_ID, x: 25, y: 25, name: 'Spawn1'},
    {type: 'spawn', user: 'enemy', x: 5, y: 5, name: 'EnemySpawn'},
    {type: 'tower', user: USER_ID, x: 24, y: 25},
    {type: 'tower', user: 'enemy', x: 6, y: 6},
    {type: 'storage', user: USER_ID, x: 26, y: 26},
    {type: 'terminal', user: USER_ID, x: 27, y: 26},
    {type: 'lab', user: USER_ID, x: 28, y: 28},
    {type: 'lab', user: 'enemy', x: 8, y: 8},
    {type: 'factory', user: USER_ID, x: 26, y: 27},
    {type: 'nuker', user: USER_ID, x: 25, y: 28},
    {type: 'powerSpawn', user: USER_ID, x: 24, y: 28},
    {type: 'observer', user: USER_ID, x: 23, y: 28},
    {type: 'extractor', user: USER_ID, x: 40, y: 40},
    {type: 'link', user: USER_ID, x: 25, y: 26},
    {type: 'link', user: 'enemy', x: 7, y: 7},
    {type: 'container', x: 11, y: 12},
    {type: 'extension', user: USER_ID, x: 22, y: 22},
    {type: 'extension', user: 'enemy', x: 9, y: 9},
    {type: 'rampart', user: USER_ID, x: 20, y: 20, hits: 1_000_000},
    {type: 'rampart', user: 'enemy', x: 4, y: 4, hits: 500_000},
    {type: 'constructedWall', x: 19, y: 20},
    {type: 'road', x: 21, y: 21},
    {type: 'source', x: 14, y: 15},
    {type: 'mineral', x: 40, y: 40, mineralType: 'X'},
    {type: 'creep', user: USER_ID, x: 25, y: 24, name: 'HM_Worker_1'},
    {type: 'creep', user: 'enemy-1', x: 12, y: 13},
    {type: 'creep', user: '2', x: 13, y: 14},
    {type: 'nuke', x: 26, y: 26, landTime: 12345},
  ], USER_ID, 1000, {'enemy-1': {username: 'EnemyPlayer'}});

  assert.deepEqual(summary.mapObjects, {
    spawns: [[25, 25]],
    towers: [[24, 25]],
    storage: [26, 26],
    terminal: [27, 26],
    labs: [[28, 28]],
    factory: [26, 27],
    nuker: [25, 28],
    powerSpawn: [24, 28],
    observer: [23, 28],
    extractor: [40, 40],
    links: [[25, 26]],
    containers: [[11, 12]],
    extensions: [[22, 22]],
    ramparts: [[20, 20]],
    walls: [[19, 20]],
    roads: [[21, 21]],
    sources: [[14, 15]],
    mineral: [40, 40, 'X'],
    controller: [10, 12],
    ownCreeps: [[25, 24, 'HM_Worker_1']],
    hostileCreeps: [[12, 13, 'EnemyPlayer'], [13, 14, 'Invader']],
    nukes: [[26, 26, 12345]],
  });
});

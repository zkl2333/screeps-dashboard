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
    energyAvailable: 250,
    energyCapacity: 350,
    storedEnergy: 12800,
    creeps: 1,
    hostileCreeps: 1,
    sources: 2,
    constructionSites: 1,
    spawns: [{name: 'Spawn1', spawning: 'H_1', remainingTicks: 10}],
    resources: {energy: 12000, H: 500},
    structures: {spawn: 1, extension: 1, storage: 1, container: 1},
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
});

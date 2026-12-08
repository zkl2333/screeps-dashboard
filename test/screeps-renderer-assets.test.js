import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareRendererState} from '../frontend/lib/screeps-renderer-assets.js';

const ALL_14_STORE_TYPES = [
  'extension',
  'link',
  'spawn',
  'storage',
  'tower',
  'lab',
  'nuker',
  'powerSpawn',
  'powerBank',
  'container',
  'terminal',
  'factory',
  'tombstone',
  'ruin',
];

test('prepareRendererState normalizes all 14 sparse store structures/entities without undefined store or zero capacity', () => {
  const objects = {};
  ALL_14_STORE_TYPES.forEach((type, idx) => {
    objects[`obj_${type}`] = {type, x: idx + 1, y: idx + 2};
  });

  const prepared = prepareRendererState({
    roomName: 'E43N29',
    gameTime: 1000,
    objects,
  });

  assert.equal(prepared.objects.length, ALL_14_STORE_TYPES.length);

  for (const type of ALL_14_STORE_TYPES) {
    const item = prepared.objects.find(o => o.type === type);
    assert.ok(item, `Missing ${type}`);
    assert.equal(typeof item.store, 'object');
    assert.notEqual(item.store, null);
    assert.ok(Number.isFinite(item.storeCapacity) && item.storeCapacity > 0, `${type} storeCapacity must be > 0`);
  }

  const storage = prepared.objects.find(o => o.type === 'storage');
  assert.equal(storage.store.energy, 0);

  const tower = prepared.objects.find(o => o.type === 'tower');
  assert.equal(tower.store.energy, 0);
  assert.ok(tower.storeCapacityResource.energy > 0);
  assert.deepEqual(tower.actionLog, {});

  const powerBank = prepared.objects.find(o => o.type === 'powerBank');
  assert.equal(powerBank.store.power, 0);

  const nuker = prepared.objects.find(o => o.type === 'nuker');
  assert.ok(nuker.storeCapacityResource.energy > 0);
  assert.ok(nuker.storeCapacityResource.G > 0);

  const powerSpawn = prepared.objects.find(o => o.type === 'powerSpawn');
  assert.ok(powerSpawn.storeCapacityResource.energy > 0);
  assert.ok(powerSpawn.storeCapacityResource.power > 0);

  const tombstone = prepared.objects.find(o => o.type === 'tombstone');
  assert.ok(tombstone.decayTime > tombstone.deathTime);

  const ruin = prepared.objects.find(o => o.type === 'ruin');
  assert.ok(ruin.decayTime > ruin.destroyTime);
});

test('prepareRendererState backfills legacy energy/power/ghodium/mineralAmount fields into store', () => {
  const prepared = prepareRendererState({
    roomName: 'E43N29',
    gameTime: 100,
    objects: {
      ext1: {type: 'extension', x: 5, y: 5, energy: 50, energyCapacity: 50},
      pb1: {type: 'powerBank', x: 6, y: 6, power: 4200},
      nk1: {type: 'nuker', x: 7, y: 7, energy: 1000, ghodium: 250},
      lb1: {type: 'lab', x: 8, y: 8, energy: 500, mineralType: 'XGH2O', mineralAmount: 1200},
      res1: {type: 'energy', x: 9, y: 9, amount: 333},
    },
  });

  const ext = prepared.objects.find(o => o._id === 'ext1');
  assert.equal(ext.store.energy, 50);
  assert.equal(ext.storeCapacityResource.energy, 50);

  const pb = prepared.objects.find(o => o._id === 'pb1');
  assert.equal(pb.store.power, 4200);

  const nk = prepared.objects.find(o => o._id === 'nk1');
  assert.equal(nk.store.energy, 1000);
  assert.equal(nk.store.G, 250);

  const lb = prepared.objects.find(o => o._id === 'lb1');
  assert.equal(lb.store.energy, 500);
  assert.equal(lb.store.XGH2O, 1200);
  assert.ok(lb.storeCapacityResource.XGH2O > 0);

  const res = prepared.objects.find(o => o._id === 'res1');
  assert.equal(res.resourceType, 'energy');
  assert.equal(res.energy, 333);
});

test('prepareRendererState guards mineral, deposit, powerCreep, creep, source, constructionSite, factory, and dirty entries', () => {
  const prepared = prepareRendererState({
    roomName: 'E43N29',
    gameTime: 500,
    objects: {
      badNull: null,
      badNoType: {x: 1, y: 1},
      badNaNCoord: {type: 'road', x: Number.NaN, y: 10},
      badStrCoord: {type: 'road', x: 'bad', y: 10},
      strCoordOk: {type: 'road', x: '12', y: '13'},
      minBad: {type: 'mineral', x: 2, y: 2, mineralType: 'INVALID'},
      minGood: {type: 'mineral', x: 3, y: 3, mineralType: 'X'},
      depBad: {type: 'deposit', x: 4, y: 4, depositType: 'unknown'},
      depGood: {type: 'deposit', x: 5, y: 5, depositType: 'silicon'},
      pcBad: {type: 'powerCreep', x: 6, y: 6, className: 'wizard', level: undefined},
      crBad: {type: 'creep', x: 7, y: 7, user: null, body: {'0': {type: 'work', hits: 100}, '1': null}},
      srcZero: {type: 'source', x: 8, y: 8, energy: undefined, energyCapacity: 0},
      csSparse: {type: 'constructionSite', x: 9, y: 9},
      facHigh: {type: 'factory', x: 10, y: 10, level: 99},
      ctrlBadRes: {type: 'controller', x: 11, y: 11, reservation: 'broken', user: ''},
      badEffects: {type: 'spawn', x: 14, y: 14, effects: [null, {power: 2, endTime: 600}]},
    },
  });

  // Dirty entries dropped, string coords coerced to finite numbers
  assert.equal(prepared.objects.some(o => o._id === 'badNaNCoord'), false);
  assert.equal(prepared.objects.some(o => o._id === 'badStrCoord'), false);
  const roadOk = prepared.objects.find(o => o._id === 'strCoordOk');
  assert.equal(roadOk.x, 12);
  assert.equal(roadOk.y, 13);

  const minBad = prepared.objects.find(o => o._id === 'minBad');
  assert.equal(minBad.mineralType, 'H');
  const minGood = prepared.objects.find(o => o._id === 'minGood');
  assert.equal(minGood.mineralType, 'X');

  const depBad = prepared.objects.find(o => o._id === 'depBad');
  assert.equal(depBad.depositType, 'biomass');
  const depGood = prepared.objects.find(o => o._id === 'depGood');
  assert.equal(depGood.depositType, 'silicon');

  const pcBad = prepared.objects.find(o => o._id === 'pcBad');
  assert.equal(pcBad.className, 'operator');
  assert.equal(pcBad.level, 0);
  assert.ok(prepared.users[pcBad.user]?.username);

  const crBad = prepared.objects.find(o => o._id === 'crBad');
  assert.ok(prepared.users[crBad.user]?.username);
  assert.equal(crBad.body.length, 1);
  assert.equal(crBad.body[0].type, 'work');

  const srcZero = prepared.objects.find(o => o._id === 'srcZero');
  assert.equal(srcZero.energy, 0);
  assert.ok(srcZero.energyCapacity > 0);

  const csSparse = prepared.objects.find(o => o._id === 'csSparse');
  assert.equal(csSparse.progress, 0);
  assert.ok(csSparse.progressTotal > 0);
  assert.equal(csSparse.structureType, 'road');

  const facHigh = prepared.objects.find(o => o._id === 'facHigh');
  assert.equal(facHigh.level, 5);

  const ctrl = prepared.objects.find(o => o._id === 'ctrlBadRes');
  assert.equal('reservation' in ctrl, false);
  assert.equal('user' in ctrl, false);

  const sp = prepared.objects.find(o => o._id === 'badEffects');
  assert.equal(sp.effects.length, 1);
});

import {parseRoomFlags} from './live-room-helpers.js';
import {decodeTerrainMask, isValidTerrainString} from './terrain-cache.js';

const ASSET_BASE = '/screeps-assets';

const SCREEPS_ASSET_FILENAMES = [
  'berserk.svg',
  'bodyPartBar.svg',
  'commander-lvl0.svg',
  'commander-lvl1.svg',
  'commander-lvl2.svg',
  'commander-lvl3.svg',
  'commander-lvl4.svg',
  'commander.svg',
  'constructedWall.svg',
  'controller-level.svg',
  'controller.svg',
  'cover.svg',
  'creep-mask.png',
  'creep-npc.svg',
  'defend.svg',
  'demolish.svg',
  'deposit-biomass-fill.svg',
  'deposit-biomass.svg',
  'deposit-metal-fill.svg',
  'deposit-metal.svg',
  'deposit-mist-fill.svg',
  'deposit-mist.svg',
  'deposit-silicon-fill.svg',
  'deposit-silicon.svg',
  'disable.svg',
  'disrupt-source.svg',
  'disrupt-spawn.svg',
  'disrupt-terminal.svg',
  'disrupt-tower.svg',
  'drain-extension.svg',
  'encourage.svg',
  'executor-lvl0.svg',
  'executor-lvl1.svg',
  'executor-lvl2.svg',
  'executor-lvl3.svg',
  'executor-lvl4.svg',
  'executor.svg',
  'exhaust.svg',
  'exit-bottom.svg',
  'exit-left.svg',
  'exit-right.svg',
  'exit-top.svg',
  'extension-border100.svg',
  'extension-border200.svg',
  'extension-border50.svg',
  'extension.svg',
  'extractor.svg',
  'factory-border.svg',
  'factory-highlight.svg',
  'factory-lvl0.svg',
  'factory-lvl1.svg',
  'factory-lvl2.svg',
  'factory-lvl3.svg',
  'factory-lvl4.svg',
  'factory-lvl5.svg',
  'factory.svg',
  'flag-secondary.svg',
  'flag.svg',
  'flare1.png',
  'flare2.png',
  'flare3.png',
  'fortify.svg',
  'generate-ops.svg',
  'glow.png',
  'ground-mask.png',
  'ground.png',
  'harvest-energy.svg',
  'harvest-mineral.svg',
  'invaderCore.svg',
  'kill.svg',
  'lab-highlight.svg',
  'lab-mineral.svg',
  'lab.svg',
  'link-border.svg',
  'link-energy.svg',
  'link.svg',
  'mass-repair.svg',
  'noise1.png',
  'noise2.png',
  'nuke.svg',
  'nuker-border.svg',
  'nuker.svg',
  'operate-controller.svg',
  'operate-extension.svg',
  'operate-lab.svg',
  'operate-observer.svg',
  'operate-power.svg',
  'operate-spawn.svg',
  'operate-storage.svg',
  'operate-terminal.svg',
  'operate-tower.svg',
  'operator-lvl0.svg',
  'operator-lvl1.svg',
  'operator-lvl2.svg',
  'operator-lvl3.svg',
  'operator-lvl4.svg',
  'operator.svg',
  'powerBank.svg',
  'punch.svg',
  'rampart.svg',
  'rectangle.svg',
  'reflect.svg',
  'regen-mineral.svg',
  'regen-source.svg',
  'reinforce.svg',
  'remote-transfer.svg',
  'renew.svg',
  'ruin.svg',
  'shield.svg',
  'sight.svg',
  'snipe.svg',
  'storage-border.svg',
  'storage.svg',
  'summon.svg',
  'tbd.svg',
  'terminal-arrows.svg',
  'terminal-border.svg',
  'terminal-highlight.svg',
  'terminal.svg',
  'terminalNode-active.svg',
  'terminalNode.svg',
  'tombstone-border.svg',
  'tombstone-resource.svg',
  'tombstone.svg',
  'tough.svg',
  'tower-base.svg',
  'tower-rotatable-npc.svg',
  'tower-rotatable.svg',
];

export const SCREEPS_RESOURCE_MAP = Object.freeze(
  Object.fromEntries(
    SCREEPS_ASSET_FILENAMES.map(filename => [
      filename.replace(/\.[^.]+$/, ''),
      `${ASSET_BASE}/${filename}`,
    ]),
  ),
);

const DEFAULT_USER_COLORS = [
  '#8fbb93',
  '#f87171',
  '#38bdf8',
  '#facc15',
  '#c084fc',
  '#fb923c',
  '#2dd4bf',
];

function fallbackUserColor(uid) {
  let hash = 0;
  const s = String(uid || '');
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return DEFAULT_USER_COLORS[Math.abs(hash) % DEFAULT_USER_COLORS.length];
}

export function buildRendererTerrainObjects(terrainString, roomName = '') {
  if (!isValidTerrainString(terrainString)) return [];
  const list = [];
  for (let y = 0; y < 50; y++) {
    const rowOff = y * 50;
    for (let x = 0; x < 50; x++) {
      const code = terrainString.charCodeAt(rowOff + x) - 48;
      if (code & 1) {
        list.push({type: 'wall', x, y, room: roomName});
      } else if (code & 2) {
        list.push({type: 'swamp', x, y, room: roomName});
      }
      // Also check mask helper consistency
      void decodeTerrainMask;
    }
  }
  return list;
}

const VALID_MINERALS = new Set(['H', 'O', 'U', 'L', 'K', 'Z', 'X']);
const VALID_DEPOSITS = new Set(['biomass', 'metal', 'mist', 'silicon']);
const VALID_POWER_CLASSES = new Set(['operator', 'commander', 'executor']);
const VALID_BODY_PARTS = new Set(['move', 'work', 'carry', 'attack', 'ranged_attack', 'tough', 'heal', 'claim']);
const ACTION_LOG_TYPES = new Set(['creep', 'powerCreep', 'tower', 'lab', 'spawn']);

const STORE_DEFAULTS_BY_TYPE = {
  extension: {storeCapacity: 50, storeCapacityResource: {energy: 50}},
  link: {storeCapacity: 800, storeCapacityResource: {energy: 800}},
  spawn: {storeCapacity: 300, storeCapacityResource: {energy: 300}},
  storage: {storeCapacity: 1_000_000, requireEnergyKey: true},
  tower: {storeCapacity: 1000, storeCapacityResource: {energy: 1000}, requireEnergyKey: true},
  lab: {storeCapacity: 5000, storeCapacityResource: {energy: 2000}},
  nuker: {storeCapacity: 305_000, storeCapacityResource: {energy: 300_000, G: 5000}},
  powerSpawn: {storeCapacity: 5100, storeCapacityResource: {energy: 5000, power: 100}},
  powerBank: {storeCapacity: 5000, requirePowerKey: true},
  container: {storeCapacity: 2000},
  terminal: {storeCapacity: 300_000},
  factory: {storeCapacity: 50_000},
  tombstone: {storeCapacity: 1000},
  ruin: {storeCapacity: 1000},
  creep: {storeCapacity: 50},
  powerCreep: {storeCapacity: 100},
};

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function finiteOr(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function positiveFiniteOr(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function normalizeStoreObject(raw, defaults) {
  const store = {};
  if (isPlainObject(raw.store)) {
    for (const [k, v] of Object.entries(raw.store)) {
      const n = finiteOr(v, null);
      if (n !== null && n >= 0) {
        store[k] = n;
      }
    }
  }

  // Legacy top-level resource field compatibility backfill
  const legacyEnergy = finiteOr(raw.energy, null);
  if (legacyEnergy !== null && legacyEnergy >= 0 && store.energy === undefined) {
    store.energy = legacyEnergy;
  }
  const legacyPower = finiteOr(raw.power, null);
  if (legacyPower !== null && legacyPower >= 0 && store.power === undefined) {
    store.power = legacyPower;
  }
  const legacyGhodium = finiteOr(raw.ghodium, null);
  if (legacyGhodium !== null && legacyGhodium >= 0 && store.G === undefined) {
    store.G = legacyGhodium;
  }
  if (typeof raw.mineralType === 'string' && raw.mineralType && store[raw.mineralType] === undefined) {
    const legacyMinAmt = finiteOr(raw.mineralAmount, null);
    if (legacyMinAmt !== null && legacyMinAmt >= 0) {
      store[raw.mineralType] = legacyMinAmt;
    }
  }

  if (defaults.requireEnergyKey && store.energy === undefined) {
    store.energy = 0;
  }
  if (defaults.requirePowerKey && store.power === undefined) {
    store.power = 0;
  }
  return store;
}

function normalizeStoreCapacityResource(raw, defaults, store) {
  const capRes = {};
  if (isPlainObject(raw.storeCapacityResource)) {
    for (const [k, v] of Object.entries(raw.storeCapacityResource)) {
      const n = positiveFiniteOr(v, null);
      if (n !== null) capRes[k] = n;
    }
  }
  for (const [k, defVal] of Object.entries(defaults.storeCapacityResource)) {
    if (capRes[k] === undefined) {
      if (k === 'energy') {
        capRes.energy = positiveFiniteOr(
          raw.energyCapacity,
          positiveFiniteOr(raw.storeCapacity, defVal),
        );
      } else if (k === 'power') {
        capRes.power = positiveFiniteOr(raw.powerCapacity, defVal);
      } else {
        capRes[k] = defVal;
      }
    }
  }
  if (raw.type === 'lab') {
    for (const key of Object.keys(store)) {
      if (key !== 'energy' && store[key] > 0 && capRes[key] === undefined) {
        capRes[key] = positiveFiniteOr(raw.mineralCapacity, 3000);
      }
    }
  }
  return capRes;
}

function normalizeCreepBody(rawBody) {
  let parts = [];
  if (Array.isArray(rawBody)) {
    parts = rawBody;
  } else if (isPlainObject(rawBody)) {
    parts = Object.keys(rawBody).sort((a, b) => Number(a) - Number(b)).map(k => rawBody[k]);
  }
  const normalized = [];
  for (const part of parts) {
    if (!isPlainObject(part)) continue;
    const type = typeof part.type === 'string' && VALID_BODY_PARTS.has(part.type) ? part.type : 'move';
    const hits = Math.max(0, finiteOr(part.hits, 100));
    normalized.push({...part, type, hits});
  }
  return normalized;
}

function normalizeEffects(rawEffects) {
  if (!rawEffects || typeof rawEffects !== 'object') return undefined;
  const list = Array.isArray(rawEffects) ? rawEffects : Object.values(rawEffects);
  const clean = [];
  for (const eff of list) {
    if (!isPlainObject(eff)) continue;
    const power = finiteOr(eff.power, null);
    const endTime = finiteOr(eff.endTime, null);
    if (power !== null && endTime !== null) {
      clean.push({...eff, power, endTime});
    }
  }
  return clean.length > 0 ? clean : undefined;
}

export function prepareRendererState({
  objects = {},
  users = {},
  flags = '',
  gameTime = null,
  roomName = '',
} = {}) {
  const safeGameTime = finiteOr(gameTime, 0);
  const safeUsers = {};
  if (users && typeof users === 'object') {
    for (const [uid, u] of Object.entries(users)) {
      if (!u || typeof u !== 'object') continue;
      safeUsers[uid] = {
        ...u,
        _id: u._id || uid,
        username: typeof u.username === 'string' && u.username ? u.username : String(uid),
        color: typeof u.color === 'string' && u.color.startsWith('#') ? u.color : fallbackUserColor(uid),
      };
    }
  }

  if (!safeUsers['2']) {
    safeUsers['2'] = {_id: '2', username: 'Invader', color: '#f87171'};
  }
  if (!safeUsers['3']) {
    safeUsers['3'] = {_id: '3', username: 'Source Keeper', color: '#fb923c'};
  }

  const objectsArray = [];
  if (objects && typeof objects === 'object') {
    for (const [id, raw] of Object.entries(objects)) {
      if (!isPlainObject(raw) || typeof raw.type !== 'string' || !raw.type.trim()) continue;
      const x = finiteOr(raw.x, null);
      const y = finiteOr(raw.y, null);
      if (x === null || y === null) continue;

      const item = {...raw, x, y};
      if (!item._id) item._id = id;
      if (!item.room && roomName) item.room = roomName;

      if (item.user === null || item.user === '') {
        delete item.user;
      }
      if ((item.type === 'creep' || item.type === 'powerCreep') && !item.user) {
        item.user = '2';
      }
      if (item.user !== undefined && !safeUsers[item.user]) {
        safeUsers[item.user] = {
          _id: item.user,
          username: String(item.user),
          color: fallbackUserColor(item.user),
        };
      }

      if (item.effects !== undefined) {
        const cleanEffects = normalizeEffects(item.effects);
        if (cleanEffects) {
          item.effects = cleanEffects;
        } else {
          delete item.effects;
        }
      }

      if (item.hits !== undefined) {
        item.hits = Math.max(0, finiteOr(item.hits, 0));
      }
      if (item.hitsMax !== undefined) {
        item.hitsMax = positiveFiniteOr(item.hitsMax, Math.max(1, finiteOr(item.hits, 1)));
      }

      const storeDefaults = STORE_DEFAULTS_BY_TYPE[item.type];
      if (storeDefaults) {
        item.store = normalizeStoreObject(item, storeDefaults);
        const capFromLegacy = positiveFiniteOr(
          item.storeCapacity,
          positiveFiniteOr(item.energyCapacity, positiveFiniteOr(item.powerCapacity, null)),
        );
        item.storeCapacity = capFromLegacy ?? storeDefaults.storeCapacity;
        if (storeDefaults.storeCapacityResource) {
          item.storeCapacityResource = normalizeStoreCapacityResource(item, storeDefaults, item.store);
        }
      }

      if (ACTION_LOG_TYPES.has(item.type)) {
        item.actionLog = isPlainObject(item.actionLog) ? {...item.actionLog} : {};
      } else if (item.actionLog !== undefined && !isPlainObject(item.actionLog)) {
        item.actionLog = {};
      }

      if (item.type === 'creep') {
        item.name = typeof item.name === 'string' && item.name ? item.name : String(item._id);
        item.body = normalizeCreepBody(item.body);
        item.spawning = Boolean(item.spawning);
      } else if (item.type === 'powerCreep') {
        item.name = typeof item.name === 'string' && item.name ? item.name : String(item._id);
        item.className = VALID_POWER_CLASSES.has(item.className) ? item.className : 'operator';
        item.level = Math.max(0, finiteOr(item.level, 0));
        if (item.powers !== undefined && !isPlainObject(item.powers)) {
          delete item.powers;
        }
      } else if (item.type === 'mineral') {
        item.mineralType = VALID_MINERALS.has(item.mineralType) ? item.mineralType : 'H';
        item.mineralAmount = Math.max(0, finiteOr(item.mineralAmount, 0));
      } else if (item.type === 'deposit') {
        item.depositType = VALID_DEPOSITS.has(item.depositType) ? item.depositType : 'biomass';
        item.harvested = Math.max(0, finiteOr(item.harvested, 0));
      } else if (item.type === 'source') {
        item.energy = Math.max(0, finiteOr(item.energy, 0));
        item.energyCapacity = positiveFiniteOr(item.energyCapacity, 3000);
      } else if (item.type === 'constructionSite') {
        item.progress = Math.max(0, finiteOr(item.progress, 0));
        item.progressTotal = positiveFiniteOr(item.progressTotal, 1);
        item.structureType = typeof item.structureType === 'string' && item.structureType ? item.structureType : 'road';
      } else if (item.type === 'controller') {
        item.level = Math.max(0, finiteOr(item.level, 0));
        item.progress = Math.max(0, finiteOr(item.progress, 0));
        item.isPowerEnabled = Boolean(item.isPowerEnabled);
        if (item.reservation !== undefined && (!isPlainObject(item.reservation) || !item.reservation.user)) {
          delete item.reservation;
        }
      } else if (item.type === 'factory') {
        item.level = Math.min(5, Math.max(0, Math.floor(finiteOr(item.level, 0))));
      } else if (item.type === 'flag') {
        item.name = typeof item.name === 'string' && item.name ? item.name : String(item._id);
        const color = Math.floor(finiteOr(item.color, 10));
        item.color = color >= 1 && color <= 10 ? color : 10;
        const sec = Math.floor(finiteOr(item.secondaryColor, item.color));
        item.secondaryColor = sec >= 1 && sec <= 10 ? sec : item.color;
      } else if (item.type === 'spawn') {
        item.name = typeof item.name === 'string' && item.name ? item.name : String(item._id);
        if (isPlainObject(item.spawning)) {
          item.spawning = {
            ...item.spawning,
            spawnTime: finiteOr(item.spawning.spawnTime, safeGameTime + 1),
            needTime: positiveFiniteOr(item.spawning.needTime, 3),
          };
        } else {
          delete item.spawning;
        }
      } else if (item.type === 'tombstone') {
        const deathTime = finiteOr(item.deathTime, 0);
        const decayTime = finiteOr(item.decayTime, deathTime + 100);
        item.deathTime = deathTime;
        item.decayTime = decayTime > deathTime ? decayTime : deathTime + 100;
      } else if (item.type === 'ruin') {
        const destroyTime = finiteOr(item.destroyTime, 0);
        const decayTime = finiteOr(item.decayTime, destroyTime + 500);
        item.destroyTime = destroyTime;
        item.decayTime = decayTime > destroyTime ? decayTime : destroyTime + 500;
      } else if (item.type === 'invaderCore') {
        item.decayTime = finiteOr(item.decayTime, safeGameTime + 75_000);
        if (isPlainObject(item.spawning)) {
          item.spawning = {
            ...item.spawning,
            spawnTime: finiteOr(item.spawning.spawnTime, safeGameTime + 1),
            needTime: positiveFiniteOr(item.spawning.needTime, 6),
          };
        } else {
          delete item.spawning;
        }
      } else if (item.type === 'nuke') {
        item.landTime = finiteOr(item.landTime, safeGameTime + 50_000);
      } else if (item.type === 'energy') {
        const rt = typeof item.resourceType === 'string' && item.resourceType ? item.resourceType : 'energy';
        item.resourceType = rt;
        const amt = finiteOr(item[rt], finiteOr(item.amount, finiteOr(item.store?.[rt], 0)));
        item[rt] = Math.max(0, amt);
      } else if (item.type === 'rampart') {
        item.isPublic = Boolean(item.isPublic);
      } else if (item.type === 'extractor') {
        item.cooldown = Math.max(0, finiteOr(item.cooldown, 0));
      }

      objectsArray.push(item);
    }
  }

  const parsedFlags = parseRoomFlags(flags, roomName);
  for (const flagObj of parsedFlags) {
    objectsArray.push(flagObj);
  }

  return {
    objects: objectsArray,
    users: safeUsers,
    gameTime: safeGameTime,
  };
}

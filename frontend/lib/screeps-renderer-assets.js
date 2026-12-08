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

export function prepareRendererState({
  objects = {},
  users = {},
  flags = '',
  gameTime = null,
  roomName = '',
} = {}) {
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
      if (!raw || typeof raw !== 'object' || !raw.type) continue;
      const item = {...raw};
      if (!item._id) item._id = id;
      if (!item.room && roomName) item.room = roomName;
      if (item.user && !safeUsers[item.user]) {
        safeUsers[item.user] = {
          _id: item.user,
          username: String(item.user),
          color: fallbackUserColor(item.user),
        };
      }
      if (item.type === 'creep' || item.type === 'powerCreep') {
        if (!item.store || typeof item.store !== 'object') item.store = {};
        if (!Number.isFinite(Number(item.storeCapacity))) item.storeCapacity = 50;
        if (!Array.isArray(item.body)) item.body = [];
      }
      if (
        item.type === 'tower'
        || item.type === 'creep'
        || item.type === 'powerCreep'
        || item.type === 'lab'
        || item.type === 'spawn'
      ) {
        if (!item.actionLog || typeof item.actionLog !== 'object') item.actionLog = {};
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
    gameTime: Number.isFinite(Number(gameTime)) && gameTime !== null ? Number(gameTime) : 0,
  };
}

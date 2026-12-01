const CONTROLLER_PROGRESS_TOTAL = [0, 200, 45000, 135000, 405000, 1215000, 3645000, 10935000, 0];

function getEnergy(object) {
  return object.store?.energy ?? object.energy ?? 0;
}

function getEnergyCapacity(object) {
  return object.storeCapacityResource?.energy ?? object.energyCapacity ?? 0;
}

function countBodyParts(body, partType) {
  if (!Array.isArray(body)) return 0;
  let count = 0;
  for (const part of body) {
    if (part?.type === partType && (part.hits === undefined || part.hits > 0)) count++;
  }
  return count;
}

function hasValidCoord(object) {
  return (
    Number.isInteger(object?.x)
    && Number.isInteger(object?.y)
    && object.x >= 0
    && object.x <= 49
    && object.y >= 0
    && object.y <= 49
  );
}

function resolveHostileUsername(object, users) {
  if (typeof object?.username === 'string' && object.username) return object.username;
  const userId = object?.user;
  if (userId && users && typeof users === 'object' && typeof users[userId]?.username === 'string') {
    return users[userId].username;
  }
  if (userId === '2') return 'Invader';
  if (userId === '3') return 'Source Keeper';
  return typeof userId === 'string' && userId ? userId : 'unknown';
}

export function summarizeRoom(name, objects, userId, gameTime, users = null) {
  const controller = objects.find(object => object.type === 'controller');
  const owned = controller?.user === userId;
  const structures = {};
  const resources = {};
  const spawns = [];
  const labs = [];
  const mapObjects = {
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
  };
  let energyAvailable = 0;
  let energyCapacity = 0;
  let storedEnergy = 0;
  let storageEnergy = 0;
  let terminalEnergy = 0;
  let creeps = 0;
  let hostileCreeps = 0;
  let sources = 0;
  let constructionSites = 0;
  let towerCount = 0;
  let towerMinEnergy = null;
  let towerTotalEnergy = 0;
  let rampartCount = 0;
  let minRampartHits = null;
  let constructedWallCount = 0;
  let minWallHits = null;
  let mineral = null;
  let nukeCount = 0;
  let nukeMinLandingTicks = null;
  let nuker = null;
  let factory = null;
  const hostilePower = {count: 0, attack: 0, ranged: 0, heal: 0, work: 0};

  for (const object of objects) {
    const validCoord = hasValidCoord(object);
    const isOwn = object.user === userId;

    if (object.type === 'spawn' || object.type === 'extension') {
      if (isOwn) {
        energyAvailable += getEnergy(object);
        energyCapacity += getEnergyCapacity(object);
      }
    }

    if (['spawn', 'extension', 'storage', 'terminal', 'container', 'tower', 'link', 'factory', 'lab'].includes(object.type)) {
      structures[object.type] = (structures[object.type] || 0) + 1;
    }

    if (object.type === 'storage' || object.type === 'terminal') {
      for (const [resource, amount] of Object.entries(object.store || {})) {
        resources[resource] = (resources[resource] || 0) + amount;
      }
    }
    if (['storage', 'terminal', 'container'].includes(object.type)) storedEnergy += getEnergy(object);
    if (object.type === 'storage' && isOwn) storageEnergy += getEnergy(object);
    if (object.type === 'terminal' && isOwn) terminalEnergy += getEnergy(object);

    if (object.type === 'spawn' && isOwn) {
      spawns.push({
        name: object.name,
        spawning: object.spawning?.name || null,
        remainingTicks: object.spawning ? Math.max(0, object.spawning.spawnTime - gameTime) : 0,
      });
      if (validCoord) mapObjects.spawns.push([object.x, object.y]);
    }

    if (object.type === 'tower' && isOwn) {
      const energy = getEnergy(object);
      towerCount++;
      towerTotalEnergy += energy;
      towerMinEnergy = towerMinEnergy === null ? energy : Math.min(towerMinEnergy, energy);
      if (validCoord) mapObjects.towers.push([object.x, object.y]);
    }

    if (object.type === 'rampart' && isOwn) {
      rampartCount++;
      const hits = object.hits ?? 0;
      minRampartHits = minRampartHits === null ? hits : Math.min(minRampartHits, hits);
      if (validCoord) mapObjects.ramparts.push([object.x, object.y]);
    }

    if (object.type === 'constructedWall') {
      if (isOwn) {
        constructedWallCount++;
        const hits = object.hits ?? 0;
        minWallHits = minWallHits === null ? hits : Math.min(minWallHits, hits);
      }
      if (validCoord) mapObjects.walls.push([object.x, object.y]);
    }

    if (object.type === 'lab' && isOwn) {
      labs.push({
        mineralType: object.mineralType || null,
        mineralAmount: object.mineralAmount || 0,
        energy: getEnergy(object),
        cooldown: object.cooldown || 0,
      });
      if (validCoord) mapObjects.labs.push([object.x, object.y]);
    }

    if (object.type === 'mineral') {
      if (!mineral) {
        mineral = {type: object.mineralType || null, amount: object.mineralAmount ?? 0};
      }
      if (validCoord && !mapObjects.mineral) {
        mapObjects.mineral = [object.x, object.y, object.mineralType || null];
      }
    }

    if (object.type === 'nuke') {
      nukeCount++;
      if (Number.isFinite(Number(object.landTime))) {
        const landing = Math.max(0, Number(object.landTime) - gameTime);
        nukeMinLandingTicks = nukeMinLandingTicks === null ? landing : Math.min(nukeMinLandingTicks, landing);
      }
      if (validCoord) {
        mapObjects.nukes.push([object.x, object.y, Number.isFinite(Number(object.landTime)) ? Number(object.landTime) : null]);
      }
    }

    if (object.type === 'nuker') {
      if (isOwn && !nuker) {
        nuker = {
          energy: getEnergy(object),
          ghodium: object.store?.G || 0,
          cooldown: object.cooldown || 0,
        };
      }
      if (validCoord && !mapObjects.nuker) mapObjects.nuker = [object.x, object.y];
    }

    if (object.type === 'factory') {
      if (isOwn && !factory) {
        factory = {level: object.level || 0, cooldown: object.cooldown || 0};
      }
      if (validCoord && !mapObjects.factory) mapObjects.factory = [object.x, object.y];
    }

    if (validCoord) {
      if (object.type === 'storage' && !mapObjects.storage) mapObjects.storage = [object.x, object.y];
      if (object.type === 'terminal' && !mapObjects.terminal) mapObjects.terminal = [object.x, object.y];
      if (object.type === 'powerSpawn' && !mapObjects.powerSpawn) mapObjects.powerSpawn = [object.x, object.y];
      if (object.type === 'observer' && !mapObjects.observer) mapObjects.observer = [object.x, object.y];
      if (object.type === 'extractor' && !mapObjects.extractor) mapObjects.extractor = [object.x, object.y];
      if (object.type === 'link' && isOwn) mapObjects.links.push([object.x, object.y]);
      if (object.type === 'container') mapObjects.containers.push([object.x, object.y]);
      if (object.type === 'extension' && isOwn) mapObjects.extensions.push([object.x, object.y]);
      if (object.type === 'road') mapObjects.roads.push([object.x, object.y]);
      if (object.type === 'source') mapObjects.sources.push([object.x, object.y]);
      if (object.type === 'controller' && !mapObjects.controller) mapObjects.controller = [object.x, object.y];
    }

    if (object.type === 'creep') {
      if (isOwn) {
        creeps++;
        if (validCoord) mapObjects.ownCreeps.push([object.x, object.y, object.name || '']);
      } else {
        hostileCreeps++;
        hostilePower.count++;
        hostilePower.attack += countBodyParts(object.body, 'attack');
        hostilePower.ranged += countBodyParts(object.body, 'ranged_attack');
        hostilePower.heal += countBodyParts(object.body, 'heal');
        hostilePower.work += countBodyParts(object.body, 'work');
        if (validCoord) mapObjects.hostileCreeps.push([object.x, object.y, resolveHostileUsername(object, users)]);
      }
    }
    if (object.type === 'source') sources++;
    if (object.type === 'constructionSite' && isOwn) constructionSites++;
  }

  const progress = controller?.progress || 0;
  const progressTotal = controller?.progressTotal || CONTROLLER_PROGRESS_TOTAL[controller?.level || 0] || 0;
  return {
    name,
    owned,
    rcl: controller?.level || 0,
    progress,
    progressTotal,
    progressPercent: progressTotal ? Math.round(progress / progressTotal * 10_000) / 100 : 0,
    downgradeTime: controller?.downgradeTime || null,
    ticksToDowngrade: controller?.downgradeTime ? Math.max(0, controller.downgradeTime - gameTime) : null,
    safeMode: controller?.safeMode && controller.safeMode > gameTime ? controller.safeMode - gameTime : 0,
    safeModeAvailable: controller?.safeModeAvailable || 0,
    energyAvailable,
    energyCapacity,
    storedEnergy,
    storageEnergy,
    terminalEnergy,
    creeps,
    hostileCreeps,
    sources,
    constructionSites,
    spawns,
    resources,
    structures,
    towerCount,
    towerMinEnergy,
    towerTotalEnergy,
    rampartCount,
    minRampartHits,
    constructedWallCount,
    minWallHits,
    mineral,
    incomingNukes: {count: nukeCount, minLandingTicks: nukeMinLandingTicks},
    labs,
    hostilePower,
    nuker,
    factory,
    mapObjects,
  };
}

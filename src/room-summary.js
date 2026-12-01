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

export function summarizeRoom(name, objects, userId, gameTime) {
  const controller = objects.find(object => object.type === 'controller');
  const owned = controller?.user === userId;
  const structures = {};
  const resources = {};
  const spawns = [];
  const labs = [];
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
    if (object.type === 'spawn' || object.type === 'extension') {
      if (object.user === userId) {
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
    if (object.type === 'storage' && object.user === userId) storageEnergy += getEnergy(object);
    if (object.type === 'terminal' && object.user === userId) terminalEnergy += getEnergy(object);

    if (object.type === 'spawn' && object.user === userId) {
      spawns.push({
        name: object.name,
        spawning: object.spawning?.name || null,
        remainingTicks: object.spawning ? Math.max(0, object.spawning.spawnTime - gameTime) : 0,
      });
    }

    if (object.type === 'tower' && object.user === userId) {
      const energy = getEnergy(object);
      towerCount++;
      towerTotalEnergy += energy;
      towerMinEnergy = towerMinEnergy === null ? energy : Math.min(towerMinEnergy, energy);
    }

    if (object.type === 'rampart' && object.user === userId) {
      rampartCount++;
      const hits = object.hits ?? 0;
      minRampartHits = minRampartHits === null ? hits : Math.min(minRampartHits, hits);
    }

    if (object.type === 'constructedWall' && object.user === userId) {
      constructedWallCount++;
      const hits = object.hits ?? 0;
      minWallHits = minWallHits === null ? hits : Math.min(minWallHits, hits);
    }

    if (object.type === 'lab' && object.user === userId) {
      labs.push({
        mineralType: object.mineralType || null,
        mineralAmount: object.mineralAmount || 0,
        energy: getEnergy(object),
        cooldown: object.cooldown || 0,
      });
    }

    if (object.type === 'mineral' && !mineral) {
      mineral = {type: object.mineralType || null, amount: object.mineralAmount ?? 0};
    }

    if (object.type === 'nuke') {
      nukeCount++;
      if (Number.isFinite(Number(object.landTime))) {
        const landing = Math.max(0, Number(object.landTime) - gameTime);
        nukeMinLandingTicks = nukeMinLandingTicks === null ? landing : Math.min(nukeMinLandingTicks, landing);
      }
    }

    if (object.type === 'nuker' && object.user === userId && !nuker) {
      nuker = {
        energy: getEnergy(object),
        ghodium: object.store?.G || 0,
        cooldown: object.cooldown || 0,
      };
    }

    if (object.type === 'factory' && object.user === userId && !factory) {
      factory = {level: object.level || 0, cooldown: object.cooldown || 0};
    }

    if (object.type === 'creep') {
      if (object.user === userId) {
        creeps++;
      } else {
        hostileCreeps++;
        hostilePower.count++;
        hostilePower.attack += countBodyParts(object.body, 'attack');
        hostilePower.ranged += countBodyParts(object.body, 'ranged_attack');
        hostilePower.heal += countBodyParts(object.body, 'heal');
        hostilePower.work += countBodyParts(object.body, 'work');
      }
    }
    if (object.type === 'source') sources++;
    if (object.type === 'constructionSite' && object.user === userId) constructionSites++;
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
  };
}

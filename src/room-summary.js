const CONTROLLER_PROGRESS_TOTAL = [0, 200, 45000, 135000, 405000, 1215000, 3645000, 10935000, 0];

function getEnergy(object) {
  return object.store?.energy ?? object.energy ?? 0;
}

function getEnergyCapacity(object) {
  return object.storeCapacityResource?.energy ?? object.energyCapacity ?? 0;
}

export function summarizeRoom(name, objects, userId, gameTime) {
  const controller = objects.find(object => object.type === 'controller');
  const owned = controller?.user === userId;
  const structures = {};
  const resources = {};
  const spawns = [];
  let energyAvailable = 0;
  let energyCapacity = 0;
  let storedEnergy = 0;
  let creeps = 0;
  let hostileCreeps = 0;
  let sources = 0;
  let constructionSites = 0;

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

    if (object.type === 'spawn' && object.user === userId) {
      spawns.push({
        name: object.name,
        spawning: object.spawning?.name || null,
        remainingTicks: object.spawning ? Math.max(0, object.spawning.spawnTime - gameTime) : 0,
      });
    }
    if (object.type === 'creep') object.user === userId ? creeps++ : hostileCreeps++;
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
    energyAvailable,
    energyCapacity,
    storedEnergy,
    creeps,
    hostileCreeps,
    sources,
    constructionSites,
    spawns,
    resources,
    structures,
  };
}

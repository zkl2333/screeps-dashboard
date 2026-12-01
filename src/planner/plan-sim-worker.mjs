import {parentPort, workerData} from 'node:worker_threads';
import {pathToFileURL} from 'node:url';
import {normalizeRoomFixture} from './fixture.js';
import {installScreepsRuntimeShim, TERRAIN_MASK_WALL_VALUE} from './runtime-shim.js';

function buildCounts(positionsByType) {
  const countOf = key => (positionsByType[key] ? positionsByType[key].length : 0);
  return {
    spawn: countOf('spawn'),
    extension: countOf('extension'),
    'extension.ff': countOf('extension.ff'),
    'extension.bay': countOf('extension.bay'),
    'extension.harvester': countOf('extension.harvester'),
    tower: countOf('tower'),
    storage: countOf('storage'),
    terminal: countOf('terminal'),
    factory: countOf('factory'),
    lab: countOf('lab'),
    link: countOf('link'),
    container: countOf('container'),
    'container.spawn': countOf('container.spawn'),
    powerSpawn: countOf('powerSpawn'),
    nuker: countOf('nuker'),
    observer: countOf('observer'),
    extractor: countOf('extractor'),
    road: countOf('road'),
    'road.toRampart': countOf('road.toRampart'),
    'road.backline': countOf('road.backline'),
    rampart: countOf('rampart'),
    'rampart.ramp': countOf('rampart.ramp'),
    'rampart.cover': countOf('rampart.cover'),
    'rampart.backline': countOf('rampart.backline'),
    wall: countOf('wall'),
    'wall.blocker': countOf('wall.blocker'),
    'wall.quad': countOf('wall.quad'),
    'wall.deco': countOf('wall.deco'),
    safe: countOf('safe'),
    bay_center: countOf('bay_center'),
    'fastfiller.seat': countOf('fastfiller.seat'),
  };
}

function extractPositionsByType(plan, derivedTypes) {
  const positionsByType = {};
  const allTypes = new Set([...plan.getPositionTypes(), ...derivedTypes]);
  for (const type of allTypes) {
    const positions = plan.getPositions(type);
    if (!positions || positions.length === 0) continue;
    positionsByType[type] = positions.map(pos => [pos.x, pos.y]);
  }
  return positionsByType;
}

function formatVariationLabel(key, fastFiller, centerCoord) {
  const mode = fastFiller ? '快填' : '标准';
  const center = centerCoord ? ` (${centerCoord[0]},${centerCoord[1]})` : '';
  return `${key} · ${mode}${center}`;
}

async function runSimulation(data) {
  const {
    bundlePath,
    fixture: rawFixture,
    target = 'official',
    stripmine = false,
    settingOverrides = {},
    verbose = false,
  } = data;

  const fixture = normalizeRoomFixture(rawFixture);
  if (!fixture.controller) {
    const error = new Error(`房间 ${fixture.shard}/${fixture.roomName} 缺少控制器坐标，无法运行基地规划模拟`);
    error.statusCode = 422;
    throw error;
  }

  const startMs = performance.now();
  const effectiveStripmine = Boolean(stripmine || fixture.isStripmine);

  const runtime = installScreepsRuntimeShim({
    shardName: fixture.shard || 'shard2',
    buildTarget: target,
    verbose,
  });
  runtime.setRoomTerrain(fixture.roomName, fixture.terrainMasks);

  const bundleUrl = pathToFileURL(bundlePath).href;
  const mod = await import(bundleUrl);
  const {
    RoomPlanGenerator,
    hivemind,
    settings,
    container,
    RoomStatus,
    SegmentedMemory,
    getRoomIntel,
    pickPreferredVariation,
    ROOM_PLANNER_VERSION,
    validateExternalRoomPlan,
    COVER_RAMPART_LOCATION,
    BACKLINE_RAMPART_LOCATION,
    BACKLINE_ROAD_LOCATION,
  } = mod;

  container.set('RoomStatus', () => new RoomStatus());
  const segmentedMemory = new SegmentedMemory();
  segmentedMemory._isReady = true;
  hivemind.setSegmentedMemory(segmentedMemory);

  for (const [key, value] of Object.entries(settingOverrides)) {
    if (value !== undefined) settings.values[key] = value;
  }

  globalThis.Memory.rooms[fixture.roomName] = effectiveStripmine ? {isStripmine: true} : {};

  const intelKey = 'intel:' + fixture.roomName;
  const intelMemory = {
    lastScan: globalThis.Game.time,
    hasController: true,
    rcl: 8,
    structures: {
      controller: {
        [fixture.controller.id || 'controller-0']: {
          x: fixture.controller.x,
          y: fixture.controller.y,
          hits: 0,
          hitsMax: 0,
        },
      },
    },
    sources: fixture.sources.map(src => ({
      id: src.id,
      x: src.x,
      y: src.y,
      free: src.free,
    })),
    minerals: fixture.minerals.map(min => ({
      id: min.id,
      type: min.type,
      amount: min.amount,
      x: min.x,
      y: min.y,
    })),
    terrain: fixture.terrainSummary,
  };
  segmentedMemory.set(intelKey, intelMemory);
  getRoomIntel(fixture.roomName);

  const generator = new RoomPlanGenerator(fixture.roomName, ROOM_PLANNER_VERSION);
  const allVariationKeys = generator.variationGenerator.getVariationList();
  const failedVariations = [];

  let lastVariationKey = null;
  let lastBuilder = null;
  let lastStepName = null;
  let safetyGuard = 0;
  const maxIterations = Math.max(2000, allVariationKeys.length * 60);

  while (!generator.isFinished()) {
    if (++safetyGuard > maxIterations) {
      throw new Error(`房间规划器超过最大步数保护 (${maxIterations})，中止运行`);
    }

    if (generator.variationBuilder && !generator.variationBuilder.isFinished()) {
      const stepIdx = generator.variationBuilder.currentStep;
      const stepFn = generator.variationBuilder.steps?.[stepIdx];
      lastStepName = stepFn?.name || `step#${stepIdx}`;
      lastVariationKey = generator.currentVariation;
      lastBuilder = generator.variationBuilder;
    }

    generator.generate();

    if (lastBuilder && lastBuilder.isFailed() && !generator.variationBuilder && lastVariationKey) {
      const vInfo = generator.variationGenerator.getVariationInfo(lastVariationKey);
      failedVariations.push({
        key: lastVariationKey,
        fastFiller: Boolean(vInfo?.fastFiller),
        roomCenter: vInfo?.roomCenter ? {x: vInfo.roomCenter.x, y: vInfo.roomCenter.y} : null,
        failedStep: lastStepName,
      });
      lastBuilder = null;
      lastVariationKey = null;
    }
  }

  const recordedFailedKeys = new Set(failedVariations.map(item => item.key));
  for (const key of allVariationKeys) {
    if (generator.results[key] || recordedFailedKeys.has(key)) continue;
    const vInfo = generator.variationGenerator.getVariationInfo(key);
    failedVariations.push({
      key,
      fastFiller: Boolean(vInfo?.fastFiller),
      roomCenter: vInfo?.roomCenter ? {x: vInfo.roomCenter.x, y: vInfo.roomCenter.y} : null,
      failedStep: 'finalizeVariation (discarded)',
    });
  }

  const winnerKey = pickPreferredVariation(generator.results) ?? null;
  const derivedTypes = [COVER_RAMPART_LOCATION, BACKLINE_RAMPART_LOCATION, BACKLINE_ROAD_LOCATION];

  const variations = [];
  const isTerrainWall = (x, y) => fixture.terrainMasks[y * 50 + x] === TERRAIN_MASK_WALL_VALUE;
  for (const key of allVariationKeys) {
    const entry = generator.results[key];
    if (!entry) continue;
    const vInfo = generator.variationGenerator.getVariationInfo(key);
    const positionsByType = extractPositionsByType(entry.plan, derivedTypes);
    const counts = buildCounts(positionsByType);
    const centerCoord = positionsByType.center?.[0] ?? (vInfo?.roomCenter ? [vInfo.roomCenter.x, vInfo.roomCenter.y] : null);
    const serializedPlan = entry.plan.serialize();
    const rawPositionsByType = {};
    for (const locationType of entry.plan.getPositionTypes()) {
      rawPositionsByType[locationType] = entry.plan.getPositions(locationType).map(pos => ({x: pos.x, y: pos.y}));
    }
    const validation = validateExternalRoomPlan({
      roomName: fixture.roomName,
      version: ROOM_PLANNER_VERSION,
      expectedVersion: ROOM_PLANNER_VERSION,
      serializedPlan,
      positionsByType: rawPositionsByType,
      isTerrainWall,
    });

    const scoreBreakdown = {...entry.score};
    const totalScore = typeof scoreBreakdown.total === 'number' && Number.isFinite(scoreBreakdown.total)
      ? scoreBreakdown.total
      : 0;

    variations.push({
      key,
      label: formatVariationLabel(key, Boolean(entry.fastFiller), centerCoord),
      isWinner: key === winnerKey,
      fastFiller: Boolean(entry.fastFiller),
      roomCenter: centerCoord ? {x: centerCoord[0], y: centerCoord[1]} : null,
      valid: Boolean(validation.ok),
      error: validation.ok ? null : (validation.error || 'Invalid room plan'),
      score: totalScore,
      scoreBreakdown,
      counts,
      positionsByType,
    });
  }

  variations.sort((a, b) => {
    if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
    if (a.fastFiller !== b.fastFiller) return a.fastFiller ? -1 : 1;
    return (b.score ?? -Infinity) - (a.score ?? -Infinity);
  });

  const durationMs = Math.round(performance.now() - startMs);

  return {
    roomName: fixture.roomName,
    shard: fixture.shard,
    target,
    plannerVersion: ROOM_PLANNER_VERSION,
    terrain: fixture.terrain,
    terrainSummary: fixture.terrainSummary,
    controller: fixture.controller,
    sources: fixture.sources,
    minerals: fixture.minerals,
    winnerKey,
    durationMs,
    totalCandidates: allVariationKeys.length,
    succeededCount: variations.length,
    failedCount: failedVariations.length,
    variations,
    failedVariations,
  };
}

runSimulation(workerData)
  .then(result => {
    parentPort?.postMessage({ok: true, result});
  })
  .catch(error => {
    parentPort?.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      statusCode: error?.statusCode || 500,
    });
  });

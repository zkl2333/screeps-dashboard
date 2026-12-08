import {SCREEPS_RESOURCE_MAP} from './screeps-renderer-assets.js';

export const SCREEPS_VIEW_BOX = 5000;
export const SCREEPS_CELL_SIZE = 100;

let rendererBundlePromise = null;
let prewarmPromise = null;
let badgeLoaderRegistered = false;

export function ensureBadgeSvgLoader(PIXI) {
  if (badgeLoaderRegistered || !PIXI?.extensions) return;
  badgeLoaderRegistered = true;

  PIXI.extensions.add({
    extension: {
      type: PIXI.ExtensionType.LoadParser,
      name: 'screepsBadgeSvgLoader',
    },
    test(url) {
      return typeof url === 'string' && url.includes('/api/live/badge');
    },
    async load(url) {
      try {
        const res = await fetch(url);
        if (!res.ok) return PIXI.Texture.EMPTY;
        let svgText = await res.text();
        if (!svgText || !svgText.includes('<svg')) return PIXI.Texture.EMPTY;
        if (!/\swidth\s*=/.test(svgText)) {
          svgText = svgText.replace('<svg', '<svg width="128" height="128"');
        }
        const blob = new Blob([svgText], {type: 'image/svg+xml'});
        const objectUrl = URL.createObjectURL(blob);
        try {
          const img = await new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('Badge SVG decode error'));
            image.src = objectUrl;
          });
          return PIXI.Texture.from(img);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        return PIXI.Texture.EMPTY;
      }
    },
  });
}

export function ensureIdempotentPixiAssetsAdd(PIXI) {
  const assets = PIXI?.Assets;
  if (!assets || typeof assets.add !== 'function' || assets.__screepsIdempotentAdd) return;

  const originalAdd = assets.add.bind(assets);
  const registeredSrcByAlias = new Map();

  const shouldSkipEntry = entry => {
    if (!entry || typeof entry !== 'object') return false;
    const rawAliases = entry.alias ?? entry.name;
    const aliases = Array.isArray(rawAliases) ? rawAliases : (typeof rawAliases === 'string' ? [rawAliases] : []);
    if (aliases.length === 0) return false;
    const src = entry.src ?? entry.srcs;
    if (typeof src !== 'string' || !src) return false;

    const allRegisteredSameSrc = aliases.every(alias => {
      if (!assets.resolver?.hasKey?.(alias)) return false;
      const prevSrc = registeredSrcByAlias.get(alias);
      return prevSrc === undefined || prevSrc === src;
    });
    if (!allRegisteredSameSrc) {
      for (const alias of aliases) {
        registeredSrcByAlias.set(alias, src);
      }
      return false;
    }
    return true;
  };

  assets.add = (aliases, srcs, data, format, loadParser) => {
    if (typeof aliases === 'object' && aliases !== null && srcs === undefined) {
      if (Array.isArray(aliases)) {
        const filtered = aliases.filter(entry => !shouldSkipEntry(entry));
        if (filtered.length === 0) return;
        return originalAdd(filtered);
      }
      if (shouldSkipEntry(aliases)) return;
      return originalAdd(aliases);
    }
    if (typeof aliases === 'string' && typeof srcs === 'string') {
      if (shouldSkipEntry({alias: aliases, src: srcs})) return;
    }
    return originalAdd(aliases, srcs, data, format, loadParser);
  };
  assets.__screepsIdempotentAdd = true;
}

export async function loadOfficialRendererBundle() {
  if (!rendererBundlePromise) {
    rendererBundlePromise = (async () => {
      const rendererMod = await import('@screeps/renderer');
      const GameRenderer = rendererMod.GameRenderer || rendererMod.default || window.GameRenderer;
      const PIXI = rendererMod.PIXI || window.PIXI;
      if (PIXI && typeof window !== 'undefined') {
        window.PIXI = PIXI;
      }
      ensureIdempotentPixiAssetsAdd(PIXI);
      ensureBadgeSvgLoader(PIXI);
      if (GameRenderer) {
        const metaMod = await import('@screeps/renderer-metadata');
        const metadata = metaMod.default?.objects ? metaMod.default : window.RENDERER_METADATA;
        if (metadata) {
          GameRenderer.compileMetadata(metadata);
        }
        return {GameRenderer, PIXI, metadata};
      }
      const metaMod = await import('@screeps/renderer-metadata');
      const metadata = metaMod.default?.objects ? metaMod.default : window.RENDERER_METADATA;
      return {GameRenderer, PIXI, metadata};
    })().catch(err => {
      rendererBundlePromise = null;
      throw err;
    });
  }
  return await rendererBundlePromise;
}

export async function prewarmAssetsIntoPixi(PIXI, resourceMap = SCREEPS_RESOURCE_MAP) {
  const assets = PIXI?.Assets;
  if (!assets) return false;
  const keys = Object.keys(resourceMap || {});
  for (const key of keys) {
    try {
      if (!assets.resolver?.hasKey?.(key)) {
        assets.add({alias: key, src: resourceMap[key]});
      }
    } catch {
      // ignore duplicate resolver key
    }
  }
  if (typeof assets.backgroundLoad === 'function') {
    await assets.backgroundLoad(keys);
    return true;
  }
  if (typeof assets.load === 'function') {
    const batchSize = 16;
    for (let i = 0; i < keys.length; i += batchSize) {
      await assets.load(keys.slice(i, i + batchSize));
    }
    return true;
  }
  return false;
}

export function prewarmOfficialRenderer() {
  if (prewarmPromise) return prewarmPromise;
  prewarmPromise = (async () => {
    const {PIXI} = await loadOfficialRendererBundle();
    await prewarmAssetsIntoPixi(PIXI, SCREEPS_RESOURCE_MAP);
  })().catch(() => {
    prewarmPromise = null;
  });
  return prewarmPromise;
}

export async function createOfficialGameRenderer({width, height, selfUserId = null}) {
  const {GameRenderer, metadata} = await loadOfficialRendererBundle();
  if (!GameRenderer || !metadata || !GameRenderer.isWebGLSupported()) {
    throw new Error('WebGL 不可用');
  }

  return new GameRenderer({
    size: {width: Math.max(100, width), height: Math.max(100, height)},
    backgroundColor: 0x0b0e14,
    autoFocus: false,
    autoStart: true,
    resourceMap: SCREEPS_RESOURCE_MAP,
    worldConfigs: {
      ROOM_SIZE: 50,
      CELL_SIZE: SCREEPS_CELL_SIZE,
      HALF_CELL_SIZE: SCREEPS_CELL_SIZE / 2,
      VIEW_BOX: SCREEPS_VIEW_BOX,
      RENDER_SIZE: {width: 2048, height: 2048},
      ATTACK_PENETRATION: 10,
      BADGE_URL: '/api/live/badge?username=%1',
      metadata,
      lighting: 'normal',
      userOwnerColor: true,
      userFlagColor: true,
      gameData: {
        player: selfUserId,
        swampTexture: 'animated',
        showFlagsNames: true,
        showCreepSpeech: true,
        showMyNames: {spawns: true, creeps: true},
        showEnemyNames: {spawns: true, creeps: true},
      },
    },
  });
}

export function clearOfficialRendererTerrainArtifacts(renderer) {
  const terrainObjects = renderer?.app?.stage?.terrainObjects;
  if (!terrainObjects) return;
  if (Array.isArray(terrainObjects.swampObjects)) {
    for (const obj of terrainObjects.swampObjects) {
      try {
        obj.destroy?.(obj._generatedSvgTexture);
      } catch {
        // ignore
      }
    }
    terrainObjects.swampObjects = [];
  }
  if (Array.isArray(terrainObjects.wallObjects)) {
    for (const obj of terrainObjects.wallObjects) {
      try {
        obj.destroy?.(obj._generatedSvgTexture);
      } catch {
        // ignore
      }
    }
    terrainObjects.wallObjects = [];
  }
  terrainObjects.previousSwamps = [];
  terrainObjects.previousWalls = [];
  terrainObjects.previousSwampsMd5 = null;
  terrainObjects.previousWallsMd5 = null;
}

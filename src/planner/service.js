import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Worker} from 'node:worker_threads';
import {
  isValidRoomName,
  isValidShard,
  isValidTerrainString,
  resolveApiRoot,
  SUPPORTED_SHARDS,
} from '../screeps-routing.js';
import {extractRoomObjectsForPlanner} from './fixture.js';

export const SUPPORTED_PLANNER_TARGETS = Object.freeze(['official', 'season11']);
export const PLAN_SIM_CACHE_TTL_MS = 30 * 60 * 1000;
export const PLAN_SIM_TIMEOUT_MS = 20 * 1000;

export function isValidPlannerTarget(target) {
  return target === 'official' || target === 'season11';
}

function makeHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export class PlanSimService {
  constructor({
    api = null,
    token = null,
    serverUrl = 'https://screeps.com',
    defaultShard = 'shard2',
    store = null,
    fetch = globalThis.fetch,
    bundlesDir = new URL('./bundles/', import.meta.url),
    workerUrl = new URL('./plan-sim-worker.mjs', import.meta.url),
    cacheTtlMs = PLAN_SIM_CACHE_TTL_MS,
    timeoutMs = PLAN_SIM_TIMEOUT_MS,
    maxConcurrent = 1,
    now = () => Date.now(),
  } = {}) {
    this.api = api;
    this.token = token;
    this.serverUrl = serverUrl;
    this.defaultShard = defaultShard;
    this.store = store;
    this.fetch = fetch;
    this.bundlesDir = bundlesDir instanceof URL ? fileURLToPath(bundlesDir) : resolve(String(bundlesDir));
    this.workerUrl = workerUrl instanceof URL ? workerUrl : new URL(String(workerUrl), import.meta.url);
    this.cacheTtlMs = cacheTtlMs;
    this.timeoutMs = timeoutMs;
    this.maxConcurrent = Math.max(1, Math.floor(maxConcurrent || 1));
    this.now = now;

    this.cache = new Map();
    this.inflight = new Map();
    this.activeWorkers = 0;
    this.queue = [];
  }

  #resolveBundlePath(target) {
    if (!isValidPlannerTarget(target)) {
      throw makeHttpError(400, `非法 target：${String(target)}（允许 official | season11）`);
    }
    const bundlePath = resolve(this.bundlesDir, `${target}.mjs`);
    if (!existsSync(bundlePath)) {
      throw makeHttpError(500, `规划器编译包不存在：${target}.mjs`);
    }
    return bundlePath;
  }

  #enqueue(taskFn) {
    return new Promise((resolveTask, rejectTask) => {
      const run = () => {
        this.activeWorkers++;
        Promise.resolve()
          .then(taskFn)
          .then(resolveTask, rejectTask)
          .finally(() => {
            this.activeWorkers--;
            const next = this.queue.shift();
            if (next) next();
          });
      };

      if (this.activeWorkers < this.maxConcurrent) {
        run();
      } else {
        this.queue.push(run);
      }
    });
  }

  #runWorker(workerData) {
    return new Promise((resolveWorker, rejectWorker) => {
      const worker = new Worker(this.workerUrl, {workerData});
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        void worker.terminate();
        rejectWorker(makeHttpError(504, `房间规划模拟超时 (>${Math.round(this.timeoutMs / 1000)}s)`));
      }, this.timeoutMs);
      timer.unref?.();

      const cleanup = () => clearTimeout(timer);

      worker.once('message', msg => {
        if (settled) return;
        settled = true;
        cleanup();
        if (msg?.ok) {
          resolveWorker(msg.result);
        } else {
          rejectWorker(makeHttpError(msg?.statusCode || 500, msg?.error || '规划模拟执行失败'));
        }
      });

      worker.once('error', error => {
        if (settled) return;
        settled = true;
        cleanup();
        rejectWorker(makeHttpError(500, error instanceof Error ? error.message : String(error)));
      });

      worker.once('exit', code => {
        if (settled) return;
        settled = true;
        cleanup();
        if (code !== 0) {
          rejectWorker(makeHttpError(500, `规划模拟 Worker 异常退出 (code ${code})`));
        } else {
          rejectWorker(makeHttpError(500, '规划模拟 Worker 未返回结果'));
        }
      });
    });
  }

  async #fetchReadOnlyJson(endpoint, query) {
    if (this.api && typeof this.api.get === 'function') {
      return await this.api.get(endpoint, query);
    }
    const baseApi = resolveApiRoot(query?.shard, this.serverUrl);
    const subPath = endpoint.startsWith('/api/') ? endpoint.slice(4) : endpoint;
    const url = new URL(`${baseApi}${subPath}`);
    for (const [k, v] of Object.entries(query || {})) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
    const headers = {Accept: 'application/json'};
    if (this.token) {
      headers['X-Token'] = this.token;
      headers['X-Username'] = this.token;
    }
    const res = await this.fetch(url.toString(), {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(20_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      throw new Error(`Screeps API ${res.status}: ${data.error || res.statusText}`);
    }
    return data;
  }

  async #loadRoomFixture(shard, roomName) {
    const cachedTerrain = this.store?.getRoomTerrain?.(shard, roomName);
    const terrainPromise = isValidTerrainString(cachedTerrain)
      ? Promise.resolve(cachedTerrain)
      : this.#fetchReadOnlyJson('/api/game/room-terrain', {room: roomName, shard, encoded: 1}).then(payload => {
          const encoded = payload?.terrain?.[0]?.terrain;
          if (!isValidTerrainString(encoded)) {
            throw new Error(`房间 ${shard}/${roomName} 未返回有效 2500 字符地形`);
          }
          this.store?.saveRoomTerrain?.(shard, roomName, encoded);
          return encoded;
        });

    const objectsPromise = this.#fetchReadOnlyJson('/api/game/room-objects', {room: roomName, shard});

    const [terrain, objectsPayload] = await Promise.all([terrainPromise, objectsPromise]);
    const extracted = extractRoomObjectsForPlanner(objectsPayload?.objects || []);
    if (!extracted.controller) {
      throw makeHttpError(422, `房间 ${shard}/${roomName} 缺少控制器，无法运行基地规划模拟`);
    }

    return {
      roomName,
      shard,
      terrain,
      controller: extracted.controller,
      sources: extracted.sources,
      minerals: extracted.minerals,
    };
  }

  async simulateFixture(fixture, {target = 'official', stripmine = false, settingOverrides = {}} = {}) {
    const bundlePath = this.#resolveBundlePath(target);
    return await this.#enqueue(() =>
      this.#runWorker({
        bundlePath,
        fixture,
        target,
        stripmine,
        settingOverrides,
      }),
    );
  }

  async simulateRoom({shard = this.defaultShard, room, target = 'official', refresh = false} = {}) {
    if (!isValidShard(shard)) {
      throw makeHttpError(400, `非法 shard 名称：${String(shard)}（允许 ${SUPPORTED_SHARDS.join(' / ')}）`);
    }
    if (!isValidRoomName(room)) {
      throw makeHttpError(400, `非法房间名：${String(room)}`);
    }
    if (!isValidPlannerTarget(target)) {
      throw makeHttpError(400, `非法 target：${String(target)}（允许 ${SUPPORTED_PLANNER_TARGETS.join(' | ')}）`);
    }

    const cacheKey = `${shard}/${room}/${target}`;
    const nowMs = this.now();
    const hit = this.cache.get(cacheKey);
    if (!refresh && hit && nowMs - hit.computedAtMs < this.cacheTtlMs) {
      return {...hit.result, cached: true};
    }

    if (this.inflight.has(cacheKey)) {
      const result = await this.inflight.get(cacheKey);
      return {...result, cached: false};
    }

    const bundlePath = this.#resolveBundlePath(target);
    const promise = (async () => {
      const fixture = await this.#loadRoomFixture(shard, room);
      const result = await this.#enqueue(() =>
        this.#runWorker({
          bundlePath,
          fixture,
          target,
        }),
      );
      this.cache.set(cacheKey, {result, computedAtMs: this.now()});
      return result;
    })();

    this.inflight.set(cacheKey, promise);
    try {
      const result = await promise;
      return {...result, cached: false};
    } finally {
      if (this.inflight.get(cacheKey) === promise) {
        this.inflight.delete(cacheKey);
      }
    }
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHttpServer} from '../src/http-server.js';
import {SnapshotStore} from '../src/snapshot-store.js';
import {PlanSimService} from '../src/planner/service.js';
import {encodeTerrainGrid} from '../src/planner/fixture.js';
import {installScreepsRuntimeShim} from '../src/planner/runtime-shim.js';

let cachedBuiltinFixture = null;
async function loadBuiltinFixture(overrides = {}) {
  if (!cachedBuiltinFixture) {
    installScreepsRuntimeShim({shardName: 'shard2', buildTarget: 'official'});
    const mod = await import('../src/planner/bundles/official.mjs');
    cachedBuiltinFixture = mod.w3n16StripmineFixture;
  }
  const terrain = typeof cachedBuiltinFixture.terrain === 'string'
    ? cachedBuiltinFixture.terrain
    : encodeTerrainGrid(cachedBuiltinFixture.terrainGrid);
  return {
    roomName: cachedBuiltinFixture.roomName,
    shard: 'shard2',
    terrain,
    controller: cachedBuiltinFixture.controller,
    sources: cachedBuiltinFixture.sources,
    minerals: cachedBuiltinFixture.minerals,
    ...overrides,
  };
}

test('PlanSimService executes real precompiled official & season11 planner bundles in worker_threads', async () => {
  const service = new PlanSimService();
  const fixture = await loadBuiltinFixture();

  for (const target of ['official', 'season11']) {
    const res = await service.simulateFixture(fixture, {target});
    assert.equal(res.roomName, fixture.roomName);
    assert.equal(res.shard, 'shard2');
    assert.equal(res.target, target);
    assert.equal(typeof res.plannerVersion, 'number');
    assert.equal(res.terrain.length, 2500);
    assert.ok(res.terrainSummary && typeof res.terrainSummary.plain === 'number');
    assert.ok(res.controller && typeof res.controller.x === 'number');
    assert.ok(Array.isArray(res.sources) && res.sources.length >= 1);
    assert.ok(Array.isArray(res.minerals));
    assert.ok(typeof res.durationMs === 'number' && res.durationMs >= 0);
    assert.ok(res.winnerKey, `${target} must select a winnerKey`);
    assert.ok(Array.isArray(res.variations) && res.variations.length >= 1);

    const winner = res.variations.find(v => v.key === res.winnerKey);
    assert.ok(winner, `${target} variations must contain winnerKey`);
    assert.equal(winner.isWinner, true);
    assert.equal(typeof winner.label, 'string');
    assert.equal(winner.valid, true);
    assert.equal(winner.error, null);
    assert.equal(typeof winner.score, 'number');
    assert.ok(winner.scoreBreakdown && typeof winner.scoreBreakdown.total === 'number');
    assert.ok(winner.counts && winner.counts.spawn >= 1);
    assert.ok(winner.counts.storage === 1);
    assert.ok(winner.counts.rampart > 0);
    assert.ok(winner.positionsByType && Array.isArray(winner.positionsByType.spawn));
  }
});

test('GET /api/plan-sim caches 30m, reuses SQLite terrain, uses 0 Memory API, and enforces 400/405/422', async () => {
  const store = new SnapshotStore(':memory:');
  const fixture = await loadBuiltinFixture();
  let nowMs = 5_000_000;
  const apiCalls = [];

  const planSim = new PlanSimService({
    defaultShard: 'shard2',
    store,
    now: () => nowMs,
    api: {
      async get(endpoint, query) {
        apiCalls.push({endpoint, query});
        if (endpoint === '/api/game/room-terrain') {
          return {ok: 1, terrain: [{terrain: fixture.terrain}]};
        }
        if (endpoint === '/api/game/room-objects') {
          if (query.room === 'E10N10') {
            return {ok: 1, objects: [{type: 'source', x: 20, y: 20}]};
          }
          return {
            ok: 1,
            objects: [
              {_id: 'c0', type: 'controller', x: fixture.controller.x, y: fixture.controller.y},
              ...fixture.sources.map((s, idx) => ({_id: s.id || `s${idx}`, type: 'source', x: s.x, y: s.y})),
              ...fixture.minerals.map((m, idx) => ({
                _id: m.id || `m${idx}`,
                type: 'mineral',
                mineralType: m.type,
                mineralAmount: m.amount,
                x: m.x,
                y: m.y,
              })),
            ],
          };
        }
        throw new Error(`unexpected endpoint ${endpoint}`);
      },
    },
  });

  const server = createHttpServer({
    publicDir: new URL('../public/', import.meta.url),
    publicConfig: {serverName: 'main', serverUrl: 'https://screeps.com', defaultShard: 'shard2'},
    dashboard: {
      collectOverview: async () => ({account: {username: 'player'}, rooms: []}),
      collectRoom: async (name, shard) => ({name, shard}),
    },
    store,
    planSim,
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    // 405 & 400 guards
    const postRes = await fetch(`${base}/api/plan-sim?shard=shard2&room=W3N16&target=official`, {method: 'POST'});
    assert.equal(postRes.status, 405);
    assert.equal(postRes.headers.get('allow'), 'GET');

    assert.equal((await fetch(`${base}/api/plan-sim?shard=bad&room=W3N16&target=official`)).status, 400);
    assert.equal((await fetch(`${base}/api/plan-sim?shard=shard2&room=invalid&target=official`)).status, 400);
    assert.equal((await fetch(`${base}/api/plan-sim?shard=shard2&room=W3N16&target=unknown`)).status, 400);

    // First run fetches terrain + objects (0 Memory API)
    const r1Res = await fetch(`${base}/api/plan-sim?shard=shard2&room=W3N16&target=official`);
    assert.equal(r1Res.status, 200);
    const r1 = await r1Res.json();
    assert.equal(r1.cached, false);
    assert.equal(r1.roomName, 'W3N16');
    assert.equal(r1.shard, 'shard2');
    assert.equal(r1.target, 'official');
    assert.ok(r1.winnerKey);
    assert.equal(apiCalls.filter(c => c.endpoint === '/api/game/room-terrain').length, 1);
    assert.equal(apiCalls.filter(c => c.endpoint.includes('memory')).length, 0);
    assert.equal(store.getRoomTerrain('shard2', 'W3N16'), fixture.terrain);

    // Second run within 30 minutes hits memory cache (0 API calls)
    nowMs += 60_000;
    const callCountAfterFirst = apiCalls.length;
    const r2 = await (await fetch(`${base}/api/plan-sim?shard=shard2&room=W3N16&target=official`)).json();
    assert.equal(r2.cached, true);
    assert.equal(apiCalls.length, callCountAfterFirst);

    // refresh=1 recomputes but reuses SQLite terrain cache (0 terrain API calls!)
    const r3 = await (await fetch(`${base}/api/plan-sim?shard=shard2&room=W3N16&target=official&refresh=1`)).json();
    assert.equal(r3.cached, false);
    assert.equal(apiCalls.filter(c => c.endpoint === '/api/game/room-terrain').length, 1);
    assert.equal(apiCalls.filter(c => c.endpoint === '/api/game/room-objects').length, 2);

    // Highway room without controller returns 422
    const highwayRes = await fetch(`${base}/api/plan-sim?shard=shard2&room=E10N10&target=official`);
    assert.equal(highwayRes.status, 422);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
  }
});

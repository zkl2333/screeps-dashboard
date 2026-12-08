import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isValidRoomName, isValidShard, SUPPORTED_SHARDS} from './screeps-routing.js';
import {ensureSvgDimensions} from './svg-dimensions.js';

const ROOM_RE = /^[EW]\d+[NS]\d+$/;
const MAX_BODY_BYTES = 64 * 1024;
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(response, status, value, extraHeaders = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  response.end(JSON.stringify(value));
}

function sendSvg(response, status, svgText) {
  const normalizedSvg = ensureSvgDimensions(svgText, {defaultWidth: 128, defaultHeight: 128});
  response.writeHead(status, {
    'Content-Type': 'image/svg+xml; charset=utf-8',
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(normalizedSvg);
}

function sendStaticAsset(request, response, {requestPath, filePath, content, isHtml = false}) {
  const ext = extname(filePath).toLowerCase();
  const contentType = isHtml ? CONTENT_TYPES['.html'] : (CONTENT_TYPES[ext] || 'application/octet-stream');
  const cacheControl = isHtml || ext === '.html'
    ? 'no-cache'
    : requestPath.startsWith('/screeps-assets/')
      ? 'public, max-age=86400, immutable'
      : requestPath.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=3600';

  const etag = `"${createHash('sha1').update(content).digest('base64url').slice(0, 16)}"`;
  const ifNoneMatch = String(request.headers['if-none-match'] || '').trim();
  const matched = ifNoneMatch === '*' || ifNoneMatch
    .split(',')
    .map(tag => tag.trim().replace(/^W\//, ''))
    .includes(etag);

  const headers = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  };

  if (matched) {
    response.writeHead(304, headers);
    response.end();
    return;
  }

  response.writeHead(200, headers);
  response.end(content);
}

function startLiveSseStream(request, response, liveSseClosers, subscribeFn, buildConnectedPayload) {
  const buffered = [];
  let sseReady = false;
  let closed = false;
  let cleanupRef = () => {};

  const writeSseEvent = (event, data) => {
    if (closed) return;
    try {
      response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      cleanupRef();
    }
  };

  const sub = subscribeFn(({event, data}) => {
    if (!sseReady) {
      buffered.push({event, data});
      return;
    }
    writeSseEvent(event, data);
  });

  response.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });
  response.write(`event: connected\ndata: ${JSON.stringify(buildConnectedPayload(sub))}\n\n`);
  sseReady = true;
  for (const item of buffered) {
    writeSseEvent(item.event, item.data);
  }
  buffered.length = 0;

  const keepalive = setInterval(() => {
    if (closed) return;
    try {
      response.write(': keepalive\n\n');
    } catch {
      cleanupRef();
    }
  }, 15_000);
  keepalive.unref?.();

  const cleanupAndEnd = () => {
    cleanupRef();
    try {
      response.end();
    } catch {
      // ignore
    }
  };

  cleanupRef = () => {
    if (closed) return;
    closed = true;
    clearInterval(keepalive);
    liveSseClosers.delete(cleanupAndEnd);
    try {
      sub.unsubscribe();
    } catch {
      // ignore
    }
  };

  liveSseClosers.add(cleanupAndEnd);
  request.on('close', cleanupRef);
  response.on('close', cleanupRef);
  response.on('error', cleanupRef);
}

function sendPng(response, status, pngBuffer) {
  response.writeHead(status, {
    'Content-Type': 'image/png',
    'Cache-Control': 'public, max-age=86400',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': String(pngBuffer.length),
  });
  response.end(pngBuffer);
}

function readJsonBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    let size = 0;
    const chunks = [];
    request.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        rejectBody(err);
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolveBody({});
      try {
        resolveBody(JSON.parse(text));
      } catch {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        rejectBody(err);
      }
    });
    request.on('error', rejectBody);
  });
}

export function createSseHub() {
  const clients = new Set();

  function addClient(response, {shard = 'all'} = {}) {
    const client = {response, shard};
    clients.add(client);
    const keepalive = setInterval(() => {
      try {
        response.write(': keepalive\n\n');
      } catch {
        cleanup();
      }
    }, 15_000);
    keepalive.unref?.();

    function cleanup() {
      clearInterval(keepalive);
      clients.delete(client);
    }

    response.on('close', cleanup);
    response.on('error', cleanup);
    return cleanup;
  }

  function broadcast(eventName, payload) {
    const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const client of clients) {
      if (client.shard !== 'all' && payload?.shard && client.shard !== payload.shard) continue;
      try {
        client.response.write(data);
      } catch {
        clients.delete(client);
      }
    }
  }

  function closeAll() {
    for (const client of clients) {
      try {
        client.response.end();
      } catch {
        // ignore
      }
    }
    clients.clear();
  }

  return {addClient, broadcast, closeAll, getClientCount: () => clients.size};
}

export function createHttpServer({
  publicDir,
  publicConfig,
  publicHubConfig = null,
  dashboard,
  store,
  alertStore = null,
  notifier = null,
  empireMap = null,
  planSim = null,
  leaderboard = null,
  liveRoomHub = null,
  getWsStatus = null,
  getPollerStatus = null,
  getSamplerStatus = null,
  getLeaderboardStatus = null,
  sseHub = createSseHub(),
  onOverview,
}) {
  const root = resolve(fileURLToPath(publicDir));
  const liveSseClosers = new Set();
  let cache;

  const server = createServer(async (request, response) => {
    try {
      const method = request.method || 'GET';
      const url = new URL(request.url, 'http://localhost');
      const path = url.pathname;

      if (path === '/api/health') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        return sendJson(response, 200, {ok: true});
      }

      if (path === '/api/config') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        return sendJson(response, 200, publicConfig);
      }

      if (path === '/api/overview') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!cache || Date.now() - cache.time > 15_000) {
          const value = await dashboard.collectOverview();
          cache = {time: Date.now(), value};
          onOverview?.(value);
        }
        return sendJson(response, 200, cache.value);
      }

      const historyMatch = path.match(/^\/api\/rooms\/([^/]+)\/history$/);
      if (historyMatch) {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        const roomName = decodeURIComponent(historyMatch[1]);
        if (!ROOM_RE.test(roomName)) return sendJson(response, 400, {error: 'Invalid room name'});
        const shard = url.searchParams.get('shard') || publicConfig.defaultShard;
        return sendJson(response, 200, store.getRoomHistory(roomName, shard, url.searchParams.get('limit')));
      }

      const terrainMatch = path.match(/^\/api\/rooms\/([^/]+)\/terrain$/);
      if (terrainMatch) {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'}, {Allow: 'GET'});
        const roomName = decodeURIComponent(terrainMatch[1]);
        if (!isValidRoomName(roomName)) return sendJson(response, 400, {error: 'Invalid room name'});
        const shard = url.searchParams.get('shard') || publicConfig.defaultShard;
        if (!isValidShard(shard)) {
          return sendJson(response, 400, {error: `Invalid shard: ${shard} (supported: ${SUPPORTED_SHARDS.join(', ')})`});
        }
        if (!dashboard?.getRoomTerrain) return sendJson(response, 503, {error: 'Terrain service unavailable'});
        return sendJson(response, 200, await dashboard.getRoomTerrain(roomName, shard));
      }

      const roomMatch = path.match(/^\/api\/rooms\/([^/]+)$/);
      if (roomMatch) {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        const roomName = decodeURIComponent(roomMatch[1]);
        if (!ROOM_RE.test(roomName)) return sendJson(response, 400, {error: 'Invalid room name'});
        const shard = url.searchParams.get('shard') || publicConfig.defaultShard;
        return sendJson(response, 200, await dashboard.collectRoom(roomName, shard));
      }

      if (path === '/api/empire-map/snapshot') {
        if (method !== 'GET') return sendJson(response, 405, {ok: false, error: 'Method not allowed'}, {Allow: 'GET'});
        if (!empireMap) return sendJson(response, 503, {ok: false, error: 'Empire map service unavailable'});
        const shard = url.searchParams.get('shard') ?? publicConfig.defaultShard;
        const refreshParam = url.searchParams.get('refresh');
        const refresh = refreshParam === '1' || refreshParam === 'true';
        try {
          return sendJson(response, 200, await empireMap.getSnapshot(shard, {refresh}));
        } catch (error) {
          return sendJson(response, error?.statusCode || 502, {ok: false, error: error.message});
        }
      }

      if (path === '/api/empire-map/terrain-tile') {
        if (method !== 'GET') return sendJson(response, 405, {ok: false, error: 'Method not allowed'}, {Allow: 'GET'});
        if (!empireMap) return sendJson(response, 503, {ok: false, error: 'Empire map service unavailable'});
        const shard = url.searchParams.get('shard') ?? publicConfig.defaultShard;
        const roomName = url.searchParams.get('room') ?? '';
        try {
          const png = await empireMap.getTerrainTile(shard, roomName);
          return sendPng(response, 200, png);
        } catch (error) {
          return sendJson(response, error?.statusCode || 502, {ok: false, error: error.message});
        }
      }

      if (path === '/api/empire-map/room-detail') {
        if (method !== 'GET') return sendJson(response, 405, {ok: false, error: 'Method not allowed'}, {Allow: 'GET'});
        if (!empireMap) return sendJson(response, 503, {ok: false, error: 'Empire map service unavailable'});
        const shard = url.searchParams.get('shard') ?? publicConfig.defaultShard;
        const roomName = url.searchParams.get('room') ?? '';
        const refreshParam = url.searchParams.get('refresh');
        const refresh = refreshParam === '1' || refreshParam === 'true';
        try {
          return sendJson(response, 200, await empireMap.getRoomDetail(shard, roomName, {refresh}));
        } catch (error) {
          return sendJson(response, error?.statusCode || 502, {ok: false, error: error.message});
        }
      }

      if (path === '/api/empire-map/viewport-stats') {
        if (method !== 'POST') return sendJson(response, 405, {ok: false, error: 'Method not allowed'}, {Allow: 'POST'});
        if (!empireMap) return sendJson(response, 503, {ok: false, error: 'Empire map service unavailable'});
        try {
          const body = await readJsonBody(request);
          const payload = body && typeof body === 'object' ? body : {};
          const shard = payload.shard ?? publicConfig.defaultShard;
          const rooms = payload.rooms;
          const statName = payload.statName ?? 'owner0';
          return sendJson(response, 200, await empireMap.getViewportStats({shard, rooms, statName}));
        } catch (error) {
          return sendJson(response, error?.statusCode || 502, {ok: false, error: error.message});
        }
      }

      if (path === '/api/plan-sim') {
        if (method !== 'GET') return sendJson(response, 405, {ok: false, error: 'Method not allowed'}, {Allow: 'GET'});
        if (!planSim) return sendJson(response, 503, {ok: false, error: 'Planner simulator service unavailable'});
        const shard = url.searchParams.get('shard') ?? publicConfig.defaultShard;
        const room = url.searchParams.get('room') ?? '';
        const target = url.searchParams.get('target') ?? (shard === 'shardSeason' ? 'season11' : 'official');
        const refreshParam = url.searchParams.get('refresh');
        const refresh = refreshParam === '1' || refreshParam === 'true';
        try {
          return sendJson(response, 200, await planSim.simulateRoom({shard, room, target, refresh}));
        } catch (error) {
          return sendJson(response, error?.statusCode || 502, {ok: false, error: error.message});
        }
      }

      if (path === '/api/alerts/summary') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        return sendJson(response, 200, alertStore.getAlertsSummary());
      }

      if (path === '/api/alerts/ack-all') {
        if (method !== 'POST') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        const body = await readJsonBody(request);
        return sendJson(response, 200, alertStore.ackAllAlerts({shard: body.shard, level: body.level}));
      }

      const ackMatch = path.match(/^\/api\/alerts\/(\d+)\/ack$/);
      if (ackMatch) {
        if (method !== 'POST') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        const updated = alertStore.ackAlert(Number(ackMatch[1]));
        if (!updated) return sendJson(response, 404, {error: 'Alert not found'});
        return sendJson(response, 200, {item: updated});
      }

      if (path === '/api/alerts') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        const result = alertStore.listAlerts({
          shard: url.searchParams.get('shard') || undefined,
          level: url.searchParams.get('level') || undefined,
          category: url.searchParams.get('category') || undefined,
          room: url.searchParams.get('room') || undefined,
          source: url.searchParams.get('source') || undefined,
          acked: url.searchParams.get('acked') || undefined,
          q: url.searchParams.get('q') || undefined,
          limit: url.searchParams.get('limit') || undefined,
          offset: url.searchParams.get('offset') || undefined,
        });
        return sendJson(response, 200, {...result, summary: alertStore.getAlertsSummary()});
      }

      if (path === '/api/logs') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        const items = alertStore.listConsoleLogs({
          shard: url.searchParams.get('shard') || undefined,
          isError: url.searchParams.get('isError') || undefined,
          q: url.searchParams.get('q') || undefined,
          limit: url.searchParams.get('limit') || undefined,
        });
        return sendJson(response, 200, {items});
      }

      if (path === '/api/console/stream') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        const shard = url.searchParams.get('shard') || 'all';
        response.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        response.write(`event: connected\ndata: ${JSON.stringify({shard, time: new Date().toISOString()})}\n\n`);
        sseHub.addClient(response, {shard});
        return;
      }

      if (path === '/api/heartbeats') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        return sendJson(response, 200, {
          shards: alertStore.listHeartbeats(),
          ws: getWsStatus?.() || null,
        });
      }

      if (path === '/api/deliveries') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        return sendJson(response, 200, {
          items: alertStore.listDeliveries({
            status: url.searchParams.get('status') || undefined,
            channel: url.searchParams.get('channel') || undefined,
            limit: url.searchParams.get('limit') || undefined,
          }),
        });
      }

      if (path === '/api/mutes' || path === '/api/mute-rules') {
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        if (method === 'GET') {
          const activeOnly = url.searchParams.get('activeOnly') === 'true';
          return sendJson(response, 200, {items: alertStore.listMuteRules({activeOnly})});
        }
        if (method === 'POST') {
          const body = await readJsonBody(request);
          const item = alertStore.createMuteRule({
            name: body.name,
            shard: body.shard || null,
            room: body.room || null,
            category: body.category || null,
            level: body.level || null,
            dedupeKey: body.dedupeKey || null,
            durationMinutes: body.durationMinutes,
            expiresAt: body.expiresAt || null,
            bypassCritical: Boolean(body.bypassCritical),
          });
          return sendJson(response, 201, {item});
        }
        return sendJson(response, 405, {error: 'Method not allowed'});
      }

      const muteMatch = path.match(/^\/api\/(?:mutes|mute-rules)\/(\d+)$/);
      if (muteMatch) {
        if (method !== 'DELETE') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        const result = alertStore.deleteMuteRule(Number(muteMatch[1]));
        if (!result.deleted) return sendJson(response, 404, {error: 'Mute rule not found'});
        return sendJson(response, 200, result);
      }

      if (path === '/api/metrics') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!alertStore) return sendJson(response, 503, {error: 'Alert store unavailable'});
        const hours = Number(url.searchParams.get('hours') || 0);
        const sinceIso = Number.isFinite(hours) && hours > 0
          ? new Date(Date.now() - hours * 3_600_000).toISOString()
          : undefined;
        const items = alertStore.queryMetrics({
          shard: url.searchParams.get('shard') || undefined,
          scope: url.searchParams.get('scope') || 'cpu',
          target: url.searchParams.get('target') || '',
          metric: url.searchParams.get('metric') || undefined,
          sinceIso,
          limit: url.searchParams.get('limit') || undefined,
        });
        return sendJson(response, 200, {items});
      }

      if (path === '/api/leaderboard/race') {
        if (method !== 'GET') return sendJson(response, 405, {ok: false, error: 'Method not allowed'}, {Allow: 'GET'});
        if (!leaderboard) return sendJson(response, 503, {ok: false, error: 'Leaderboard service unavailable'});
        const mode = url.searchParams.get('mode') || 'world';
        const season = url.searchParams.get('season') || null;
        const window = url.searchParams.get('window') || '24h';
        const me = url.searchParams.get('me') || null;
        const refreshParam = url.searchParams.get('refresh');
        const refresh = refreshParam === '1' || refreshParam === 'true';
        try {
          return sendJson(response, 200, await leaderboard.getRace({mode, season, window, me, refresh}));
        } catch (error) {
          return sendJson(response, error?.statusCode || 502, {ok: false, error: error.message});
        }
      }

      if (path === '/api/live/map-stream') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'}, {Allow: 'GET'});
        if (!liveRoomHub) return sendJson(response, 503, {error: 'Live room service unavailable'});
        const shard = url.searchParams.get('shard') || publicConfig.defaultShard;
        const rawRooms = url.searchParams.get('rooms') || '';
        const rooms = rawRooms.split(',').map(item => item.trim()).filter(Boolean);
        const mapVisualParam = url.searchParams.get('mapVisual');
        const includeMapVisual = mapVisualParam === '1' || mapVisualParam === 'true';
        startLiveSseStream(
          request,
          response,
          liveSseClosers,
          onEvent => liveRoomHub.subscribeMapRooms({shard, rooms, includeMapVisual, onEvent}),
          sub => ({
            shard: sub.shard,
            rooms: sub.rooms,
            truncated: sub.truncated,
            includeMapVisual: sub.includeMapVisual,
            ws: getWsStatus?.() || null,
            selfUserId: liveRoomHub.wsClient?.userId || null,
            time: new Date().toISOString(),
          }),
        );
        return;
      }

      if (path === '/api/live/map-visual/stream') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'}, {Allow: 'GET'});
        if (!liveRoomHub) return sendJson(response, 503, {error: 'Live room service unavailable'});
        const shard = url.searchParams.get('shard') || publicConfig.defaultShard;
        startLiveSseStream(
          request,
          response,
          liveSseClosers,
          onEvent => liveRoomHub.subscribeMapVisual({shard, onEvent}),
          sub => ({
            shard: sub.shard,
            ws: getWsStatus?.() || null,
            selfUserId: liveRoomHub.wsClient?.userId || null,
            time: new Date().toISOString(),
          }),
        );
        return;
      }

      if (path === '/api/live/room-stream') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'}, {Allow: 'GET'});
        if (!liveRoomHub) return sendJson(response, 503, {error: 'Live room service unavailable'});
        const shard = url.searchParams.get('shard') || publicConfig.defaultShard;
        const room = (url.searchParams.get('room') || '').trim();
        startLiveSseStream(
          request,
          response,
          liveSseClosers,
          onEvent => liveRoomHub.subscribeRoom({shard, room, onEvent}),
          sub => ({
            shard: sub.shard,
            room: sub.room,
            ws: getWsStatus?.() || null,
            selfUserId: liveRoomHub.wsClient?.userId || null,
            time: new Date().toISOString(),
          }),
        );
        return;
      }

      if (path === '/api/live/badge') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'}, {Allow: 'GET'});
        if (!liveRoomHub) return sendJson(response, 503, {error: 'Live room service unavailable'});
        const username = url.searchParams.get('username') || '';
        const svg = await liveRoomHub.getUserBadgeSvg(username);
        return sendSvg(response, 200, svg);
      }

      if (path === '/api/live/status') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'}, {Allow: 'GET'});
        if (!liveRoomHub) return sendJson(response, 503, {error: 'Live room service unavailable'});
        return sendJson(response, 200, liveRoomHub.getStatus());
      }

      if (path === '/api/system/status') {
        if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
        return sendJson(response, 200, {
          config: publicHubConfig,
          ws: getWsStatus?.() || null,
          live: liveRoomHub ? liveRoomHub.getStatus() : null,
          poller: getPollerStatus?.() || null,
          sampler: getSamplerStatus?.() || null,
          leaderboard: getLeaderboardStatus?.() || null,
          heartbeats: alertStore ? alertStore.listHeartbeats() : [],
          storage: alertStore ? alertStore.getStorageStats() : null,
          sseClients: sseHub.getClientCount(),
        });
      }

      if (path === '/api/notifications/test') {
        if (method !== 'POST') return sendJson(response, 405, {error: 'Method not allowed'});
        if (!notifier) return sendJson(response, 503, {error: 'Notifier unavailable'});
        const body = await readJsonBody(request);
        const delivery = await notifier.sendTestNotification({
          title: body.title,
          message: body.message,
          level: body.level,
        });
        return sendJson(response, 200, {delivery});
      }

      if (method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});

      const relative = path === '/' ? 'index.html' : path.replace(/^\//, '');
      const filePath = resolve(root, relative);
      if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) return sendJson(response, 403, {error: 'Forbidden'});
      try {
        let content = await readFile(filePath);
        if (path.startsWith('/screeps-assets/') && extname(filePath).toLowerCase() === '.svg') {
          content = Buffer.from(ensureSvgDimensions(content.toString('utf8')), 'utf8');
        }
        sendStaticAsset(request, response, {
          requestPath: path,
          filePath,
          content,
          isHtml: relative === 'index.html',
        });
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        const fallbackPath = resolve(root, 'index.html');
        const content = await readFile(fallbackPath);
        sendStaticAsset(request, response, {
          requestPath: '/index.html',
          filePath: fallbackPath,
          content,
          isHtml: true,
        });
      }
    } catch (error) {
      sendJson(response, error.statusCode || 502, {error: error.message});
    }
  });

  server.on('close', () => {
    sseHub.closeAll();
    for (const closeFn of [...liveSseClosers]) {
      closeFn();
    }
  });

  return server;
}

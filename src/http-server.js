import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOM_RE = /^[EW]\d+[NS]\d+$/;
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(response, status, value) {
  response.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
  response.end(JSON.stringify(value));
}

export function createHttpServer({publicDir, publicConfig, dashboard, store, onOverview}) {
  const root = resolve(fileURLToPath(publicDir));
  let cache;

  return createServer(async (request, response) => {
    try {
      if (request.method !== 'GET') return sendJson(response, 405, {error: 'Method not allowed'});
      const url = new URL(request.url, 'http://localhost');

      if (url.pathname === '/api/health') return sendJson(response, 200, {ok: true});
      if (url.pathname === '/api/config') return sendJson(response, 200, publicConfig);
      if (url.pathname === '/api/overview') {
        if (!cache || Date.now() - cache.time > 15_000) {
          const value = await dashboard.collectOverview();
          cache = {time: Date.now(), value};
          onOverview?.(value);
        }
        return sendJson(response, 200, cache.value);
      }

      const historyMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)\/history$/);
      if (historyMatch) {
        const roomName = decodeURIComponent(historyMatch[1]);
        if (!ROOM_RE.test(roomName)) return sendJson(response, 400, {error: 'Invalid room name'});
        const shard = url.searchParams.get('shard') || publicConfig.defaultShard;
        return sendJson(response, 200, store.getRoomHistory(roomName, shard, url.searchParams.get('limit')));
      }

      const roomMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)$/);
      if (roomMatch) {
        const roomName = decodeURIComponent(roomMatch[1]);
        if (!ROOM_RE.test(roomName)) return sendJson(response, 400, {error: 'Invalid room name'});
        const shard = url.searchParams.get('shard') || publicConfig.defaultShard;
        return sendJson(response, 200, await dashboard.collectRoom(roomName, shard));
      }

      const relative = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\//, '');
      const filePath = resolve(root, relative);
      if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) return sendJson(response, 403, {error: 'Forbidden'});
      try {
        const content = await readFile(filePath);
        response.writeHead(200, {'Content-Type': CONTENT_TYPES[extname(filePath)] || 'application/octet-stream'});
        response.end(content);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        const content = await readFile(resolve(root, 'index.html'));
        response.writeHead(200, {'Content-Type': CONTENT_TYPES['.html']});
        response.end(content);
      }
    } catch (error) {
      sendJson(response, 502, {error: error.message});
    }
  });
}

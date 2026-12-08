import test from 'node:test';
import assert from 'node:assert/strict';
import {buildScreepsWsUrl, parseScreepsWsFrame, ScreepsWsClient} from '../src/screeps-ws.js';

test('buildScreepsWsUrl and parseScreepsWsFrame handle standard and SockJS Screeps frames', () => {
  assert.equal(buildScreepsWsUrl('https://screeps.com'), 'wss://screeps.com/socket/websocket');
  assert.equal(buildScreepsWsUrl('http://localhost:21025/'), 'ws://localhost:21025/socket/websocket');

  assert.deepEqual(parseScreepsWsFrame('auth ok newtoken'), [{type: 'auth_ok'}]);
  assert.deepEqual(parseScreepsWsFrame('auth failed'), [{type: 'auth_failed'}]);

  const consoleFrames = parseScreepsWsFrame(
    JSON.stringify(['user:u1/console', {shard: 'shardX', messages: {log: ['hi'], results: ['ok']}, error: 'Boom!'}]),
  );
  assert.deepEqual(consoleFrames, [{
    type: 'console',
    userId: 'u1',
    shard: 'shardX',
    logs: ['hi'],
    results: ['ok'],
    error: 'Boom!',
  }]);

  const sockJsCpu = parseScreepsWsFrame(
    'a' + JSON.stringify([JSON.stringify(['user:u1/cpu', {shard: 'shard2', cpu: 18.4, bucket: 9900, memory: 120000}])]),
  );
  assert.equal(sockJsCpu.length, 1);
  assert.equal(sockJsCpu[0].type, 'cpu');
  assert.equal(sockJsCpu[0].cpu, 18.4);
  assert.equal(sockJsCpu[0].shard, 'shard2');
});

test('ScreepsWsClient authenticates, subscribes to read-only channels, and dispatches console/cpu events', async () => {
  const sent = [];
  let fakeSocket;
  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.listeners = new Map();
      fakeSocket = this;
      queueMicrotask(() => this.emit('open', {}));
    }
    addEventListener(type, fn) {
      this.listeners.set(type, fn);
    }
    send(msg) {
      sent.push(msg);
      if (msg.startsWith('auth ')) {
        this.emit('message', {data: 'auth ok'});
      }
    }
    close() {
      this.emit('close', {});
    }
    emit(type, payload) {
      this.listeners.get(type)?.(payload);
    }
  }

  const consoles = [];
  const cpus = [];
  const client = new ScreepsWsClient({
    serverUrl: 'https://screeps.com',
    token: 'secret-token',
    userId: 'user123',
    WebSocketImpl: FakeWebSocket,
    pingIntervalMs: 0,
    onConsole: frame => consoles.push(frame),
    onCpu: frame => cpus.push(frame),
  });

  await client.start();
  await new Promise(resolve => setTimeout(resolve, 10));

  assert.equal(fakeSocket.url, 'wss://screeps.com/socket/websocket');
  assert.deepEqual(sent, [
    'auth secret-token',
    'subscribe user:user123/console',
    'subscribe user:user123/cpu',
  ]);
  assert.equal(client.getStatus().authenticated, true);

  fakeSocket.emit('message', {
    data: JSON.stringify(['user:user123/console', {shard: 'shard2', messages: {log: ['hello']}}]),
  });
  fakeSocket.emit('message', {
    data: JSON.stringify(['user:user123/cpu', {shard: 'shard2', cpu: 9.5, bucket: 10000}]),
  });

  assert.equal(consoles.length, 1);
  assert.deepEqual(consoles[0].logs, ['hello']);
  assert.equal(cpus.length, 1);
  assert.equal(cpus[0].cpu, 9.5);

  client.stop();
});

test('parseScreepsWsFrame parses roomMap2 and room frames with optional shard', () => {
  const mapShard = parseScreepsWsFrame(
    JSON.stringify(['roomMap2:shard2/E43N29', {w: [[1, 2]], r: [[3, 4]], u1: [[25, 25]]}]),
  );
  assert.deepEqual(mapShard, [{
    type: 'roomMap2',
    channel: 'roomMap2:shard2/E43N29',
    shard: 'shard2',
    room: 'E43N29',
    payload: {w: [[1, 2]], r: [[3, 4]], u1: [[25, 25]]},
  }]);

  const mapDefault = parseScreepsWsFrame(
    JSON.stringify(['roomMap2:W3N16', {s: [[10, 20]]}]),
    'shardSeason',
  );
  assert.deepEqual(mapDefault, [{
    type: 'roomMap2',
    channel: 'roomMap2:W3N16',
    shard: 'shardSeason',
    room: 'W3N16',
    payload: {s: [[10, 20]]},
  }]);

  const roomShard = parseScreepsWsFrame(
    JSON.stringify(['room:shardX/E49N32', {gameTime: 100, objects: {id1: {x: 10, y: 12}}}]),
  );
  assert.deepEqual(roomShard, [{
    type: 'room',
    channel: 'room:shardX/E49N32',
    shard: 'shardX',
    room: 'E49N32',
    payload: {gameTime: 100, objects: {id1: {x: 10, y: 12}}},
  }]);

  const roomDefault = parseScreepsWsFrame(
    JSON.stringify(['room:E1N1', {gameTime: 55}]),
    'shard3',
  );
  assert.deepEqual(roomDefault, [{
    type: 'room',
    channel: 'room:E1N1',
    shard: 'shard3',
    room: 'E1N1',
    payload: {gameTime: 55},
  }]);
});

test('ScreepsWsClient subscribeChannel manages refcounting, safe dispatch, and reconnect resubscribe', async () => {
  const sockets = [];
  class FakeWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = 0; // CONNECTING
      this.sent = [];
      this.listeners = new Map();
      sockets.push(this);
      queueMicrotask(() => {
        this.readyState = 1; // OPEN
        this.emit('open', {});
      });
    }
    addEventListener(type, fn) {
      this.listeners.set(type, fn);
    }
    send(msg) {
      this.sent.push(msg);
      if (msg.startsWith('auth ')) {
        this.emit('message', {data: 'auth ok'});
      }
    }
    close() {
      this.readyState = 3; // CLOSED
      this.emit('close', {});
    }
    emit(type, payload) {
      this.listeners.get(type)?.(payload);
    }
  }
  FakeWebSocket.OPEN = 1;

  const client = new ScreepsWsClient({
    serverUrl: 'https://screeps.com',
    token: 'tok',
    userId: 'u1',
    WebSocketImpl: FakeWebSocket,
    pingIntervalMs: 0,
    reconnectDelaysMs: [15],
  });

  // Subscribe before connect -> deferred until auth_ok
  const preEvents = [];
  const unsubPre = client.subscribeChannel('roomMap2:shard2/E43N29', frame => preEvents.push(frame));

  await client.start();
  await new Promise(resolve => setTimeout(resolve, 10));

  const sock1 = sockets[0];
  assert.deepEqual(sock1.sent, [
    'auth tok',
    'subscribe user:u1/console',
    'subscribe user:u1/cpu',
    'subscribe roomMap2:shard2/E43N29',
  ]);

  // Second listener on same channel should not send duplicate subscribe
  const secondEvents = [];
  const unsubSecond = client.subscribeChannel('roomMap2:shard2/E43N29', frame => secondEvents.push(frame));
  // Throwing listener must not break other listeners
  const unsubThrow = client.subscribeChannel('roomMap2:shard2/E43N29', () => {
    throw new Error('listener boom');
  });

  assert.equal(sock1.sent.filter(m => m === 'subscribe roomMap2:shard2/E43N29').length, 1);

  sock1.emit('message', {
    data: JSON.stringify(['roomMap2:shard2/E43N29', {w: [[5, 5]]}]),
  });
  assert.equal(preEvents.length, 1);
  assert.equal(secondEvents.length, 1);
  assert.equal(preEvents[0].type, 'roomMap2');
  assert.equal(preEvents[0].room, 'E43N29');

  // Dynamic channel subscribed while connected
  const roomEvents = [];
  const unsubRoom = client.subscribeChannel('room:shard2/E43N29', frame => roomEvents.push(frame));
  assert.ok(sock1.sent.includes('subscribe room:shard2/E43N29'));

  sock1.emit('message', {
    data: JSON.stringify(['room:shard2/E43N29', {gameTime: 42}]),
  });
  assert.equal(roomEvents.length, 1);
  assert.equal(roomEvents[0].payload.gameTime, 42);

  // Unsubscribing idempotently and refcounting down to 0 sends unsubscribe
  unsubThrow();
  unsubPre();
  unsubPre(); // idempotent
  assert.equal(sock1.sent.includes('unsubscribe roomMap2:shard2/E43N29'), false);
  unsubSecond();
  assert.equal(sock1.sent.includes('unsubscribe roomMap2:shard2/E43N29'), true);

  // Simulate disconnect + reconnect: remaining active channel room:shard2/E43N29 must auto-resubscribe
  sock1.close();
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(sockets.length, 2);
  const sock2 = sockets[1];
  assert.deepEqual(sock2.sent, [
    'auth tok',
    'subscribe user:u1/console',
    'subscribe user:u1/cpu',
    'subscribe room:shard2/E43N29',
  ]);

  unsubRoom();
  assert.equal(sock2.sent.includes('unsubscribe room:shard2/E43N29'), true);

  // Explicit reconnect() closes current socket and re-establishes session with active subscriptions
  const unsubReconnect = client.subscribeChannel('room:shard2/E44N28', () => {});
  sock2.emit('message', {data: JSON.stringify(['room:shard2/E44N28', {gameTime: 43}])});
  const triggered = client.reconnect();
  assert.equal(triggered, true);
  assert.equal(client.getStatus().authenticated, false);
  await new Promise(resolve => setTimeout(resolve, 40));
  assert.equal(sockets.length, 3);
  const sock3 = sockets[2];
  assert.deepEqual(sock3.sent, [
    'auth tok',
    'subscribe user:u1/console',
    'subscribe user:u1/cpu',
    'subscribe room:shard2/E44N28',
  ]);

  unsubReconnect();
  client.stop();
});

test('parseScreepsWsFrame parses mapVisual frames (string and null) while keeping non-mapVisual object guard', () => {
  const jsonl = '{"t":"t","text":"母巢压力58%","x":2,"y":45,"n":"E43N28","s":{"fontSize":5,"align":"left","color":"#80ff80"}}\n';
  const withShard = parseScreepsWsFrame(
    JSON.stringify(['mapVisual:u123/shard2', jsonl]),
  );
  assert.deepEqual(withShard, [{
    type: 'mapVisual',
    channel: 'mapVisual:u123/shard2',
    userId: 'u123',
    shard: 'shard2',
    payload: jsonl,
  }]);

  const nullPayload = parseScreepsWsFrame(
    JSON.stringify(['mapVisual:u123/shardSeason', null]),
  );
  assert.deepEqual(nullPayload, [{
    type: 'mapVisual',
    channel: 'mapVisual:u123/shardSeason',
    userId: 'u123',
    shard: 'shardSeason',
    payload: null,
  }]);

  const noShard = parseScreepsWsFrame(
    JSON.stringify(['mapVisual:u123', jsonl]),
    'shard0',
  );
  assert.deepEqual(noShard, [{
    type: 'mapVisual',
    channel: 'mapVisual:u123',
    userId: 'u123',
    shard: 'shard0',
    payload: jsonl,
  }]);

  // Non-mapVisual channels still reject string or null payloads
  assert.deepEqual(parseScreepsWsFrame(JSON.stringify(['room:shard2/E1N1', 'bad'])), [{
    type: 'unknown',
    raw: JSON.stringify(['room:shard2/E1N1', 'bad']),
  }]);
  assert.deepEqual(parseScreepsWsFrame(JSON.stringify(['roomMap2:shard2/E1N1', null])), [{
    type: 'unknown',
    raw: JSON.stringify(['roomMap2:shard2/E1N1', null]),
  }]);
});

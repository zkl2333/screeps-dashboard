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

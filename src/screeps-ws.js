const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 15_000, 60_000];

export function buildScreepsWsUrl(serverUrl) {
  const url = new URL(serverUrl);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const basePath = url.pathname.replace(/\/+$/, '');
  url.pathname = `${basePath}/socket/websocket`;
  url.search = '';
  url.hash = '';
  return url.toString();
}

export function parseScreepsWsFrame(rawText, defaultShard = 'shard0') {
  const text = typeof rawText === 'string' ? rawText.trim() : String(rawText ?? '').trim();
  if (!text) return [];
  if (text === 'o') return [{type: 'sockjs_open'}];
  if (text === 'h') return [{type: 'heartbeat'}];

  if (text.startsWith('a[')) {
    try {
      const inner = JSON.parse(text.slice(1));
      if (Array.isArray(inner)) {
        return inner.flatMap(item => parseScreepsWsFrame(item, defaultShard));
      }
    } catch {
      return [{type: 'unknown', raw: text}];
    }
  }

  if (text.startsWith('auth ok')) {
    return [{type: 'auth_ok'}];
  }
  if (text.startsWith('auth failed')) {
    return [{type: 'auth_failed'}];
  }
  if (text.startsWith('time ')) {
    return [{type: 'server_time', time: Number(text.slice(5)) || null}];
  }

  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed) || parsed.length < 2) return [{type: 'unknown', raw: text}];
      const [channel, payload] = parsed;
      if (typeof channel !== 'string') {
        return [{type: 'unknown', raw: text}];
      }

      const mapVisualMatch = channel.match(/^mapVisual:([^/]+)(?:\/([^/]+))?$/);
      if (mapVisualMatch) {
        if (payload !== null && typeof payload !== 'string') {
          return [{type: 'unknown', raw: text}];
        }
        return [{
          type: 'mapVisual',
          channel,
          userId: mapVisualMatch[1],
          shard: mapVisualMatch[2] || defaultShard,
          payload: typeof payload === 'string' ? payload : null,
        }];
      }

      if (!payload || typeof payload !== 'object') {
        return [{type: 'unknown', raw: text}];
      }

      const consoleMatch = channel.match(/^user:([^/]+)\/console$/);
      if (consoleMatch) {
        return [{
          type: 'console',
          userId: consoleMatch[1],
          shard: payload.shard || defaultShard,
          logs: Array.isArray(payload.messages?.log) ? payload.messages.log : [],
          results: Array.isArray(payload.messages?.results) ? payload.messages.results : [],
          error: typeof payload.error === 'string' && payload.error ? payload.error : null,
        }];
      }

      const cpuMatch = channel.match(/^user:([^/]+)\/cpu$/);
      if (cpuMatch) {
        return [{
          type: 'cpu',
          userId: cpuMatch[1],
          shard: payload.shard || defaultShard,
          cpu: Number.isFinite(Number(payload.cpu)) ? Number(payload.cpu) : null,
          cpuLimit: Number.isFinite(Number(payload.cpuLimit)) ? Number(payload.cpuLimit) : null,
          bucket: Number.isFinite(Number(payload.bucket)) ? Number(payload.bucket) : null,
          memory: Number.isFinite(Number(payload.memory)) ? Number(payload.memory) : null,
          memoryLimit: Number.isFinite(Number(payload.memoryLimit)) ? Number(payload.memoryLimit) : null,
        }];
      }

      const roomMapMatch = channel.match(/^roomMap2:(?:([^/]+)\/)?([EW]\d+[NS]\d+)$/);
      if (roomMapMatch) {
        return [{
          type: 'roomMap2',
          channel,
          shard: roomMapMatch[1] || defaultShard,
          room: roomMapMatch[2],
          payload,
        }];
      }

      const roomMatch = channel.match(/^room:(?:([^/]+)\/)?([EW]\d+[NS]\d+)$/);
      if (roomMatch) {
        return [{
          type: 'room',
          channel,
          shard: roomMatch[1] || defaultShard,
          room: roomMatch[2],
          payload,
        }];
      }

      return [{type: 'channel', channel, payload}];
    } catch {
      return [{type: 'unknown', raw: text}];
    }
  }

  return [{type: 'unknown', raw: text}];
}

export class ScreepsWsClient {
  constructor({
    serverUrl,
    token,
    defaultShard = 'shard0',
    userId = null,
    api = null,
    enabled = true,
    WebSocketImpl = globalThis.WebSocket,
    pingIntervalMs = 25_000,
    staleTimeoutMs = 90_000,
    reconnectDelaysMs = RECONNECT_DELAYS_MS,
    onConsole,
    onCpu,
    onStateChange,
    logger = console,
  }) {
    this.serverUrl = serverUrl;
    this.token = token;
    this.defaultShard = defaultShard;
    this.userId = userId;
    this.api = api;
    this.enabled = enabled;
    this.WebSocketImpl = WebSocketImpl;
    this.pingIntervalMs = pingIntervalMs;
    this.staleTimeoutMs = staleTimeoutMs;
    this.reconnectDelaysMs = reconnectDelaysMs;
    this.onConsole = onConsole;
    this.onCpu = onCpu;
    this.onStateChange = onStateChange;
    this.logger = logger;

    this.ws = null;
    this.stopped = false;
    this.connected = false;
    this.authenticated = false;
    this.reconnectAttempts = 0;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.lastConnectedAt = null;
    this.lastMessageAt = null;
    this.lastError = null;
    this.disconnectedSince = null;
    this.channelListeners = new Map();
  }

  subscribeChannel(channel, listener) {
    if (typeof channel !== 'string' || !channel.trim()) {
      throw new Error('channel must be a non-empty string');
    }
    if (typeof listener !== 'function') {
      throw new Error('listener must be a function');
    }
    const normalizedChannel = channel.trim();
    let listeners = this.channelListeners.get(normalizedChannel);
    const wasEmpty = !listeners || listeners.size === 0;
    if (!listeners) {
      listeners = new Set();
      this.channelListeners.set(normalizedChannel, listeners);
    }
    listeners.add(listener);

    if (wasEmpty && this.#isSocketReady()) {
      this.#safeSend(`subscribe ${normalizedChannel}`);
    }

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      const current = this.channelListeners.get(normalizedChannel);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        this.channelListeners.delete(normalizedChannel);
        if (this.#isSocketReady()) {
          this.#safeSend(`unsubscribe ${normalizedChannel}`);
        }
      }
    };
  }

  async start() {
    if (!this.enabled) return;
    this.stopped = false;
    await this.#connect();
  }

  reconnect() {
    if (this.stopped || !this.enabled) return false;
    this.#stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempts = 0;
    const socket = this.ws;
    if (socket) {
      this.ws = null;
      this.connected = false;
      this.authenticated = false;
      if (!this.disconnectedSince) this.disconnectedSince = new Date().toISOString();
      try {
        socket.close(4000, 'reconnect');
      } catch {
        // ignore close errors
      }
      this.#emitState();
      this.#scheduleReconnect();
      return true;
    }
    void this.#connect();
    return true;
  }

  stop() {
    this.stopped = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.reconnectTimer = null;
    this.pingTimer = null;
    if (this.ws) {
      try {
        this.ws.close(1000, 'shutdown');
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    this.connected = false;
    this.authenticated = false;
    this.#emitState();
  }

  getStatus() {
    return {
      enabled: this.enabled,
      connected: this.connected,
      authenticated: this.authenticated,
      userId: this.userId,
      reconnectAttempts: this.reconnectAttempts,
      lastConnectedAt: this.lastConnectedAt,
      lastMessageAt: this.lastMessageAt,
      lastError: this.lastError,
      disconnectedSince: this.disconnectedSince,
      subscribedChannels: this.channelListeners.size,
    };
  }

  #isSocketReady() {
    if (!this.ws || !this.authenticated) return false;
    return this.ws.readyState === undefined || this.ws.readyState === 1;
  }

  #safeSend(message) {
    if (!this.ws) return false;
    try {
      this.ws.send(message);
      return true;
    } catch (error) {
      this.logger.warn?.(`Screeps WS send failed: ${error.message}`);
      return false;
    }
  }

  #dispatchChannelFrame(frame, receivedAt) {
    const listeners = this.channelListeners.get(frame.channel);
    if (!listeners || listeners.size === 0) return;
    const event = {...frame, receivedAt};
    for (const listener of [...listeners]) {
      try {
        void listener(event);
      } catch (error) {
        this.logger.warn?.(`Screeps WS channel listener error (${frame.channel}): ${error?.message || error}`);
      }
    }
  }

  async #resolveUserId() {
    if (this.userId) return this.userId;
    if (!this.api) throw new Error('Screeps API client is required to resolve userId');
    const me = await this.api.get('/api/auth/me');
    if (!me?._id) throw new Error('Failed to resolve Screeps userId from /api/auth/me');
    this.userId = me._id;
    return this.userId;
  }

  async #connect() {
    if (this.stopped) return;
    if (typeof this.WebSocketImpl !== 'function') {
      this.lastError = 'WebSocket implementation unavailable';
      this.#emitState();
      return;
    }

    try {
      await this.#resolveUserId();
    } catch (error) {
      this.lastError = error.message;
      if (!this.disconnectedSince) this.disconnectedSince = new Date().toISOString();
      this.#emitState();
      this.#scheduleReconnect();
      return;
    }

    const wsUrl = buildScreepsWsUrl(this.serverUrl);
    const socket = new this.WebSocketImpl(wsUrl);
    this.ws = socket;

    const handleOpen = () => {
      if (this.ws !== socket || this.stopped) return;
      this.connected = true;
      this.authenticated = false;
      this.lastConnectedAt = new Date().toISOString();
      this.lastMessageAt = this.lastConnectedAt;
      this.lastError = null;
      this.#emitState();
      socket.send(`auth ${this.token}`);
      this.#startPing();
    };

    const handleMessage = event => {
      if (this.ws !== socket || this.stopped) return;
      const nowIso = new Date().toISOString();
      this.lastMessageAt = nowIso;
      const data = typeof event?.data === 'string' ? event.data : String(event?.data ?? '');
      const frames = parseScreepsWsFrame(data, this.defaultShard);
      for (const frame of frames) {
        if (frame.type === 'auth_ok') {
          this.authenticated = true;
          this.reconnectAttempts = 0;
          this.disconnectedSince = null;
          this.lastError = null;
          socket.send(`subscribe user:${this.userId}/console`);
          socket.send(`subscribe user:${this.userId}/cpu`);
          for (const [channel, listeners] of this.channelListeners.entries()) {
            if (listeners.size > 0) {
              this.#safeSend(`subscribe ${channel}`);
            }
          }
          this.#emitState();
        } else if (frame.type === 'auth_failed') {
          this.authenticated = false;
          this.lastError = 'WebSocket auth failed';
          this.#emitState();
          socket.close();
        } else if (frame.type === 'console') {
          void this.onConsole?.({...frame, receivedAt: nowIso});
        } else if (frame.type === 'cpu') {
          void this.onCpu?.({...frame, receivedAt: nowIso});
        } else if (frame.type === 'roomMap2' || frame.type === 'room' || frame.type === 'mapVisual' || frame.type === 'channel') {
          this.#dispatchChannelFrame(frame, nowIso);
        }
      }
    };

    const handleClose = () => {
      if (this.ws !== socket) return;
      this.#stopPing();
      this.ws = null;
      this.connected = false;
      this.authenticated = false;
      if (!this.disconnectedSince) this.disconnectedSince = new Date().toISOString();
      this.#emitState();
      if (!this.stopped) this.#scheduleReconnect();
    };

    const handleError = err => {
      if (this.ws !== socket) return;
      const message = err?.message || err?.error?.message || 'WebSocket connection error';
      this.lastError = String(message);
      this.logger.warn?.(`Screeps WS error: ${this.lastError}`);
      this.#emitState();
    };

    if (typeof socket.addEventListener === 'function') {
      socket.addEventListener('open', handleOpen);
      socket.addEventListener('message', handleMessage);
      socket.addEventListener('close', handleClose);
      socket.addEventListener('error', handleError);
    } else {
      socket.onopen = handleOpen;
      socket.onmessage = handleMessage;
      socket.onclose = handleClose;
      socket.onerror = handleError;
    }
  }

  #startPing() {
    this.#stopPing();
    if (this.pingIntervalMs <= 0) return;
    this.pingTimer = setInterval(() => {
      if (!this.ws || !this.connected) return;
      const lastMsgMs = this.lastMessageAt ? new Date(this.lastMessageAt).getTime() : 0;
      if (this.staleTimeoutMs > 0 && lastMsgMs && Date.now() - lastMsgMs > this.staleTimeoutMs) {
        this.lastError = 'WebSocket heartbeat timeout';
        try {
          this.ws.close();
        } catch {
          // ignore
        }
        return;
      }
      try {
        if (typeof this.ws.ping === 'function') {
          this.ws.ping();
        } else {
          this.ws.send('ping');
        }
      } catch {
        // ignore send errors, close handler will reconnect
      }
    }, this.pingIntervalMs);
    this.pingTimer.unref?.();
  }

  #stopPing() {
    if (this.pingTimer) clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  #scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    const idx = Math.min(this.reconnectAttempts, this.reconnectDelaysMs.length - 1);
    const delayMs = this.reconnectDelaysMs[idx] || 5000;
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.#connect();
    }, delayMs);
    this.reconnectTimer.unref?.();
  }

  #emitState() {
    this.onStateChange?.(this.getStatus());
  }
}

import {createHash} from 'node:crypto';

export const OUTBOX_CONSOLE_PREFIX = '[HM_OUTBOX_V1]';

const LEVEL_ALIASES = {
  critical: 'critical',
  fatal: 'critical',
  p0: 'critical',
  warning: 'warning',
  warn: 'warning',
  p1: 'warning',
  info: 'info',
  p2: 'info',
  audit: 'audit',
};

export function normalizeOutboxLevel(level, fallback = 'info') {
  if (typeof level !== 'string') return fallback;
  return LEVEL_ALIASES[level.trim().toLowerCase()] || fallback;
}

export function parseOutboxConsoleLine(line, fallbackShard = 'unknown') {
  if (typeof line !== 'string') return {matched: false};
  const trimmed = line.trim();
  if (!trimmed.startsWith(OUTBOX_CONSOLE_PREFIX)) return {matched: false};

  const jsonPart = trimmed.slice(OUTBOX_CONSOLE_PREFIX.length).trim();
  if (!jsonPart) {
    return {matched: true, valid: false, error: 'Empty outbox payload'};
  }

  let raw;
  try {
    raw = JSON.parse(jsonPart);
  } catch (error) {
    return {matched: true, valid: false, error: `Invalid outbox JSON: ${error.message}`};
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {matched: true, valid: false, error: 'Outbox payload must be an object'};
  }

  const seq = Number(raw.id);
  if (!Number.isInteger(seq) || seq <= 0) {
    return {matched: true, valid: false, error: 'Outbox event id must be a positive integer'};
  }

  const message = typeof raw.msg === 'string' ? raw.msg.trim() : '';
  if (!message) {
    return {matched: true, valid: false, error: 'Outbox event msg is required'};
  }

  const shard = typeof raw.sh === 'string' && raw.sh.trim() ? raw.sh.trim() : fallbackShard;
  const level = normalizeOutboxLevel(raw.lv, 'info');
  const category = typeof raw.cat === 'string' && raw.cat.trim() ? raw.cat.trim() : 'default';
  const room = typeof raw.r === 'string' && raw.r.trim() ? raw.r.trim() : null;
  const gameTick = Number.isFinite(Number(raw.t)) ? Math.floor(Number(raw.t)) : 0;
  const dedupeKey = typeof raw.k === 'string' && raw.k.trim()
    ? raw.k.trim()
    : `${level}:${category}:${room || 'global'}`;

  return {
    matched: true,
    valid: true,
    event: {
      source: 'outbox',
      shard,
      seq,
      gameTick,
      level,
      category,
      room,
      dedupeKey,
      message,
      rawJson: jsonPart,
    },
  };
}

export function extractConsoleErrorEvent(errorText, {
  shard = 'unknown',
  gameTick = 0,
  now = new Date(),
  dedupeWindowMs = 60_000,
} = {}) {
  const raw = String(errorText || '').trim();
  if (!raw) return null;

  const lines = raw.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const firstLine = (lines[0] || raw).slice(0, 240);
  const signature = lines.slice(0, 2).join('\n');
  const hash = createHash('sha256').update(signature).digest('hex').slice(0, 12);
  const roomMatch = raw.match(/\b([EW]\d+[NS]\d+)\b/);
  const room = roomMatch ? roomMatch[1] : null;
  const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
  const bucket = dedupeWindowMs > 0 ? Math.floor(nowMs / dedupeWindowMs) : nowMs;
  const dedupeKey = `err:${shard}:${hash}`;
  const dedupeUid = `err:${shard}:${hash}:${bucket}`;

  return {
    source: 'console_error',
    shard,
    seq: null,
    gameTick: Number.isFinite(Number(gameTick)) ? Math.floor(Number(gameTick)) : 0,
    level: 'critical',
    category: 'runtime_error',
    room,
    dedupeKey,
    dedupeUid,
    message: firstLine,
    rawJson: JSON.stringify({error: raw.slice(0, 3500)}),
  };
}

export class OutboxIngestor {
  constructor({store, notifier = null, onGapDetected = null, onLog = null, onAlert = null, logger = console}) {
    this.store = store;
    this.notifier = notifier;
    this.onGapDetected = onGapDetected;
    this.onLog = onLog;
    this.onAlert = onAlert;
    this.logger = logger;
  }

  async ingestConsoleFrame({shard, logs = [], results = [], error = null, gameTick = 0, receivedAt = new Date().toISOString()}) {
    const insertedEvents = [];
    const gaps = [];
    const loggedEntries = [];

    for (const line of logs) {
      const parsed = parseOutboxConsoleLine(String(line ?? ''), shard);
      if (parsed.matched) {
        if (!parsed.valid) {
          this.logger.warn?.(`Ignored malformed outbox line on ${shard}: ${parsed.error}`);
          continue;
        }
        const outcome = await this.#ingestOutboxEvent(parsed.event, {origin: 'ws', receivedAt, detectGap: true});
        if (outcome.gap) gaps.push(outcome.gap);
        if (outcome.insertedEvent) insertedEvents.push(outcome.insertedEvent);
      } else {
        const text = String(line ?? '');
        if (!text) continue;
        const row = this.store.appendConsoleLog({
          shard,
          gameTick,
          isError: false,
          channel: 'console',
          message: text,
          createdAt: receivedAt,
        });
        loggedEntries.push(row);
        this.onLog?.(row);
      }
    }

    for (const line of results) {
      const text = String(line ?? '').trim();
      if (!text) continue;
      const row = this.store.appendConsoleLog({
        shard,
        gameTick,
        isError: false,
        channel: 'result',
        message: text,
        createdAt: receivedAt,
      });
      loggedEntries.push(row);
      this.onLog?.(row);
    }

    if (error && String(error).trim()) {
      const errStr = String(error);
      const logRow = this.store.appendConsoleLog({
        shard,
        gameTick,
        isError: true,
        channel: 'error',
        message: errStr,
        createdAt: receivedAt,
      });
      loggedEntries.push(logRow);
      this.onLog?.(logRow);

      const errEvent = extractConsoleErrorEvent(errStr, {shard, gameTick, now: receivedAt});
      if (errEvent) {
        const result = this.store.insertOutboxEvent({
          ...errEvent,
          origin: 'ws_error',
          createdAt: receivedAt,
        });
        if (result.inserted && result.event) {
          insertedEvents.push(result.event);
          this.onAlert?.(result.event);
          await this.notifier?.notify(result.event);
        }
      }
    }

    return {insertedEvents, gaps, loggedEntries};
  }

  async ingestMemorySnapshot({shard, memoryData, receivedAt = new Date().toISOString()}) {
    if (!memoryData || typeof memoryData !== 'object' || memoryData.v !== 1 || !Array.isArray(memoryData.items)) {
      return {insertedEvents: [], latestSeq: null};
    }

    const items = [...memoryData.items].sort((a, b) => Number(a?.id || 0) - Number(b?.id || 0));
    const insertedEvents = [];

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const seq = Number(item.id);
      const message = typeof item.msg === 'string' ? item.msg.trim() : '';
      if (!Number.isInteger(seq) || seq <= 0 || !message) continue;

      const event = {
        source: 'outbox',
        shard: typeof item.sh === 'string' && item.sh.trim() ? item.sh.trim() : shard,
        seq,
        gameTick: Number.isFinite(Number(item.t)) ? Math.floor(Number(item.t)) : 0,
        level: normalizeOutboxLevel(item.lv, 'info'),
        category: typeof item.cat === 'string' && item.cat.trim() ? item.cat.trim() : 'default',
        room: typeof item.r === 'string' && item.r.trim() ? item.r.trim() : null,
        dedupeKey: typeof item.k === 'string' && item.k.trim()
          ? item.k.trim()
          : `${normalizeOutboxLevel(item.lv, 'info')}:${item.cat || 'default'}:${item.r || 'global'}`,
        message,
        rawJson: JSON.stringify(item),
      };

      const outcome = await this.#ingestOutboxEvent(event, {origin: 'memory_backfill', receivedAt, detectGap: false});
      if (outcome.insertedEvent) insertedEvents.push(outcome.insertedEvent);
    }

    const declaredSeq = Number(memoryData.seq);
    if (Number.isInteger(declaredSeq) && declaredSeq > 0) {
      const current = this.store.getHeartbeat(shard)?.lastOutboxSeq ?? 0;
      if (declaredSeq > current) {
        this.store.upsertHeartbeat({shard, lastOutboxSeq: declaredSeq, updatedAt: receivedAt});
      }
    }

    return {
      insertedEvents,
      latestSeq: Number.isInteger(declaredSeq) ? declaredSeq : null,
    };
  }

  async #ingestOutboxEvent(event, {origin, receivedAt, detectGap}) {
    const heartbeat = this.store.getHeartbeat(event.shard);
    const lastSeq = heartbeat?.lastOutboxSeq ?? null;
    let gap = null;

    if (detectGap && lastSeq !== null && event.seq > lastSeq + 1) {
      gap = {shard: event.shard, expectedSeq: lastSeq + 1, actualSeq: event.seq};
      this.onGapDetected?.(gap);
    }

    const res = this.store.insertOutboxEvent({
      ...event,
      origin,
      createdAt: receivedAt,
    });

    const nextSeq = lastSeq === null ? event.seq : Math.max(lastSeq, event.seq);
    this.store.upsertHeartbeat({
      shard: event.shard,
      lastOutboxSeq: nextSeq,
      updatedAt: receivedAt,
    });

    if (res.inserted && res.event) {
      this.onAlert?.(res.event);
      await this.notifier?.notify(res.event);
      return {insertedEvent: res.event, gap};
    }

    return {insertedEvent: null, gap};
  }
}

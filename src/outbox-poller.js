import {gunzipSync} from 'node:zlib';

export function decodeMemoryValue(data) {
  if (data === null || data === undefined || data === 'undefined') return null;

  if (typeof data === 'object') return data;
  if (typeof data !== 'string') return null;

  const trimmed = data.trim();
  if (!trimmed || trimmed === 'undefined') return null;

  let jsonText = trimmed;
  if (trimmed.startsWith('gz:')) {
    const buffer = Buffer.from(trimmed.slice(3), 'base64');
    jsonText = gunzipSync(buffer).toString('utf8');
  }

  return JSON.parse(jsonText);
}

export class OutboxPoller {
  constructor({
    api,
    ingestor,
    getShards,
    getWsStatus = null,
    pollIntervalMs = 1_800_000,
    degradedPollIntervalMs = 300_000,
    minBackfillIntervalMs = 300_000,
    wsDisconnectGraceMs = 300_000,
    logger = console,
  }) {
    this.api = api;
    this.ingestor = ingestor;
    this.getShards = getShards;
    this.getWsStatus = getWsStatus;
    this.pollIntervalMs = pollIntervalMs;
    this.degradedPollIntervalMs = degradedPollIntervalMs;
    this.minBackfillIntervalMs = minBackfillIntervalMs;
    this.wsDisconnectGraceMs = wsDisconnectGraceMs;
    this.logger = logger;

    this.timer = null;
    this.lastPollAt = null;
    this.lastBackfillAtByShard = new Map();
    this.lastPollAtByShard = new Map();
    this.lastReason = null;
    this.lastError = null;
    this.dailyDate = null;
    this.dailyMemoryCalls = 0;
    this.totalMemoryCalls = 0;
    this.inflight = new Set();
  }

  start() {
    if (this.timer) return;
    const tickMs = Math.min(60_000, Math.max(5_000, this.degradedPollIntervalMs));
    this.timer = setInterval(() => {
      void this.tick();
    }, tickMs);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(nowMs = Date.now()) {
    const shards = this.#resolveShards();
    if (!shards.length) return [];

    const wsDegraded = this.#isWsDegraded(nowMs);
    const intervalMs = wsDegraded ? this.degradedPollIntervalMs : this.pollIntervalMs;
    const reason = wsDegraded ? 'ws_degraded' : 'scheduled_reconcile';

    const results = [];
    for (const shard of shards) {
      const last = this.lastPollAtByShard.get(shard) ?? 0;
      if (last === 0 || nowMs - last >= intervalMs) {
        results.push(await this.pollShard(shard, {reason, nowMs}));
      }
    }
    return results;
  }

  async requestBackfill(shard, reason = 'seq_gap', nowMs = Date.now()) {
    const last = this.lastBackfillAtByShard.get(shard) ?? 0;
    if (last && nowMs - last < this.minBackfillIntervalMs) {
      return {skipped: true, reason: 'rate_limited', shard};
    }
    return this.pollShard(shard, {reason, nowMs, isBackfill: true});
  }

  async pollShard(shard, {reason = 'manual', nowMs = Date.now(), isBackfill = false} = {}) {
    if (!shard || this.inflight.has(shard)) return {skipped: true, reason: 'inflight', shard};
    this.inflight.add(shard);
    const nowIso = new Date(nowMs).toISOString();
    if (isBackfill) this.lastBackfillAtByShard.set(shard, nowMs);

    try {
      this.#countMemoryCall(nowIso);
      const response = await this.api.get('/api/user/memory', {path: 'hivemind.outbox', shard});
      const decoded = decodeMemoryValue(response?.data);
      this.lastPollAt = nowIso;
      this.lastPollAtByShard.set(shard, nowMs);
      this.lastReason = reason;
      this.lastError = null;

      if (!decoded) {
        return {ok: true, shard, empty: true, insertedCount: 0};
      }

      const ingested = await this.ingestor.ingestMemorySnapshot({
        shard,
        memoryData: decoded,
        receivedAt: nowIso,
      });

      return {
        ok: true,
        shard,
        insertedCount: ingested.insertedEvents.length,
        latestSeq: ingested.latestSeq,
      };
    } catch (error) {
      this.lastError = error.message;
      this.logger.warn?.(`Outbox poll failed for ${shard} (${reason}): ${error.message}`);
      return {ok: false, shard, error: error.message};
    } finally {
      this.inflight.delete(shard);
    }
  }

  getStatus(nowMs = Date.now()) {
    this.#syncDate(new Date(nowMs).toISOString());
    return {
      pollIntervalMs: this.pollIntervalMs,
      degradedPollIntervalMs: this.degradedPollIntervalMs,
      minBackfillIntervalMs: this.minBackfillIntervalMs,
      wsDegraded: this.#isWsDegraded(nowMs),
      lastPollAt: this.lastPollAt,
      lastReason: this.lastReason,
      lastError: this.lastError,
      dailyMemoryCalls: this.dailyMemoryCalls,
      totalMemoryCalls: this.totalMemoryCalls,
      dailyQuotaLimit: 1440,
    };
  }

  #resolveShards() {
    const raw = typeof this.getShards === 'function' ? this.getShards() : this.getShards;
    return Array.isArray(raw) ? [...new Set(raw.filter(Boolean))] : [];
  }

  #isWsDegraded(nowMs) {
    const ws = this.getWsStatus?.();
    if (!ws || ws.enabled === false) return true;
    if (ws.authenticated) return false;
    if (!ws.disconnectedSince) return false;
    return nowMs - new Date(ws.disconnectedSince).getTime() >= this.wsDisconnectGraceMs;
  }

  #syncDate(nowIso) {
    const dateKey = nowIso.slice(0, 10);
    if (this.dailyDate !== dateKey) {
      this.dailyDate = dateKey;
      this.dailyMemoryCalls = 0;
    }
  }

  #countMemoryCall(nowIso) {
    this.#syncDate(nowIso);
    this.dailyMemoryCalls++;
    this.totalMemoryCalls++;
  }
}

import {mkdirSync, statSync} from 'node:fs';
import {dirname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const VALID_SOURCES = new Set(['outbox', 'console_error', 'watchdog']);
const VALID_LEVELS = new Set(['critical', 'warning', 'info', 'audit']);

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function normalizeIso(value, fallback = new Date().toISOString()) {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toISOString();
}

function mapEventRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    source: row.source,
    shard: row.shard,
    seq: row.seq ?? null,
    gameTick: row.game_tick,
    level: row.level,
    category: row.category,
    room: row.room ?? null,
    dedupeKey: row.dedupe_key,
    message: row.message,
    origin: row.origin ?? null,
    rawJson: row.raw_json ?? null,
    createdAt: row.created_at,
    ackedAt: row.acked_at ?? null,
  };
}

function mapLogRow(row) {
  return {
    id: row.id,
    shard: row.shard,
    gameTick: row.game_tick ?? null,
    isError: Boolean(row.is_error),
    channel: row.channel,
    message: row.message,
    createdAt: row.created_at,
  };
}

function mapHeartbeatRow(row) {
  if (!row) return null;
  return {
    shard: row.shard,
    state: row.state,
    lastWsAt: row.last_ws_at ?? null,
    lastGameTick: row.last_game_tick ?? null,
    lastTickAdvancedAt: row.last_tick_advanced_at ?? null,
    lastOutboxSeq: row.last_outbox_seq ?? null,
    lastCpuUsed: row.last_cpu_used ?? null,
    lastCpuLimit: row.last_cpu_limit ?? null,
    lastCpuBucket: row.last_cpu_bucket ?? null,
    lastMemUsed: row.last_mem_used ?? null,
    lastMemLimit: row.last_mem_limit ?? null,
    consecutiveStalls: row.consecutive_stalls ?? 0,
    downSince: row.down_since ?? null,
    lastAlertedAt: row.last_alerted_at ?? null,
    lastError: row.last_error ?? null,
    updatedAt: row.updated_at,
  };
}

function mapDeliveryRow(row) {
  let eventIds = [];
  try {
    eventIds = JSON.parse(row.event_ids || '[]');
  } catch {
    eventIds = [];
  }
  return {
    id: row.id,
    eventId: row.event_id ?? null,
    eventIds,
    channel: row.channel,
    targetLabel: row.target_label,
    level: row.level,
    title: row.title,
    bodyPreview: row.body_preview,
    status: row.status,
    suppressReason: row.suppress_reason ?? null,
    httpStatus: row.http_status ?? null,
    error: row.error ?? null,
    attempts: row.attempts ?? 0,
    sentAt: row.sent_at ?? null,
    createdAt: row.created_at,
  };
}

function mapMuteRuleRow(row) {
  return {
    id: row.id,
    name: row.name,
    enabled: Boolean(row.enabled),
    shard: row.shard ?? null,
    room: row.room ?? null,
    category: row.category ?? null,
    level: row.level ?? null,
    dedupeKey: row.dedupe_key ?? null,
    bypassCritical: Boolean(row.bypass_critical),
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at,
  };
}

export class AlertStore {
  constructor(pathOrOptions = ':memory:') {
    const options = typeof pathOrOptions === 'string' ? {path: pathOrOptions} : (pathOrOptions || {});
    this.path = options.path || ':memory:';
    this.maxConsoleLogs = clampInt(options.maxConsoleLogs ?? 3000, 50, 50_000, 3000);
    if (options.db) {
      this.db = options.db;
      this.ownsDb = false;
    } else {
      if (this.path !== ':memory:') mkdirSync(dirname(this.path), {recursive: true});
      this.db = new DatabaseSync(this.path);
      this.ownsDb = true;
      this.db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA busy_timeout = 5000;
        PRAGMA synchronous = NORMAL;
      `);
    }

    this.#ensureSchema();
    this.#prepareStatements();
  }

  #ensureSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS outbox_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source TEXT NOT NULL CHECK (source IN ('outbox', 'console_error', 'watchdog')),
        shard TEXT NOT NULL,
        seq INTEGER,
        game_tick INTEGER NOT NULL DEFAULT 0,
        level TEXT NOT NULL CHECK (level IN ('critical', 'warning', 'info', 'audit')),
        category TEXT NOT NULL,
        room TEXT,
        dedupe_key TEXT NOT NULL,
        dedupe_uid TEXT,
        message TEXT NOT NULL,
        origin TEXT,
        raw_json TEXT,
        created_at TEXT NOT NULL,
        acked_at TEXT,
        UNIQUE (shard, seq)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_outbox_events_dedupe_uid
        ON outbox_events (dedupe_uid) WHERE dedupe_uid IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_outbox_events_query
        ON outbox_events (created_at DESC, level, shard, category);
      CREATE INDEX IF NOT EXISTS idx_outbox_events_room
        ON outbox_events (shard, room, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_outbox_events_unacked
        ON outbox_events (acked_at, level, created_at DESC);

      CREATE TABLE IF NOT EXISTS console_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shard TEXT NOT NULL,
        game_tick INTEGER,
        is_error INTEGER NOT NULL DEFAULT 0,
        channel TEXT NOT NULL DEFAULT 'console',
        message TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_console_logs_query
        ON console_logs (id DESC, shard, is_error);

      CREATE TABLE IF NOT EXISTS shard_heartbeats (
        shard TEXT PRIMARY KEY,
        state TEXT NOT NULL DEFAULT 'healthy' CHECK (state IN ('healthy', 'suspect', 'down')),
        last_ws_at TEXT,
        last_game_tick INTEGER,
        last_tick_advanced_at TEXT,
        last_outbox_seq INTEGER,
        last_cpu_used REAL,
        last_cpu_limit REAL,
        last_cpu_bucket REAL,
        last_mem_used REAL,
        last_mem_limit REAL,
        consecutive_stalls INTEGER NOT NULL DEFAULT 0,
        down_since TEXT,
        last_alerted_at TEXT,
        last_error TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notification_deliveries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id INTEGER,
        event_ids TEXT NOT NULL,
        channel TEXT NOT NULL,
        target_label TEXT NOT NULL,
        level TEXT NOT NULL,
        title TEXT NOT NULL,
        body_preview TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'suppressed', 'failed')),
        suppress_reason TEXT,
        http_status INTEGER,
        error TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        sent_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_deliveries_created
        ON notification_deliveries (created_at DESC, status);

      CREATE TABLE IF NOT EXISTS mute_rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        shard TEXT,
        room TEXT,
        category TEXT,
        level TEXT,
        dedupe_key TEXT,
        bypass_critical INTEGER NOT NULL DEFAULT 0,
        expires_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mute_rules_active
        ON mute_rules (enabled, expires_at);

      CREATE TABLE IF NOT EXISTS metrics_points (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        shard TEXT NOT NULL,
        scope TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        metric TEXT NOT NULL,
        value REAL NOT NULL,
        resolution_sec INTEGER NOT NULL DEFAULT 60,
        recorded_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_metrics_points_lookup
        ON metrics_points (shard, scope, target, metric, recorded_at DESC);
    `);

    this.#ensureColumn('outbox_events', 'origin', 'TEXT');
    this.#ensureColumn('outbox_events', 'raw_json', 'TEXT');
    this.#ensureColumn('outbox_events', 'dedupe_uid', 'TEXT');
    this.#ensureColumn('shard_heartbeats', 'last_cpu_used', 'REAL');
    this.#ensureColumn('shard_heartbeats', 'last_cpu_limit', 'REAL');
    this.#ensureColumn('shard_heartbeats', 'last_cpu_bucket', 'REAL');
    this.#ensureColumn('shard_heartbeats', 'last_mem_used', 'REAL');
    this.#ensureColumn('shard_heartbeats', 'last_mem_limit', 'REAL');
    this.#ensureColumn('mute_rules', 'bypass_critical', 'INTEGER NOT NULL DEFAULT 0');
  }

  #ensureColumn(table, column, definition) {
    const columns = this.db.prepare(`PRAGMA table_info(${table})`).all();
    if (!columns.some(col => col.name === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  #prepareStatements() {
    this.stmtInsertEvent = this.db.prepare(`
      INSERT OR IGNORE INTO outbox_events (
        source, shard, seq, game_tick, level, category, room,
        dedupe_key, dedupe_uid, message, origin, raw_json, created_at, acked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    this.stmtGetEventById = this.db.prepare('SELECT * FROM outbox_events WHERE id = ?');
    this.stmtGetEventByShardSeq = this.db.prepare('SELECT * FROM outbox_events WHERE shard = ? AND seq = ?');
    this.stmtGetEventByDedupeUid = this.db.prepare('SELECT * FROM outbox_events WHERE dedupe_uid = ?');

    this.stmtInsertLog = this.db.prepare(`
      INSERT INTO console_logs (shard, game_tick, is_error, channel, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    this.stmtPruneLogs = this.db.prepare(`
      DELETE FROM console_logs
      WHERE id < (SELECT id FROM console_logs ORDER BY id DESC LIMIT 1 OFFSET ?)
    `);

    this.stmtInsertMetric = this.db.prepare(`
      INSERT INTO metrics_points (shard, scope, target, metric, value, resolution_sec, recorded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
  }

  insertOutboxEvent(input) {
    const source = VALID_SOURCES.has(input.source) ? input.source : 'outbox';
    const level = VALID_LEVELS.has(input.level) ? input.level : 'info';
    const shard = String(input.shard || 'unknown');
    const seq = Number.isInteger(input.seq) ? input.seq : null;
    const gameTick = Number.isFinite(Number(input.gameTick)) ? Math.floor(Number(input.gameTick)) : 0;
    const category = String(input.category || 'default');
    const room = input.room ? String(input.room) : null;
    const dedupeKey = String(input.dedupeKey || `${level}:${category}:${room || 'global'}`);
    const dedupeUid = input.dedupeUid ? String(input.dedupeUid) : (seq !== null ? `seq:${shard}:${seq}` : null);
    const message = String(input.message || '').slice(0, 2000);
    const origin = input.origin ? String(input.origin) : null;
    const rawJson = input.rawJson ? String(input.rawJson).slice(0, 4096) : null;
    const createdAt = normalizeIso(input.createdAt);
    const ackedAt = input.ackedAt ? normalizeIso(input.ackedAt) : null;

    const res = this.stmtInsertEvent.run(
      source, shard, seq, gameTick, level, category, room,
      dedupeKey, dedupeUid, message, origin, rawJson, createdAt, ackedAt,
    );
    if (res.changes > 0) {
      return {
        inserted: true,
        event: mapEventRow(this.stmtGetEventById.get(Number(res.lastInsertRowid))),
      };
    }

    const existing = seq !== null
      ? this.stmtGetEventByShardSeq.get(shard, seq)
      : (dedupeUid ? this.stmtGetEventByDedupeUid.get(dedupeUid) : null);
    return {
      inserted: false,
      event: mapEventRow(existing),
    };
  }

  listAlerts(filters = {}) {
    const conditions = [];
    const params = [];

    if (filters.shard && filters.shard !== 'all') {
      conditions.push('shard = ?');
      params.push(filters.shard);
    }
    if (filters.level && filters.level !== 'all') {
      conditions.push('level = ?');
      params.push(filters.level);
    }
    if (filters.category && filters.category !== 'all') {
      conditions.push('category = ?');
      params.push(filters.category);
    }
    if (filters.room) {
      conditions.push('room = ?');
      params.push(filters.room);
    }
    if (filters.source && filters.source !== 'all') {
      conditions.push('source = ?');
      params.push(filters.source);
    }
    if (filters.acked === 'unacked') {
      conditions.push('acked_at IS NULL');
    } else if (filters.acked === 'acked') {
      conditions.push('acked_at IS NOT NULL');
    }
    if (filters.q) {
      conditions.push('(message LIKE ? OR category LIKE ? OR dedupe_key LIKE ? OR IFNULL(room, \'\') LIKE ?)');
      const like = `%${filters.q}%`;
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = clampInt(filters.limit ?? 100, 1, 500, 100);
    const offset = clampInt(filters.offset ?? 0, 0, 100_000, 0);

    const rows = this.db.prepare(`
      SELECT * FROM outbox_events
      ${whereClause}
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset);

    const totalRow = this.db.prepare(`SELECT COUNT(*) AS count FROM outbox_events ${whereClause}`).get(...params);

    return {
      items: rows.map(mapEventRow),
      total: Number(totalRow?.count || 0),
    };
  }

  getAlertById(id) {
    return mapEventRow(this.stmtGetEventById.get(Number(id)));
  }

  getAlertsSummary() {
    const countsByLevel = {critical: 0, warning: 0, info: 0, audit: 0};
    const unackedByLevel = {critical: 0, warning: 0, info: 0, audit: 0};

    const rows = this.db.prepare(`
      SELECT level, COUNT(*) AS total, SUM(CASE WHEN acked_at IS NULL THEN 1 ELSE 0 END) AS unacked
      FROM outbox_events
      GROUP BY level
    `).all();
    for (const row of rows) {
      if (row.level in countsByLevel) {
        countsByLevel[row.level] = Number(row.total || 0);
        unackedByLevel[row.level] = Number(row.unacked || 0);
      }
    }

    const recentCritical = this.db.prepare(`
      SELECT * FROM outbox_events
      WHERE level = 'critical' AND acked_at IS NULL
      ORDER BY created_at DESC, id DESC
      LIMIT 10
    `).all().map(mapEventRow);

    return {
      countsByLevel,
      unackedByLevel,
      total: Object.values(countsByLevel).reduce((a, b) => a + b, 0),
      unackedTotal: Object.values(unackedByLevel).reduce((a, b) => a + b, 0),
      recentCritical,
    };
  }

  ackAlert(id, ackedAt = new Date().toISOString()) {
    const iso = normalizeIso(ackedAt);
    const res = this.db.prepare(`
      UPDATE outbox_events SET acked_at = COALESCE(acked_at, ?) WHERE id = ?
    `).run(iso, Number(id));
    if (res.changes === 0) {
      const existing = this.getAlertById(id);
      return existing;
    }
    return this.getAlertById(id);
  }

  ackAllAlerts({shard, level} = {}, ackedAt = new Date().toISOString()) {
    const conditions = ['acked_at IS NULL'];
    const params = [normalizeIso(ackedAt)];
    if (shard && shard !== 'all') {
      conditions.push('shard = ?');
      params.push(shard);
    }
    if (level && level !== 'all') {
      conditions.push('level = ?');
      params.push(level);
    }
    const res = this.db.prepare(`
      UPDATE outbox_events SET acked_at = ? WHERE ${conditions.join(' AND ')}
    `).run(...params);
    return {updated: res.changes};
  }

  appendConsoleLog(entry) {
    const shard = String(entry.shard || 'unknown');
    const gameTick = Number.isFinite(Number(entry.gameTick)) ? Math.floor(Number(entry.gameTick)) : null;
    const isError = entry.isError ? 1 : 0;
    const channel = String(entry.channel || (isError ? 'error' : 'console'));
    const message = String(entry.message || '').slice(0, 4000);
    const createdAt = normalizeIso(entry.createdAt);

    const res = this.stmtInsertLog.run(shard, gameTick, isError, channel, message, createdAt);
    const insertedId = Number(res.lastInsertRowid);
    if (this.maxConsoleLogs > 0) {
      this.stmtPruneLogs.run(this.maxConsoleLogs - 1);
    }
    const row = this.db.prepare('SELECT * FROM console_logs WHERE id = ?').get(insertedId);
    return mapLogRow(row);
  }

  listConsoleLogs(filters = {}) {
    const conditions = [];
    const params = [];
    if (filters.shard && filters.shard !== 'all') {
      conditions.push('shard = ?');
      params.push(filters.shard);
    }
    if (filters.isError === true || filters.isError === '1' || filters.isError === 'true') {
      conditions.push('is_error = 1');
    }
    if (filters.q) {
      conditions.push('message LIKE ?');
      params.push(`%${filters.q}%`);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = clampInt(filters.limit ?? 200, 1, 2000, 200);
    const rows = this.db.prepare(`
      SELECT * FROM console_logs
      ${whereClause}
      ORDER BY id DESC
      LIMIT ?
    `).all(...params, limit);
    return rows.map(mapLogRow).reverse();
  }

  getHeartbeat(shard) {
    return mapHeartbeatRow(this.db.prepare('SELECT * FROM shard_heartbeats WHERE shard = ?').get(String(shard)));
  }

  listHeartbeats() {
    return this.db.prepare('SELECT * FROM shard_heartbeats ORDER BY shard ASC').all().map(mapHeartbeatRow);
  }

  upsertHeartbeat(patch) {
    const shard = String(patch.shard);
    const current = this.getHeartbeat(shard);
    const next = {
      shard,
      state: patch.state ?? current?.state ?? 'healthy',
      lastWsAt: patch.lastWsAt !== undefined ? patch.lastWsAt : (current?.lastWsAt ?? null),
      lastGameTick: patch.lastGameTick !== undefined ? patch.lastGameTick : (current?.lastGameTick ?? null),
      lastTickAdvancedAt: patch.lastTickAdvancedAt !== undefined ? patch.lastTickAdvancedAt : (current?.lastTickAdvancedAt ?? null),
      lastOutboxSeq: patch.lastOutboxSeq !== undefined ? patch.lastOutboxSeq : (current?.lastOutboxSeq ?? null),
      lastCpuUsed: patch.lastCpuUsed !== undefined ? patch.lastCpuUsed : (current?.lastCpuUsed ?? null),
      lastCpuLimit: patch.lastCpuLimit !== undefined ? patch.lastCpuLimit : (current?.lastCpuLimit ?? null),
      lastCpuBucket: patch.lastCpuBucket !== undefined ? patch.lastCpuBucket : (current?.lastCpuBucket ?? null),
      lastMemUsed: patch.lastMemUsed !== undefined ? patch.lastMemUsed : (current?.lastMemUsed ?? null),
      lastMemLimit: patch.lastMemLimit !== undefined ? patch.lastMemLimit : (current?.lastMemLimit ?? null),
      consecutiveStalls: patch.consecutiveStalls !== undefined ? patch.consecutiveStalls : (current?.consecutiveStalls ?? 0),
      downSince: patch.downSince !== undefined ? patch.downSince : (current?.downSince ?? null),
      lastAlertedAt: patch.lastAlertedAt !== undefined ? patch.lastAlertedAt : (current?.lastAlertedAt ?? null),
      lastError: patch.lastError !== undefined ? patch.lastError : (current?.lastError ?? null),
      updatedAt: normalizeIso(patch.updatedAt),
    };

    this.db.prepare(`
      INSERT INTO shard_heartbeats (
        shard, state, last_ws_at, last_game_tick, last_tick_advanced_at, last_outbox_seq,
        last_cpu_used, last_cpu_limit, last_cpu_bucket, last_mem_used, last_mem_limit,
        consecutive_stalls, down_since, last_alerted_at, last_error, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(shard) DO UPDATE SET
        state = excluded.state,
        last_ws_at = excluded.last_ws_at,
        last_game_tick = excluded.last_game_tick,
        last_tick_advanced_at = excluded.last_tick_advanced_at,
        last_outbox_seq = excluded.last_outbox_seq,
        last_cpu_used = excluded.last_cpu_used,
        last_cpu_limit = excluded.last_cpu_limit,
        last_cpu_bucket = excluded.last_cpu_bucket,
        last_mem_used = excluded.last_mem_used,
        last_mem_limit = excluded.last_mem_limit,
        consecutive_stalls = excluded.consecutive_stalls,
        down_since = excluded.down_since,
        last_alerted_at = excluded.last_alerted_at,
        last_error = excluded.last_error,
        updated_at = excluded.updated_at
    `).run(
      next.shard, next.state, next.lastWsAt, next.lastGameTick, next.lastTickAdvancedAt, next.lastOutboxSeq,
      next.lastCpuUsed, next.lastCpuLimit, next.lastCpuBucket, next.lastMemUsed, next.lastMemLimit,
      next.consecutiveStalls, next.downSince, next.lastAlertedAt, next.lastError, next.updatedAt,
    );
    return this.getHeartbeat(shard);
  }

  recordDelivery(delivery) {
    const eventIds = Array.isArray(delivery.eventIds)
      ? delivery.eventIds
      : (delivery.eventId != null ? [delivery.eventId] : []);
    const eventId = delivery.eventId ?? (eventIds.length ? eventIds[0] : null);
    const createdAt = normalizeIso(delivery.createdAt);
    const sentAt = delivery.sentAt ? normalizeIso(delivery.sentAt) : null;

    const res = this.db.prepare(`
      INSERT INTO notification_deliveries (
        event_id, event_ids, channel, target_label, level, title, body_preview,
        status, suppress_reason, http_status, error, attempts, sent_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      eventId,
      JSON.stringify(eventIds),
      String(delivery.channel || 'bark'),
      String(delivery.targetLabel || 'unconfigured'),
      String(delivery.level || 'info'),
      String(delivery.title || '').slice(0, 200),
      String(delivery.bodyPreview || '').slice(0, 256),
      String(delivery.status || 'pending'),
      delivery.suppressReason ? String(delivery.suppressReason) : null,
      delivery.httpStatus ?? null,
      delivery.error ? String(delivery.error).slice(0, 500) : null,
      Number(delivery.attempts || 0),
      sentAt,
      createdAt,
    );

    const row = this.db.prepare('SELECT * FROM notification_deliveries WHERE id = ?').get(Number(res.lastInsertRowid));
    return mapDeliveryRow(row);
  }

  listDeliveries(filters = {}) {
    const conditions = [];
    const params = [];
    if (filters.status && filters.status !== 'all') {
      conditions.push('status = ?');
      params.push(filters.status);
    }
    if (filters.channel && filters.channel !== 'all') {
      conditions.push('channel = ?');
      params.push(filters.channel);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = clampInt(filters.limit ?? 100, 1, 500, 100);
    return this.db.prepare(`
      SELECT * FROM notification_deliveries
      ${whereClause}
      ORDER BY created_at DESC, id DESC
      LIMIT ?
    `).all(...params, limit).map(mapDeliveryRow);
  }

  createMuteRule(input) {
    const createdAt = normalizeIso(input.createdAt);
    let expiresAt = null;
    if (input.expiresAt) {
      expiresAt = normalizeIso(input.expiresAt);
    } else if (Number.isFinite(Number(input.durationMinutes)) && Number(input.durationMinutes) > 0) {
      expiresAt = new Date(new Date(createdAt).getTime() + Number(input.durationMinutes) * 60_000).toISOString();
    }
    const shard = input.shard || null;
    const room = input.room || null;
    const category = input.category || null;
    const level = input.level || null;
    const dedupeKey = input.dedupeKey || null;
    const bypassCritical = input.bypassCritical ? 1 : 0;
    const name = String(input.name || [shard || '全分片', room || '全房间', category || '全分类'].join(' · '));

    const res = this.db.prepare(`
      INSERT INTO mute_rules (
        name, enabled, shard, room, category, level, dedupe_key, bypass_critical, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(name, input.enabled === false ? 0 : 1, shard, room, category, level, dedupeKey, bypassCritical, expiresAt, createdAt);

    const row = this.db.prepare('SELECT * FROM mute_rules WHERE id = ?').get(Number(res.lastInsertRowid));
    return mapMuteRuleRow(row);
  }

  listMuteRules({activeOnly = false, now = new Date().toISOString()} = {}) {
    const nowIso = normalizeIso(now);
    const where = activeOnly ? 'WHERE enabled = 1 AND (expires_at IS NULL OR expires_at > ?)' : '';
    const params = activeOnly ? [nowIso] : [];
    return this.db.prepare(`
      SELECT * FROM mute_rules
      ${where}
      ORDER BY id DESC
    `).all(...params).map(mapMuteRuleRow);
  }

  deleteMuteRule(id) {
    const res = this.db.prepare('DELETE FROM mute_rules WHERE id = ?').run(Number(id));
    return {deleted: res.changes > 0};
  }

  findMatchingMuteRule(event, now = new Date().toISOString()) {
    const rules = this.listMuteRules({activeOnly: true, now});
    for (const rule of rules) {
      if (event.level === 'critical' && !rule.bypassCritical) continue;
      if (rule.shard && rule.shard !== event.shard) continue;
      if (rule.room && rule.room !== event.room) continue;
      if (rule.category && rule.category !== event.category) continue;
      if (rule.level && rule.level !== event.level) continue;
      if (rule.dedupeKey && !(event.dedupeKey === rule.dedupeKey || String(event.dedupeKey || '').startsWith(rule.dedupeKey))) {
        continue;
      }
      return rule;
    }
    return null;
  }

  recordMetricPoints(points = []) {
    if (!points.length) return 0;
    let count = 0;
    for (const point of points) {
      const value = Number(point.value);
      if (!Number.isFinite(value)) continue;
      this.stmtInsertMetric.run(
        String(point.shard || 'unknown'),
        String(point.scope || 'cpu'),
        String(point.target || ''),
        String(point.metric),
        value,
        clampInt(point.resolutionSec ?? 60, 1, 86_400, 60),
        normalizeIso(point.recordedAt),
      );
      count++;
    }
    return count;
  }

  queryMetrics({shard, scope = 'cpu', target = '', metric, sinceIso, limit = 360} = {}) {
    const conditions = ['scope = ?', 'target = ?'];
    const params = [String(scope), String(target)];
    if (shard && shard !== 'all') {
      conditions.push('shard = ?');
      params.push(shard);
    }
    if (metric) {
      conditions.push('metric = ?');
      params.push(metric);
    }
    if (sinceIso) {
      conditions.push('recorded_at >= ?');
      params.push(normalizeIso(sinceIso));
    }
    const maxRows = clampInt(limit, 1, 5000, 360);
    return this.db.prepare(`
      SELECT shard, scope, target, metric, value, resolution_sec AS resolutionSec, recorded_at AS recordedAt
      FROM metrics_points
      WHERE ${conditions.join(' AND ')}
      ORDER BY recorded_at DESC
      LIMIT ?
    `).all(...params, maxRows).reverse().map(row => ({...row}));
  }

  pruneOldData({
    now = new Date(),
    detailRetentionDays = 7,
    archiveRetentionDays = 30,
    infoEventRetentionDays = 30,
    alertEventRetentionDays = 180,
    deliveryRetentionDays = 90,
  } = {}) {
    const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
    const daysAgoIso = days => new Date(nowMs - days * 86_400_000).toISOString();

    const detailCutoff = daysAgoIso(detailRetentionDays);
    const archiveCutoff = daysAgoIso(archiveRetentionDays);

    this.db.prepare(`
      INSERT INTO metrics_points (shard, scope, target, metric, value, resolution_sec, recorded_at)
      SELECT
        shard,
        scope,
        target,
        metric,
        AVG(value) AS value,
        3600 AS resolution_sec,
        strftime('%Y-%m-%dT%H:00:00.000Z', recorded_at) AS bucket_at
      FROM metrics_points
      WHERE resolution_sec < 3600 AND recorded_at < ? AND recorded_at >= ?
      GROUP BY shard, scope, target, metric, bucket_at
    `).run(detailCutoff, archiveCutoff);

    const deletedDetail = this.db.prepare(`
      DELETE FROM metrics_points WHERE resolution_sec < 3600 AND recorded_at < ?
    `).run(detailCutoff).changes;

    const deletedArchive = this.db.prepare(`
      DELETE FROM metrics_points WHERE recorded_at < ?
    `).run(archiveCutoff).changes;

    const deletedInfoEvents = this.db.prepare(`
      DELETE FROM outbox_events WHERE level IN ('info', 'audit') AND created_at < ?
    `).run(daysAgoIso(infoEventRetentionDays)).changes;

    const deletedAlertEvents = this.db.prepare(`
      DELETE FROM outbox_events WHERE level IN ('critical', 'warning') AND created_at < ?
    `).run(daysAgoIso(alertEventRetentionDays)).changes;

    const deletedDeliveries = this.db.prepare(`
      DELETE FROM notification_deliveries WHERE created_at < ?
    `).run(daysAgoIso(deliveryRetentionDays)).changes;

    const deletedExpiredMutes = this.db.prepare(`
      DELETE FROM mute_rules WHERE expires_at IS NOT NULL AND expires_at < ?
    `).run(daysAgoIso(7)).changes;

    if (this.maxConsoleLogs > 0) {
      this.stmtPruneLogs.run(this.maxConsoleLogs - 1);
    }

    return {
      deletedDetail,
      deletedArchive,
      deletedInfoEvents,
      deletedAlertEvents,
      deletedDeliveries,
      deletedExpiredMutes,
    };
  }

  getStorageStats() {
    let dbSizeBytes = null;
    if (this.path && this.path !== ':memory:') {
      try {
        dbSizeBytes = statSync(this.path).size;
      } catch {
        dbSizeBytes = null;
      }
    }
    const counts = {};
    for (const table of ['outbox_events', 'console_logs', 'shard_heartbeats', 'notification_deliveries', 'mute_rules', 'metrics_points', 'room_snapshots', 'leaderboard_snapshots']) {
      try {
        const row = this.db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get();
        counts[table] = Number(row?.c || 0);
      } catch {
        counts[table] = 0;
      }
    }
    return {
      path: this.path === ':memory:' ? ':memory:' : this.path,
      dbSizeBytes,
      counts,
    };
  }

  close() {
    if (this.ownsDb) this.db.close();
  }
}

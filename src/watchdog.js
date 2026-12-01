function formatDuration(ms) {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return remSec ? `${min}m${remSec}s` : `${min}m`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin ? `${hr}h${remMin}m` : `${hr}h`;
}

export class ShardWatchdog {
  constructor({
    store,
    notifier = null,
    getTrackedShards = () => [],
    stallThresholdMs = 300_000,
    suspectThresholdMs = 90_000,
    repeatAlertMs = 3_600_000,
    notifyRecovery = true,
    onAlert = null,
    logger = console,
  }) {
    this.store = store;
    this.notifier = notifier;
    this.getTrackedShards = getTrackedShards;
    this.stallThresholdMs = stallThresholdMs;
    this.suspectThresholdMs = suspectThresholdMs;
    this.repeatAlertMs = repeatAlertMs;
    this.notifyRecovery = notifyRecovery;
    this.onAlert = onAlert;
    this.logger = logger;
    this.timer = null;
  }

  start(intervalMs = 30_000) {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.evaluate();
    }, intervalMs);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async recordWsActivity(shard, {
    now = new Date(),
    cpu = null,
    cpuLimit = null,
    bucket = null,
    memory = null,
    memoryLimit = null,
  } = {}) {
    if (!shard) return null;
    const nowIso = (now instanceof Date ? now : new Date(now)).toISOString();
    const hb = this.store.upsertHeartbeat({
      shard,
      lastWsAt: nowIso,
      lastCpuUsed: cpu !== null ? cpu : undefined,
      lastCpuLimit: cpuLimit !== null ? cpuLimit : undefined,
      lastCpuBucket: bucket !== null ? bucket : undefined,
      lastMemUsed: memory !== null ? memory : undefined,
      lastMemLimit: memoryLimit !== null ? memoryLimit : undefined,
      updatedAt: nowIso,
    });

    const points = [];
    if (cpu !== null && Number.isFinite(Number(cpu))) {
      points.push({shard, scope: 'cpu', target: '', metric: 'cpu_used', value: Number(cpu), recordedAt: nowIso});
    }
    if (bucket !== null && Number.isFinite(Number(bucket))) {
      points.push({shard, scope: 'cpu', target: '', metric: 'cpu_bucket', value: Number(bucket), recordedAt: nowIso});
    }
    if (memory !== null && Number.isFinite(Number(memory))) {
      points.push({shard, scope: 'cpu', target: '', metric: 'mem_used', value: Number(memory), recordedAt: nowIso});
    }
    if (points.length) this.store.recordMetricPoints(points);

    if (hb?.state === 'down') {
      await this.evaluate({now});
    }
    return this.store.getHeartbeat(shard);
  }

  async recordTickSample(shard, gameTick, now = new Date()) {
    if (!shard || !Number.isFinite(Number(gameTick))) return null;
    const tick = Math.floor(Number(gameTick));
    const nowIso = (now instanceof Date ? now : new Date(now)).toISOString();
    const current = this.store.getHeartbeat(shard);
    const advanced = current?.lastGameTick === null || current?.lastGameTick === undefined || tick > current.lastGameTick;

    this.store.upsertHeartbeat({
      shard,
      lastGameTick: advanced ? tick : current.lastGameTick,
      lastTickAdvancedAt: advanced ? nowIso : current.lastTickAdvancedAt,
      consecutiveStalls: advanced ? 0 : (current.consecutiveStalls || 0) + 1,
      updatedAt: nowIso,
    });

    if (advanced && current?.state === 'down') {
      await this.evaluate({now});
    }
    return this.store.getHeartbeat(shard);
  }

  async evaluate({now = new Date()} = {}) {
    const nowDate = now instanceof Date ? now : new Date(now);
    const nowMs = nowDate.getTime();
    const nowIso = nowDate.toISOString();

    const tracked = new Set(this.getTrackedShards() || []);
    for (const hb of this.store.listHeartbeats()) {
      tracked.add(hb.shard);
    }

    const transitions = [];
    for (const shard of tracked) {
      const hb = this.store.getHeartbeat(shard);
      if (!hb) continue;

      const lastWsMs = hb.lastWsAt ? Date.parse(hb.lastWsAt) : null;
      const lastTickMs = hb.lastTickAdvancedAt ? Date.parse(hb.lastTickAdvancedAt) : null;
      if (lastWsMs === null && lastTickMs === null) continue;

      const wsAge = lastWsMs !== null ? nowMs - lastWsMs : Infinity;
      const tickAge = lastTickMs !== null ? nowMs - lastTickMs : Infinity;

      const wsStalled = wsAge >= this.stallThresholdMs;
      const tickStalled = tickAge >= this.stallThresholdMs;

      if (wsStalled && tickStalled) {
        const downSince = hb.downSince || nowIso;
        const lastAlertedMs = hb.lastAlertedAt ? Date.parse(hb.lastAlertedAt) : 0;
        const shouldAlert = hb.state !== 'down' || !lastAlertedMs || (nowMs - lastAlertedMs >= this.repeatAlertMs);

        this.store.upsertHeartbeat({
          shard,
          state: 'down',
          downSince,
          lastAlertedAt: shouldAlert ? nowIso : hb.lastAlertedAt,
          lastError: `无 WS 帧 (${formatDuration(wsAge)}) 且 Tick 未推进 (${formatDuration(tickAge)})`,
          updatedAt: nowIso,
        });

        if (shouldAlert) {
          const bucket = Math.floor(nowMs / Math.max(1000, this.repeatAlertMs));
          const res = this.store.insertOutboxEvent({
            source: 'watchdog',
            shard,
            seq: null,
            gameTick: hb.lastGameTick || 0,
            level: 'critical',
            category: 'watchdog',
            room: null,
            dedupeKey: `watchdog:down:${shard}`,
            dedupeUid: `wd:down:${shard}:${downSince}:${bucket}`,
            message: `${shard} 心跳中断：已超过 ${formatDuration(this.stallThresholdMs)} 无 WS 活跃帧且 game_tick (${hb.lastGameTick ?? '未知'}) 未推进`,
            origin: 'watchdog',
            createdAt: nowIso,
          });
          if (res.inserted && res.event) {
            this.onAlert?.(res.event);
            await this.notifier?.notify(res.event);
            transitions.push({shard, from: hb.state, to: 'down', event: res.event});
          }
        }
        continue;
      }

      const activeRecently = wsAge < this.suspectThresholdMs || tickAge < this.suspectThresholdMs;
      if (hb.state === 'down' && activeRecently) {
        const downSinceMs = hb.downSince ? Date.parse(hb.downSince) : nowMs;
        const downtime = formatDuration(Math.max(0, nowMs - downSinceMs));

        this.store.upsertHeartbeat({
          shard,
          state: 'healthy',
          consecutiveStalls: 0,
          downSince: null,
          lastAlertedAt: null,
          lastError: null,
          updatedAt: nowIso,
        });

        const res = this.store.insertOutboxEvent({
          source: 'watchdog',
          shard,
          seq: null,
          gameTick: hb.lastGameTick || 0,
          level: 'info',
          category: 'watchdog',
          room: null,
          dedupeKey: `watchdog:recovered:${shard}`,
          dedupeUid: `wd:rec:${shard}:${hb.downSince || nowIso}`,
          message: `${shard} 心跳已恢复（中断时长 ${downtime}，当前 Tick ${hb.lastGameTick ?? '未知'}）`,
          origin: 'watchdog',
          createdAt: nowIso,
        });
        if (res.inserted && res.event) {
          this.onAlert?.(res.event);
          await this.notifier?.notify(res.event, {forceNotify: this.notifyRecovery});
          transitions.push({shard, from: 'down', to: 'healthy', event: res.event});
        }
        continue;
      }

      if (hb.state !== 'down') {
        const nextState = (wsAge >= this.suspectThresholdMs || tickAge >= this.suspectThresholdMs)
          ? 'suspect'
          : 'healthy';
        if (nextState !== hb.state) {
          this.store.upsertHeartbeat({
            shard,
            state: nextState,
            lastError: nextState === 'suspect' ? '部分心跳信号延迟，持续观测中' : null,
            updatedAt: nowIso,
          });
          transitions.push({shard, from: hb.state, to: nextState, event: null});
        }
      }
    }

    return transitions;
  }
}

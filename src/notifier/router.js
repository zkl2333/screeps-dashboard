import {formatAlertTitle} from './channel.js';

export class NotificationRouter {
  constructor({
    store,
    channel = null,
    warningCooldownMs = 15 * 60_000,
    dryRun = false,
    nowFn = () => Date.now(),
    logger = console,
  }) {
    this.store = store;
    this.channel = channel;
    this.warningCooldownMs = warningCooldownMs;
    this.dryRun = dryRun;
    this.nowFn = nowFn;
    this.logger = logger;
    this.warningBuckets = new Map();
  }

  stop() {
    for (const bucket of this.warningBuckets.values()) {
      if (bucket.timer) clearTimeout(bucket.timer);
      bucket.timer = null;
    }
    this.warningBuckets.clear();
  }

  async notify(event, options = {}) {
    if (!event) return null;
    const nowMs = this.nowFn();
    const nowIso = new Date(nowMs).toISOString();
    const targetLabel = this.channel?.targetLabel || 'unconfigured';
    const channelName = this.channel?.channel || 'bark';
    const title = formatAlertTitle(event);
    const body = event.gameTick
      ? `${event.message}\n(Tick ${event.gameTick})`
      : event.message;

    const matchedMute = this.store.findMatchingMuteRule(event, nowIso);
    if (matchedMute) {
      return this.store.recordDelivery({
        eventId: event.id ?? null,
        eventIds: event.id != null ? [event.id] : [],
        channel: channelName,
        targetLabel,
        level: event.level,
        title,
        bodyPreview: body,
        status: 'suppressed',
        suppressReason: `mute_rule:${matchedMute.id}`,
        createdAt: nowIso,
      });
    }

    if (event.level === 'audit') {
      return this.store.recordDelivery({
        eventId: event.id ?? null,
        eventIds: event.id != null ? [event.id] : [],
        channel: channelName,
        targetLabel,
        level: event.level,
        title,
        bodyPreview: body,
        status: 'suppressed',
        suppressReason: 'audit_log_only',
        createdAt: nowIso,
      });
    }

    if (event.level === 'info' && !options.forceNotify) {
      return this.store.recordDelivery({
        eventId: event.id ?? null,
        eventIds: event.id != null ? [event.id] : [],
        channel: channelName,
        targetLabel,
        level: event.level,
        title,
        bodyPreview: body,
        status: 'suppressed',
        suppressReason: 'info_log_only',
        createdAt: nowIso,
      });
    }

    if (event.level === 'warning') {
      const bucketKey = `${event.shard}:${event.room || ''}:${event.dedupeKey}`;
      const existing = this.warningBuckets.get(bucketKey);
      if (existing && nowMs - existing.lastSentAtMs < this.warningCooldownMs) {
        existing.suppressedCount++;
        existing.lastEvent = event;
        if (event.id != null) existing.suppressedEventIds.push(event.id);
        this.#scheduleBucketFlush(bucketKey, existing, nowMs);
        return this.store.recordDelivery({
          eventId: event.id ?? null,
          eventIds: event.id != null ? [event.id] : [],
          channel: channelName,
          targetLabel,
          level: event.level,
          title,
          bodyPreview: body,
          status: 'suppressed',
          suppressReason: 'warning_cooldown_15m',
          createdAt: nowIso,
        });
      }

      if (existing?.timer) clearTimeout(existing.timer);
      this.warningBuckets.set(bucketKey, {
        lastSentAtMs: nowMs,
        suppressedCount: 0,
        suppressedEventIds: [],
        lastEvent: event,
        timer: null,
      });
    }

    return this.#dispatch({
      event,
      eventIds: event.id != null ? [event.id] : [],
      title,
      body,
      nowIso,
    });
  }

  async flushPendingWarningSummaries({force = false} = {}) {
    const nowMs = this.nowFn();
    const nowIso = new Date(nowMs).toISOString();
    const deliveries = [];

    for (const [bucketKey, bucket] of this.warningBuckets.entries()) {
      if (bucket.suppressedCount <= 0) continue;
      if (!force && nowMs - bucket.lastSentAtMs < this.warningCooldownMs) continue;

      if (bucket.timer) {
        clearTimeout(bucket.timer);
        bucket.timer = null;
      }

      const count = bucket.suppressedCount;
      const event = bucket.lastEvent;
      const eventIds = [...bucket.suppressedEventIds];
      bucket.suppressedCount = 0;
      bucket.suppressedEventIds = [];
      bucket.lastSentAtMs = nowMs;

      const title = formatAlertTitle(event, count);
      const body = `过去 15 分钟内合并了 ${count} 条同类警告：${event.message}`;
      deliveries.push(await this.#dispatch({event, eventIds, title, body, nowIso}));
    }

    return deliveries;
  }

  async sendTestNotification({
    title = 'Screeps Dashboard 测试通知',
    message = 'Bark 通知通道连通性验证成功（只读指挥台）',
    level = 'info',
  } = {}) {
    const nowIso = new Date(this.nowFn()).toISOString();
    const event = {
      id: null,
      shard: 'system',
      level,
      category: 'test',
      room: null,
      dedupeKey: 'test_notification',
      message,
    };
    return this.#dispatch({
      event,
      eventIds: [],
      title,
      body: message,
      nowIso,
    });
  }

  #scheduleBucketFlush(bucketKey, bucket, nowMs) {
    if (bucket.timer) return;
    const delayMs = Math.max(50, this.warningCooldownMs - (nowMs - bucket.lastSentAtMs));
    bucket.timer = setTimeout(() => {
      bucket.timer = null;
      void this.flushPendingWarningSummaries().catch(error => {
        this.logger.warn?.(`Failed to flush warning summary (${bucketKey}): ${error.message}`);
      });
    }, delayMs);
    bucket.timer.unref?.();
  }

  async #dispatch({event, eventIds, title, body, nowIso}) {
    const targetLabel = this.channel?.targetLabel || 'unconfigured';
    const channelName = this.channel?.channel || 'bark';

    if (this.dryRun) {
      return this.store.recordDelivery({
        eventId: event.id ?? null,
        eventIds,
        channel: channelName,
        targetLabel,
        level: event.level,
        title,
        bodyPreview: body,
        status: 'suppressed',
        suppressReason: 'dry_run',
        createdAt: nowIso,
      });
    }

    if (!this.channel || !this.channel.enabled) {
      return this.store.recordDelivery({
        eventId: event.id ?? null,
        eventIds,
        channel: channelName,
        targetLabel,
        level: event.level,
        title,
        bodyPreview: body,
        status: 'suppressed',
        suppressReason: 'channel_unconfigured',
        createdAt: nowIso,
      });
    }

    const result = await this.channel.send({
      title,
      body,
      level: event.level,
      event,
    });

    if (result.skipped) {
      return this.store.recordDelivery({
        eventId: event.id ?? null,
        eventIds,
        channel: channelName,
        targetLabel: result.targetLabel || targetLabel,
        level: event.level,
        title,
        bodyPreview: body,
        status: 'suppressed',
        suppressReason: result.reason || 'channel_unconfigured',
        createdAt: nowIso,
      });
    }

    return this.store.recordDelivery({
      eventId: event.id ?? null,
      eventIds,
      channel: channelName,
      targetLabel: result.targetLabel || targetLabel,
      level: event.level,
      title,
      bodyPreview: body,
      status: result.ok ? 'sent' : 'failed',
      httpStatus: result.statusCode ?? null,
      error: result.error ?? null,
      attempts: result.attempts ?? 1,
      sentAt: result.ok ? nowIso : null,
      createdAt: nowIso,
    });
  }
}

import {maskSecret} from '../config.js';
import {buildEventDeepLink} from './channel.js';

function sleep(ms) {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

export class BarkAdapter {
  constructor({
    enabled = false,
    serverUrl = 'https://api.day.app',
    deviceKeys = [],
    criticalLevel = 'timeSensitive',
    groupPrefix = 'Screeps',
    publicBaseUrl = '',
    fetch = globalThis.fetch,
    timeoutMs = 10_000,
    maxAttempts = 3,
    retryDelayMs = 400,
  } = {}) {
    this.deviceKeys = Array.isArray(deviceKeys) ? deviceKeys.filter(Boolean) : (deviceKeys ? [deviceKeys] : []);
    this.enabled = Boolean(enabled && this.deviceKeys.length > 0);
    this.serverUrl = String(serverUrl || 'https://api.day.app').replace(/\/+$/, '');
    this.criticalLevel = criticalLevel === 'critical' ? 'critical' : 'timeSensitive';
    this.groupPrefix = groupPrefix || 'Screeps';
    this.publicBaseUrl = String(publicBaseUrl || '').replace(/\/+$/, '');
    this.fetch = fetch;
    this.timeoutMs = timeoutMs;
    this.maxAttempts = Math.max(1, maxAttempts);
    this.retryDelayMs = retryDelayMs;
    this.channel = 'bark';
    this.targetLabel = this.enabled
      ? this.deviceKeys.map(key => `bark (${maskSecret(key)})`).join(', ')
      : 'unconfigured';
  }

  buildPayload({title, body, level = 'info', event = null, url = undefined}) {
    const resolvedUrl = url || buildEventDeepLink(this.publicBaseUrl, event);
    let barkLevel = 'passive';
    let group = `${this.groupPrefix}-信息`;
    let sound = undefined;

    if (level === 'critical') {
      barkLevel = this.criticalLevel;
      group = `${this.groupPrefix}-紧急`;
      sound = 'alarm';
    } else if (level === 'warning') {
      barkLevel = 'active';
      group = `${this.groupPrefix}-警告`;
      sound = 'minuet';
    }

    const payload = {
      title: String(title || 'Screeps 通知'),
      body: String(body || ''),
      group,
      level: barkLevel,
      isArchive: 1,
    };
    if (sound) payload.sound = sound;
    if (barkLevel === 'critical') payload.volume = 5;
    if (resolvedUrl) payload.url = resolvedUrl;
    return payload;
  }

  async send(message) {
    if (!this.enabled) {
      return {
        ok: false,
        skipped: true,
        reason: 'channel_unconfigured',
        targetLabel: this.targetLabel,
        attempts: 0,
      };
    }

    const payload = this.buildPayload(message);
    let totalAttempts = 0;
    let lastStatus = null;
    let lastError = null;

    for (const key of this.deviceKeys) {
      const endpoint = `${this.serverUrl}/${encodeURIComponent(key)}`;
      const res = await this.#sendSingle(endpoint, payload);
      totalAttempts += res.attempts;
      if (res.statusCode != null) lastStatus = res.statusCode;
      if (!res.ok) lastError = res.error;
    }

    return {
      ok: !lastError,
      statusCode: lastStatus,
      error: lastError,
      attempts: totalAttempts,
      targetLabel: this.targetLabel,
    };
  }

  async #sendSingle(endpoint, payload) {
    let attempts = 0;
    let lastError = null;
    let lastStatus = null;

    for (let i = 0; i < this.maxAttempts; i++) {
      attempts++;
      try {
        const response = await this.fetch(endpoint, {
          method: 'POST',
          headers: {'Content-Type': 'application/json; charset=utf-8'},
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        lastStatus = response.status;
        if (response.ok) {
          return {ok: true, statusCode: response.status, attempts};
        }
        const text = await response.text().catch(() => '');
        lastError = `Bark HTTP ${response.status}${text ? `: ${text.slice(0, 120)}` : ''}`;
        if (response.status >= 400 && response.status < 500) {
          return {ok: false, statusCode: response.status, error: lastError, attempts};
        }
      } catch (error) {
        lastError = error.name === 'TimeoutError' ? 'Bark request timeout' : 'Bark network error';
      }

      if (i + 1 < this.maxAttempts && this.retryDelayMs > 0) {
        await sleep(this.retryDelayMs * (i + 1));
      }
    }

    return {ok: false, statusCode: lastStatus, error: lastError || 'Bark delivery failed', attempts};
  }
}

import {resolveApiRoot} from './screeps-routing.js';

export class ScreepsApiClient {
  constructor({serverUrl, token, fetch = globalThis.fetch}) {
    this.serverUrl = serverUrl.replace(/\/$/, '');
    this.token = token;
    this.fetch = fetch;
  }

  get(endpoint, query = {}, options = {}) {
    return this.request('GET', endpoint, query, options);
  }

  async request(method, endpoint, query = {}, options = {}) {
    if (method !== 'GET') throw new Error('Only GET requests are allowed');

    const routeShard = options?.shard ?? query?.shard;
    const url = endpoint.startsWith('/api/')
      ? new URL(`${resolveApiRoot(routeShard, this.serverUrl)}${endpoint.slice(4)}`)
      : new URL(endpoint, `${this.serverUrl}/`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }

    const headers = {Accept: 'application/json'};
    if (this.token) {
      headers['X-Token'] = this.token;
      headers['X-Username'] = this.token;
    }

    const response = await this.fetch(url.toString(), {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(20_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.error) {
      throw new Error(`Screeps API ${response.status}: ${data.error || response.statusText}`);
    }

    return data;
  }
}

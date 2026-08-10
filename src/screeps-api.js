export class ScreepsApiClient {
  constructor({serverUrl, token, fetch = globalThis.fetch}) {
    this.serverUrl = serverUrl.replace(/\/$/, '');
    this.token = token;
    this.fetch = fetch;
  }

  get(endpoint, query = {}) {
    return this.request('GET', endpoint, query);
  }

  async request(method, endpoint, query = {}) {
    if (method !== 'GET') throw new Error('Only GET requests are allowed');

    const url = new URL(endpoint, `${this.serverUrl}/`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }

    const response = await this.fetch(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-Token': this.token,
        'X-Username': this.token,
      },
      signal: AbortSignal.timeout(20_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.error) {
      throw new Error(`Screeps API ${response.status}: ${data.error || response.statusText}`);
    }

    return data;
  }
}

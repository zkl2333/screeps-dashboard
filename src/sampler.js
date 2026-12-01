export function createSampler({dashboard, store, intervalMs = 60_000, onOverview = null, logger = console}) {
  let latest = null;
  let lastError = null;
  let timer = null;
  let running = false;

  async function sample() {
    if (running) return latest;
    running = true;
    try {
      const overview = await dashboard.collectOverview();
      store.saveOverview(overview);
      await onOverview?.(overview);
      latest = overview;
      lastError = null;
      return overview;
    } catch (error) {
      lastError = error.message;
      logger.error?.(`Sampling failed: ${error.message}`);
      return null;
    } finally {
      running = false;
    }
  }

  function start() {
    if (timer) return;
    void sample();
    timer = setInterval(sample, intervalMs);
    timer.unref?.();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return {
    sample,
    start,
    stop,
    getLatest: () => latest,
    getLastError: () => lastError,
  };
}

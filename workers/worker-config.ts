function positiveInteger(name: string, fallback: number, max: number) {
  const value = Number(process.env[name] ?? fallback);
  return Number.isInteger(value) && value > 0 ? Math.min(value, max) : fallback;
}

export const workerConfig = {
  batchSize: positiveInteger("WORKER_BATCH_SIZE", 10, 50),
  pollIntervalMs: positiveInteger("WORKER_POLL_INTERVAL_MS", 1000, 60_000),
  cleanupIntervalMs: positiveInteger("WORKER_CLEANUP_INTERVAL_MS", 60_000, 3_600_000),
};

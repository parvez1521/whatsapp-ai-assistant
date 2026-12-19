export const MAX_JOB_ATTEMPTS = 5;
export const JOB_LEASE_MS = 60_000;

export function retryDelayMs(attempt: number, random = Math.random) {
  const base = Math.min(5 * 60_000, 1000 * 2 ** Math.max(0, attempt - 1));
  return Math.floor(base * (0.75 + random() * 0.5));
}

export function isRetryableProviderError(errorCode: string | null, retryable = false) {
  if (errorCode?.includes("credential") || errorCode?.includes("channel_unavailable") || errorCode?.includes("meta_190")) return false;
  return retryable || errorCode === "meta_4" || errorCode === "meta_http_429";
}

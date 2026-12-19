import { checkSystemHealth } from "@/lib/health/health-service";
import { getRequestId } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  const requireWorker = new URL(request.url).searchParams.get("requireWorker") === "true";
  const health = await checkSystemHealth();

  if (health.database !== "ok") {
    return jsonError("Database health check failed.", 503, { ...health }, requestId);
  }
  if (requireWorker && health.worker.activeWorkers === 0) {
    return jsonError("Worker heartbeat is stale or missing.", 503, { ...health }, requestId);
  }

  return jsonOk({ ...health, requestId }, { status: 200 }, requestId);
}

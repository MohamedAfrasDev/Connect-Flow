export interface HealthService {
  ping(): { ok: true; service: string; version: string; time: string };
}

export function createHealthService(deps: { version: string; now?: () => Date }): HealthService {
  const now = deps.now ?? (() => new Date());
  return {
    ping: () => ({ ok: true, service: "connectflow-api", version: deps.version, time: now().toISOString() }),
  };
}

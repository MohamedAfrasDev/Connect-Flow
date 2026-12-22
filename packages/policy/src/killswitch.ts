import type { PolicyProfile } from "./profiles.js";

/** Emergency stop (spec section 24): admission rejects and workers stop starting attempts. */
export interface KillSwitch {
  isEngaged(): Promise<boolean>;
}

export class StaticKillSwitch implements KillSwitch {
  constructor(private engaged = false) {}
  async isEngaged(): Promise<boolean> {
    return this.engaged;
  }
  engage(): void {
    this.engaged = true;
  }
  release(): void {
    this.engaged = false;
  }
}

export interface AdmissionRequest {
  readonly concurrentExecutions: number;
  readonly executionsToday: number;
  readonly payloadBytes: number;
}

export type AdmissionDecision =
  | { readonly admitted: true }
  | { readonly admitted: false; readonly reason: "KILL_SWITCH" | "CONCURRENCY" | "DAILY_QUOTA" | "PAYLOAD_TOO_LARGE" };

/** Pure admission decision. The router wraps it with the counter transaction. */
export async function decideAdmission(
  profile: PolicyProfile,
  killSwitch: KillSwitch,
  request: AdmissionRequest,
): Promise<AdmissionDecision> {
  if (await killSwitch.isEngaged()) return { admitted: false, reason: "KILL_SWITCH" };
  if (request.payloadBytes > profile.maxPayloadBytes) return { admitted: false, reason: "PAYLOAD_TOO_LARGE" };
  if (request.concurrentExecutions >= profile.maxConcurrentExecutionsPerTenant) {
    return { admitted: false, reason: "CONCURRENCY" };
  }
  if (request.executionsToday >= profile.maxDailyExecutionsPerTenant) {
    return { admitted: false, reason: "DAILY_QUOTA" };
  }
  return { admitted: true };
}

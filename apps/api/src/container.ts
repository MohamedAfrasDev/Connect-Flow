import { denyAllMemberships, type MembershipLookup } from "./services/membership.js";
import { createLogger, type Logger } from "@connectflow/observability";
import { loadProfile, type PolicyProfile } from "@connectflow/policy";
import { createHealthService, type HealthService } from "./services/health.js";

export interface Container {
  readonly logger: Logger;
  readonly profile: PolicyProfile;
  readonly services: { readonly health: HealthService };
  readonly memberships: MembershipLookup;
}

export interface ContainerEnv {
  readonly POLICY_PROFILE?: string | undefined;
  readonly APP_VERSION?: string | undefined;
  readonly LOG_LEVEL?: string | undefined;
}

/** Composition root. Handlers build one container per cold start. */
export function createContainer(env: ContainerEnv, sink: (line: string) => void = console.log): Container {
  const level =
    env.LOG_LEVEL === "debug" || env.LOG_LEVEL === "warn" || env.LOG_LEVEL === "error" ? env.LOG_LEVEL : "info";
  return {
    logger: createLogger({ sink, level, base: { service: "api" } }),
    profile: loadProfile(env.POLICY_PROFILE),
    memberships: denyAllMemberships,
    services: { health: createHealthService({ version: env.APP_VERSION ?? "0.0.0" }) },
  };
}

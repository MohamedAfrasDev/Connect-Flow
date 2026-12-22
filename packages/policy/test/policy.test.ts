import { describe, expect, it } from "vitest";
import {
  BENCHMARK_PROFILE,
  DEMO_PROFILE,
  StaticKillSwitch,
  UnknownProfileError,
  decideAdmission,
  loadProfile,
} from "../src/index.js";

describe("profiles", () => {
  it("defaults to the restrictive demo profile", () => {
    expect(loadProfile(undefined)).toBe(DEMO_PROFILE);
    expect(loadProfile("")).toBe(DEMO_PROFILE);
  });

  it("rejects unknown names instead of falling back", () => {
    expect(() => loadProfile("prod")).toThrow(UnknownProfileError);
  });

  it("demo is strictly tighter than benchmark and matches section 24", () => {
    expect(DEMO_PROFILE.maxConcurrentExecutionsPerTenant).toBe(2);
    expect(DEMO_PROFILE.artifactRetentionDays).toBe(7);
    expect(DEMO_PROFILE.outboundHttpsOnly).toBe(true);
    expect(DEMO_PROFILE.maxMapItems).toBeLessThan(BENCHMARK_PROFILE.maxMapItems);
    expect(DEMO_PROFILE.spendAlarmUsd).toBeGreaterThan(BENCHMARK_PROFILE.spendAlarmUsd);
    expect(BENCHMARK_PROFILE.whoCanRun).toBe("owner-only");
  });

  it("profiles are immutable", () => {
    expect(Object.isFrozen(DEMO_PROFILE)).toBe(true);
  });
});

describe("admission", () => {
  const ok = { concurrentExecutions: 0, executionsToday: 0, payloadBytes: 10 };

  it("admits within limits", async () => {
    expect(await decideAdmission(DEMO_PROFILE, new StaticKillSwitch(), ok)).toEqual({ admitted: true });
  });

  it("kill switch wins over everything", async () => {
    const ks = new StaticKillSwitch();
    ks.engage();
    expect(await decideAdmission(DEMO_PROFILE, ks, ok)).toEqual({ admitted: false, reason: "KILL_SWITCH" });
    ks.release();
    expect((await decideAdmission(DEMO_PROFILE, ks, ok)).admitted).toBe(true);
  });

  it("enforces concurrency, daily quota and payload size", async () => {
    const ks = new StaticKillSwitch();
    expect(await decideAdmission(DEMO_PROFILE, ks, { ...ok, concurrentExecutions: 2 })).toEqual({
      admitted: false,
      reason: "CONCURRENCY",
    });
    expect(await decideAdmission(DEMO_PROFILE, ks, { ...ok, executionsToday: 50 })).toEqual({
      admitted: false,
      reason: "DAILY_QUOTA",
    });
    expect(await decideAdmission(DEMO_PROFILE, ks, { ...ok, payloadBytes: 65 * 1024 })).toEqual({
      admitted: false,
      reason: "PAYLOAD_TOO_LARGE",
    });
  });
});

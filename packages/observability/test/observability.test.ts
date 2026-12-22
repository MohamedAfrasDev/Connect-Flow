import { describe, expect, it } from "vitest";
import {
  HighCardinalityDimensionError,
  REDACTED,
  childContext,
  createLogger,
  formatTraceparent,
  metric,
  newTraceContext,
  parseTraceparent,
  redact,
} from "../src/index.js";

describe("redact", () => {
  it("redacts sensitive keys at any depth", () => {
    const out = redact({
      a: 1,
      headers: { Authorization: "Bearer abc", "x-api-key": "k" },
      nested: [{ password: "p", ok: "fine" }],
    }) as any;
    expect(out.headers.Authorization).toBe(REDACTED);
    expect(out.headers["x-api-key"]).toBe(REDACTED);
    expect(out.nested[0].password).toBe(REDACTED);
    expect(out.nested[0].ok).toBe("fine");
  });

  it("scrubs registered secret values inside strings", () => {
    const out = redact({ msg: "failed with s3cr3t-value in url" }, { secrets: ["s3cr3t-value"] }) as any;
    expect(out.msg).not.toContain("s3cr3t-value");
  });

  it("ignores secrets shorter than 4 characters to avoid mangling logs", () => {
    expect((redact("a b c", { secrets: ["a"] }) as string)).toBe("a b c");
  });

  it("survives cycles and errors", () => {
    const o: any = { name: "x" };
    o.self = o;
    expect(() => redact(o)).not.toThrow();
    const e = redact(new Error("boom token=abcd1234"), { secrets: ["abcd1234"] }) as any;
    expect(e.message).not.toContain("abcd1234");
  });
});

describe("logger", () => {
  it("writes redacted JSON lines with base fields and level filtering", () => {
    const lines: string[] = [];
    const log = createLogger({
      sink: (l) => lines.push(l),
      base: { service: "api", correlationId: "c1" },
      now: () => new Date("2026-01-01T00:00:00Z"),
    });
    log.debug("hidden");
    log.child({ executionId: "e1" }).info("started", { token: "t0k3n-value" });
    expect(lines).toHaveLength(1);
    const rec = JSON.parse(lines[0]!);
    expect(rec).toMatchObject({ service: "api", correlationId: "c1", executionId: "e1", message: "started" });
    expect(rec.token).toBe(REDACTED);
    expect(lines[0]).not.toContain("t0k3n-value");
  });
});

describe("traceparent", () => {
  it("round-trips and continues a trace", () => {
    const ctx = newTraceContext();
    const parsed = parseTraceparent(formatTraceparent(ctx));
    expect(parsed).toEqual(ctx);
    const child = childContext(ctx);
    expect(child.traceId).toBe(ctx.traceId);
    expect(child.spanId).not.toBe(ctx.spanId);
  });

  it("rejects malformed and all-zero headers", () => {
    expect(parseTraceparent("garbage")).toBeUndefined();
    expect(parseTraceparent(`00-${"0".repeat(32)}-${"1".repeat(16)}-01`)).toBeUndefined();
    expect(parseTraceparent(undefined)).toBeUndefined();
  });
});

describe("metric hygiene", () => {
  it("rejects tenant and execution identifiers as dimensions", () => {
    expect(() => metric("runs", 1, "Count", { executionId: "e1" })).toThrow(HighCardinalityDimensionError);
    expect(() => metric("runs", 1, "Count", { OrganizationId: "o" })).toThrow(HighCardinalityDimensionError);
    expect(metric("runs", 1, "Count", { runtime: "managed" }).dimensions).toEqual({ runtime: "managed" });
  });
});

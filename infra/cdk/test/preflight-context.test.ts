import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { preflightContext } from "../lib/preflight-context.js";

const dir = mkdtempSync(join(tmpdir(), "preflight-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const file = join(dir, "preflight-output.json");
writeFileSync(file, JSON.stringify({ accountId: "111", region: "ap-southeast-1", useReservedConcurrency: true }));
const quiet = () => {};

describe("preflight context", () => {
  it("uses the result for the same account and region", () => {
    expect(preflightContext({ account: "111", region: "ap-southeast-1" }, file, quiet)).toEqual({
      useReservedConcurrency: true,
    });
  });

  it("ignores a result from another account or region", () => {
    expect(preflightContext({ account: "222", region: "ap-southeast-1" }, file, quiet)).toEqual({});
    expect(preflightContext({ account: "111", region: "us-east-1" }, file, quiet)).toEqual({});
  });

  it("adds nothing when preflight has not run", () => {
    expect(preflightContext({ account: "111", region: "ap-southeast-1" }, join(dir, "missing.json"), quiet)).toEqual(
      {},
    );
  });
});

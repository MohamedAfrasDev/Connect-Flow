import { describe, expect, it } from "vitest";
import { packageName } from "../src/index.js";

describe("testkit", () => {
  it("exports its package name", () => {
    expect(packageName).toBe("@connectflow/testkit");
  });
});

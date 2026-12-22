import { describe, expect, it } from "vitest";
import { packageName } from "../src/index.js";

describe("reducer", () => {
  it("exports its package name", () => {
    expect(packageName).toBe("@connectflow/reducer");
  });
});

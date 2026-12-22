import { describe, expect, it } from "vitest";
import { packageName } from "../src/index.js";

describe("backend-managed", () => {
  it("exports its package name", () => {
    expect(packageName).toBe("@connectflow/backend-managed");
  });
});

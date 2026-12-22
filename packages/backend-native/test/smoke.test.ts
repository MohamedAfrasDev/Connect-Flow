import { describe, expect, it } from "vitest";
import { packageName } from "../src/index.js";

describe("backend-native", () => {
  it("exports its package name", () => {
    expect(packageName).toBe("@connectflow/backend-native");
  });
});

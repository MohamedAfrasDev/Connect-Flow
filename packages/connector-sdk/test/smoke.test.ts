import { describe, expect, it } from "vitest";
import { packageName } from "../src/index.js";

describe("connector-sdk", () => {
  it("exports its package name", () => {
    expect(packageName).toBe("@connectflow/connector-sdk");
  });
});

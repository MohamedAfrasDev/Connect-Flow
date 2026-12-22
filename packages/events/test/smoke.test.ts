import { describe, expect, it } from "vitest";
import { packageName } from "../src/index.js";

describe("events", () => {
  it("exports its package name", () => {
    expect(packageName).toBe("@connectflow/events");
  });
});

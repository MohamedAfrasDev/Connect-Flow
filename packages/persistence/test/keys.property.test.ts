import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { controlPlane, delivery, executions, keyBelongsToScope, orgScope } from "../src/index.js";

const segment = fc.stringMatching(/^[A-Za-z0-9_-]{1,32}$/);

describe("tenant key isolation (property)", () => {
  it("a key belongs to the organization that built it and to no other", () => {
    fc.assert(
      fc.property(segment, segment, segment, (a, b, id) => {
        fc.pre(a !== b);
        const scope = orgScope(a);
        for (const key of [controlPlane.org(scope), executions.meta(scope, id), delivery.tenantCapacity(scope)]) {
          expect(keyBelongsToScope(scope, key)).toBe(true);
          expect(keyBelongsToScope(orgScope(b), key)).toBe(false);
        }
      }),
    );
  });

  it("event sort keys order the same way as (revision, ordinal)", () => {
    const point = fc.tuple(fc.nat(9_999_999), fc.nat(9_999));
    fc.assert(
      fc.property(point, point, ([r1, o1], [r2, o2]) => {
        const scope = orgScope("o");
        const x = executions.event(scope, "e", r1, o1).sk;
        const y = executions.event(scope, "e", r2, o2).sk;
        expect(Math.sign(x < y ? -1 : x > y ? 1 : 0)).toBe(Math.sign(r1 - r2 || o1 - o2));
      }),
    );
  });
});

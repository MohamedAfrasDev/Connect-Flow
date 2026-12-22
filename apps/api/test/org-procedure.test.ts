import { describe, expect, it } from "vitest";
import { createContainer } from "../src/container.js";
import { buildContext } from "../src/trpc/context.js";
import { createCallerFactory, orgProcedure, router } from "../src/trpc/trpc.js";

const testRouter = router({ whoami: orgProcedure.query(({ ctx }) => ctx.scope.organizationId) });
const base = createContainer({}, () => {});

const callerFor = (userId: string | undefined, members: Record<string, string>) =>
  createCallerFactory(testRouter)({
    ...buildContext(
      { ...base, memberships: { isMember: async (scope, id) => members[scope.organizationId] === id } },
      {},
    ),
    principal: userId ? { userId } : undefined,
  });

describe("orgProcedure", () => {
  it("gives a member the organization scope", async () => {
    await expect(callerFor("u1", { orga: "u1" }).whoami({ organizationId: "orga" })).resolves.toBe("orga");
  });

  it("hides the organization from a non-member", async () => {
    await expect(callerFor("u1", { orgb: "u2" }).whoami({ organizationId: "orgb" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("rejects anonymous callers and malformed ids", async () => {
    await expect(callerFor(undefined, {}).whoami({ organizationId: "orga" })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(callerFor("u1", {}).whoami({ organizationId: "a#WF#b" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("denies everyone with the default M0 lookup", async () => {
    const caller = createCallerFactory(testRouter)({ ...buildContext(base, {}), principal: { userId: "u1" } });
    await expect(caller.whoami({ organizationId: "demo" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

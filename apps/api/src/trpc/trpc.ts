import { orgScope } from "@connectflow/persistence";
import { initTRPC, TRPCError } from "@trpc/server";
import type { Context } from "./context.js";

const t = initTRPC.context<Context>().create({
  errorFormatter({ shape, ctx }) {
    return { ...shape, data: { ...shape.data, correlationId: ctx?.correlationId ?? null } };
  },
});

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;

const logging = t.middleware(async ({ ctx, path, type, next }) => {
  const started = Date.now();
  const log = ctx.container.logger.child({ correlationId: ctx.correlationId, traceId: ctx.trace.traceId, path, type });
  const result = await next();
  log.info("trpc.call", { ok: result.ok, durationMs: Date.now() - started });
  return result;
});

export const publicProcedure = t.procedure.use(logging);

/** Authenticated procedures arrive with M3 (Cognito). Until then this always rejects. */
export const protectedProcedure = publicProcedure.use(({ ctx, next }) => {
  if (!ctx.principal) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { ...ctx, principal: ctx.principal } });
});

// A plain parser rather than Zod keeps the M0 bundle small (A2 cold-start budget).
function organizationInput(value: unknown): { organizationId: string } {
  const { organizationId } = (value ?? {}) as { organizationId?: unknown };
  if (typeof organizationId !== "string") throw new Error("organizationId is required");
  return { organizationId: orgScope(organizationId).organizationId };
}

/**
 * Procedures that act on one organization. Adds `scope` to the context only for members, so a
 * resolver cannot reach tenant data without it. Non-members get NOT_FOUND, which does not reveal
 * whether the organization exists. Roles arrive with M3.
 */
export const orgProcedure = protectedProcedure.input(organizationInput).use(async ({ ctx, input, next }) => {
  const scope = orgScope(input.organizationId);
  if (!(await ctx.container.memberships.isMember(scope, ctx.principal.userId))) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }
  return next({ ctx: { ...ctx, scope } });
});

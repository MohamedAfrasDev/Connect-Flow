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

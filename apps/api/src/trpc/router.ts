import { publicProcedure, router } from "./trpc.js";

export const appRouter = router({
  health: router({
    ping: publicProcedure.query(({ ctx }) => ctx.container.services.health.ping()),
  }),
});

export type AppRouter = typeof appRouter;
export type { Context, Principal } from "./context.js";

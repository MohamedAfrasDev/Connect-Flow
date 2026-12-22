import { createTRPCContext } from "@trpc/tanstack-react-query";
import type { AppRouter } from "@connectflow/api/router";

export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

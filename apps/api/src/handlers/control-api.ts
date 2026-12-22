import { awsLambdaRequestHandler, type CreateAWSLambdaContextOptions } from "@trpc/server/adapters/aws-lambda";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { createContainer } from "../container.js";
import { buildContext } from "../trpc/context.js";
import { appRouter } from "../trpc/router.js";

const container = createContainer(process.env);

/** tRPC control API (spec section 08). Authenticated routes only; `/v1/health` is a separate handler. */
export const handler = awsLambdaRequestHandler({
  router: appRouter,
  createContext: ({ event }: CreateAWSLambdaContextOptions<APIGatewayProxyEventV2>) =>
    buildContext(container, event.headers),
});

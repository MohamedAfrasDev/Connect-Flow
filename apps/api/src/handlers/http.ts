import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { createContainer } from "../container.js";
import { CORRELATION_HEADER, errorBody } from "../errors.js";
import { buildContext } from "../trpc/context.js";

const container = createContainer(process.env);

type Route = (
  event: APIGatewayProxyEventV2,
) => APIGatewayProxyStructuredResultV2 | Promise<APIGatewayProxyStructuredResultV2>;

function json(statusCode: number, body: unknown, correlationId: string): APIGatewayProxyStructuredResultV2 {
  return {
    statusCode,
    headers: { "content-type": "application/json", [CORRELATION_HEADER]: correlationId },
    body: JSON.stringify(body),
  };
}

/** Plain HTTP handler for routes that cannot be tRPC: health, webhooks, approval links, OAuth callbacks. */
export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyStructuredResultV2> => {
  const ctx = buildContext(container, event.headers);
  const key = event.routeKey; // for example "POST /v1/webhooks/{publicId}"

  const notImplemented: Route = () =>
    json(
      501,
      errorBody("NOT_IMPLEMENTED", "This route arrives in a later milestone", ctx.correlationId),
      ctx.correlationId,
    );

  const routes: Record<string, Route> = {
    "GET /v1/health": () => json(200, container.services.health.ping(), ctx.correlationId),
    "POST /v1/webhooks/{publicId}": notImplemented, // M2
    "POST /v1/approvals/{id}/decision": notImplemented, // M4
    "GET /v1/oauth/{provider}/callback": notImplemented, // M4
  };

  const route = routes[key];
  if (!route) return json(404, errorBody("NOT_FOUND", "No such route", ctx.correlationId), ctx.correlationId);
  return route(event);
};

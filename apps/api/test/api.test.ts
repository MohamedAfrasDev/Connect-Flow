import { describe, expect, it } from "vitest";
import { createContainer } from "../src/container.js";
import { buildContext } from "../src/trpc/context.js";
import { appRouter } from "../src/trpc/router.js";
import { createCallerFactory } from "../src/trpc/trpc.js";
import { handler as httpHandler } from "../src/handlers/http.js";
import type { APIGatewayProxyEventV2 } from "aws-lambda";

const lines: string[] = [];
const container = createContainer({ APP_VERSION: "9.9.9" }, (l) => lines.push(l));
const caller = createCallerFactory(appRouter)(buildContext(container, {}));

describe("tRPC", () => {
  it("health.ping returns the service version", async () => {
    const res = await caller.health.ping();
    expect(res).toMatchObject({ ok: true, service: "connectflow-api", version: "9.9.9" });
  });

  it("logs each call with a correlation id", async () => {
    lines.length = 0;
    await caller.health.ping();
    const rec = JSON.parse(lines.at(-1)!);
    expect(rec.message).toBe("trpc.call");
    expect(rec.correlationId).toMatch(/^corr_/);
  });
});

describe("context", () => {
  it("accepts a well-formed supplied correlation id and rejects junk", () => {
    expect(buildContext(container, { "x-correlation-id": "abc-12345678" }).correlationId).toBe("abc-12345678");
    expect(buildContext(container, { "x-correlation-id": "bad id\n<script>" }).correlationId).toMatch(/^corr_/);
  });
});

const event = (routeKey: string): APIGatewayProxyEventV2 =>
  ({ routeKey, headers: {} }) as unknown as APIGatewayProxyEventV2;

describe("plain HTTP handler", () => {
  it("serves health", async () => {
    const res = (await httpHandler(event("GET /v1/health"))) as { statusCode: number; body: string };
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).ok).toBe(true);
  });

  it("returns a structured 501 for routes that arrive later", async () => {
    const res = (await httpHandler(event("POST /v1/webhooks/{publicId}"))) as { statusCode: number; body: string };
    expect(res.statusCode).toBe(501);
    expect(JSON.parse(res.body).error).toMatchObject({ code: "NOT_IMPLEMENTED" });
  });

  it("returns 404 for unknown routes", async () => {
    const res = (await httpHandler(event("GET /nope"))) as { statusCode: number };
    expect(res.statusCode).toBe(404);
  });
});

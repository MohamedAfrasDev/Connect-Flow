import { createServer } from "node:http";
import { createHTTPHandler } from "@trpc/server/adapters/standalone";
import { createContainer } from "../container.js";
import { buildContext } from "../trpc/context.js";
import { appRouter } from "../trpc/router.js";

const port = Number(process.env["PORT"] ?? 4000);
const studioOrigin = process.env["STUDIO_ORIGIN"] ?? "http://localhost:3000";
const container = createContainer(process.env);

const trpc = createHTTPHandler({
  router: appRouter,
  basePath: "/trpc/",
  createContext: ({ req }) => buildContext(container, req.headers),
});

/** Local mode: the same router and services, in-memory adapters, no AWS. */
const server = createServer((req, res) => {
  res.setHeader("access-control-allow-origin", studioOrigin);
  res.setHeader("access-control-allow-headers", "content-type,x-correlation-id,traceparent");
  res.setHeader("access-control-allow-methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.url === "/v1/health") {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(container.services.health.ping()));
    return;
  }
  void trpc(req, res);
});

server.listen(port, () => {
  container.logger.info("local api listening", { port, profile: container.profile.name });
});

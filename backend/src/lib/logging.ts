import type { FastifyLoggerOptions, FastifyRequest } from "fastify";

/**
 * URL as it may appear in logs: public tracking tokens are credentials, and query strings can
 * hold search terms from private tickets, so both are masked.
 */
export function maskUrlForLog(url: string): string {
  const [path = "", query] = url.split("?", 2);
  const masked = path
    .replace(/^\/api\/public\/track\/[^/]+/, "/api/public/track/[token]")
    .replace(/^\/t\/[^/]+/, "/t/[token]");
  return query === undefined ? masked : `${masked}?[query]`;
}

/**
 * Production logs one JSON line per request plus errors (level info).
 * Only method, masked URL, IP and status are logged: never headers, cookies, tokens or bodies.
 * (Fastify's default response serializer already logs just the status code.)
 */
export function buildLoggerOptions(nodeEnv: string): FastifyLoggerOptions {
  return {
    level: process.env.LOG_LEVEL || (nodeEnv === "production" ? "info" : "warn"),
    serializers: {
      req(request: FastifyRequest) {
        return { method: request.method, url: maskUrlForLog(request.url), ip: request.ip };
      },
    },
  };
}

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fastifyCookie from "@fastify/cookie";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";
import { getDatabasePasswordProblem, getEnv } from "./config/env.js";
import { runMigrations } from "./db/migrate.js";
import { checkDbHealth, closePool } from "./db/pool.js";
import { registerMcpRoutes } from "./mcp/server.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerPublicRoutes } from "./routes/public.js";
import { registerSettingsRoutes } from "./routes/settings.js";
import { registerTicketRoutes } from "./routes/tickets.js";
import { initRuntimeSettings } from "./services/settingsService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function bootstrap() {
  const env = getEnv();

  if (env.NODE_ENV === "production") {
    const problem = getDatabasePasswordProblem(env.DATABASE_URL);
    if (problem) {
      throw new Error(
        `Menolak start di production: ${problem} Ganti POSTGRES_PASSWORD di .env dengan password acak (min. 12 karakter). ` +
          "Kalau volume database sudah pernah dibuat, ganti juga password user di Postgres (ALTER USER) supaya sama."
      );
    }
  }

  const applied = await runMigrations();
  if (applied.length > 0) {
    console.log(`[db] Applied migrations: ${applied.join(", ")}`);
  } else {
    console.log("[db] Schema up to date.");
  }

  await initRuntimeSettings();

  const app = Fastify({
    logger: false,
    trustProxy: true,
  });

  await app.register(fastifyCookie);

  app.get("/api/health", async (_request, reply) => {
    try {
      const dbOk = await checkDbHealth();
      return reply.send({ status: "ok", db: dbOk });
    } catch {
      return reply.code(503).send({ status: "error", db: false });
    }
  });

  await registerAuthRoutes(app);
  await registerPublicRoutes(app);
  await registerTicketRoutes(app);
  await registerSettingsRoutes(app);
  await registerMcpRoutes(app);

  // Serve built React frontend in production / single-container mode
  const frontendDist = path.resolve(__dirname, "../../frontend/dist");
  if (fs.existsSync(frontendDist)) {
    await app.register(fastifyStatic, {
      root: frontendDist,
      prefix: "/",
      wildcard: false,
    });

    app.setNotFoundHandler((request, reply) => {
      if (
        request.method === "GET" &&
        !request.url.startsWith("/api/") &&
        !request.url.startsWith("/mcp")
      ) {
        return reply.sendFile("index.html");
      }
      return reply.code(404).send({ error: "Not found" });
    });
  }

  await app.listen({ port: env.PORT, host: "0.0.0.0" });
  console.log(`[app] Server listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);

  const shutdown = async () => {
    console.log("[app] Shutting down...");
    await app.close();
    await closePool();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

bootstrap().catch((err) => {
  console.error("[app] Fatal startup error:", err);
  process.exit(1);
});

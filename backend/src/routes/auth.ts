import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { RateLimiter } from "../lib/rateLimit.js";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  shouldUseSecureCookie,
  verifyAdminPassword,
  verifySessionToken,
} from "../lib/auth.js";

const loginBodySchema = z.object({
  password: z.string().min(1, "Password wajib diisi"),
});

export async function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const token = request.cookies?.[SESSION_COOKIE_NAME];
  if (!verifySessionToken(token)) {
    reply.code(401).send({ error: "Unauthorized. Silakan login terlebih dahulu." });
  }
}

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  // 5 attempts per 15 minutes per IP; the counter resets after a successful login.
  const loginLimiter = new RateLimiter(5, 15 * 60 * 1000);

  app.post("/api/auth/login", async (request, reply) => {
    const ipKey = request.ip || "unknown";
    const rate = loginLimiter.consume(ipKey);
    if (!rate.allowed) {
      reply.header("Retry-After", String(rate.retryAfterSec));
      return reply.code(429).send({
        error: `Terlalu banyak percobaan login. Coba lagi dalam ${Math.ceil(rate.retryAfterSec / 60)} menit.`,
      });
    }

    const parsed = loginBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Password wajib diisi." });
    }

    if (!verifyAdminPassword(parsed.data.password)) {
      return reply.code(401).send({
        error: "Password tidak cocok. Periksa kembali ADMIN_PASSWORD Anda.",
      });
    }

    loginLimiter.reset(ipKey);

    const token = createSessionToken();
    reply.setCookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(),
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });

    return reply.send({ authenticated: true });
  });

  app.post("/api/auth/logout", async (_request, reply) => {
    reply.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    return reply.send({ authenticated: false });
  });

  app.get("/api/auth/me", async (request, reply) => {
    const token = request.cookies?.[SESSION_COOKIE_NAME];
    return reply.send({ authenticated: verifySessionToken(token) });
  });
}

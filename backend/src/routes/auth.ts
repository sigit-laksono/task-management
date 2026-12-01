import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { RateLimiter } from "../lib/rateLimit.js";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  readSessionToken,
  shouldUseSecureCookie,
  verifyAdminPassword,
  verifySessionToken,
} from "../lib/auth.js";
import {
  SettingsError,
  completeInitialAdminSetup,
  needsAdminSetup,
} from "../services/settingsService.js";
import { revokeSession } from "../services/sessionRevocation.js";

const loginBodySchema = z.object({
  password: z.string().min(1, "Password wajib diisi"),
});

const setupBodySchema = z.object({
  password: z
    .string()
    .min(8, "Password minimal 8 karakter.")
    .max(128, "Password maksimal 128 karakter."),
});

export function setSessionCookie(reply: FastifyReply, request: FastifyRequest): void {
  const token = createSessionToken();
  reply.setCookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
}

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

  app.post("/api/auth/setup", async (request, reply) => {
    if (!needsAdminSetup()) {
      return reply.code(403).send({
        error: "Setup awal sudah selesai. Silakan login seperti biasa.",
      });
    }

    const parsed = setupBodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? "Password tidak valid.",
      });
    }

    try {
      await completeInitialAdminSetup(parsed.data.password);
    } catch (err) {
      if (err instanceof SettingsError) {
        return reply.code(err.httpStatus).send({ error: err.message });
      }
      throw err;
    }

    setSessionCookie(reply, request);
    return reply.code(201).send({ authenticated: true, setup_required: false });
  });

  app.post("/api/auth/login", async (request, reply) => {
    if (needsAdminSetup()) {
      return reply.code(409).send({
        error: "Password admin belum diatur. Selesaikan setup awal terlebih dahulu.",
        code: "SETUP_REQUIRED",
      });
    }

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

    if (!(await verifyAdminPassword(parsed.data.password))) {
      return reply.code(401).send({
        error: "Password tidak cocok. Periksa kembali password Anda.",
      });
    }

    loginLimiter.reset(ipKey);
    setSessionCookie(reply, request);

    return reply.send({ authenticated: true, setup_required: false });
  });

  app.post("/api/auth/logout", async (request, reply) => {
    // Revoke this session server-side too, so a copied cookie stops working right away.
    const session = readSessionToken(request.cookies?.[SESSION_COOKIE_NAME]);
    if (session) await revokeSession(session.jti, session.exp);
    reply.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
    return reply.send({ authenticated: false });
  });

  app.get("/api/auth/me", async (request, reply) => {
    const token = request.cookies?.[SESSION_COOKIE_NAME];
    const setupRequired = needsAdminSetup();
    return reply.send({
      authenticated: !setupRequired && verifySessionToken(token),
      setup_required: setupRequired,
    });
  });
}

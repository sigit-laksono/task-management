import crypto from "node:crypto";
import type { FastifyRequest } from "fastify";
import { getEnv } from "../config/env.js";
import {
  getEffectiveAppBaseUrl,
  getEffectiveMcpToken,
  getEffectiveSessionSecret,
  safeEqual,
  verifyEffectiveAdminPassword,
} from "../services/settingsService.js";

export { safeEqual };

export const SESSION_COOKIE_NAME = "radar_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export async function verifyAdminPassword(password: string): Promise<boolean> {
  return verifyEffectiveAdminPassword(password);
}

export function verifyMcpBearerToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return false;
  return safeEqual(token, getEffectiveMcpToken());
}

interface SessionPayload {
  role: "owner";
  exp: number;
}

export function createSessionToken(): string {
  const payload: SessionPayload = {
    role: "owner",
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getEffectiveSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return false;

  const expectedSig = crypto
    .createHmac("sha256", getEffectiveSessionSecret())
    .update(encoded)
    .digest("base64url");

  if (!safeEqual(providedSig, expectedSig)) return false;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    return payload.role === "owner" && typeof payload.exp === "number" && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function shouldUseSecureCookie(request?: FastifyRequest): boolean {
  const env = getEnv();
  if (env.NODE_ENV !== "production") return false;
  if (request) {
    return request.protocol === "https";
  }
  return getEffectiveAppBaseUrl().startsWith("https://");
}

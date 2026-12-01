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
import { isSessionRevoked } from "../services/sessionRevocation.js";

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

export interface SessionPayload {
  role: "owner";
  exp: number;
  /** Session id, so a single session can be revoked on logout. */
  jti: string;
}

export function createSessionToken(): string {
  const payload: SessionPayload = {
    role: "owner",
    exp: Date.now() + SESSION_TTL_MS,
    jti: crypto.randomUUID(),
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getEffectiveSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

/**
 * Returns the payload of a valid session token: correct signature, not expired, has a session id,
 * and not revoked by logout. Tokens issued before session ids existed are rejected (log in again).
 */
export function readSessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getEffectiveSessionSecret())
    .update(encoded)
    .digest("base64url");

  if (!safeEqual(providedSig, expectedSig)) return null;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
  } catch {
    return null;
  }
  if (payload.role !== "owner") return null;
  if (typeof payload.exp !== "number" || payload.exp <= Date.now()) return null;
  if (typeof payload.jti !== "string" || !payload.jti) return null;
  if (isSessionRevoked(payload.jti)) return null;
  return payload;
}

export function verifySessionToken(token: string | undefined): boolean {
  return readSessionToken(token) !== null;
}

export function shouldUseSecureCookie(request?: FastifyRequest): boolean {
  const env = getEnv();
  if (env.NODE_ENV !== "production") return false;
  if (request) {
    return request.protocol === "https";
  }
  return getEffectiveAppBaseUrl().startsWith("https://");
}

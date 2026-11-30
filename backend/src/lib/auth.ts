import crypto from "node:crypto";
import { getEnv } from "../config/env.js";

export const SESSION_COOKIE_NAME = "radar_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Constant-time string comparison using SHA-256 digests so lengths never leak.
 */
export function safeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyAdminPassword(password: string): boolean {
  return safeEqual(password, getEnv().ADMIN_PASSWORD);
}

export function verifyMcpBearerToken(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return false;
  return safeEqual(token, getEnv().MCP_BEARER_TOKEN);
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
    .createHmac("sha256", getEnv().SESSION_SECRET)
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
    .createHmac("sha256", getEnv().SESSION_SECRET)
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

export function shouldUseSecureCookie(): boolean {
  const env = getEnv();
  return env.NODE_ENV === "production" && env.APP_BASE_URL.startsWith("https://");
}

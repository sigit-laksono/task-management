import crypto from "node:crypto";
import { promisify } from "node:util";
import {
  getEnv,
  isExplicitEnvAdminPassword,
  isExplicitEnvMcpToken,
  isExplicitEnvSessionSecret,
} from "../config/env.js";
import { getAppState, setAppState } from "./ticketService.js";

const scryptAsync = promisify(crypto.scrypt);

export const RUNTIME_SETTINGS_KEY = "runtime_settings";

const FALLBACK_DEV_SESSION_SECRET = "dev-session-secret-change-in-production";
const FALLBACK_DEV_MCP_TOKEN = "dev-mcp-bearer-token-change-in-prod";

export type ConfigSource = "settings" | "env" | "auto" | "setup_required";

export interface RuntimeSettingsRecord {
  app_base_url?: string;
  admin_password_hash?: string;
  session_secret?: string;
  session_secret_origin?: "auto" | "settings";
  mcp_bearer_token?: string;
  mcp_token_origin?: "auto" | "settings";
  updated_at?: string;
}

export interface PublicSettingsView {
  app_base_url: string;
  app_base_url_source: "settings" | "env";
  admin_password_source: "settings" | "env" | "setup_required";
  mcp_bearer_token: string;
  mcp_endpoint_url: string;
  mcp_token_source: "settings" | "env" | "auto";
  session_secret_source: "settings" | "env" | "auto";
  runtime: {
    node_env: string;
    port: number;
    database_target: string;
  };
  updated_at: string | null;
}

let cachedSettings: RuntimeSettingsRecord = {};
let initialized = false;

export class SettingsError extends Error {
  constructor(
    message: string,
    public readonly httpStatus = 400
  ) {
    super(message);
  }
}

export function safeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${derived.toString("hex")}`;
}

export async function verifyPasswordHash(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const expected = Buffer.from(hexHash, "hex");
    const derived = (await scryptAsync(password, salt, expected.length)) as Buffer;
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function generateSessionSecret(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function generateMcpToken(): string {
  return `radar_${crypto.randomBytes(24).toString("base64url")}`;
}

export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SettingsError("Format URL tidak valid. Gunakan awalan http:// atau https://.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new SettingsError("URL aplikasi harus menggunakan protokol http:// atau https://.");
  }
  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
}

function sanitizeDatabaseTarget(databaseUrl: string): string {
  try {
    const parsed = new URL(databaseUrl);
    const portPart = parsed.port ? `:${parsed.port}` : "";
    const dbPart = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "";
    return `${parsed.hostname}${portPart}${dbPart}`;
  } catch {
    return "postgres";
  }
}

async function persistSettings(next: RuntimeSettingsRecord): Promise<void> {
  const stamped: RuntimeSettingsRecord = {
    ...next,
    updated_at: new Date().toISOString(),
  };
  await setAppState(RUNTIME_SETTINGS_KEY, stamped as unknown as Record<string, unknown>);
  cachedSettings = stamped;
}

/**
 * Loads runtime settings from PostgreSQL and auto-generates missing security secrets
 * so production deployments never fail or require manual .env secret generation.
 */
export async function initRuntimeSettings(): Promise<void> {
  const env = getEnv();
  const row = await getAppState<RuntimeSettingsRecord>(RUNTIME_SETTINGS_KEY);
  const current: RuntimeSettingsRecord = row?.value ? { ...row.value } : {};

  let dirty = false;

  if (!current.session_secret && !isExplicitEnvSessionSecret(env)) {
    current.session_secret = generateSessionSecret();
    current.session_secret_origin = "auto";
    dirty = true;
  }

  if (!current.mcp_bearer_token && !isExplicitEnvMcpToken(env)) {
    current.mcp_bearer_token = generateMcpToken();
    current.mcp_token_origin = "auto";
    dirty = true;
  }

  if (dirty) {
    await persistSettings(current);
  } else {
    cachedSettings = current;
  }
  initialized = true;
}

/** Test-only helper to exercise settings logic without a live Postgres pool. */
export function setRuntimeSettingsCacheForTest(record: RuntimeSettingsRecord): void {
  cachedSettings = { ...record };
  initialized = true;
}

export function getEffectiveAppBaseUrl(): string {
  const env = getEnv();
  const raw = cachedSettings.app_base_url || env.APP_BASE_URL;
  return raw.replace(/\/+$/, "");
}

export function getEffectiveSessionSecret(): string {
  if (cachedSettings.session_secret) return cachedSettings.session_secret;
  const env = getEnv();
  if (isExplicitEnvSessionSecret(env)) return env.SESSION_SECRET.trim();
  return FALLBACK_DEV_SESSION_SECRET;
}

export function getEffectiveMcpToken(): string {
  if (cachedSettings.mcp_bearer_token) return cachedSettings.mcp_bearer_token;
  const env = getEnv();
  if (isExplicitEnvMcpToken(env)) return env.MCP_BEARER_TOKEN.trim();
  return FALLBACK_DEV_MCP_TOKEN;
}

export function needsAdminSetup(): boolean {
  if (cachedSettings.admin_password_hash) return false;
  return !isExplicitEnvAdminPassword(getEnv());
}

export async function verifyEffectiveAdminPassword(password: string): Promise<boolean> {
  if (cachedSettings.admin_password_hash) {
    return verifyPasswordHash(password, cachedSettings.admin_password_hash);
  }
  const env = getEnv();
  if (!isExplicitEnvAdminPassword(env)) return false;
  return safeEqual(password, env.ADMIN_PASSWORD);
}

export async function completeInitialAdminSetup(password: string): Promise<void> {
  if (!needsAdminSetup()) {
    throw new SettingsError("Setup awal sudah selesai. Silakan login seperti biasa.", 403);
  }
  if (password.length < 8) {
    throw new SettingsError("Password minimal 8 karakter.");
  }
  if (password.length > 128) {
    throw new SettingsError("Password maksimal 128 karakter.");
  }
  const hash = await hashPassword(password);
  await persistSettings({
    ...cachedSettings,
    admin_password_hash: hash,
  });
}

export async function updateGeneralSettings(input: {
  app_base_url: string;
}): Promise<PublicSettingsView> {
  const normalizedUrl = normalizeBaseUrl(input.app_base_url);
  await persistSettings({
    ...cachedSettings,
    app_base_url: normalizedUrl,
  });
  return getPublicSettingsView();
}

export async function updateAdminPassword(
  currentPassword: string,
  newPassword: string
): Promise<PublicSettingsView> {
  const valid = await verifyEffectiveAdminPassword(currentPassword);
  if (!valid) {
    throw new SettingsError("Password saat ini tidak cocok.", 401);
  }
  if (newPassword.length < 8) {
    throw new SettingsError("Password baru minimal 8 karakter.");
  }
  if (newPassword.length > 128) {
    throw new SettingsError("Password baru maksimal 128 karakter.");
  }
  const hash = await hashPassword(newPassword);
  await persistSettings({
    ...cachedSettings,
    admin_password_hash: hash,
  });
  return getPublicSettingsView();
}

export async function rotateMcpToken(): Promise<PublicSettingsView> {
  const nextToken = generateMcpToken();
  await persistSettings({
    ...cachedSettings,
    mcp_bearer_token: nextToken,
    mcp_token_origin: "settings",
  });
  return getPublicSettingsView();
}

export async function rotateSessionSecret(): Promise<PublicSettingsView> {
  const nextSecret = generateSessionSecret();
  await persistSettings({
    ...cachedSettings,
    session_secret: nextSecret,
    session_secret_origin: "settings",
  });
  return getPublicSettingsView();
}

export function getPublicSettingsView(): PublicSettingsView {
  const env = getEnv();
  const baseUrl = getEffectiveAppBaseUrl();
  const mcpToken = getEffectiveMcpToken();

  const mcpTokenSource: "settings" | "env" | "auto" = cachedSettings.mcp_bearer_token
    ? cachedSettings.mcp_token_origin === "auto"
      ? "auto"
      : "settings"
    : isExplicitEnvMcpToken(env)
      ? "env"
      : "auto";

  const sessionSecretSource: "settings" | "env" | "auto" = cachedSettings.session_secret
    ? cachedSettings.session_secret_origin === "auto"
      ? "auto"
      : "settings"
    : isExplicitEnvSessionSecret(env)
      ? "env"
      : "auto";

  const adminPasswordSource: "settings" | "env" | "setup_required" =
    cachedSettings.admin_password_hash
      ? "settings"
      : isExplicitEnvAdminPassword(env)
        ? "env"
        : "setup_required";

  return {
    app_base_url: baseUrl,
    app_base_url_source: cachedSettings.app_base_url ? "settings" : "env",
    admin_password_source: adminPasswordSource,
    mcp_bearer_token: mcpToken,
    mcp_endpoint_url: `${baseUrl}/mcp`,
    mcp_token_source: mcpTokenSource,
    session_secret_source: sessionSecretSource,
    runtime: {
      node_env: env.NODE_ENV,
      port: env.PORT,
      database_target: sanitizeDatabaseTarget(env.DATABASE_URL),
    },
    updated_at: initialized ? (cachedSettings.updated_at ?? null) : null,
  };
}

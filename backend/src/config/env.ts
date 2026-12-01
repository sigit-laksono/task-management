import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env when running locally outside Docker
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config();

const emptyToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3002),
  APP_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default("http://localhost:3002")
  ),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  ADMIN_PASSWORD: z.string().optional().default(""),
  SESSION_SECRET: z.string().optional().default(""),
  MCP_BEARER_TOKEN: z.string().optional().default(""),
});

export type EnvConfig = z.infer<typeof envSchema>;

const SESSION_SECRET_PLACEHOLDERS = new Set([
  "",
  "change_me_long_random_session_secret_at_least_32_chars",
  "dev-session-secret-change-in-production",
]);

const MCP_TOKEN_PLACEHOLDERS = new Set([
  "",
  "change_me_long_random_mcp_bearer_token",
  "dev-mcp-bearer-token-change-in-prod",
]);

let cachedEnv: EnvConfig | null = null;

export function getEnv(): EnvConfig {
  if (cachedEnv) return cachedEnv;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  cachedEnv = parsed.data;
  return cachedEnv;
}

export function isExplicitEnvAdminPassword(env: EnvConfig = getEnv()): boolean {
  const val = env.ADMIN_PASSWORD.trim();
  if (!val) return false;
  if (val === "change_me_admin_password") return false;
  if (env.NODE_ENV === "production" && val === "dev-admin-password") return false;
  return true;
}

export function isExplicitEnvSessionSecret(env: EnvConfig = getEnv()): boolean {
  const val = env.SESSION_SECRET.trim();
  return val.length >= 16 && !SESSION_SECRET_PLACEHOLDERS.has(val);
}

export function isExplicitEnvMcpToken(env: EnvConfig = getEnv()): boolean {
  const val = env.MCP_BEARER_TOKEN.trim();
  return val.length >= 16 && !MCP_TOKEN_PLACEHOLDERS.has(val);
}

/** Passwords that ship in examples or old defaults; never acceptable for a database reachable from a VPS. */
const DB_PASSWORD_PLACEHOLDERS = new Set([
  "radar_dev_password",
  "change_me_db_password",
  "postgres",
  "password",
  "radar",
]);

export const DB_PASSWORD_MIN_LENGTH = 12;

/**
 * Returns why the database password in DATABASE_URL is unsafe, or null when it is fine.
 * Only enforced in production (see bootstrap), so local dev can keep simple passwords.
 */
export function getDatabasePasswordProblem(databaseUrl: string): string | null {
  let password: string;
  try {
    password = decodeURIComponent(new URL(databaseUrl).password);
  } catch {
    return "DATABASE_URL tidak bisa dibaca.";
  }
  if (!password) return "DATABASE_URL tidak punya password.";
  if (DB_PASSWORD_PLACEHOLDERS.has(password)) return "password database masih nilai default/contoh.";
  if (password.length < DB_PASSWORD_MIN_LENGTH) {
    return `password database kurang dari ${DB_PASSWORD_MIN_LENGTH} karakter.`;
  }
  return null;
}
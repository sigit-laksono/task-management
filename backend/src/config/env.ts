import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env when running locally outside Docker
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3002),
  APP_BASE_URL: z.string().url().default("http://localhost:3002"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  ADMIN_PASSWORD: z.string().min(1).default("dev-admin-password"),
  SESSION_SECRET: z.string().min(16).default("dev-session-secret-change-in-production"),
  MCP_BEARER_TOKEN: z.string().min(16).default("dev-mcp-bearer-token-change-in-prod"),
});

export type EnvConfig = z.infer<typeof envSchema>;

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

  const config = parsed.data;
  if (config.NODE_ENV === "production") {
    if (
      config.ADMIN_PASSWORD === "dev-admin-password" ||
      config.SESSION_SECRET === "dev-session-secret-change-in-production" ||
      config.MCP_BEARER_TOKEN === "dev-mcp-bearer-token-change-in-prod"
    ) {
      throw new Error(
        "Production mode requires explicit ADMIN_PASSWORD, SESSION_SECRET, and MCP_BEARER_TOKEN"
      );
    }
  }

  cachedEnv = config;
  return config;
}

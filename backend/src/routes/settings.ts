import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  SettingsError,
  getPublicSettingsView,
  rotateMcpToken,
  rotateSessionSecret,
  updateAdminPassword,
  updateGeneralSettings,
} from "../services/settingsService.js";
import { requireAdmin, setSessionCookie } from "./auth.js";

const generalSettingsSchema = z.object({
  app_base_url: z.string().trim().min(1, "URL aplikasi wajib diisi").max(500),
});

const changePasswordSchema = z.object({
  current_password: z.string().min(1, "Password saat ini wajib diisi"),
  new_password: z
    .string()
    .min(8, "Password baru minimal 8 karakter.")
    .max(128, "Password baru maksimal 128 karakter."),
});

export async function registerSettingsRoutes(app: FastifyInstance): Promise<void> {
  app.register(async (protectedApp) => {
    protectedApp.addHook("preHandler", requireAdmin);

    protectedApp.get("/api/settings", async (_request, reply) => {
      return reply.send({ settings: getPublicSettingsView() });
    });

    protectedApp.patch("/api/settings/general", async (request, reply) => {
      const parsed = generalSettingsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? "Data pengaturan tidak valid.",
        });
      }

      try {
        const settings = await updateGeneralSettings(parsed.data);
        return reply.send({ settings });
      } catch (err) {
        if (err instanceof SettingsError) {
          return reply.code(err.httpStatus).send({ error: err.message });
        }
        throw err;
      }
    });

    protectedApp.post("/api/settings/password", async (request, reply) => {
      const parsed = changePasswordSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? "Payload password tidak valid.",
        });
      }

      try {
        const settings = await updateAdminPassword(
          parsed.data.current_password,
          parsed.data.new_password
        );
        return reply.send({ settings });
      } catch (err) {
        if (err instanceof SettingsError) {
          return reply.code(err.httpStatus).send({ error: err.message });
        }
        throw err;
      }
    });

    protectedApp.post("/api/settings/mcp-token/rotate", async (_request, reply) => {
      const settings = await rotateMcpToken();
      return reply.send({ settings });
    });

    protectedApp.post("/api/settings/session-secret/rotate", async (request, reply) => {
      const settings = await rotateSessionSecret();
      // Re-issue cookie for the active admin session so they stay signed in.
      setSessionCookie(reply, request);
      return reply.send({ settings });
    });
  });
}

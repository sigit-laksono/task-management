import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { RateLimiter } from "../lib/rateLimit.js";
import {
  buildTrackingUrl,
  createTicket,
  getPublicTrackByToken,
} from "../services/ticketService.js";

const publicSubmitSchema = z.object({
  requester_name: z.string().trim().min(1, "Nama wajib diisi").max(120),
  requester_contact: z.string().trim().min(1, "Kontak WA / Email wajib diisi").max(160),
  bucket: z.enum(["kantor", "personal"]).optional().default("kantor"),
  title: z.string().trim().max(200).optional(),
  description: z.string().trim().min(1, "Detail request wajib diisi").max(4000),
  due_at: z.string().trim().optional().nullable(),
  website: z.string().optional(), // honeypot field
});

function deriveTitle(description: string): string {
  const firstLine = description.split(/\r?\n/)[0]?.trim() ?? description.trim();
  if (firstLine.length <= 90) return firstLine;
  return `${firstLine.slice(0, 87).trimEnd()}...`;
}

function normalizeDueDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Support HTML date input YYYY-MM-DD by anchoring to 17:00 local-ish / 10:00Z or end-of-day
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T17:00:00.000Z`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export async function registerPublicRoutes(app: FastifyInstance): Promise<void> {
  const submitLimiter = new RateLimiter(10, 15 * 60 * 1000);

  app.post("/api/public/tickets", async (request, reply) => {
    const rate = submitLimiter.consume(request.ip || "unknown");
    if (!rate.allowed) {
      reply.header("Retry-After", String(rate.retryAfterSec));
      return reply.code(429).send({
        error: "Terlalu banyak permintaan dari IP ini. Coba lagi beberapa menit lagi.",
      });
    }

    const parsed = publicSubmitSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message ?? "Data form tidak valid.",
      });
    }

    const data = parsed.data;
    if (data.website && data.website.trim().length > 0) {
      return reply.code(400).send({ error: "Permintaan tidak valid." });
    }

    const title = data.title && data.title.length > 0 ? data.title : deriveTitle(data.description);
    const dueAt = normalizeDueDate(data.due_at);

    const ticket = await createTicket({
      title,
      description: data.description,
      bucket: data.bucket,
      requester_name: data.requester_name,
      requester_contact: data.requester_contact,
      source: "web_form",
      due_at: dueAt,
    });

    return reply.code(201).send({
      ticket_code: ticket.ticket_code,
      public_token: ticket.public_token,
      tracking_url: buildTrackingUrl(ticket.public_token),
    });
  });

  app.get<{ Params: { token: string } }>(
    "/api/public/track/:token",
    async (request, reply) => {
      const tracking = await getPublicTrackByToken(request.params.token);
      if (!tracking) {
        return reply.code(404).send({
          error: "Tiket tidak ditemukan atau link tracking sudah tidak aktif.",
        });
      }
      return reply.send(tracking);
    }
  );
}

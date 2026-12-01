import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { TICKET_STATUSES } from "../db/types.js";
import { InvalidDateError, normalizeDueDate, normalizeMorningDate } from "../lib/dates.js";
import { TicketRuleError } from "../services/ticketRules.js";
import { requireAdmin } from "./auth.js";
import {
  addNote,
  buildTrackingUrl,
  createTicket,
  getCatchupBrief,
  getTicketByCodeOrId,
  listTickets,
  setAppState,
  updateTicket,
} from "../services/ticketService.js";

const statusEnum = z.enum(TICKET_STATUSES);

function sendRuleError(reply: FastifyReply, err: unknown) {
  if (err instanceof TicketRuleError) {
    return reply.code(err.httpStatus).send({ error: err.message, code: err.code, ...err.details });
  }
  if (err instanceof InvalidDateError) {
    return reply.code(400).send({ error: err.message });
  }
  throw err;
}

const listQuerySchema = z.object({
  bucket: z.enum(["kantor", "personal"]).optional(),
  status: statusEnum.optional(),
  // Comma separated, e.g. statuses=inbox,queued
  statuses: z
    .string()
    .transform((v) => v.split(",").map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(statusEnum))
    .optional(),
  include_archived: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  done_within_days: z.coerce.number().int().min(1).max(365).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  is_focused: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  snoozed: z.enum(["exclude", "include", "only"]).optional(),
  q: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const subtaskItemSchema = z.object({
  id: z.string().trim().max(64).optional(),
  title: z.string().trim().min(1).max(160),
  done: z.boolean().optional().default(false),
});

const createManualSchema = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi").max(250),
  description: z.string().trim().max(8000).optional().default(""),
  bucket: z.enum(["kantor", "personal"]).optional().default("kantor"),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional().default("normal"),
  is_focused: z.boolean().optional().default(false),
  requester_name: z.string().trim().max(120).optional().default(""),
  requester_contact: z.string().trim().max(160).optional().default(""),
  due_at: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).nullable().optional(),
  metadata: z.record(z.unknown()).optional(),
  next_action: z.string().trim().max(160).optional(),
  subtasks: z.array(subtaskItemSchema).max(50).optional(),
  swap_out_code: z.string().trim().min(1).max(32).optional(),
});

const updateTicketSchema = z.object({
  title: z.string().trim().min(1).max(250).optional(),
  description: z.string().trim().max(8000).optional(),
  bucket: z.enum(["kantor", "personal"]).optional(),
  status: statusEnum.optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  is_focused: z.boolean().optional(),
  due_at: z.string().nullable().optional(),
  snoozed_until: z.string().nullable().optional(),
  metadata: z.record(z.unknown()).optional(),
  requester_name: z.string().trim().max(120).optional(),
  requester_contact: z.string().trim().max(160).optional(),
  next_action: z.string().trim().max(160).optional(),
  subtasks: z.array(subtaskItemSchema).max(50).optional(),
  waiting_for: z.string().trim().max(160).optional(),
  follow_up_at: z.string().nullable().optional(),
  last_stop: z.string().max(1000).optional(),
  swap_out_code: z.string().trim().min(1).max(32).optional(),
});

const addNoteSchema = z.object({
  content: z.string().trim().min(1, "Isi catatan tidak boleh kosong").max(8000),
  visibility: z.enum(["internal", "public"]).optional().default("internal"),
});

export async function registerTicketRoutes(app: FastifyInstance): Promise<void> {
  app.register(async (protectedApp) => {
    protectedApp.addHook("preHandler", requireAdmin);

    protectedApp.get("/api/catchup", async (request, reply) => {
      const q = request.query as Record<string, string | undefined>;
      const staleDaysPriority = q.stale_days_priority ? Number(q.stale_days_priority) : undefined;
      const staleDaysNormal = q.stale_days_normal ? Number(q.stale_days_normal) : undefined;

      const brief = await getCatchupBrief({
        staleDaysPriority:
          staleDaysPriority && Number.isFinite(staleDaysPriority) ? staleDaysPriority : undefined,
        staleDaysNormal:
          staleDaysNormal && Number.isFinite(staleDaysNormal) ? staleDaysNormal : undefined,
      });

      if (q.mark_seen !== "false") {
        await setAppState("last_owner_seen", { at: new Date().toISOString() });
      }

      return reply.send(brief);
    });

    protectedApp.get("/api/tickets", async (request, reply) => {
      const parsed = listQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? "Parameter filter tidak valid.",
        });
      }

      const items = await listTickets(parsed.data);
      return reply.send({ tickets: items });
    });

    protectedApp.post("/api/tickets", async (request, reply) => {
      const parsed = createManualSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: parsed.error.issues[0]?.message ?? "Data tiket tidak valid.",
        });
      }

      const data = parsed.data;

      let ticket;
      try {
        ticket = await createTicket({
          ...data,
          due_at: normalizeDueDate(data.due_at) ?? null,
          source: "manual",
        });
      } catch (err) {
        return sendRuleError(reply, err);
      }

      return reply.code(201).send({
        ticket,
        tracking_url: buildTrackingUrl(ticket.public_token),
      });
    });

    protectedApp.get<{ Params: { code: string } }>(
      "/api/tickets/:code",
      async (request, reply) => {
        const ticket = await getTicketByCodeOrId(request.params.code);
        if (!ticket) {
          return reply.code(404).send({ error: "Tiket tidak ditemukan." });
        }
        return reply.send({
          ticket,
          tracking_url: buildTrackingUrl(ticket.public_token),
        });
      }
    );

    protectedApp.patch<{ Params: { code: string } }>(
      "/api/tickets/:code",
      async (request, reply) => {
        const parsed = updateTicketSchema.safeParse(request.body);
        if (!parsed.success) {
          return reply.code(400).send({
            error: parsed.error.issues[0]?.message ?? "Payload update tidak valid.",
          });
        }

        let updated;
        try {
          updated = await updateTicket(request.params.code, {
            ...parsed.data,
            due_at: normalizeDueDate(parsed.data.due_at),
            snoozed_until: normalizeMorningDate(parsed.data.snoozed_until),
            follow_up_at: normalizeMorningDate(parsed.data.follow_up_at),
          });
        } catch (err) {
          return sendRuleError(reply, err);
        }
        if (!updated) {
          return reply.code(404).send({ error: "Tiket tidak ditemukan." });
        }

        return reply.send({ ticket: updated });
      }
    );

    protectedApp.post<{ Params: { code: string } }>(
      "/api/tickets/:code/notes",
      async (request, reply) => {
        const parsed = addNoteSchema.safeParse(request.body);
        if (!parsed.success) {
          return reply.code(400).send({
            error: parsed.error.issues[0]?.message ?? "Isi catatan tidak valid.",
          });
        }

        const note = await addNote(request.params.code, {
          content: parsed.data.content,
          authorType: "owner",
          visibility: parsed.data.visibility,
        });

        if (!note) {
          return reply.code(404).send({ error: "Tiket tidak ditemukan." });
        }

        return reply.code(201).send({ note });
      }
    );
  });
}

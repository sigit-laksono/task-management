import crypto from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { TICKET_STATUSES } from "../db/types.js";
import { verifyMcpBearerToken } from "../lib/auth.js";
import { MCP_SWEEP_INTERVAL_MS, McpSessionStore } from "./sessionStore.js";
import { InvalidDateError, normalizeDueDate, normalizeMorningDate } from "../lib/dates.js";
import { FOCUS_LIMIT, TicketRuleError } from "../services/ticketRules.js";
import {
  addNote,
  buildTrackingUrl,
  createTicket,
  getCatchupBrief,
  getTicketByCodeOrId,
  listTickets,
  searchTickets,
  setAppState,
  updateTicket,
} from "../services/ticketService.js";

interface McpSessionEntry {
  server: McpServer;
  transport: StreamableHTTPServerTransport;
  agentName: string;
}

function jsonToolResult(data: unknown, isError = false) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
    ...(isError ? { isError: true } : {}),
  };
}

function createRadarMcpServer(getAgentName: () => string): McpServer {
  const server = new McpServer(
    {
      name: "personal-task-management-mcp",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.registerTool(
    "get_catchup_brief",
    {
      title: "Get Catch-Up Brief",
      description:
        "Ringkasan pasca-hyperfocus: jumlah tiket baru (inbox), tiket mendekati deadline, tiket stale/dingin, Fokus Hari Ini, daftar Nunggu Orang, dan tiket Nunggu Orang yang sudah lewat tanggal follow-up (follow_up_due_tickets). Tiket Nunggu Orang tidak dihitung dingin; pakai follow_up_due. Read-only dan mengabaikan tiket done, archived, serta yang sedang di-snooze.",
      inputSchema: {
        stale_days_priority: z
          .number()
          .int()
          .min(1)
          .max(60)
          .optional()
          .default(3)
          .describe("Batas hari tanpa sentuhan untuk tiket high/urgent (default 3)."),
        stale_days_normal: z
          .number()
          .int()
          .min(1)
          .max(90)
          .optional()
          .default(5)
          .describe("Batas hari tanpa sentuhan untuk tiket low/normal (default 5)."),
      },
    },
    async ({ stale_days_priority, stale_days_normal }) => {
      const brief = await getCatchupBrief({
        staleDaysPriority: stale_days_priority,
        staleDaysNormal: stale_days_normal,
      });
      return jsonToolResult(brief);
    }
  );

  server.registerTool(
    "list_tickets",
    {
      title: "List Tickets",
      description:
        "Daftar tiket terfilter berdasarkan bucket (kantor/personal), status, priority, is_focused, dan opsi snooze.",
      inputSchema: {
        bucket: z.enum(["kantor", "personal"]).optional(),
        status: z.enum(TICKET_STATUSES).optional(),
        priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
        is_focused: z.boolean().optional(),
        include_snoozed: z.boolean().optional().default(false),
        limit: z.number().int().min(1).max(100).optional().default(50),
      },
    },
    async ({ bucket, status, priority, is_focused, include_snoozed, limit }) => {
      const items = await listTickets({
        bucket,
        status,
        priority,
        is_focused,
        snoozed: include_snoozed ? "include" : "exclude",
        limit,
      });
      return jsonToolResult({ count: items.length, tickets: items });
    }
  );

  server.registerTool(
    "search_tickets",
    {
      title: "Search Tickets",
      description:
        "Cari tiket atau riwayat request lama di judul, deskripsi, kode REQ, nama pengirim, dan catatan.",
      inputSchema: {
        query: z.string().min(1).describe("Kata kunci pencarian."),
        bucket: z.enum(["kantor", "personal"]).optional(),
      },
    },
    async ({ query, bucket }) => {
      const items = await searchTickets(query, bucket, 30);
      return jsonToolResult({ count: items.length, tickets: items });
    }
  );

  server.registerTool(
    "get_ticket",
    {
      title: "Get Ticket Detail",
      description:
        "Ambil detail lengkap 1 tiket beserta seluruh catatan internal dan public berdasarkan ticket_code (misal REQ-012) atau UUID id.",
      inputSchema: {
        ticket_code: z.string().optional().describe("Kode tiket, misalnya REQ-012."),
        id: z.string().optional().describe("UUID internal tiket jika tidak memakai ticket_code."),
      },
    },
    async ({ ticket_code, id }) => {
      const key = ticket_code || id;
      if (!key) {
        return jsonToolResult({ error: "Provide ticket_code or id." }, true);
      }
      const ticket = await getTicketByCodeOrId(key);
      if (!ticket) {
        return jsonToolResult({ error: `Ticket '${key}' not found.` }, true);
      }
      return jsonToolResult({
        ticket,
        tracking_url: buildTrackingUrl(ticket.public_token),
      });
    }
  );

  server.registerTool(
    "create_ticket",
    {
      title: "Create Ticket",
      description:
        "Catat tiket baru dari AI Agent ke inbox. Otomatis menyetel source='mcp' dan mengembalikan ticket_code serta link tracking publik.",
      inputSchema: {
        title: z.string().min(1).max(250),
        description: z.string().max(8000).optional().default(""),
        bucket: z.enum(["kantor", "personal"]).optional().default("kantor"),
        requester_name: z.string().max(120).optional().default(""),
        requester_contact: z.string().max(160).optional().default(""),
        priority: z.enum(["low", "normal", "high", "urgent"]).optional().default("normal"),
        due_at: z
          .string()
          .nullable()
          .optional()
          .describe(
            "Deadline. YYYY-MM-DD berarti akhir hari itu dalam WIB (23:59 Asia/Jakarta). Bisa juga ISO 8601 lengkap dengan offset."
          ),
        metadata: z.record(z.unknown()).optional(),
        next_action: z
          .string()
          .max(160)
          .optional()
          .describe("Field lama. Hanya tampil kalau tiket tidak punya sub-task. Utamakan subtasks."),
        subtasks: z
          .array(
            z.object({
              id: z.string().max(64).optional(),
              title: z.string().min(1).max(160),
              done: z.boolean().optional().default(false),
            })
          )
          .max(50)
          .optional()
          .describe(
            "Sub-task checklist. Item pertama adalah langkah berikutnya yang tampil di kartu: buat sekecil mungkin, satu aksi fisik di bawah 5 menit."
          ),
      },
    },
    async (args) => {
      let dueAt: string | null;
      try {
        dueAt = normalizeDueDate(args.due_at) ?? null;
      } catch (err) {
        return jsonToolResult({ error: (err as Error).message }, true);
      }

      const agentName = getAgentName();
      const metadata: Record<string, unknown> = {
        ...(args.metadata ?? {}),
        ...(agentName ? { agent_name: agentName } : {}),
      };

      const ticket = await createTicket({
        title: args.title,
        description: args.description,
        bucket: args.bucket,
        requester_name: args.requester_name,
        requester_contact: args.requester_contact,
        priority: args.priority,
        due_at: dueAt,
        source: "mcp",
        metadata,
        next_action: args.next_action,
        subtasks: args.subtasks,
      });

      return jsonToolResult({
        ticket_code: ticket.ticket_code,
        tracking_url: buildTrackingUrl(ticket.public_token),
        ticket,
      });
    }
  );

  server.registerTool(
    "update_ticket",
    {
      title: "Update Ticket",
      description:
        `Ubah status, bucket (kantor/personal), prioritas, deadline, snooze, atau Fokus Hari Ini. Otomatis memperbarui last_touched_at.
Model status (sudut pandang owner): Antre (inbox = baru masuk, queued), Dikerjakan (in_progress = Fokus Hari Ini, maksimal ${FOCUS_LIMIT} tiket), Nunggu Orang (bola bukan di owner), Selesai (done), Ditutup/Arsip (archived).
Nunggu Orang punya dua nilai status. Pilih sesuai siapa yang memegang bola, karena pelapor melihat bedanya di halaman tracking: waiting_on_them = nunggu jawaban/konfirmasi pelapor (default kalau ragu), on_hold = nunggu pihak lain (tim internal, vendor, approval).
- status 'in_progress' atau is_focused=true memasukkan tiket ke Fokus. is_focused=false mengembalikannya ke Antre (queued).
- Jika Fokus penuh, tool mengembalikan error FOCUS_FULL beserta daftar tiket fokus. Tanyakan ke owner tiket mana yang dikembalikan ke Antre, lalu panggil ulang dengan swap_out_ticket_code. Jangan memilih sendiri.
- Snooze pada tiket in_progress memindahkannya ke Antre.
- Saat memindahkan ke Nunggu Orang, isi waiting_for (nunggu apa dari siapa). follow_up_at default 3 hari lagi jam 08:30 WIB. Keluar dari kedua status tunggu tersebut menghapus waiting_for dan follow_up_at.
- Langkah berikutnya ditulis sebagai sub-task. Kartu tiket menampilkan sub-task pertama yang belum selesai, jadi taruh langkah terdekat di urutan paling atas dan buat sekecil mungkin: satu aksi fisik yang selesai di bawah 5 menit (misal "Buka file sizing dan isi baris RAM"), bukan "lanjutkan sizing".
- subtasks mengganti seluruh daftar. Ambil dulu daftar terkini lewat get_ticket, lalu kirim daftar lengkap dengan id yang sama untuk item lama. Item yang tidak dikirim akan terhapus.
- next_action adalah field lama dan hanya tampil kalau tiket belum punya sub-task. Utamakan subtasks.
- last_stop (parkir): saat owner bilang mau berhenti, lepas, atau pindah ke tiket lain, tanyakan "terakhir sampai mana?" lalu simpan jawabannya di sini. Isinya posisi terakhir dan pegangan untuk masuk lagi (misal "CPU sudah, RAM tinggal 2 node pool. Lanjut sheet baris 14"), tampil di kartu sebagai "Terakhir: ...". Setiap nilai baru juga disimpan sebagai catatan internal. Jangan diisi sendiri tanpa jawaban owner. String kosong menghapusnya.
Untuk membatalkan/menghapus tiket, ubah status menjadi 'archived' (tidak ada hard delete).`,
      inputSchema: {
        ticket_code: z.string().optional().describe("Kode tiket, misalnya REQ-012."),
        id: z.string().optional().describe("UUID tiket jika tidak memakai ticket_code."),
        status: z.enum(TICKET_STATUSES).optional(),
        bucket: z.enum(["kantor", "personal"]).optional(),
        priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
        due_at: z
          .string()
          .nullable()
          .optional()
          .describe(
            "Deadline. YYYY-MM-DD berarti akhir hari itu dalam WIB (23:59 Asia/Jakarta). null menghapus deadline."
          ),
        snoozed_until: z
          .string()
          .nullable()
          .optional()
          .describe("ISO 8601 dengan offset, misal 2025-02-10T08:30:00+07:00. null membuka snooze."),
        is_focused: z.boolean().optional(),
        metadata: z.record(z.unknown()).optional(),
        requester_name: z.string().max(120).optional(),
        requester_contact: z.string().max(160).optional(),
        next_action: z
          .string()
          .max(160)
          .optional()
          .describe("Field lama. Hanya tampil kalau tiket belum punya sub-task. Utamakan subtasks."),
        subtasks: z
          .array(
            z.object({
              id: z.string().max(64).optional(),
              title: z.string().min(1).max(160),
              done: z.boolean().optional().default(false),
            })
          )
          .max(50)
          .optional()
          .describe(
            "Daftar lengkap sub-task ({ id?, title, done? }), menggantikan daftar lama. Item pertama yang belum selesai tampil di kartu sebagai langkah berikutnya."
          ),
        waiting_for: z
          .string()
          .max(160)
          .optional()
          .describe("Untuk Nunggu Orang (waiting_on_them / on_hold): nunggu apa dari siapa."),
        follow_up_at: z
          .string()
          .nullable()
          .optional()
          .describe(
            "Untuk Nunggu Orang (waiting_on_them / on_hold): kapan menagih. YYYY-MM-DD berarti 08:30 WIB hari itu. null = tanpa follow-up."
          ),
        last_stop: z
          .string()
          .max(1000)
          .optional()
          .describe(
            "Parkir: satu baris posisi terakhir owner saat berhenti, dari jawaban owner. Dipotong ke 280 karakter. String kosong menghapus."
          ),
        swap_out_ticket_code: z
          .string()
          .optional()
          .describe(
            "Hanya dipakai saat Fokus penuh: kode tiket in_progress yang dikembalikan ke Antre untuk memberi slot. Harus berdasarkan pilihan owner."
          ),
      },
    },
    async ({
      ticket_code,
      id,
      due_at,
      snoozed_until,
      follow_up_at,
      swap_out_ticket_code,
      ...rest
    }) => {
      const key = ticket_code || id;
      if (!key) {
        return jsonToolResult({ error: "Provide ticket_code or id." }, true);
      }

      let updated;
      try {
        updated = await updateTicket(key, {
          ...rest,
          due_at: normalizeDueDate(due_at),
          snoozed_until: normalizeMorningDate(snoozed_until),
          follow_up_at: normalizeMorningDate(follow_up_at),
          swap_out_code: swap_out_ticket_code,
          actor: "mcp_agent",
        });
      } catch (err) {
        if (err instanceof InvalidDateError) {
          return jsonToolResult({ error: err.message }, true);
        }
        if (err instanceof TicketRuleError) {
          const focused = Array.isArray(err.details.focused)
            ? (err.details.focused as Array<{ ticket_code: string; title: string }>).map((t) => ({
                ticket_code: t.ticket_code,
                title: t.title,
              }))
            : [];
          return jsonToolResult(
            { error: err.message, code: err.code, focus_limit: FOCUS_LIMIT, focused },
            true
          );
        }
        throw err;
      }

      if (!updated) {
        return jsonToolResult({ error: `Ticket '${key}' not found.` }, true);
      }

      return jsonToolResult({ ticket: updated });
    }
  );

  server.registerTool(
    "add_note",
    {
      title: "Add Note",
      description:
        "Tambahkan catatan pada tiket. Default visibility wajib 'internal' (privat hanya untuk owner & AI Agent). Gunakan visibility='public' HANYA jika secara eksplisit diminta menampilkan update ke pengirim di halaman tracking publik.",
      inputSchema: {
        ticket_code: z.string().optional().describe("Kode tiket, misalnya REQ-012."),
        id: z.string().optional().describe("UUID tiket jika tidak memakai ticket_code."),
        content: z.string().min(1).max(8000),
        visibility: z.enum(["internal", "public"]).optional().default("internal"),
      },
    },
    async ({ ticket_code, id, content, visibility }) => {
      const key = ticket_code || id;
      if (!key) {
        return jsonToolResult({ error: "Provide ticket_code or id." }, true);
      }

      const note = await addNote(key, {
        content,
        authorType: "mcp_agent",
        visibility: visibility ?? "internal",
      });

      if (!note) {
        return jsonToolResult({ error: `Ticket '${key}' not found.` }, true);
      }

      return jsonToolResult({ note });
    }
  );

  return server;
}

function extractAgentName(request: FastifyRequest): string {
  const headerName = request.headers["x-agent-name"];
  if (typeof headerName === "string" && headerName.trim()) {
    return headerName.trim().slice(0, 64);
  }
  const body = request.body as { params?: { clientInfo?: { name?: string } } } | undefined;
  const clientInfoName = body?.params?.clientInfo?.name;
  if (typeof clientInfoName === "string" && clientInfoName.trim()) {
    return clientInfoName.trim().slice(0, 64);
  }
  return "mcp-client";
}

function verifyBearerOrReject(request: FastifyRequest, reply: FastifyReply): boolean {
  if (!verifyMcpBearerToken(request.headers.authorization)) {
    reply.code(401).send({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Unauthorized: valid Bearer token required" },
      id: null,
    });
    return false;
  }
  return true;
}

export async function registerMcpRoutes(app: FastifyInstance): Promise<void> {
  // Sessions close after 30 minutes idle (max 50 open), because clients like a phone agent
  // rarely send DELETE /mcp. A client that comes back gets 404 and re-initializes, per the MCP spec.
  const sessions = new McpSessionStore<McpSessionEntry>((_id, entry) => {
    entry.transport.close().catch(() => {});
    entry.server.close().catch(() => {});
  });
  const sweepTimer = setInterval(() => sessions.sweep(), MCP_SWEEP_INTERVAL_MS);
  sweepTimer.unref();
  app.addHook("onClose", async () => {
    clearInterval(sweepTimer);
    sessions.clear();
  });

  app.post("/mcp", async (request, reply) => {
    if (!verifyBearerOrReject(request, reply)) return;

    const sessionIdHeader = request.headers["mcp-session-id"];
    const sessionId = typeof sessionIdHeader === "string" ? sessionIdHeader : undefined;

    if (sessionId) {
      const existing = sessions.touch(sessionId);
      if (!existing) {
        return reply.code(404).send({
          jsonrpc: "2.0",
          error: { code: -32001, message: "MCP session not found" },
          id: null,
        });
      }
      reply.hijack();
      await existing.transport.handleRequest(request.raw, reply.raw, request.body);
      return;
    }

    if (isInitializeRequest(request.body)) {
      let agentName = extractAgentName(request);
      const server = createRadarMcpServer(() => agentName);

      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => crypto.randomUUID(),
        onsessioninitialized: (sid) => {
          sessions.add(sid, { server, transport, agentName });
        },
      });

      transport.onclose = () => {
        if (transport.sessionId) {
          sessions.delete(transport.sessionId);
        }
      };

      await server.connect(transport);
      await setAppState("last_mcp_agent", {
        name: agentName,
        at: new Date().toISOString(),
      }).catch(() => {});

      reply.hijack();
      await transport.handleRequest(request.raw, reply.raw, request.body);
      return;
    }

    // Stateless fallback for direct JSON-RPC calls without prior session handshake
    const agentName = extractAgentName(request);
    const server = createRadarMcpServer(() => agentName);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    await server.connect(transport);
    await setAppState("last_mcp_agent", {
      name: agentName,
      at: new Date().toISOString(),
    }).catch(() => {});

    reply.raw.on("close", () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    reply.hijack();
    await transport.handleRequest(request.raw, reply.raw, request.body);
  });

  app.get("/mcp", async (request, reply) => {
    if (!verifyBearerOrReject(request, reply)) return;

    const sessionId = request.headers["mcp-session-id"];
    if (typeof sessionId !== "string" || !sessions.has(sessionId)) {
      return reply.code(400).send({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Invalid or missing mcp-session-id header" },
        id: null,
      });
    }

    const entry = sessions.touch(sessionId)!;
    reply.hijack();
    await entry.transport.handleRequest(request.raw, reply.raw);
  });

  app.delete("/mcp", async (request, reply) => {
    if (!verifyBearerOrReject(request, reply)) return;

    const sessionId = request.headers["mcp-session-id"];
    if (typeof sessionId !== "string" || !sessions.has(sessionId)) {
      return reply.code(404).send({
        jsonrpc: "2.0",
        error: { code: -32001, message: "MCP session not found" },
        id: null,
      });
    }

    const entry = sessions.touch(sessionId)!;
    reply.hijack();
    await entry.transport.handleRequest(request.raw, reply.raw);
    sessions.delete(sessionId);
  });
}

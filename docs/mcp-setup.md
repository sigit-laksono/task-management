# Remote MCP Setup Guide (Agent-Agnostic)

Aplikasi ini menyediakan **Remote MCP Server** standar (**MCP Streamable HTTP**) di endpoint `/mcp` yang diamankan dengan Bearer Token. Anda bebas menghubungkannya dari AI Agent atau MCP client mana pun (Hermes Agent, Claude Desktop/Code, Cursor, Antigravity, atau custom agent).

## Detail Koneksi

- **Transport:** Streamable HTTP (`POST` / `GET` / `DELETE` ke `/mcp`)
- **URL:** `https://<domain-anda>/mcp` *(atau `http://localhost:3002/mcp` saat lokal)*
- **Header Wajib:** `Authorization: Bearer <MCP_BEARER_TOKEN>`
- **Header Opsional:** `X-Agent-Name: <nama-agent>` *(jika client tidak mengirim `clientInfo.name` saat MCP `initialize`)*

## Contoh Konfigurasi Generik

### Format JSON (Claude / Cursor / Antigravity / MCP Client Umum)
```json
{
  "mcpServers": {
    "personal-task-management": {
      "type": "http",
      "url": "https://<domain-anda>/mcp",
      "headers": {
        "Authorization": "Bearer <MCP_BEARER_TOKEN>"
      }
    }
  }
}
```

### Format YAML (Hermes Agent / Client Berbasis YAML)
```yaml
mcp_servers:
  personal_task_management:
    url: "https://<domain-anda>/mcp"
    headers:
      Authorization: "Bearer <MCP_BEARER_TOKEN>"
```

## Tools yang Tersedia

1. `get_catchup_brief` — Ringkasan pasca-*hyperfocus* (Inbox baru, mendekati deadline, tiket dingin, Fokus Hari Ini, Waiting on Them).
2. `list_tickets` — Daftar tiket terfilter (`bucket`: `kantor` | `personal`, `status`, `priority`, `is_focused`, `include_snoozed`, `limit`).
3. `search_tickets` — Cari di kode `REQ`, judul, deskripsi, pengirim, dan catatan.
4. `get_ticket` — Detail lengkap 1 tiket beserta seluruh catatan internal & publik.
5. `create_ticket` — Catat tiket baru (`source = 'mcp'`, otomatis mengembalikan `ticket_code` & link `/t/:token`).
6. `update_ticket` — Ubah status, bucket, prioritas, deadline, snooze, atau pin ke Fokus Hari Ini (untuk membatalkan/menghapus, gunakan `status: 'archived'`). `status: 'in_progress'` sama dengan Fokus Hari Ini dan dibatasi maksimal 3 tiket. Jika penuh, tool mengembalikan error `FOCUS_FULL` beserta daftar tiket fokus; panggil ulang dengan `swap_out_ticket_code` setelah owner memilih tiket yang dikembalikan ke Antre.
7. `add_note` — Tambah catatan (`visibility` default wajib `'internal'`, gunakan `'public'` hanya bila diminta tampil di `/t/:token`).

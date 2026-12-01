# Personal Ticket & Opty Radar

Tracker tiket dan tugas pribadi untuk satu orang, dirancang supaya cocok dengan cara kerja otak ADHD: tidak ada tiket yang hilang dari layar, konteks tersimpan saat berhenti, dan pekerjaan yang sedang dikerjakan dibatasi supaya kepala tetap jernih.

Aplikasi ini juga menyediakan **Remote MCP server**, jadi AI Agent (misalnya agent di HP atau WhatsApp) bisa mencatat, membaca, dan memperbarui tiket atas nama pemilik.

## Fitur

- **Empat kelompok status:** Antre, Dikerjakan, Nunggu Orang, Selesai. Tiket baru diberi badge "Baru" di Antre.
- **Fokus Hari Ini maksimal 3 tiket.** Kalau penuh, aplikasi menawarkan "ganti salah satu", bukan menolak begitu saja.
- **Parkir ("Terakhir sampai mana?").** Saat tiket dilepas dari Fokus, satu baris posisi terakhir disimpan dan tampil di kartu, jadi kembali ke tiket tidak mulai dari nol.
- **Nunggu Orang** mencatat bola sedang di siapa (pelapor atau pihak lain), nunggu apa, dan kapan follow-up.
- **Sub-task** dengan langkah terdekat tampil langsung di kartu.
- **Catch-Up Radar:** tiket baru, tiket yang mulai dingin, deadline dekat, dan follow-up yang jatuh tempo.
- **Quick Capture** (`N`), pencarian di tiket dan catatan (`Ctrl+K` / `/`), snooze, dan tombol Batalkan untuk aksi cepat.
- **Tampilan Radar dan Kanban,** tema terang dan gelap.
- **Form publik `/submit`** untuk orang lain mengirim request, plus halaman tracking `/t/:token` untuk pelapor.
- Semua tanggal memakai zona waktu tetap WIB (Asia/Jakarta).

## Stack

- **Backend:** Node.js 24, Fastify 5, PostgreSQL 16, Zod, MCP TypeScript SDK (Streamable HTTP)
- **Frontend:** React 19, Vite 6, Tailwind CSS 4
- **Deploy:** Docker Compose (satu container app + satu container Postgres)

## Menjalankan dengan Docker

1. Salin contoh konfigurasi:

   ```bash
   cp .env.example .env
   ```

2. Isi `POSTGRES_PASSWORD` di `.env` dengan password acak minimal 12 karakter, huruf dan angka saja:

   ```bash
   openssl rand -hex 24
   ```

   Compose menolak start kalau password kosong, dan app menolak start di production kalau password masih nilai contoh.

3. Jalankan:

   ```bash
   docker compose up -d --build
   ```

4. Buka `http://localhost:3002`. Kalau `ADMIN_PASSWORD` dikosongkan, halaman login menampilkan setup password admin pertama kali.

Migrasi database jalan otomatis saat app start. Port app hanya terbuka di `127.0.0.1`; untuk akses dari internet, pasang reverse proxy HTTPS (Caddy atau Nginx) di depannya.

## Development lokal

```bash
npm install
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db   # Postgres di 127.0.0.1:5433
npm run dev                                                              # API :3002 + Vite :5173
```

Atur `DATABASE_URL` di `.env` ke `localhost:5433` untuk mode ini.

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Backend (tsx watch) dan frontend (Vite) bersamaan |
| `npm run typecheck` | Cek TypeScript backend dan frontend |
| `npm --workspace=backend test` | Test aturan bisnis backend (node:test) |
| `npm run build` | Build frontend dan backend |

## Konfigurasi

| Variabel | Wajib | Keterangan |
|---|---|---|
| `POSTGRES_PASSWORD` | Ya | Password database. Min. 12 karakter, bukan nilai contoh |
| `POSTGRES_DB`, `POSTGRES_USER` | Tidak | Default `ticket_radar` / `radar` |
| `DATABASE_URL` | Untuk dev lokal | Di Docker, compose menyusunnya sendiri |
| `APP_BASE_URL` | Disarankan | Alamat publik app, dipakai untuk link tracking dan URL MCP. Bisa diubah di Settings |
| `ADMIN_PASSWORD` | Tidak | Kalau kosong, setup lewat halaman login. Bisa diganti di Settings |
| `SESSION_SECRET`, `MCP_BEARER_TOKEN` | Tidak | Kalau kosong, dibuat acak otomatis dan disimpan di database. Bisa dirotasi di Settings |
| `LOG_LEVEL` | Tidak | Default `info` di production, `warn` di development |

## Menghubungkan AI Agent (MCP)

Endpoint: `https://<domain-anda>/mcp`, header `Authorization: Bearer <MCP_BEARER_TOKEN>`. Token dan URL-nya bisa dilihat di menu Settings.

Tools: `get_catchup_brief`, `list_tickets`, `search_tickets`, `get_ticket`, `create_ticket`, `update_ticket`, `add_note`. Detail dan contoh konfigurasi client ada di [docs/mcp-setup.md](docs/mcp-setup.md).

## Keamanan

- Login dibatasi 5 percobaan gagal per 15 menit per IP; hanya satu hop reverse proxy yang dipercaya untuk IP klien.
- Cookie sesi `HttpOnly`, `SameSite=Lax`, `Secure` saat lewat HTTPS. Logout mencabut sesi di server.
- Security header lewat `@fastify/helmet` (CSP hanya origin sendiri, anti-iframe, HSTS).
- Catatan internal tidak pernah dikirim ke halaman publik. Halaman tracking hanya menampilkan deskripsi untuk tiket dari form `/submit`.
- Sesi MCP ditutup setelah 30 menit idle, maksimal 50 sesi.
- Log request berformat JSON tanpa header, cookie, atau isi request; token tracking dan query string disamarkan.
- Container berjalan sebagai user `node`, bukan root.

Belum ada backup otomatis. Untuk sementara, backup manual:

```bash
docker compose exec -T db pg_dump -U radar -d ticket_radar --no-owner > backup.sql
```

## Struktur

```
backend/    Fastify API, MCP server, migrasi SQL (src/db/migrations)
frontend/   React SPA (dashboard, form publik, halaman tracking)
docs/       Desain UI, panduan MCP, dan riset manajemen tugas untuk ADHD
```

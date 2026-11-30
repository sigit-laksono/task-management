# Design System & UI Blueprint: Personal Ticket & Opty Radar

**Referensi UI:** [Dens-UI v0.2.0](https://dendense.github.io/dens-ui/) (MIT, by Denslab)  
**Target Framework:** React + TypeScript + Vite + Tailwind CSS v4 + Radix UI (`shadcn` registry model)  
**Dokumen Terkait:** [prd.md](./prd.md)

---

## 1. Filosofi Desain: Dens-UI × Otak ADHD

Identitas visual **Dens-UI** sangat cocok untuk aplikasi anti-*overwhelm* karena dibangun dengan prinsip **ground lembut, teks tinta tajam, dan aksen perhatian yang sangat hemat**:

1. **Calm Ground, Sharp Ink:** Permukaan dasar menggunakan abu-abu mint lembut (`#edf0ef` di light mode, `#0c0b0b` di dark mode) dan panel putih bersih (`#ffffff`) dengan sudut membulat `22px` (`rounded-2xl`). Kontrasnya nyaman dibaca lama tanpa terasa ramai seperti Jira.
2. **Surgical Attention (`--highlight` Hermès Orange `#FF8A00`):** Warna oranye **dilarang** dipakai sebagai hiasan umum. Sesuai aturan Dens-UI, oranye hanya dipakai untuk item yang butuh keputusan/tindakan pengguna:
   * Tiket prioritas atau request yang **mulai dingin (*stale*)**.
   * Tiket yang **mendekati deadline**.
   * Penanda **`Inbox` baru** yang belum di-triage.
3. **Tanpa Garis Samping Berwarna di Alert:** Notifikasi dan *Catch-Up Banner* memakai **fill lembut** (`soft`, `highlight`, `warning`, `destructive`), bukan garis tebal di sisi kiri, sehingga tidak memicu rasa "panik visual".
4. **Anti-Decision Paralysis:** Layar pertama hanya memunculkan maksimal **3–5 kartu** di area *Fokus Hari Ini*, sementara antrean lain diringkas di balik tab dan status *snooze*.
5. **Presisi Data Teknis:** Kode tiket (`REQ-001`), timestamp, dan penghitung selalu memakai `JetBrains Mono` dengan `tabular-nums` agar lurus dan mudah dipindai sekilas.

---

## 2. Design Tokens (Mengacu pada `dens-ui.css`)

### A. Palet Warna (Light `:root` & Dark `.dark`)

Mode gelap menggunakan class `html.dark` dengan tombol toggle di header/rail.

| Token | Peran di Aplikasi | Light (`:root`) | Dark (`.dark`) |
| :--- | :--- | :--- | :--- |
| `--background` | Latar halaman utama | `#edf0ef` | `#0c0b0b` |
| `--surface` | Area cekung di dalam kartu (misal blok *Internal Note*) | `#f5f7f6` | `#121514` |
| `--card` / `--popover` | Kartu tiket, menu dropdown, popover | `#ffffff` | `#161918` (`--popover`: `#1b1f1e`) |
| `--foreground` | Teks utama & tombol `ink` | `#0f1716` | `#ecf2f0` |
| `--muted-foreground` | Metadata sekunder (waktu, sumber chat) | `#566361` | `#9aa8a5` |
| `--secondary` / `--muted` | Tombol sekunder & chip netral | `#e1e7e5` / `#e6ebe9` | `#242a29` / `#1e2322` |
| `--accent` | Hover state list/menu | `#e3efeb` | `#1f2b29` |
| `--brand` | **Mars Green** (logo, switch aktif, penanda fokus) | `#008c8d` (`fg: #ffffff`) | `#008c8d` (`fg: #ffffff`) |
| `--primary` | Mars Green AA-contrast untuk tombol utama & link | `#00797a` (`fg: #ffffff`) | `#19a3a4` (`fg: #031414`) |
| `--highlight` | **Hermès Orange** (Inbox baru, tiket dingin, *Needs You*) | `#ff8a00` (`fg: #1f1100`) | `#ff9a1f` (`fg: #1f1100`) |
| `--soft` / `--success` | **Mint** (status `Done`, `Public Update`, kategori aman) | `#c0ebd7` (`fg: #0a4a44`) | `#123f3a` (`fg: #c0ebd7`) |
| `--warning` | **Champagne** (mendekati deadline / `Waiting on Them`) | `#ebe3a5` (`fg: #4a3f00`) | `#39340f` (`fg: #ebe3a5`) |
| `--info` | **Klein Blue** (badge sumber `MCP` / info teknis) | `#0b3289` (`fg: #ffffff`) | `#15296a` (`fg: #cfdaff`) |
| `--destructive` | **Cartier Red / Pomegranate** (Overdue / Urgent / Error) | `#a42423` (`fg: #ffffff`) | `#f74835` (`fg: #200604`) |
| `--border` / `--input` | Garis tepi halus 1px & border input | `#dbe2df` / `#cfd8d5` | `#262c2b` / `#303736` |
| `--ring` | Focus ring aksesibilitas | `#008c8d` | `#19a3a4` |
| `--rail` | Icon rail kiri (hanya desktop dashboard) | `#0f1716` (`fg: #ecf2f0`) | `#1b1f1e` (`fg: #ecf2f0`) |
| `--sidebar` | Panel navigasi Bucket & Filter | `#f6f8f7` (`border: #dbe2df`) | `#111413` (`border: #232928`) |

### B. Tipografi

* **`--font-sans`:** `"Figtree Variable", "Figtree", ui-sans-serif, system-ui, sans-serif` (`@fontsource-variable/figtree`)
* **`--font-mono`:** `"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace` (`@fontsource-variable/jetbrains-mono`)
* **Aturan Skala & Tracking:**
  * Heading utama: `tracking-[-0.035em]`, `font-semibold` / `font-bold`.
  * Judul kartu (`CardTitle`): `text-[15px] font-semibold leading-tight tracking-[-0.01em]`.
  * Body & input: `text-sm` (`14px`); tombol `default` `font-semibold`, `sm` `text-[13px]`.
  * Badge & label status: `text-xs font-semibold leading-5 tabular-nums` (`12px`).
  * Kode tiket (`REQ-042`), header kolom kecil, & shortcut `Kbd`: `font-mono tabular-nums`.

### C. Radius, Border, Shadow & Motion

* **Base Radius (`--radius`):** `0.875rem` (`14px`)
  * `sm` (`8px`), `md` (`10px`), `lg` (`14px` → `Input` & `Textarea`), `xl` (`18px` → `Alert`), `2xl` (`22px` → `Card`), `3xl` (`28px` → `Dialog`).
  * **Pill Controls (`rounded-full`):** Semua `Button`, `Badge`, `StatusDot`, `TabsList` varian `pill`, dan `Select` ukuran `sm`.
* **Elevation:**
  * `--elevation-panel`: `0 1px 2px rgb(15 23 22 / 0.04), 0 10px 28px -14px rgb(15 23 22 / 0.14)` (light) / `0 1px 2px rgb(0 0 0 / 0.4), 0 12px 32px -16px rgb(0 0 0 / 0.7)` (dark).
  * `--elevation-raised`: untuk `Dialog`, `DropdownMenu`, dan modal *Quick Capture*.
* **Motion:** Transisi cepat & tenang memakai `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)` (`dens-pop-in` 180ms, `dens-pop-out` 120ms).

---

## 3. Pemetaan Komponen Dens-UI ke Fitur Tiket

Komponen diambil langsung dari registry Dens-UI (`https://dendense.github.io/dens-ui/r/<nama>.json`) agar konsisten dan bisa langsung dimodifikasi:

| Komponen Dens-UI | Implementasi di Aplikasi |
| :--- | :--- |
| **`Sidebar` + `--rail`** | Shell utama Dashboard desktop (mirip blok *Dashboard / Lumbung* di Dens-UI): dark ink rail di sisi paling kiri (ikon Radar, Semua Tiket, Quick Add `+`, Copy Public Form URL, Theme Toggle) + sidebar ringan berisi filter **Kategori** (`Semua`, `Kantor`, `Personal`) beserta counter aktif. |
| **`Navbar`** | Header atas di mobile (sticky) & header halaman publik (`/submit`, `/t/:token`) dengan mark brand Mars Green + Mint + Orange. |
| **`Alert`** | **After-Hyperfocus Catch-Up Banner** di puncak dashboard: varian `highlight` (peach/orange lembut) jika ada Inbox baru atau tiket dingin; varian `soft` (mint) jika semua aman/terkendali. |
| **`Card`** | • `Card default` (`rounded-2xl`): Kartu tiket di *Fokus Hari Ini*, *Inbox*, dan *Public Form*.<br>• `Card inset`: Area *Internal Notes* (penegasan visual bahwa catatan ini privat).<br>• `Card ink`: Kartu ringkasan cepat atau *Quick Capture* header. |
| **`Badge` & `StatusDot`** | • **Kategori:** `Kantor` (`secondary`), `Personal` (`outline`).<br>• **Status:** `Inbox` (`highlight` + `StatusDot highlight`), `In Progress` (`default` + `StatusDot brand`), `Waiting on Them` (`warning`), `Done` (`soft` / `success`), `Urgent/Overdue` (`destructive` + `StatusDot destructive`).<br>• **Source:** `MCP` (atau nama agent dari `metadata.agent_name` jika tersedia) / `Web` / `Manual` (`outline` kecil dengan ikon/mono). |
| **`Tabs`** | • `variant="pill"`: Switch cepat Bucket di mobile atau filter waktu.<br>• `variant="line"` + `TabsCount`: Navigasi meja kerja `Inbox (3)` · `Antre (5)` · `Waiting on Them (2)` · `Selesai`. |
| **`Button`** | • `ink` (hitam pekat `#0f1716`): CTA utama seperti *Simpan Tiket*, *Masuk*, *Kirim Request*.<br>• `default` (Mars Green): Aksi konfirmasi positif (*Fokuskan*, *Tandai Selesai*).<br>• `soft` (Mint): Aksi sekunder ringan (*Salin Link*, *Quick Add*).<br>• `highlight`: Aksi perhatian (*Follow-Up Sekarang*).<br>• `ghost` / `outline`: Aksi cepat di baris triage. |
| **`Dialog` (`rounded-3xl`)** | • **Quick Capture Modal** (`Ctrl+K` atau tombol `+`): 1 baris judul + paste WA mentah + pill pilih Bucket, langsung simpan.<br>• **Ticket Detail Modal / Drawer**: Lihat deskripsi penuh, edit metadata, dan kelola catatan. |
| **`DropdownMenu`** | Menu **Snooze** 1-klik (`Besok pagi`, `3 hari lagi`, `Senin depan`, `Tanggal custom`) dan menu opsi tiket (`Arsipkan`). |
| **`InputGroup` + `Kbd`** | Search bar di atas daftar antrean (`Cari REQ / nama / catatan...` dengan badge `Kbd` `Ctrl K`). |
| **`Select` (`size="sm"`)** | Pill dropdown langsung di detail tiket untuk ubah Status, Bucket, atau Prioritas tanpa membuka form edit terpisah. |
| **`Switch`** | Toggle *Tampilkan Tiket di-Snooze* atau toggle *Pin ke Fokus Hari Ini*. |
| **`Skeleton`** | Placeholder halus saat fetch API awal. |

---

## 4. Blueprint Halaman & Tata Letak

### 1. Personal Dashboard (`/` — Protected)

```text
+------+--------------------+-----------------------------------------------------------+
| RAIL | SIDEBAR (Desktop)  | MAIN CANVAS (--background #edf0ef)                        |
|      |                    |                                                           |
| [●]  | KATEGORI           | [Header] Selamat datang kembali · Terakhir cek 2 hari lalu|
| Radar| • Semua       (10) |          [🔍 Search / Ctrl+K]        [+ Quick Capture]   |
|      | • Kantor       (7) |                                                           |
| [≡]  | • Personal     (3) | +-------------------------------------------------------+ |
| List |                    | | Alert (highlight): 3 Inbox baru · 1 tiket dingin (4h) | |
|      |                    | +-------------------------------------------------------+ |
| [+]  |                    |                                                           |
| Add  | RADAR CEPAT        | FOKUS HARI INI (Max 3–5)                                  |
|      | • Waiting      (2) | +--------------------+ +--------------------+ +---------+ |
| [🔗] | • Snoozed      (4) | | REQ-012  [Kantor]  | | REQ-009 [Personal] | | + slot  | |
| Form |                    | | Sizing AWS Klien X | | Urus Pajak Tahunan | | kosong  | |
|      |                    | | Budi · via MCP     | | Diri · via Manual  | |         | |
| [☾]  |                    | | [Done] [Waiting]   | | [Done] [Waiting]   | |         | |
|      | [Logout]           | +--------------------+ +--------------------+ +---------+ |
|      |                    |                                                           |
|      |                    | MEJA TRIAGE (Tabs variant="line")                         |
|      |                    | Inbox (3) | Antre (4) | Waiting on Them (2) | Selesai     |
|      |                    | --------------------------------------------------------- |
|      |                    | • REQ-015  Pak Hendra minta proposal migrasi GCP [Kantor] |
|      |                    |   Masuk 6 jam lalu · via MCP                              |
|      |                    |   [Fokus] [Antre] [Waiting] [Snooze ▾] [Detail]           |
+------+--------------------+-----------------------------------------------------------+
```

* **Responsif Mobile (`< md`):** Rail & Sidebar disembunyikan menjadi sticky `Navbar` di atas + `Tabs variant="pill"` horizontal untuk ganti Bucket + tombol floating/header `+ Quick Capture` agar gampang dipakai dari HP saat buka WA.

### 2. Ticket Detail & Notes (`/tickets/:code` atau `Dialog` Besar)

* **Header:** `REQ-015` (mono) + Status pill `Select` + Bucket `Select` + Priority `Select` + `Switch` *Fokus Hari Ini* + `DropdownMenu` *Snooze*.
* **Info Pengirim & Link Publik:** Nama, kontak (clickable `wa.me/` atau `mailto:` bila format nomor/email), sumber (`MCP` / `Web Form` / `Manual`), serta tombol pill `Salin Link Tracking (/t/:token)`.
* **Deskripsi Mentah:** Teks asli hasil paste chat WA atau submission form.
* **Dua Zona Catatan (Dipisah Visual Secara Tegas):**
  1. **Internal Notes (`Card inset` `#f5f7f6`):** Tempat catatan pribadi owner & hasil rangkuman/draft dari AI Agent (via MCP). Bertanda `Badge outline` *"Hanya Anda & AI Agent"*.
  2. **Public Updates (`Card default` `#ffffff` + `Badge soft` Mint):** Pesan progres yang **terlihat oleh pengirim** di `/t/:token`. Kotak input catatan menyediakan toggle/tab eksplisit dengan default terkunci ke `Internal` agar tidak salah kirim ke klien.

### 3. Public Submit Page (`/submit` — Tanpa Login)

* Mengadopsi estetika bersih blok `Login` / Hero card Dens-UI: latar `#edf0ef`, satu `Card default` (`max-w-[540px]`, `rounded-2xl`, `shadow-panel`) di tengah layar.
* **Isi Form Minimal (Anti-Ribet):**
  1. Nama Anda *(Input)*
  2. Kontak WA / Email *(Input)*
  3. Kategori *(Pill selector opsional: `Kantor`, `Personal` — default `Kantor`)*
  4. Ada yang bisa dibantu? *(Textarea auto-grow)*
  5. Butuh kapan? *(Input date opsional)*
  6. Tombol CTA pill `ink`: **Kirim Request**
* **Halaman Sukses (In-place replacement di kartu yang sama):**
  * Menampilkan `Alert soft` (Mint): *"Request tercatat!"*
  * Kode Tiket besar (`font-mono`: `REQ-016`) + tombol pill `Salin Link Status` (`/t/<token>`).

### 4. Public Tracking Page (`/t/:token` — Tanpa Login)

* Satu `Card default` (`max-w-[620px]`) di tengah layar.
* **Yang Ditampilkan:**
  * Header: `REQ-016` (`font-mono`) + `Badge` status yang ramah pengirim:
    * `inbox` → *Baru Diterima* (`highlight`)
    * `queued` → *Masuk Antrean* (`secondary`)
    * `in_progress` → *Sedang Dikerjakan* (`default` Mars Green)
    * `waiting_on_them` → *Menunggu Konfirmasi / Data Anda* (`warning`)
    * `done` → *Selesai* (`soft` Mint)
  * `Progress` bar sederhana atau 4-step status indicator.
  * Ringkasan request & target tanggal (jika ada).
  * **Update dari Pemilik:** Hanya menampilkan catatan `ticket_notes` dengan `visibility = 'public'`. Catatan internal dan metadata internal tidak pernah dikirim oleh API publik.

### 5. Single Admin Login (`/login`)

* Mengikuti langsung pola `Login` block Dens-UI: `Card` terpusat (`max-w-[400px]`), brand mark + judul *"Personal Ticket & Opty Radar"*, 1 field `Password` (`h-10 rounded-lg`), tombol pill `ink` **"Masuk ke Dashboard"**, dan pesan error memakai `Alert destructive` tanpa garis samping.

---

## 5. Setup Registry Dens-UI di Project Frontend

Saat inisialisasi `frontend/` (Phase 1):

1. **Dependensi Gaya & Font:**
   * Tailwind CSS v4 (`@tailwindcss/vite`)
   * `@fontsource-variable/figtree` dan `@fontsource-variable/jetbrains-mono`
   * `lucide-react` (ikon ringan yang selaras dengan ketebalan garis Dens-UI)
2. **Instalasi Theme & Komponen via `shadcn` CLI:**
   ```bash
   npx shadcn@latest add https://dendense.github.io/dens-ui/r/theme.json
   npx shadcn@latest add \
     https://dendense.github.io/dens-ui/r/button.json \
     https://dendense.github.io/dens-ui/r/card.json \
     https://dendense.github.io/dens-ui/r/badge.json \
     https://dendense.github.io/dens-ui/r/alert.json \
     https://dendense.github.io/dens-ui/r/tabs.json \
     https://dendense.github.io/dens-ui/r/input.json \
     https://dendense.github.io/dens-ui/r/textarea.json \
     https://dendense.github.io/dens-ui/r/select.json \
     https://dendense.github.io/dens-ui/r/dialog.json \
     https://dendense.github.io/dens-ui/r/dropdown-menu.json \
     https://dendense.github.io/dens-ui/r/switch.json \
     https://dendense.github.io/dens-ui/r/progress.json \
     https://dendense.github.io/dens-ui/r/separator.json \
     https://dendense.github.io/dens-ui/r/skeleton.json \
     https://dendense.github.io/dens-ui/r/tooltip.json \
     https://dendense.github.io/dens-ui/r/kbd.json
   ```
3. **Import CSS Global (`src/index.css`):**
   ```css
   @import "tailwindcss";
   @import "@fontsource-variable/figtree";
   @import "@fontsource-variable/jetbrains-mono";
   @import "./styles/dens-ui.css";
   ```

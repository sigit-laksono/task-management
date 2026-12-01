# Design System & UI Blueprint: Personal Ticket & Opty Radar

**Referensi UI:** [Dens-UI v0.2.0](https://dendense.github.io/dens-ui/) (MIT, by Denslab)  
**Target Framework:** React + TypeScript + Vite + Tailwind CSS v4 + Radix UI (`shadcn` registry model)  
**Dokumen Terkait:** [prd.md](./prd.md)

---

## 1. Filosofi Desain: Dens-UI × Otak ADHD

Dial: `ENERGY 1 / RHYTHM 2 / MOTION 1`
- **ENERGY 1 (Calm):** Ground sejuk lembut, teks tinta tajam, dan aksen perhatian hemat agar tidak memicu kelelahan visual.
- **RHYTHM 2 (Balanced):** Struktur konsisten dengan variasi hierarki terarah antara Catch-Up Banner, 3-slot Fokus Hari Ini, dan Meja Triage / Kanban Board.
- **MOTION 1 (Calm):** Transisi hover tenang dan pop-in dialog singkat (`180ms`), tanpa loop animasi, dan menghormati `prefers-reduced-motion`.

Identitas visual **Dens-UI** sangat cocok untuk aplikasi anti-*overwhelm* karena dibangun dengan prinsip **ground lembut, teks tinta tajam, dan aksen perhatian yang sangat hemat**:

1. **Calm Ground, Sharp Ink:** Permukaan dasar menggunakan abu-abu sejuk lembut (`#eef2f6` di light mode, `#0b0f17` di dark mode) dan panel putih bersih (`#ffffff`) dengan sudut membulat `22px` (`rounded-2xl`). Kontrasnya nyaman dibaca lama tanpa terasa ramai seperti Jira.
2. **Surgical Attention (`--highlight` Hermès Orange `#FF8A00`):** Warna oranye **dilarang** dipakai sebagai hiasan umum. Sesuai aturan Dens-UI, oranye hanya dipakai untuk item yang butuh keputusan/tindakan pengguna:
   * Tiket prioritas atau request yang **mulai dingin (*stale*)**.
   * Tiket yang **mendekati deadline**.
   * Penanda **`Baru` (`inbox`)** yang belum ditinjau dan tiket **`On Hold`** / **`Saatnya follow-up`**.
3. **Tanpa Garis Samping Berwarna di Alert:** Notifikasi dan *Catch-Up Banner* memakai **fill lembut** (`soft`, `highlight`, `warning`, `destructive`), bukan garis tebal di sisi kiri, sehingga tidak memicu rasa "panik visual".
4. **Anti-Decision Paralysis:** Layar utama (*Radar Utama*) memunculkan maksimal **3 kartu** di area *Fokus Hari Ini* (`in_progress`), sementara antrean lain diringkas di balik tab dan status *snooze* — ditambah opsi **Kanban Board** 5 kolom dari rail kiri untuk melihat distribusi status secara menyeluruh.
5. **Presisi Data Teknis:** Kode tiket (`REQ-001`), timestamp WIB, penghitung slot/sub-task selalu memakai `JetBrains Mono` dengan `tabular-nums` agar lurus dan mudah dipindai sekilas.

---

## 2. Design Tokens (Mengacu pada `dens-ui.css`)

### A. Palet Warna (Light `:root` & Dark `.dark`)

Mode gelap menggunakan class `html.dark` dengan tombol toggle di header/rail.

| Token | Peran di Aplikasi | Light (`:root`) | Dark (`.dark`) |
| :--- | :--- | :--- | :--- |
| `--background` | Latar halaman utama | `#eef2f6` | `#0b0f17` |
| `--surface` | Area cekung di dalam kartu (misal blok *Internal Note*, kolom Kanban) | `#f5f8fc` | `#111824` |
| `--card` / `--popover` | Kartu tiket, menu dropdown, popover | `#ffffff` | `#151d2b` (`--popover`: `#1a2333`) |
| `--foreground` | Teks utama & tombol `ink` | `#0f172a` | `#ecf2fa` |
| `--muted-foreground` | Metadata sekunder (waktu, sumber chat) | `#526075` | `#94a3b8` |
| `--secondary` / `--muted` | Tombol sekunder & chip netral | `#e2e8f0` / `#e8eef5` | `#222c3d` / `#1c2433` |
| `--accent` | Hover state list/menu | `#e5effd` | `#1d2b42` |
| `--brand` | **One UI Blue** (senada dengan logo squircle, penanda aktif MCP) | `#2779ff` (`fg: #ffffff`) | `#2779ff` (`fg: #ffffff`) |
| `--primary` | Blue AA-contrast untuk tombol utama, tab aktif, & link | `#1d63e6` (`fg: #ffffff`) | `#4c95ff` (`fg: #071630`) |
| `--highlight` | **Hermès Orange** (tiket baru/dingin, `On Hold`, *Saatnya follow-up*) | `#ff8a00` (`fg: #1f1100`) | `#ff9a1f` (`fg: #1f1100`) |
| `--soft` | **Sky Blue** (badge `Selesai`, `Public Update`, `Sub-task`, `Radar Aman`) | `#dbeafe` (`fg: #1e3a8a`) | `#172e54` (`fg: #bfdbfe`) |
| `--warning` | **Champagne** (mendekati deadline / `Menunggu Pelapor` / `Snoozed`) | `#ebe3a5` (`fg: #4a3f00`) | `#39340f` (`fg: #ebe3a5`) |
| `--info` | **Klein Blue** (badge info teknis / bucket) | `#0b3289` (`fg: #ffffff`) | `#15296a` (`fg: #cfdaff`) |
| `--destructive` | **Cartier Red / Pomegranate** (Overdue / Urgent / Error) | `#a42423` (`fg: #ffffff`) | `#f74835` (`fg: #200604`) |
| `--border` / `--input` | Garis tepi halus 1px & border input (`>= 3:1` non-text contrast) | `#dce4ee` / `#8291a7` | `#253042` / `#5c6d87` |
| `--ring` | Focus ring aksesibilitas | `#2779ff` | `#4c95ff` |
| `--rail` | Icon rail kiri (hanya desktop dashboard) | `#0f172a` (`fg: #eef4fb`) | `#171f2e` (`fg: #ecf2fa`) |
| `--sidebar` | Panel navigasi Bucket & Radar Cepat | `#f6f9fc` (`border: #dce4ee`) | `#0f1520` (`border: #222c3d`) |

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
| **`Sidebar` + `--rail`** | Shell utama Dashboard desktop: dark ink rail di sisi paling kiri (logo squircle, **Radar Utama**, **Kanban Board**, Quick Capture `+`, Copy Public Form URL, Theme Toggle) + sidebar ringan berisi filter **Kategori** (`Semua`, `Kantor`, `Personal`), **Radar Cepat** (`Menunggu Pelapor`, `On Hold`, `Snoozed`), & status endpoint `/mcp`. |
| **`Navbar` & `BrandMark`** | Header atas di mobile (sticky, termasuk switcher `Radar \| Board`) & header halaman publik (`/submit`, `/t/:token`) dengan logo squircle gradasi biru (`#318FFF` → `#2779FF` → `#4C86FF`) + lip `#BCE4FF` + centang putih membulat (`BrandMark` & `favicon.svg`). |
| **`Alert`** | **After-Hyperfocus Catch-Up Banner** di puncak Radar Utama: varian `highlight` (orange lembut) jika ada tiket `Baru`, tiket dingin, deadline dekat, atau `Saatnya follow-up`; varian `soft` (Sky Blue) jika semua aman/terkendali. |
| **`Card`** | • `Card default` (`rounded-2xl`): Kartu tiket di *Fokus Hari Ini*, *Kanban Board*, *Meja Triage*, dan *Public Form*.<br>• `Card inset`: Area *Internal Notes* & kolom *Kanban* (`bg-surface`).<br>• `Card ink`: Kartu ringkasan cepat atau *Quick Capture* header. |
| **`Badge`** | • **Kategori:** `Kantor` / `Personal` (`secondary`).<br>• **Status:** `Baru` (`highlight`), `Antre` (`secondary`), `Dikerjakan` (`primary`), `Menunggu Pelapor` (`warning`), `On Hold` (`highlight`), `Selesai` (`soft`), `Urgent/Overdue` (`destructive`).<br>• **Source:** `MCP` (atau `MCP (<agent_name>)`) / `Web Form` / `Manual` (`outline` kecil dengan `font-mono`). |
| **`Tabs`** | • `variant="pill"`: Switch `Radar \| Board` di mobile dan bucket pill di mobile.<br>• `variant="line"`: Navigasi Meja Triage `Antre` · `Menunggu Pelapor` · `On Hold` · `Selesai (14 hari)` · `Snoozed`. |
| **`Button`** | • `ink`: CTA utama seperti *Quick Capture*, *Simpan Tiket*, *Masuk ke Dashboard*, *Kirim Request*.<br>• `primary` (Blue): Aksi konfirmasi positif (*Fokus*, *Kerjakan Sekarang*, *Selesai*, *Simpan Catatan*).<br>• `soft` (Sky Blue): Aksi sekunder ringan (*Salin Link Tracking*).<br>• `highlight`: Aksi perhatian (*Lihat Antre*).<br>• `ghost` / `outline` / `secondary`: Aksi cepat di baris triage & modal. |
| **`Dialog` (`rounded-3xl`)** | • **Quick Capture Modal** (tombol `+` / shortcut `N`): 1 baris judul + paste WA mentah + pill pilih Bucket, Priority, dan toggle Fokus.<br>• **Ticket Detail Modal**: Edit inline judul/kontak/metadata, dropdown 6 status (+ `Baru`), checklist **Sub-task**, dua zona catatan, dan form **Tambah Catatan** yang opsional/terlipat.<br>• **WaitingDialog** & **FocusSwapDialog**: Muncul saat pindah ke `Menunggu Pelapor` / `On Hold` atau saat Fokus (`3/3`) penuh. |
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
| RAIL | SIDEBAR (Desktop)  | MAIN CANVAS (--background #eef2f6)                        |
|      |                    |                                                           |
| [✓]  | KATEGORI           | [Header] Selamat datang kembali · Terakhir cek 2 jam lalu |
| Logo | • Semua       (10) |          [🔍 Search / Ctrl+K]        [+ Quick Capture]   |
|      | • Kantor       (7) |                                                           |
| [⊞]  | • Personal     (3) | +-------------------------------------------------------+ |
| Radar|                    | | Alert (highlight): 2 baru · 1 dingin · 1 perlu follow | |
|      | RADAR CEPAT        | +-------------------------------------------------------+ |
| [▥]  | • Menunggu Plp (2) |                                                           |
| Board| • On Hold      (1) | FOKUS HARI INI (Max 3 slot)                               |
|      | • Snoozed      (1) | +--------------------+ +--------------------+ +---------+ |
| [+]  |                    | | REQ-012  [Kantor]  | | REQ-009 [Personal] | | + slot  | |
| Add  | [MCP Streamable]   | | Sizing AWS Klien X | | Urus Pajak Tahunan | | kosong  | |
|      |                    | | 1/3 Cek spec       | | Budi · via Manual  | |         | |
| [🔗] |                    | | [Selesai] [Nunggu] | | [Selesai] [Nunggu] | |         | |
| Form |                    | +--------------------+ +--------------------+ +---------+ |
|      |                    |                                                           |
| [☾]  |                    | MEJA TRIAGE (Tabs variant="line")                         |
|      |                    | Antre (4) | Menunggu Pelapor (2) | On Hold (1) | Selesai  |
|      | [Keluar]           | --------------------------------------------------------- |
|      |                    | • REQ-015  Pak Hendra minta proposal migrasi GCP [Kantor] |
|      |                    |   1/2 Kirim draft · via MCP                               |
|      |                    |   [Fokus] [Nunggu] [Snooze ▾] [Detail]                    |
+------+--------------------+-----------------------------------------------------------+
```

* **Mode Kanban Board (`view = "kanban"` via rail ikon Board / switcher mobile):** 5 kolom (`Antre`, `Dikerjakan x/3`, `Menunggu Pelapor`, `On Hold`, `Selesai 14 hari`) dengan *drag & drop* antar kolom yang tetap menerapkan batas 3 slot Fokus (`FocusSwapDialog`) dan dialog `WaitingDialog`.
* **Responsif Mobile (`< md`):** Rail & Sidebar disembunyikan menjadi sticky `Navbar` di atas (dengan switcher `Radar | Board`) + bucket pills horizontal + tombol floating `+ Quick Capture` agar gampang dipakai dari HP saat buka WA.

### 2. Ticket Detail & Notes (`TicketDetailModal`)

* **Header:** `REQ-015` (mono) + sumber (`MCP` / `Web Form` / `Manual`) + judul inline-edit.
* **Kontrol:** Dropdown Status (`Baru`, `Antre`, `Dikerjakan (Fokus)`, `Menunggu Pelapor`, `On Hold`, `Selesai`, `Ditutup`) + Bucket + Priority + Target tanggal + tombol `Kerjakan Sekarang`/`Lepas dari Fokus` + `Snooze` + `Arsipkan`.
* **Sub-task / Konteks Menunggu:**
  * Untuk status non-tunggu: checklist **Sub-task** (`done/total selesai`, centang selesai, edit inline, hapus, input cepat via `Enter`).
  * Untuk `Menunggu Pelapor` / `On Hold`: blok info "nunggu apa, dari siapa", `waiting_since`, dan tanggal `follow_up_at` (`08:30 WIB`).
* **Info Pengirim & Link Publik:** Nama, kontak (clickable `wa.me/` atau `mailto:` bila format nomor/email), serta tombol pill `Salin Link Tracking (/t/:token)`.
* **Deskripsi Mentah:** Teks asli hasil paste chat WA atau submission form (editable inline).
* **Dua Zona Catatan (Dipisah Visual Secara Tegas):**
  1. **Internal Notes (`Card inset` `#f5f8fc`):** Tempat catatan pribadi owner & hasil rangkuman/draft dari AI Agent (via MCP). Bertanda `Badge outline` *"Hanya Anda & AI Agent"*.
  2. **Public Updates (`Card default` `#ffffff` + `Badge soft` Sky Blue):** Pesan progres yang **terlihat oleh pengirim** di `/t/:token`.
  3. **Tambah Catatan Baru (Opsional / Terlipat):** Secara default tersembunyi di balik tombol `+ Tambah Catatan`; saat dibuka, toggle visibility tetap terkunci ke `Internal` secara default agar tidak salah kirim ke klien.

### 3. Public Submit Page (`/submit` — Tanpa Login)

* Mengadopsi estetika bersih blok `Login` / Hero card Dens-UI: latar `#eef2f6`, satu `Card default` (`max-w-[540px]`, `rounded-2xl`, `shadow-panel`) di tengah layar.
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
    * `in_progress` → *Sedang Dikerjakan* (`primary` Blue)
    * `waiting_on_them` → *Menunggu Konfirmasi Anda* (`warning`, tahap ke-3 bar: *Menunggu Anda*)
    * `on_hold` → *On Hold · Menunggu Pihak Lain* (`highlight`, tahap ke-3 bar: *On Hold*)
    * `done` → *Selesai* (`soft` Sky Blue)
  * `Progress` bar 4 tahap (`Diterima` → `Antrean` → `Dikerjakan / Menunggu Anda / On Hold` → `Selesai`) beserta keterangan singkat saat status `waiting_on_them` atau `on_hold`.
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

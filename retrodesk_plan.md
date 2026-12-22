# Rencana Pengembangan **RetroDesk Pack** (Interactive Windows Desktop Wallpaper)

Dokumen ini berisi arsitektur teknis, pemilihan teknologi agar **ringan, responsif, dan animasi smooth (60fps)** di Windows 10/11, serta roadmap implementasi lengkap untuk seluruh fitur dan 25 tema **RetroDesk Pack**.

---

## 1. Rekomendasi Tech Stack (Ringan + Animasi Smooth)

Untuk aplikasi yang berjalan terus-menerus di latar belakang sebagai wallpaper Windows, prioritas utamanya adalah **RAM rendah**, **CPU idle mendekati 0% saat tidak dilihat**, **akses Win32 API native**, dan **rendering animasi UI yang halus**.

| Layer | Teknologi yang Direkomendasikan | Alasan Pemilihan |
| :--- | :--- | :--- |
| **Desktop Shell & Backend** | **Tauri v2 (Rust)** + **Microsoft Edge WebView2** | WebView2 sudah bawaan Windows 10/11 (installer hanya ~8–15 MB, bukan ~150 MB seperti Electron). Penggunaan RAM jauh lebih hemat dan memiliki akses langsung ke Win32 API via Rust. |
| **Integrasi Windows Desktop** | **Rust `windows` crate (Win32 API)** | Menangani `Progman` / `WorkerW` attachment (support Windows 10 & Windows 11 24H2), `HWND_BOTTOM`, penyembunyian dari Alt+Tab (`WS_EX_TOOLWINDOW`), proteksi `Win+D`, dan deteksi fullscreen game/app. |
| **Frontend UI** | **Svelte 5 + TypeScript + Tailwind CSS** *(atau React 19 + Zustand)* | Svelte 5 menghasilkan bundle sangat kecil tanpa Virtual DOM overhead, sehingga transisi widget, drag-and-drop sticky note, dan update timer sangat responsif. |
| **Animasi & Efek Visual** | **CSS GPU Transform + HTML5 Canvas (Partikel) + Rive (`@rive-app/canvas`)** | • **Rive**: Ideal untuk **Kucing Peliharaan** (ukuran KB, animasi skeletal 60fps, mendukung *state machine* interaktif dan ganti warna bulu dinamis).<br>• **Canvas 2D**: Ringan untuk partikel hujan, kelopak sakura, debu cahaya, dan kembang api Tahun Baru.<br>• **CSS `transform`/`opacity`**: GPU-composited untuk hover, buka/tutup widget, dan transisi tema. |
| **Database Lokal** | **SQLite** (`rusqlite` / `tauri-plugin-sql`) | Menyimpan To-Do, Sticky Notes, Jurnal Harian, Progress, Pengaturan Kucing, dan cache Google Calendar secara offline-first & instan. |
| **Kalender Eksternal** | **Google Calendar REST API v3 + OAuth 2.0 PKCE** | Login aman via browser sistem dengan *local loopback server* di Rust (`127.0.0.1`), token disimpan aman di **Windows Credential Manager**. |
| **Format Aset Tema** | **AVIF / WebP + Layered SVG** | Ukuran aset visual untuk 25 tema tetap kecil namun tajam di resolusi 1080p, 1440p, hingga 4K. |

> [!TIP]
> **Kenapa tidak Electron atau Pure Native (WPF/WinUI 3)?**
> - **Electron** memakan RAM ~200–400 MB+ karena membundel Chromium sendiri—terasa berat saat user membuka banyak tab atau bermain game.
> - **WPF / WinUI 3** ringan, tetapi membuat 25 tema estetik dengan efek kaca, partikel cuaca, sticky note fleksibel, dan animasi karakter kucing interaktif jauh lebih kompleks dan kaku.
> - **Tauri v2 (WebView2)** berada di titik tengah terbaik: fleksibilitas UI web modern + efisiensi native Rust.

---

## 2. Arsitektur Sistem & Cara Kerja di Windows

Tantangan teknis terbesar pada *interactive wallpaper* Windows adalah posisi window desktop (`SHELLDLL_DefView` untuk ikon desktop berada di atas wallpaper, sehingga secara default ikon desktop menutupi event klik).

```mermaid
flowchart TD
    User["Interaksi User (Klik / Ketik / Drag)"] --> Hook["Win32 Low-Level Hook & Hit-Tester (Rust)"]
    Hook -->|"Klik di atas Jendela App Lain"| Pass["Abaikan (Biarkan App Aktif Menangani)"]
    Hook -->|"Klik di Ikon Desktop (ListView HitTest)"| Pass
    Hook -->|"Klik di Area Kosong / Widget RetroDesk"| Forward["Fokuskan / Teruskan Input ke WebView2 Layer"]
    
    subgraph Desktop["Hierarki Desktop Windows"]
        Icons["SHELLDLL_DefView (Ikon Desktop)"]
        WebView["RetroDesk WebView2 (Canvas Tema, Widget, Kucing)"]
        WorkerW["WorkerW / Progman Host"]
        Icons --- WebView
        WebView --- WorkerW
    end

    Forward --> WebView
    WebView <-->|"IPC Commands"| RustCore["Rust Core (SQLite, OAuth, Hijri Calendar, Power Monitor)"]
```

### Mekanisme Penting agar Halus & Tidak Mengganggu Kerja:
1. **Dukungan Windows 10 & Windows 11 (termasuk 24H2)**:
   - Di Windows 11 24H2, struktur `WorkerW` berubah (menjadi child dari `Progman`). Modul Win32 di Rust akan mendeteksi versi/hierarki `Progman` & `SHELLDLL_DefView` secara otomatis sebelum melakukan `SetParent` / pengaturan Z-order.
2. **Smart Input & Mode Sticky Note**:
   - Untuk klik tombol sederhana (centang to-do, start pomodoro, elus kucing), event dikirim/ditangani langsung di lapisan desktop.
   - Saat user mengetik di **Sticky Note** atau **Jurnal**, window memberi fokus sementara hanya ketika kursor aktif di input field, dan langsung melepas fokus saat klik di luar agar shortcut Windows (`Win+D`, `Alt+Tab`) tetap normal.
   - **Proteksi `Win+D` ("Show Desktop")**: Mencegat pesan `WM_WINDOWPOSCHANGING` agar wallpaper tidak ikut tersembunyi saat user menekan `Win+D`.
3. **Auto-Pause Hemat Baterai & Gaming Mode**:
   - Rust memantau `SHQueryUserNotificationState` / status window fullscreen serta status baterai laptop.
   - Jika user sedang **main game, presentasi, atau menonton video fullscreen**, loop Canvas partikel dan animasi Rive otomatis di-pause (`CPU ~0%`), lalu lanjut mulus saat kembali ke desktop.
4. **Multi-Monitor Support**:
   - Mendeteksi resolusi, DPI scaling, dan memilih layar utama atau mode bentang/per-monitor lewat System Tray.

---

## 3. Rincian Fitur & Desain Interaktif

### A. Widget Produktivitas di Atas Meja
- **To-Do List**:
  - Tambah, edit, hapus, dan centang tugas langsung di wallpaper.
  - Mendukung prioritas, reset tugas harian opsional, dan animasi coret/centang yang memuaskan (*micro-interaction*).
- **Kalender + Agenda (Google Calendar Sync)**:
  - Tampilan mini kalender bulanan + daftar agenda hari ini & besok.
  - Sinkronisasi dua arah (baca & tambah agenda) dengan Google Calendar API + cache lokal SQLite agar tetap tampil saat offline.
- **Timer Pomodoro**:
  - Mode Fokus (25m), Istirahat Pendek (5m), Istirahat Panjang (15m) — durasi bisa dikustomisasi.
  - Tampilan menyatu dengan tema (misal: jam flip retro atau timer meja).
  - Opsional *ambient sound* lembut (suara hujan, kafe, lofi tick) dan notifikasi saat selesai.
- **Jam & Tanggal**:
  - Mendukung format 12/24 jam, tampilan analog/digital/flip-clock menyesuaikan gaya visual tema aktif.
- **Sticky Notes (Tulis & Pindah Bebas)**:
  - Bisa dibuat banyak, di-drag bebas ke posisi mana saja di meja/pegboard, diubah warna kertasnya, di-pin, dan sedikit dimiringkan ala kertas tempel asli.
  - Auto-save setiap ketikan ke SQLite.
- **Progress Harian & Jurnal**:
  - Ringkasan progres harian otomatis (persentase to-do selesai + total sesi Pomodoro hari ini).
  - Mini buku jurnal: tulis refleksi singkat + pilih mood harian, lengkap dengan riwayat berdasarkan tanggal.

### B. Kucing Peliharaan Interaktif (Virtual Pet)
- **Kustomisasi**: Pilih warna/pola bulu (Oren, Tuxedo, Putih, Abu-abu, Calico, Hitam, Siamese, dll.) dan beri nama sendiri.
- **Perilaku & Animasi (Rive State Machine)**:
  - **Idle / Tidur / Jalan / Duduk / Menjilat cakar**: Mengikuti *anchor zone* (area meja/karpet/kursi) yang sudah didefinisikan di tiap tema agar tidak melayang di udara.
  - **Interaktif**: Bisa dielus (hover/klik mengeluarkan ikon hati & suara *purr* lembut), ikut senang/melompat saat sesi Pomodoro selesai, atau mengantuk saat mode malam.

---

## 4. Sistem 25 Tema & Mode "Ikut Musim"

Daripada membuat kode UI terpisah untuk 25 tema, kita membangun **Data-Driven Theme Engine**. Setiap tema hanya membutuhkan file `theme.json` + layer aset grafisnya.

### Daftar Lengkap 25 Tema & Pengelompokan Efek
1. **Tematik Musiman / Waktu**: `Ramadhan`, `Tahun Baru`, `Musim Hujan`, `Sakura`, `Kerja Malam`.
2. **Nuansa Alam & Outdoor**: `Pantai`, `Meja Teratai`, `Rak Tanaman`, `Kabin Gunung`, `Rumah Kaca`.
3. **Ruang Kerja & Estetik Modern**: `Pegboard Kuning`, `Dinding Galeri`, `Desk Essentials`, `Meja Kayu`, `Meja Gamer`, `Minimal Hitam`, `Meja Belajar`.
4. **Kamar & Lifestyle**: `Kamar Pink`, `Kamar Kos`, `Sudut Kafe`, `Meja Vintage`, `Studio Musik`, `Meja Rias`, `Kamar Boho`, `Retro 70-an`.

### Struktur `theme.json` per Tema
- `backgroundLayers`: Gambar latar + objek dekoratif meja (parallax ringan saat mouse bergerak, opsional).
- `widgetTheme`: Palet warna, jenis font (retro pixel, tulisan tangan, modern sans), gaya jam, dan gaya border widget.
- `ambientEffect`: Tipe partikel Canvas (`rain`, `sakura_petals`, `fireworks`, `lantern_dust`, `sunbeams`, `none`) + intensitas.
- `catZones`: Koordinat area berjalan & tempat tidur kucing agar pas dengan perspektif gambar meja.
- `defaultLayout`: Posisi awal widget yang rapi dan tidak menutupi objek utama ilustrasi tema.

### Logika Mode "Ikut Musim" (Otomatis)
- **Ramadhan**: Menggunakan konversi **Kalender Hijriah lokal offline** (misal crate `hijri_date` / `icu_calendar` berbasis Umm al-Qura) di Rust. Ketika tanggal masuk 1–30 Ramadhan (plus opsi koreksi ±1 hari oleh user), tema otomatis berganti ke **Ramadhan**.
- **Tahun Baru**: Aktif otomatis pada rentang tanggal pergantian tahun (mis. 31 Desember – 2 Januari).
- **Di luar event musiman**: Otomatis kembali ke tema favorit pilihan user (atau opsional rotasi musiman seperti *Musim Hujan* / *Sakura* jika user mengaktifkan rotasi penuh).

---

## 5. Anggaran Performa (Performance Budget)

Agar aplikasi benar-benar terasa ringan saat dipakai kerja seharian:
- **Target RAM (Idle di Desktop)**: `< 90 MB` (WebView2 + Rust core).
- **Target CPU saat Kerja di Aplikasi Lain / Fullscreen**: `< 0.5%` (animasi otomatis di-pause).
- **Target Frame Rate Animasi di Desktop**: Stabil `60 fps` (menggunakan `requestAnimationFrame` ter-throttle saat tidak ada interaksi).
- **Ukuran Installer**: `< 25 MB` (aset 25 tema dikompresi WebP/AVIF atau bisa di-bundle bertahap / on-demand pack).

---

## 6. Roadmap Implementasi Bertahap

### Fase 1: Fondasi & Integrasi Desktop Windows (MVP Teknis)
- Inisialisasi project **Tauri v2 (Rust + Svelte 5 / React + TypeScript)**.
- Implementasi modul Win32 (`WorkerW` / `Progman` attachment untuk Win 10 & Win 11 24H2, `Win+D` guard, System Tray, Autostart).
- Implementasi *Smart Hit-Testing* (klik tembus ke ikon desktop vs klik ke widget RetroDesk) + Auto-Pause saat app fullscreen.

### Fase 2: Core Widget & Database Lokal
- Setup skema SQLite lokal (`todos`, `sticky_notes`, `journal_entries`, `daily_stats`, `settings`).
- Bangun 5 widget inti dengan drag-and-drop dan snap-to-grid opsional: **Jam & Tanggal**, **To-Do List**, **Timer Pomodoro**, **Sticky Notes**, dan **Progress Harian & Jurnal**.

### Fase 3: Engine Tema, 25 Tema & Mode "Ikut Musim"
- Bangun Theme Engine berbasis `theme.json`, sistem partikel Canvas (hujan, sakura, kembang api, cahaya hangat), dan transisi antar-tema.
- Integrasi kalender Hijriah offline untuk mode **Ikut Musim** (Ramadhan & Tahun Baru).
- Integrasi pipeline aset untuk 25 tema beserta preset tata letak masing-masing.

### Fase 4: Kucing Peliharaan & Google Calendar
- Integrasi **Rive** (atau sprite sheet modular) untuk kucing peliharaan + kustomisasi warna, nama, dan interaksi (*petting*, reaksi Pomodoro).
- Implementasi OAuth 2.0 PKCE + Google Calendar REST API sync + cache lokal.

### Fase 5: Optimasi, Packaging & QA
- Profiling RAM, CPU, dan GPU (uji di laptop RAM 8GB & monitor HiDPI/multi-monitor).
- Pembuatan installer Windows (`.msi` / `.exe` NSIS) dan sistem backup/restore data lokal.

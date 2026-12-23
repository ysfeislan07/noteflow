# NOTEFLOW — Catatan Cepat Lokal (React + Express + MySQL)

**NOTEFLOW** adalah aplikasi web *scratchpad* modern untuk mencatat cepat saat meeting atau Zoom sebelum dirapikan ke Google Docs. Data catatan disimpan di database **MySQL lokal** melalui backend Node.js + Express.

## Fitur Utama

- **Auto-Workspace + QR Sync (Zero-Friction)**: Langsung masuk ke editor tanpa layar login atau input kode manual. Kunci workspace unik (`nf_...`) dibuat otomatis di latar belakang, dan dapat disinkronkan ke HP cukup dengan scan QR (**Buka di HP**).
- **Manajemen Multi-Catatan (MySQL)**: Buat catatan baru secara instan (`+ New Note` atau `Alt+N`), edit judul langsung, hapus catatan dengan konfirmasi ringan, serta filter catatan secara real-time lewat kolom pencarian.
- **Auto-Save ke MySQL**: Setiap perubahan otomatis tersimpan ke database MySQL (`PUT /api/notes/:id`) dengan *debounce* 450ms dan indikator status (`Menyimpan ke DB...` / `Tersimpan di MySQL`).
- **Editor Nyaman & Format Dasar**: Mendukung Heading, Bold, Italic, Bullet List, Numbered List, dan Checklist (melalui toolbar tipis maupun pintasan Markdown).
- **Copy untuk Google Docs**: Menyalin catatan dalam format Rich Text (`text/html`) sekaligus *plain text* sehingga struktur heading, list, dan checklist tetap rapi saat di-paste ke Google Docs.
- **Sisipkan Timestamp Cepat**: Klik ikon jam atau tekan `Ctrl+Shift+T` untuk menyisipkan waktu saat ini (`[HH:mm] `) di posisi kursor.
- **Quick Export**: Unduh catatan sebagai file `.md` atau `.txt`, atau kosongkan isi catatan dari menu header.
- **Focus Mode (Zen Mode)**: Klik **Focus** atau tekan `Ctrl+\` untuk menyembunyikan seluruh UI selain area menulis (tekan `Esc` untuk keluar).
- **Dukungan PWA Ringan**: Dapat di-install ke Desktop/HP melalui Chrome atau Edge sebagai jendela terpisah tanpa address bar.

## Pintasan Keyboard

| Pintasan | Fungsi |
| :--- | :--- |
| `Alt + N` | Buat catatan baru |
| `Ctrl + Shift + T` | Sisipkan timestamp `[HH:mm]` |
| `Ctrl + \` | Masuk / keluar Focus Mode |
| `Esc` | Keluar dari Focus Mode |

## Menjalankan Secara Lokal

### 1. Siapkan Database MySQL
1. Pastikan layanan **MySQL** sudah berjalan (misalnya melalui XAMPP Control Panel).
2. Impor file skema database [backend/database/schema.sql](backend/database/schema.sql) menggunakan phpMyAdmin atau MySQL CLI:
   ```bash
   mysql -u root < backend/database/schema.sql
   ```
3. Sesuaikan kredensial database di [backend/.env](backend/.env) jika berbeda dari default (`PORT=5000`, `DB_HOST=localhost`, `DB_USER=root`, `DB_PASSWORD=`, `DB_NAME=noteflow_db`).

### 2. Instal Dependensi Proyek
Jalankan perintah berikut untuk menginstal dependensi frontend dan backend:
```bash
# Root (frontend + concurrently)
npm install

# Backend (Express + MySQL)
cd backend
npm install
cd ..
```

### 3. Jalankan Backend & Frontend Sekaligus
Dari folder root proyek, cukup jalankan satu perintah:
```bash
npm run dev
```
Perintah ini akan menyalakan server backend (`BACKEND` di `http://localhost:5000`) dan frontend Vite (`FRONTEND` di `http://localhost:5173`) secara bersamaan. Tekan `Ctrl+C` untuk menghentikan keduanya sekaligus.

> Opsional: Anda juga dapat menjalankannya secara terpisah dengan `npm run dev:backend` atau `npm run dev:frontend`.
> Jika backend berjalan di URL/port berbeda, set `VITE_API_URL` pada file `.env` di root proyek (default: `http://localhost:5000/api`).

## Cara Kerja Auto-Sync & Scan QR

1. **Otomatis Siap Pakai**: Saat pertama kali membuka **NOTEFLOW**, aplikasi otomatis membuat kunci workspace unik (`nf_...`) di `localStorage` dan langsung masuk ke editor tanpa layar login.
2. **Sinkronisasi ke HP via QR**: Klik tombol **Buka di HP** di bagian bawah sidebar untuk menampilkan kode QR (atau klik **Salin Link Sync**).
3. **Scan & Langsung Terhubung**: Saat QR di-scan dari kamera HP, URL dengan parameter `?sync=...` otomatis menyimpan kunci tersebut ke `localStorage` HP, membersihkan URL, dan memuat catatan yang sama dari MySQL.

### Akses dari HP dalam Satu Jaringan Wi-Fi Lokal
Agar HP bisa membuka server pengembangan Vite di laptop/PC Anda:
```bash
# Jalankan frontend dengan flag --host agar terbuka di jaringan lokal
npm run dev:frontend -- --host
```
Lalu buka URL *Network* (misalnya `http://192.168.x.x:5173`) di browser laptop terlebih dahulu sebelum klik **Buka di HP** agar kode QR otomatis mengarah ke IP lokal jaringan Anda.

> Pastikan juga `VITE_API_URL` di `.env` (jika diakses dari HP) mengarah ke IP lokal laptop pada port `5000` (misalnya `http://192.168.x.x:5000/api`).

### Migrasi Tabel `notes` Lama (Jika Sudah Dibuat Sebelumnya)
Jika tabel `notes` di MySQL sudah dibuat sebelum fitur Sync Key ditambahkan, jalankan query berikut:
```sql
USE noteflow_db;

ALTER TABLE notes
  ADD COLUMN workspace_key VARCHAR(64) NOT NULL DEFAULT 'NF-DEFAULT' AFTER id;

CREATE INDEX idx_notes_workspace_key ON notes (workspace_key);
```

## Deploy Online (Vercel + Backend + MySQL Cloud)

Agar fitur **Sync QR ke HP** berjalan dari jaringan mana saja:

1. **Siapkan MySQL Cloud** (misalnya **TiDB Cloud Serverless**, **Aiven**, atau **Railway**):
   - Buat database `noteflow_db`, lalu catat `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, dan `DB_NAME`.
2. **Deploy Backend (`backend/`)** ke **Render** / **Railway** / **Fly.io**:
   - Atur **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start` (atau `npm run migrate && npm start` untuk migrasi otomatis)
   - Isi Environment Variables sesuai [backend/.env.example](backend/.env.example) (set `DB_SSL=true` untuk TiDB Cloud / Aiven).
3. **Deploy Frontend ke Vercel**:
   - Jalankan `npx vercel --prod` di root proyek (atau hubungkan repo GitHub ke Vercel).
   - Tambahkan Environment Variable di Vercel: `VITE_API_URL=https://url-backend-anda.com/api`.
   - Opsional: set `CORS_ORIGIN=https://url-vercel-anda.vercel.app` di backend.

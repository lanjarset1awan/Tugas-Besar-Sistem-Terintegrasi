# Service Penjadwalan Praktikum Mahasiswa (Lokal - MySQL)

Layanan REST API Lokal menggunakan **Node.js + Express** dan database **MySQL (XAMPP)** untuk mengelola jadwal praktikum mahasiswa sekaligus melakukan sinkronisasi otomatis ke **Service Manajemen Tugas (Cloud - Vercel + Supabase)** melalui HTTP REST API (`GET`, `POST`, `PUT`, `DELETE`).

## Fitur Utama
- CRUD Jadwal Praktikum (`/api/jadwal`) dan Master Mata Kuliah (`/api/mata-kuliah`).
- **Auto-Create Tugas di Cloud (`POST`)**: setiap jadwal baru yang dibuat dengan `auto_create_tugas: true` otomatis membuat tugas laporan di Cloud Service.
- **Live Cloud Enrichment (`GET`)**: mengambil detail jadwal sekaligus status terbaru tugas dari Supabase.
- **Auto-Update Sync (`PUT`)**: perubahan topik, tanggal, atau ruang lab pada jadwal lokal otomatis memperbarui tugas di Cloud.
- **Auto-Delete Sync (`DELETE`)**: penghapusan jadwal otomatis menghapus tugas terkait di Cloud (kecuali `?keep_tugas=true`).
- **Resilience & Audit Log**: jika Cloud sementara tidak dapat dijangkau, jadwal tetap tersimpan dengan `sync_status = 'FAILED'` dan dapat disinkronkan ulang melalui `POST /api/jadwal/:id/sync` atau `POST /api/jadwal/sync-all`. Seluruh riwayat request tercatat di tabel `log_sinkronisasi` (`/api/sync-logs`).
- **Dashboard Web Interaktif** (`http://localhost:3001/`) dan **Swagger UI** (`http://localhost:3001/api-docs`).

## Setup Database MySQL (XAMPP)
1. Buka **XAMPP Control Panel** dan jalankan module **Apache** serta **MySQL**.
2. Import file `database/schema_mysql.sql` melalui phpMyAdmin (`http://localhost/phpmyadmin`) atau jalankan lewat terminal:
   ```powershell
   C:\xampp\mysql\bin\mysql.exe -u root < database\schema_mysql.sql
   ```

## Menjalankan Service Lokal
```bash
npm install
cp .env.example .env
# Sesuaikan DB_USER/DB_PASSWORD dan CLOUD_SERVICE_URL (localhost:3002 atau URL Vercel)
npm run dev
```
Akses:
- Dashboard UI Integrasi: `http://localhost:3001/`
- Swagger API Docs: `http://localhost:3001/api-docs`
- Health Check (MySQL + Cloud): `http://localhost:3001/health`

## Menjalankan Pengujian Otomatis
```bash
npm test
```

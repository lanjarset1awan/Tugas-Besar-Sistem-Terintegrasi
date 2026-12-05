# Service Manajemen Tugas Praktikum (Cloud - Vercel & Supabase)

Layanan REST API Cloud menggunakan **Node.js + Express** yang terhubung ke **Supabase (PostgreSQL)** dan dikonfigurasi siap deploy ke **Vercel Serverless**.

## Fitur Utama
- Manajemen tugas praktikum penuh (`GET`, `POST`, `PUT`, `DELETE`) dengan filter status, mata kuliah, sumber (`AUTO_JADWAL` / `MANUAL`), dan pencarian.
- Endpoint integrasi khusus `/api/tugas/by-jadwal/:jadwalId` (`GET`, `PUT`, `DELETE`) untuk menerima sinkronisasi otomatis dari Service Penjadwalan Praktikum Lokal.
- Manajemen pengumpulan berkas mahasiswa dan penilaian asisten (`/api/tugas/:tugasId/pengumpulan` dan `/api/pengumpulan/:submissionId`).
- Keamanan antar-service menggunakan header `x-api-key`.
- Dokumentasi interaktif **Swagger / OpenAPI 3.0** pada `/api-docs` dan `/api-docs.json`.

## Setup Database Supabase
1. Buat project baru di [Supabase](https://supabase.com/).
2. Buka menu **SQL Editor** -> **New Query**.
3. Salin seluruh isi file `database/schema_supabase.sql`, lalu klik **Run**.
4. Ambil `Project URL` (`SUPABASE_URL`) dan `service_role` key (`SUPABASE_SERVICE_ROLE_KEY`) di **Project Settings -> API**.

## Menjalankan Secara Lokal (Opsional untuk Pengujian)
```bash
npm install
cp .env.example .env
# Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di .env
npm run dev
```
Akses:
- Landing Page: `http://localhost:3002/`
- Swagger UI: `http://localhost:3002/api-docs`
- Health Check: `http://localhost:3002/health`

## Deploy ke Vercel
1. Push folder `service-manajemen-tugas` ke repository GitHub (atau import repo monorepo dengan Root Directory: `service-manajemen-tugas`).
2. Di Dashboard Vercel, atur **Environment Variables**:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `INTERNAL_API_KEY` (samakan dengan `CLOUD_API_KEY` di service lokal, default contoh: `rahasia-integrasi-praktikum-2026`)
   - `REQUIRE_API_KEY=true`
3. Klik **Deploy**.
4. Salin URL hasil deployment (misalnya `https://service-manajemen-tugas.vercel.app`) ke `CLOUD_SERVICE_URL` pada file `.env` di `service-jadwal-praktikum`.

## Menjalankan Pengujian Otomatis
```bash
npm test
```

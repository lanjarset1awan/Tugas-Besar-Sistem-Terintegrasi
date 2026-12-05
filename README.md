# Integrasi Layanan Manajemen Tugas dan Penjadwalan Praktikum Mahasiswa Menggunakan Arsitektur REST API Berbasis Cloud dan Lokal

Proyek **Tugas Besar Sistem Terintegrasi** yang mengintegrasikan dua microservice independen melalui **HTTP REST API (`GET`, `POST`, `PUT`, `DELETE`)** dengan arsitektur hybrid (Lokal + Cloud).

## Struktur Proyek (2 Folder Service)

1. **[service-jadwal-praktikum](./service-jadwal-praktikum)** — **Service 1 (Lokal)**
   - Stack: Node.js, Express.js, MySQL (`mysql2`), Axios
   - Database: `db_jadwal_praktikum` (XAMPP MySQL) — `database/schema_mysql.sql`
   - Fitur: CRUD Jadwal Praktikum & Mata Kuliah, sinkronisasi otomatis ke Cloud (`POST`, `GET`, `PUT`, `DELETE`), pencatatan audit log (`log_sinkronisasi`), Dashboard Web UI (`http://localhost:3001/`), dan Swagger UI (`http://localhost:3001/api-docs`).
2. **[service-manajemen-tugas](./service-manajemen-tugas)** — **Service 2 (Cloud - Vercel + Supabase)**
   - Stack: Node.js, Express.js, Supabase PostgreSQL (`@supabase/supabase-js`), Vercel Serverless (`api/index.js`, `vercel.json`)
   - Database: PostgreSQL Supabase — `database/schema_supabase.sql`
   - Fitur: CRUD Manajemen Tugas, endpoint sinkronisasi `/api/tugas/by-jadwal/:jadwalId`, pengumpulan berkas & penilaian asisten, autentikasi header `x-api-key`, dan Swagger UI (`/api-docs`).

File Pendukung di Root:
- [LAPORAN_TUGAS_BESAR.md](./LAPORAN_TUGAS_BESAR.md) — Laporan lengkap sesuai Kriteria Penilaian B.1 s.d B.4 (siap disalin ke dokumen laporan akhir).
- [Integrasi_Praktikum_Tugas.postman_collection.json](./Integrasi_Praktikum_Tugas.postman_collection.json) — Koleksi Postman untuk menguji seluruh endpoint Service 1 & Service 2.
- [Integrasi_Praktikum_Tugas.postman_environment.json](./Integrasi_Praktikum_Tugas.postman_environment.json) — Environment Postman (`local_url`, `cloud_url`, `api_key`).

---

## Arsitektur Sistem

```mermaid
flowchart LR
    User["Mahasiswa / Asisten / Postman"] -->|"HTTP REST / Dashboard UI"| S1["Service 1: Jadwal Praktikum (Lokal :3001)"]
    User -->|"HTTP REST / Swagger"| S2["Service 2: Manajemen Tugas (Cloud Vercel)"]
    S1 -->|"SQL Query"| MySQL[("MySQL Lokal (XAMPP)")]
    S1 -->|"HTTP GET, POST, PUT, DELETE + x-api-key"| S2
    S2 -->|"Supabase SDK (HTTPS)"| Supa[("Supabase PostgreSQL (Cloud)")]
```

### Mekanisme Integrasi Otomatis
1. **Create Jadwal (`POST /api/jadwal`)** -> Menyimpan jadwal ke MySQL lokal lalu memanggil `POST /api/tugas` di Cloud Service sehingga tugas laporan praktikum otomatis terbuat di Supabase dengan deadline H+7 (dapat dikustomisasi).
2. **Read Detail (`GET /api/jadwal/:id`)** -> Membaca jadwal dari MySQL sekaligus memanggil `GET /api/tugas/by-jadwal/:jadwalId` ke Cloud Service untuk mengambil status tugas secara real-time.
3. **Update Jadwal (`PUT /api/jadwal/:id`)** -> Memperbarui jadwal di MySQL dan otomatis memanggil `PUT /api/tugas/by-jadwal/:jadwalId` ke Cloud Service agar judul, lab, asisten, dan deadline tugas tetap sinkron.
4. **Delete Jadwal (`DELETE /api/jadwal/:id`)** -> Memanggil `DELETE /api/tugas/by-jadwal/:jadwalId` di Cloud Service lalu menghapus jadwal dari MySQL.

---

## Panduan Menjalankan Proyek

### 1. Setup Database Supabase (Cloud)
1. Login ke [Supabase](https://supabase.com/) dan buat project baru.
2. Buka **SQL Editor**, salin seluruh isi [schema_supabase.sql](./service-manajemen-tugas/database/schema_supabase.sql), lalu klik **Run**.
3. Catat `Project URL` dan `service_role` key dari **Project Settings -> API**.

### 2. Deploy Service 2 ke Vercel (Cloud)
1. Push proyek ke GitHub atau deploy folder `service-manajemen-tugas` menggunakan Vercel.
2. Pada **Vercel Project Settings -> Environment Variables**, tambahkan:
   - `SUPABASE_URL` = URL project Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` = service_role key Supabase
   - `INTERNAL_API_KEY` = `rahasia-integrasi-praktikum-2026`
   - `REQUIRE_API_KEY` = `true`
3. Deploy hingga mendapat domain publik, misalnya `https://manajemen-tugas-praktikum.vercel.app`.

### 3. Setup Database MySQL Lokal (XAMPP)
1. Jalankan **MySQL** di XAMPP Control Panel.
2. Import [schema_mysql.sql](./service-jadwal-praktikum/database/schema_mysql.sql) melalui `http://localhost/phpmyadmin` atau perintah:
   ```powershell
   C:\xampp\mysql\bin\mysql.exe -u root < service-jadwal-praktikum\database\schema_mysql.sql
   ```

### 4. Jalankan Service 1 (Lokal)
```powershell
cd service-jadwal-praktikum
npm install
copy .env.example .env
# Edit .env: isi CLOUD_SERVICE_URL dengan URL Vercel kamu (atau http://localhost:3002 jika run kedua service lokal)
npm run dev
```
Buka:
- Dashboard Integrasi: `http://localhost:3001/`
- Swagger UI Service Lokal: `http://localhost:3001/api-docs`
- Swagger UI Service Cloud: `https://nama-project-kamu.vercel.app/api-docs`

### 5. Pengujian Otomatis (Unit & Integration Tests)
```powershell
cd service-manajemen-tugas
npm install
npm test

cd ..\service-jadwal-praktikum
npm test
```

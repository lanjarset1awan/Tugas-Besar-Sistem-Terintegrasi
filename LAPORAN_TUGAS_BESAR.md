# LAPORAN TUGAS BESAR SISTEM TERINTEGRASI (2026/2027 GANJIL)

| Informasi Proyek | Detail |
| :--- | :--- |
| **Judul Proyek** | Integrasi Layanan Manajemen Tugas dan Penjadwalan Praktikum Mahasiswa Menggunakan Arsitektur REST API Berbasis Cloud dan Lokal |
| **Anggota Kelompok** | Kelompok 8:<br>1. Kayla Radhiya Putri Ghaisani (`21120124130044`)<br>2. Amanda Lalita Tri Gunawan (`21120124130076`)<br>3. Lanjar Setiawan (`21120124120023`) |
| **Repository GitHub** | `https://github.com/lanjarset1awan/Tugas-Besar-Sistem-Terintegrasi` |
| **URL Cloud Service (Vercel)** | `https://tugas-besar-sistem-terintegrasi.vercel.app` |
| **URL Swagger Cloud** | `https://tugas-besar-sistem-terintegrasi.vercel.app/api-docs` |
| **URL Service Lokal** | `http://localhost:3001` (Swagger: `http://localhost:3001/api-docs`) |

---

## BAB I. PENDAHULUAN

### 1.1 Latar Belakang
Kegiatan praktikum mahasiswa sering melibatkan pengelolaan dua informasi utama yang saling berkaitan: penjadwalan sesi praktikum di laboratorium (mata kuliah, modul, ruang lab, waktu, dan asisten) serta pengelolaan tugas praktikum yang menyertainya (laporan praktikum, pre-lab, batas waktu pengumpulan, hingga status pengerjaan mahasiswa). Ketika sistem penjadwalan dan sistem manajemen tugas berjalan secara terpisah tanpa integrasi, asisten maupun mahasiswa harus melakukan input ulang secara manual yang rawan menimbulkan ketidaksinkronan jadwal, keterlambatan informasi deadline, dan duplikasi data.

Oleh karena itu, dibangun sebuah sistem terintegrasi berbasis **arsitektur microservice menggunakan HTTP REST API** yang menghubungkan dua layanan independen dengan model deployment hybrid (**Lokal** dan **Cloud**). Service Penjadwalan Praktikum dijalankan secara **lokal** dengan basis data relasional **MySQL**, sedangkan Service Manajemen Tugas dijalankan di platform **Cloud (Vercel Serverless)** dengan basis data **Supabase (PostgreSQL)**. Ketika jadwal praktikum dibuat, diperbarui, atau dihapus pada layanan lokal, layanan tersebut secara otomatis berkomunikasi dengan layanan cloud melalui HTTP REST API (`POST`, `GET`, `PUT`, `DELETE`) untuk membuat, membaca, memperbarui, dan menghapus tugas mahasiswa terkait.

### 1.2 Tujuan Sistem
1. Membangun dua service independen (`service-jadwal-praktikum` dan `service-manajemen-tugas`) yang saling terhubung menggunakan protokol HTTP REST API (`GET`, `POST`, `PUT`, `DELETE`).
2. Mengimplementasikan otomatisasi pembuatan tugas di Cloud Supabase setiap kali jadwal praktikum dibuat di MySQL lokal.
3. Menerapkan deployment cloud berbasis serverless pada Vercel yang terhubung dengan database Supabase PostgreSQL.
4. Menyediakan dokumentasi API yang terstandarisasi menggunakan **Swagger / OpenAPI 3.0** serta koleksi pengujian **Postman**.

### 1.3 Ruang Lingkup & Dataset SOP Praktikum 2026
Agar implementasi sistem merepresentasikan kebutuhan nyata di Departemen Teknik Komputer Universitas Diponegoro, seluruh data awal (*seed data*), nilai bawaan formulir dashboard (`applySopDefaults()`), serta contoh payload dokumentasi disesuaikan langsung dengan **3 dokumen SOP Praktikum 2026** (total **3 mata kuliah**, **21 modul jadwal praktikum** di MySQL lokal, dan **24 tugas** di Cloud Supabase yang terdiri atas `21` tugas `AUTO_JADWAL` serta `3` tugas `MANUAL`):

| Kode MK | Nama Praktikum & Lokasi Lab | Dosen Pengampu & Koordinator Asisten | Jumlah Modul & Jadwal | Aturan Tugas & Batas ACC Laporan |
| :--- | :--- | :--- | :--- | :--- |
| `ELDAS` | Praktikum Elektronika Dasar<br>`Lab. Sistem Tertanam dan Robotika` | Dosen: Erwin Adriono, S.T., M.T.<br>Koord: Wan Azka Khairi Muhammad | 7 Modul (`2026-09-05` s.d. `2026-10-31`)<br>6 Shift (Sabtu/Minggu)<br>ID Jadwal: `ELDAS-M1` s.d. `ELDAS-M7` | Batas ACC laporan **9 hari** (`deadline_tugas_hari = 9`) + Tugas Pendahuluan (`TP-ELDAS-M7`) |
| `PPB` | Praktikum Pemrograman Perangkat Bergerak<br>`Lab. Rekayasa Perangkat Lunak` | Dosen: Eko Didik Widianto, S.T., M.T.<br>Koord: Rafael Ardiansyah | 6 Modul (`2026-09-05` s.d. `2026-10-24`)<br>6 Shift (Sabtu/Minggu)<br>ID Jadwal: `PPB-M1` s.d. `PPB-M6` | Batas ACC laporan **9 hari** (`deadline_tugas_hari = 9`) + Tugas Akhir (`TA-PPB`) |
| `PROGDAS` | Praktikum Pemrograman Dasar<br>`Lab. Rekayasa Perangkat Lunak` | Dosen: Rinta Kridalukmana, S.Kom., M.T., Ph.D. & Ilmam Fauzi Hashbil Alim, S.T., M.Kom.<br>Koord: Fransiskus F. Sinaga | 8 Modul (`2026-09-04` s.d. `2026-11-06`)<br>8 Shift (Jumat/Sabtu)<br>ID Jadwal: `PROGDAS-M1` s.d. `PROGDAS-M8` | Batas ACC laporan **10 hari** (`deadline_tugas_hari = 10`) + Makalah & Video (`TA-PROGDAS`) |

Untuk memudahkan akses API dan pembacaan antarmuka, ID jadwal memakai pola `<KODE_MK>-M<MODUL>` (`ELDAS-M1`, `PPB-M1`, `PROGDAS-M1`), ID tugas otomatis memakai pola `LAPRAK-<KODE_MK>-M<MODUL>` (`LAPRAK-ELDAS-M1`, `LAPRAK-PPB-M1`, `LAPRAK-PROGDAS-M1`), tugas manual memakai `TP-ELDAS-M7`/`TA-PPB`/`TA-PROGDAS`, dan pengumpulan tugas memakai `KUMPUL-001` dst.

---

## BAB II. DESAIN ARSITEKTUR DAN DIAGRAM SISTEM (KRITERIA B.1)

### 2.1 Arsitektur Hybrid Cloud dan Lokal
Sistem terdiri dari dua node layanan yang berkomunikasi melalui jaringan internet (HTTPS/HTTP):
- **Node Lokal (`service-jadwal-praktikum`)**: Berjalan di mesin lokal (port `3001`) menggunakan Node.js + Express dan terhubung ke database **MySQL** (`db_jadwal_praktikum`). Layanan ini berperan sebagai *Integration Orchestrator* yang mengirimkan request HTTP ke layanan cloud setiap terjadi operasi penjadwalan, serta mencatat riwayat komunikasi di tabel `log_sinkronisasi`.
- **Node Cloud (`service-manajemen-tugas`)**: Di-deploy sebagai *Serverless Function* pada **Vercel** dan terhubung ke database **Supabase (PostgreSQL)**. Layanan ini menyediakan endpoint RESTful untuk pengelolaan tugas serta endpoint khusus sinkronisasi (`/api/tugas/by-jadwal/:jadwalId`) yang diamankan dengan header `x-api-key`.

```mermaid
flowchart TB
    subgraph ClientLayer["Client & Presentation Layer"]
        WebUI["Dashboard Web UI (localhost:3001)"]
        Postman["Postman / Swagger UI"]
    end

    subgraph LocalEnv["Lingkungan Lokal (On-Premise / Laptop)"]
        S1["Service 1: Jadwal Praktikum (Express.js :3001)"]
        MySQL[("MySQL Database (db_jadwal_praktikum)")]
    end

    subgraph CloudEnv["Lingkungan Cloud (Vercel + Supabase)"]
        S2["Service 2: Manajemen Tugas (Vercel Serverless)"]
        Supa[("Supabase PostgreSQL")]
    end

    WebUI -->|"HTTP REST"| S1
    Postman -->|"HTTP REST"| S1
    Postman -->|"HTTPS REST"| S2
    S1 -->|"mysql2 Pool (TCP 3306)"| MySQL
    S1 -->|"HTTPS GET, POST, PUT, DELETE + x-api-key"| S2
    S2 -->|"Supabase JS SDK (HTTPS)"| Supa
```

#### Pertimbangan Topologi Jaringan Hybrid
Dalam arsitektur lokal-ke-cloud, Service Lokal selalu dapat menghubungi URL publik Vercel (`https://tugas-besar-sistem-terintegrasi.vercel.app`) secara langsung tanpa memerlukan konfigurasi *port forwarding*. Sebaliknya, komunikasi dari Cloud ke Lokal hanya dapat dilakukan jika service lokal dipublikasikan melalui *tunnel* (misalnya `ngrok`). Untuk menjaga keandalan sistem tanpa ketergantungan tunnel, orkestrasi CRUD dipicu dari Service Lokal ke Cloud, sementara Service Cloud juga mendukung callback opsional ke `LOCAL_SERVICE_URL` apabila variabel tersebut diaktifkan.

### 2.2 Sequence Diagram Komunikasi HTTP REST API (`POST`, `GET`, `PUT`, `DELETE`)

```mermaid
sequenceDiagram
    actor User as Asisten / Mahasiswa
    participant S1 as Service 1 Lokal (MySQL)
    participant S2 as Service 2 Cloud (Vercel)
    participant DB2 as Supabase PostgreSQL

    Note over User,DB2: 1. Alur POST (Buat Jadwal -> Auto-Create Tugas)
    User->>S1: POST /api/jadwal
    S1->>S1: INSERT INTO jadwal_praktikum (status SYNC PENDING)
    S1->>S2: POST /api/tugas (Header x-api-key, sumber AUTO_JADWAL)
    S2->>DB2: INSERT INTO tugas_praktikum
    DB2-->>S2: Return tugas ID (LAPRAK-...)
    S2-->>S1: HTTP 201 Created + data tugas
    S1->>S1: UPDATE cloud_tugas_id, sync_status SYNCED + INSERT log_sinkronisasi
    S1-->>User: HTTP 201 Created (jadwal + integrasi_cloud)

    Note over User,DB2: 2. Alur GET (Ambil Detail Jadwal + Live Status Tugas)
    User->>S1: GET /api/jadwal/:id
    S1->>S2: GET /api/tugas/by-jadwal/:id
    S2->>DB2: SELECT tugas_praktikum WHERE jadwal_id = :id
    DB2-->>S2: Data tugas terkini
    S2-->>S1: HTTP 200 OK + primary_task
    S1-->>User: HTTP 200 OK (Gabungan data MySQL & Supabase)

    Note over User,DB2: 3. Alur PUT (Update Jadwal -> Sinkron Update Tugas)
    User->>S1: PUT /api/jadwal/:id
    S1->>S1: UPDATE jadwal_praktikum
    S1->>S2: PUT /api/tugas/by-jadwal/:id
    S2->>DB2: UPDATE tugas_praktikum
    DB2-->>S2: Row updated
    S2-->>S1: HTTP 200 OK
    S1-->>User: HTTP 200 OK

    Note over User,DB2: 4. Alur DELETE (Hapus Jadwal -> Auto-Delete Tugas)
    User->>S1: DELETE /api/jadwal/:id
    S1->>S2: DELETE /api/tugas/by-jadwal/:id
    S2->>DB2: DELETE FROM tugas_praktikum
    DB2-->>S2: Deleted
    S2-->>S1: HTTP 200 OK
    S1->>S1: DELETE FROM jadwal_praktikum
    S1-->>User: HTTP 200 OK
```

### 2.3 Entity Relationship Diagram (ERD)

#### A. Database Lokal — MySQL (`db_jadwal_praktikum`)

```mermaid
erDiagram
    MATA_KULIAH ||--o{ JADWAL_PRAKTIKUM : memiliki
    JADWAL_PRAKTIKUM ||--o{ LOG_SINKRONISASI : mencatat

    MATA_KULIAH {
        int id PK
        varchar kode_mk UK
        varchar nama_mk
        tinyint sks
        tinyint semester
        varchar dosen_pengampu
    }

    JADWAL_PRAKTIKUM {
        varchar id PK
        int mata_kuliah_id FK
        int modul_ke
        varchar judul_pertemuan
        text topik
        enum hari
        date tanggal_praktikum
        time jam_mulai
        time jam_selesai
        varchar ruang_lab
        varchar asisten_lab
        varchar kelas
        int kuota
        enum status
        tinyint auto_create_tugas
        int deadline_tugas_hari
        varchar cloud_tugas_id
        varchar cloud_tugas_status
        enum sync_status
        datetime last_sync_at
    }

    LOG_SINKRONISASI {
        int id PK
        varchar jadwal_id FK
        enum http_method
        varchar target_url
        longtext request_payload
        int response_status
        longtext response_body
        int latency_ms
        enum status
        text error_message
    }
```

#### B. Database Cloud — Supabase PostgreSQL

```mermaid
erDiagram
    TUGAS_PRAKTIKUM ||--o{ PENGUMPULAN_TUGAS : menerima

    TUGAS_PRAKTIKUM {
        varchar id PK
        varchar jadwal_id
        varchar kode_mk
        varchar nama_mk
        varchar judul_tugas
        text deskripsi
        varchar kategori
        varchar prioritas
        varchar status
        date tanggal_praktikum
        timestamptz deadline
        varchar ruang_lab
        varchar asisten_lab
        varchar sumber
        text catatan_mahasiswa
        timestamptz created_at
        timestamptz updated_at
    }

    PENGUMPULAN_TUGAS {
        varchar id PK
        varchar tugas_id FK
        varchar nim
        varchar nama_mahasiswa
        text link_berkas
        text catatan
        varchar status_review
        numeric nilai
        text komentar_asisten
        timestamptz submitted_at
        timestamptz updated_at
    }
```

---

## BAB III. IMPLEMENTASI DUA SERVICE DAN KOMUNIKASI API (KRITERIA B.2)

### 3.1 Service 1: `service-jadwal-praktikum` (Lokal — MySQL)
Struktur direktori utama:
- `src/config/database.js`: Mengelola *connection pool* `mysql2/promise` dengan `dateStrings: true` untuk menjaga konsistensi format `DATE` dan `TIME`.
- `src/services/cloudTaskClient.js`: HTTP client berbasis `axios` yang mengirimkan request `GET`, `POST`, `PUT`, dan `DELETE` ke Cloud Service dengan header `x-api-key` dan pengukuran latensi (`latencyMs`).
- `src/controllers/jadwalController.js`: Mengelola logika bisnis CRUD jadwal sekaligus memanggil `cloudTaskClient`, memperbarui kolom `cloud_tugas_id` & `sync_status`, serta mencatat setiap request ke tabel `log_sinkronisasi`.
- `src/public/index.html`: Antarmuka web lokal interaktif dengan tab **Buat Jadwal** dan **+ Tambah / Kelola MK** (CRUD `/api/mata-kuliah` yang otomatis menyinkronkan dropdown filter mata kuliah), form awal yang bersih tanpa nilai bawaan kaku, pengisian otomatis aturan SOP per mata kuliah (`applySopDefaults()`), pemantauan tugas cloud, tombol `GET Detail + Cloud` untuk uji langsung pembacaan gabungan, serta inspeksi log komunikasi HTTP.

#### Mekanisme Resiliensi (Graceful Degradation)
Apabila Cloud Service sedang tidak dapat dijangkau saat jadwal baru dibuat, jadwal tetap tersimpan di MySQL lokal dengan `sync_status = 'FAILED'` sehingga data lokal tidak hilang. Admin/asisten dapat menjalankan `POST /api/jadwal/:id/sync` atau `POST /api/jadwal/sync-all` untuk menyinkronkan ulang ke Cloud.

### 3.2 Service 2: `service-manajemen-tugas` (Cloud — Vercel & Supabase)
Struktur direktori utama:
- `api/index.js` & `vercel.json`: Entry point *Serverless Function* dan konfigurasi routing `rewrites` agar seluruh path REST API dan Swagger UI ditangani oleh Express.js di Vercel.
- `src/config/supabase.js`: Inisialisasi `@supabase/supabase-js` client untuk operasi query ke PostgreSQL Supabase.
- `src/middlewares/apiKeyAuth.js`: Validasi header `x-api-key` pada operasi penulisan (`POST`, `PUT`, `DELETE`) untuk mencegah modifikasi data tanpa izin.
- `src/controllers/tugasController.js` & `pengumpulanController.js`: Implementasi CRUD tugas, endpoint khusus sinkronisasi `/api/tugas/by-jadwal/:jadwalId`, statistik ringkasan, serta fitur pengumpulan dan penilaian tugas mahasiswa.

### 3.3 Pemetaan Komunikasi HTTP REST API Antar-Service

| Aktivitas Pengguna di Service Lokal | HTTP Request Lokal ke Cloud | Aksi di Database Supabase |
| :--- | :--- | :--- |
| `POST /api/jadwal` (Buat jadwal baru) | `POST /api/tugas` | Membuat baris tugas otomatis (`sumber='AUTO_JADWAL'`) dengan deadline `tanggal_praktikum + deadline_tugas_hari`. |
| `GET /api/jadwal/:id` (Lihat detail jadwal) | `GET /api/tugas/by-jadwal/:jadwalId` | Mengambil detail & status pengerjaan tugas terbaru untuk digabungkan ke response lokal. |
| `GET /api/jadwal?include_tugas=true` | `GET /api/tugas?sumber=AUTO_JADWAL` | Mengambil seluruh tugas otomatis untuk memetakan status ke daftar jadwal lokal. |
| `PUT /api/jadwal/:id` (Ubah jadwal/ruang/tanggal) | `PUT /api/tugas/by-jadwal/:jadwalId` | Memperbarui judul tugas, deskripsi jadwal, ruang lab, asisten, dan deadline tugas terkait. |
| `DELETE /api/jadwal/:id` (Hapus jadwal) | `DELETE /api/tugas/by-jadwal/:jadwalId` | Menghapus tugas otomatis terkait agar tidak menjadi *orphan task* di Cloud. |

---

## BAB IV. PANDUAN DEPLOYMENT CLOUD (KRITERIA B.3)

### 4.1 Persiapan Database Supabase
1. Buat project baru pada dashboard [Supabase](https://supabase.com/).
2. Masuk ke **SQL Editor** dan jalankan seluruh skrip `service-manajemen-tugas/database/schema_supabase.sql`.
3. Skrip ini otomatis membuat tabel `tugas_praktikum`, tabel `pengumpulan_tugas`, *partial unique index* `idx_tugas_auto_jadwal_unique`, *trigger* `updated_at`, view `v_ringkasan_tugas`, serta data awal (*seed*) sesuai 3 SOP Praktikum 2026 untuk jadwal `ELDAS-M1` s.d. `PROGDAS-M8` (21 tugas `LAPRAK-*`) ditambah `3` tugas tambahan (`TP-ELDAS-M7`, `TA-PPB`, `TA-PROGDAS`) dan `2` sampel pengumpulan (`KUMPUL-001`, `KUMPUL-002`).
4. Salin **Project URL** dan **service_role secret key** dari menu **Project Settings -> API**.

### 4.2 Deployment Service ke Vercel
1. Pastikan file `vercel.json` dan `api/index.js` berada di dalam folder `service-manajemen-tugas`.
2. Push repository ke GitHub, lalu buka [Vercel Dashboard](https://vercel.com/) -> **Add New Project**.
3. Pilih repository, lalu atur **Root Directory** menjadi `service-manajemen-tugas` (Framework Preset: *Other*).
4. Tambahkan **Environment Variables** pada konfigurasi project Vercel:
   - `SUPABASE_URL`: URL project Supabase
   - `SUPABASE_SERVICE_ROLE_KEY`: key `service_role` dari Supabase
   - `INTERNAL_API_KEY`: `rahasia-integrasi-praktikum-2026`
   - `REQUIRE_API_KEY`: `true`
5. Klik **Deploy**. Service Cloud berhasil di-deploy pada URL publik `https://tugas-besar-sistem-terintegrasi.vercel.app`.
6. Uji endpoint cloud dengan mengakses `https://tugas-besar-sistem-terintegrasi.vercel.app/health` dan `https://tugas-besar-sistem-terintegrasi.vercel.app/api-docs`.

### 4.3 Menghubungkan Service Lokal ke Cloud Vercel
Pada file `service-jadwal-praktikum/.env`, atur variabel berikut:
```env
CLOUD_SERVICE_URL=https://tugas-besar-sistem-terintegrasi.vercel.app
CLOUD_API_KEY=rahasia-integrasi-praktikum-2026
```
Restart service lokal dan cek `http://localhost:3001/health` untuk memastikan status `local_database: "Connected"` dan `cloud_service.reachable: true`.

---

## BAB V. DOKUMENTASI API DAN PENGUJIAN (KRITERIA B.4)

### 5.1 Dokumentasi Interaktif Swagger (OpenAPI 3.0)
Kedua service dilengkapi spesifikasi **OpenAPI 3.0.3** (`src/docs/openapi.json`) dan antarmuka interaktif **Swagger UI** (mendukung toggle Mode Gelap / Mode Terang):
- **Service 1 (Lokal)**: `http://localhost:3001/api-docs` (Spec JSON: `/api-docs.json`)
- **Service 2 (Cloud Vercel)**: `https://tugas-besar-sistem-terintegrasi.vercel.app/api-docs` (Spec JSON: `/api-docs.json`)

### 5.2 Daftar Endpoint Utama

#### A. Service Jadwal Praktikum (Lokal — Port 3001)
- `GET /health` — Cek koneksi MySQL lokal dan status keterjangkauan Cloud Service.
- `GET /api/mata-kuliah`, `POST /api/mata-kuliah`, `PUT /api/mata-kuliah/:id`, `DELETE /api/mata-kuliah/:id` — CRUD Master Mata Kuliah.
- `GET /api/jadwal` — Daftar jadwal praktikum (opsional `?include_tugas=true`).
- `POST /api/jadwal` — Buat jadwal baru di MySQL dan otomatis buat tugas di Cloud (`POST`).
- `GET /api/jadwal/:id` — Ambil detail jadwal sekaligus data tugas terkini dari Cloud (`GET`).
- `PUT /api/jadwal/:id` — Update jadwal dan otomatis perbarui tugas di Cloud (`PUT`).
- `DELETE /api/jadwal/:id` — Hapus jadwal dan otomatis hapus tugas terkait di Cloud (`DELETE`).
- `POST /api/jadwal/:id/sync` & `POST /api/jadwal/sync-all` — Sinkronisasi manual / batch retry.
- `PUT /api/jadwal/:id/webhook-tugas` — Penerima callback opsional pembaruan status tugas dari Cloud.
- `GET /api/cloud/tugas` & `PUT /api/cloud/tugas/:tugasId` — Proxy dashboard lokal untuk melihat dan memperbarui status tugas Cloud dengan aman.
- `GET /api/sync-logs` — Audit log seluruh komunikasi HTTP ke Cloud.

#### B. Service Manajemen Tugas (Cloud — Vercel)
- `GET /health` — Cek status Serverless & koneksi Supabase.
- `GET /api/tugas` — Daftar seluruh tugas (mendukung filter `status`, `kode_mk`, `sumber`, `jadwal_id`, `q`).
- `GET /api/tugas/statistik` — Ringkasan statistik jumlah tugas dan pengumpulan.
- `GET /api/tugas/by-jadwal/:jadwalId` — Cari tugas yang terhubung ke jadwal lokal.
- `POST /api/tugas` — Buat tugas baru (memerlukan header `x-api-key`).
- `PUT /api/tugas/:id` & `PUT /api/tugas/by-jadwal/:jadwalId` — Perbarui tugas (memerlukan header `x-api-key`).
- `DELETE /api/tugas/:id` & `DELETE /api/tugas/by-jadwal/:jadwalId` — Hapus tugas (memerlukan header `x-api-key`).
- `GET /api/tugas/:tugasId/pengumpulan` & `POST /api/tugas/:tugasId/pengumpulan` — Lihat dan kumpulkan tugas mahasiswa.
- `PUT /api/pengumpulan/:submissionId` & `DELETE /api/pengumpulan/:submissionId` — Review dan penilaian asisten.

### 5.3 Contoh Payload Request & Response (Integrasi `POST /api/jadwal`)

**Request (`POST http://localhost:3001/api/jadwal`):**
```json
{
  "mata_kuliah_id": 2,
  "modul_ke": 6,
  "judul_pertemuan": "React Native",
  "topik": "Pengembangan aplikasi mobile hybrid berbasis React Native sesuai SOP PPB 2026",
  "tanggal_praktikum": "2026-10-24",
  "jam_mulai": "13:00:00",
  "jam_selesai": "15:00:00",
  "ruang_lab": "Lab. Rekayasa Perangkat Lunak",
  "asisten_lab": "Naufal Labib Nugroho, Gavrila Samana Ahmad",
  "kelas": "Shift 3",
  "kuota": 32,
  "auto_create_tugas": true,
  "deadline_tugas_hari": 9,
  "prioritas_tugas": "TINGGI"
}
```

**Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Jadwal praktikum berhasil dibuat di MySQL lokal dan tugas otomatis berhasil dibuat di Cloud Supabase!",
  "data": {
    "id": "PPB-M6",
    "mata_kuliah_id": 2,
    "kode_mk": "PPB",
    "nama_mk": "Praktikum Pemrograman Perangkat Bergerak",
    "modul_ke": 6,
    "judul_pertemuan": "React Native",
    "cloud_tugas_id": "LAPRAK-PPB-M6",
    "sync_status": "SYNCED"
  },
  "integrasi_cloud": {
    "synced": true,
    "action": "POST",
    "status": 201,
    "latency_ms": 185,
    "tugas": {
      "id": "LAPRAK-PPB-M6",
      "jadwal_id": "PPB-M6",
      "judul_tugas": "Laporan Praktikum Modul 6: React Native",
      "sumber": "AUTO_JADWAL",
      "status": "BELUM_DIKERJAKAN"
    }
  }
}
```

### 5.4 Pengujian dengan Postman & Automated Test
Koleksi pengujian lengkap tersedia pada file `Integrasi_Praktikum_Tugas.postman_collection.json` beserta environment `Integrasi_Praktikum_Tugas.postman_environment.json`. Pengujian mencakup validasi `201 Created`, `200 OK`, penyimpanan otomatis variabel `created_jadwal_id` dan `cloud_tugas_id`, pengujian `PUT`/`DELETE` tersinkronisasi, hingga pengumpulan tugas mahasiswa.

Selain itu, masing-masing service dilengkapi pengujian otomatis menggunakan `node --test` (`tests/tugas.test.js` dan `tests/jadwal.test.js`) yang memverifikasi seluruh siklus `GET`, `POST`, `PUT`, `DELETE`, autentikasi `x-api-key`, pengelolaan master mata kuliah (`/api/mata-kuliah` + validasi duplikat `409`), serta mekanisme recovery sinkronisasi (`3/3` test lolos pada `service-manajemen-tugas` dan `4/4` test lolos pada `service-jadwal-praktikum` menggunakan mock database in-memory, serta terverifikasi terhubung langsung ke MySQL XAMPP dan deployment Vercel + Supabase).

*(Catatan untuk lampiran dokumen Word/PDF: tambahkan screenshot tampilan Dashboard Lokal, Swagger UI, halaman Vercel, dan tabel Supabase/MySQL dari pengujian langsung sebagai bukti visual.)*

---

## BAB VI. KESIMPULAN

Sistem **Integrasi Layanan Manajemen Tugas dan Penjadwalan Praktikum Mahasiswa** berhasil dibangun menggunakan dua service terpisah (`service-jadwal-praktikum` berbasis Node.js/Express + MySQL di lokal dan `service-manajemen-tugas` berbasis Node.js/Express + Supabase di Vercel Cloud). Seluruh metode HTTP REST API (`GET`, `POST`, `PUT`, `DELETE`) berjalan secara fungsional antar kedua layanan dengan keamanan API Key, pencatatan log audit sinkronisasi, mekanisme pemulihan kegagalan jaringan, serta dokumentasi lengkap menggunakan Swagger/OpenAPI 3.0 dan Postman.

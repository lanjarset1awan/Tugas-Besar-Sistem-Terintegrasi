-- ============================================================================
-- SCHEMA DATABASE CLOUD (SUPABASE / POSTGRESQL)
-- Service 2: Manajemen Tugas Praktikum Mahasiswa (service-manajemen-tugas)
-- Jalankan script ini di Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- Aktifkan ekstensi UUID jika belum aktif
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABEL UTAMA: tugas_praktikum
-- Menyimpan tugas yang dibuat otomatis dari Service Jadwal Praktikum (AUTO_JADWAL)
-- maupun tugas yang ditambahkan manual oleh mahasiswa/asisten (MANUAL).
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tugas_praktikum (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    jadwal_id INTEGER NULL,
    kode_mk VARCHAR(20) NOT NULL,
    nama_mk VARCHAR(120) NOT NULL,
    judul_tugas VARCHAR(200) NOT NULL,
    deskripsi TEXT,
    kategori VARCHAR(40) NOT NULL DEFAULT 'LAPORAN_PRAKTIKUM'
        CHECK (kategori IN ('PRE_LAB', 'LAPORAN_PRAKTIKUM', 'POST_LAB', 'PROJECT', 'TUGAS_TAMBAHAN')),
    prioritas VARCHAR(20) NOT NULL DEFAULT 'SEDANG'
        CHECK (prioritas IN ('RENDAH', 'SEDANG', 'TINGGI', 'MENDESAK')),
    status VARCHAR(30) NOT NULL DEFAULT 'BELUM_DIKERJAKAN'
        CHECK (status IN ('BELUM_DIKERJAKAN', 'SEDANG_DIKERJAKAN', 'SELESAI', 'TERLAMBAT', 'DIBATALKAN')),
    tanggal_praktikum DATE NULL,
    deadline TIMESTAMPTZ NOT NULL,
    ruang_lab VARCHAR(80),
    asisten_lab VARCHAR(120),
    sumber VARCHAR(20) NOT NULL DEFAULT 'MANUAL'
        CHECK (sumber IN ('AUTO_JADWAL', 'MANUAL')),
    catatan_mahasiswa TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pastikan maksimal 1 tugas AUTO_JADWAL per jadwal_id (mencegah duplikasi saat retry sync)
CREATE UNIQUE INDEX IF NOT EXISTS idx_tugas_auto_jadwal_unique
    ON public.tugas_praktikum (jadwal_id)
    WHERE jadwal_id IS NOT NULL AND sumber = 'AUTO_JADWAL';

CREATE INDEX IF NOT EXISTS idx_tugas_jadwal_id ON public.tugas_praktikum (jadwal_id);
CREATE INDEX IF NOT EXISTS idx_tugas_status ON public.tugas_praktikum (status);
CREATE INDEX IF NOT EXISTS idx_tugas_kode_mk ON public.tugas_praktikum (kode_mk);
CREATE INDEX IF NOT EXISTS idx_tugas_deadline ON public.tugas_praktikum (deadline);

-- ============================================================================
-- 2. TABEL RELASIONAL: pengumpulan_tugas
-- Menyimpan log pengumpulan berkas & penilaian asisten untuk setiap tugas.
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.pengumpulan_tugas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tugas_id UUID NOT NULL REFERENCES public.tugas_praktikum(id) ON DELETE CASCADE,
    nim VARCHAR(30) NOT NULL,
    nama_mahasiswa VARCHAR(120) NOT NULL,
    link_berkas TEXT NOT NULL,
    catatan TEXT,
    status_review VARCHAR(20) NOT NULL DEFAULT 'MENUNGGU'
        CHECK (status_review IN ('MENUNGGU', 'DITERIMA', 'REVISI')),
    nilai NUMERIC(5, 2) NULL
        CHECK (nilai IS NULL OR (nilai >= 0 AND nilai <= 100)),
    komentar_asisten TEXT,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_pengumpulan_tugas_nim UNIQUE (tugas_id, nim)
);

CREATE INDEX IF NOT EXISTS idx_pengumpulan_tugas_id ON public.pengumpulan_tugas (tugas_id);
CREATE INDEX IF NOT EXISTS idx_pengumpulan_nim ON public.pengumpulan_tugas (nim);

-- ============================================================================
-- 3. TRIGGER OTOMATIS UNTUK updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_tugas_praktikum_updated_at ON public.tugas_praktikum;
CREATE TRIGGER trg_tugas_praktikum_updated_at
    BEFORE UPDATE ON public.tugas_praktikum
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_pengumpulan_tugas_updated_at ON public.pengumpulan_tugas;
CREATE TRIGGER trg_pengumpulan_tugas_updated_at
    BEFORE UPDATE ON public.pengumpulan_tugas
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- 4. VIEW RINGKASAN TUGAS & PENGUMPULAN
-- ============================================================================
CREATE OR REPLACE VIEW public.v_ringkasan_tugas AS
SELECT
    t.id,
    t.jadwal_id,
    t.kode_mk,
    t.nama_mk,
    t.judul_tugas,
    t.kategori,
    t.prioritas,
    t.status,
    t.tanggal_praktikum,
    t.deadline,
    t.ruang_lab,
    t.asisten_lab,
    t.sumber,
    COUNT(p.id) AS total_pengumpulan,
    ROUND(AVG(p.nilai), 2) AS rata_rata_nilai,
    t.created_at,
    t.updated_at
FROM public.tugas_praktikum t
LEFT JOIN public.pengumpulan_tugas p ON p.tugas_id = t.id
GROUP BY t.id;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS)
-- Backend Vercel memakai SUPABASE_SERVICE_ROLE_KEY yang otomatis melewati RLS.
-- Policy di bawah disiapkan agar query tetap aman dan jelas di Supabase.
-- ============================================================================
ALTER TABLE public.tugas_praktikum ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pengumpulan_tugas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow full access for service and backend API" ON public.tugas_praktikum;
CREATE POLICY "Allow full access for service and backend API"
    ON public.tugas_praktikum
    FOR ALL
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow full access for submission backend API" ON public.pengumpulan_tugas;
CREATE POLICY "Allow full access for submission backend API"
    ON public.pengumpulan_tugas
    FOR ALL
    USING (true)
    WITH CHECK (true);

-- ============================================================================
-- 6. SEED DATA AWAL (Sinkron dengan seed jadwal_id 1..3 pada MySQL Lokal)
-- ============================================================================
INSERT INTO public.tugas_praktikum (
    id, jadwal_id, kode_mk, nama_mk, judul_tugas, deskripsi,
    kategori, prioritas, status, tanggal_praktikum, deadline,
    ruang_lab, asisten_lab, sumber
) VALUES
(
    '11111111-1111-4111-8111-111111111101',
    1,
    'IF301',
    'Sistem Terintegrasi',
    'Laporan Praktikum Modul 1: Arsitektur REST API & JSON',
    'Tugas otomatis dari jadwal praktikum Sistem Terintegrasi (Senin, 2026-12-07 08:00-10:30) di Lab Komputasi Terpadu 1. Topik: Perancangan endpoint RESTful CRUD.',
    'LAPORAN_PRAKTIKUM',
    'TINGGI',
    'SEDANG_DIKERJAKAN',
    '2026-12-07',
    '2026-12-14T23:59:59+07:00',
    'Lab Komputasi Terpadu 1',
    'Rizky Pratama, S.Kom',
    'AUTO_JADWAL'
),
(
    '11111111-1111-4111-8111-111111111102',
    2,
    'IF302',
    'Basis Data Lanjut',
    'Laporan Praktikum Modul 2: Optimasi Query & Indexing PostgreSQL',
    'Tugas otomatis dari jadwal praktikum Basis Data Lanjut (Selasa, 2026-12-08 13:00-15:30) di Lab Basis Data 2. Topik: Analisis EXPLAIN ANALYZE dan B-Tree Index.',
    'LAPORAN_PRAKTIKUM',
    'SEDANG',
    'BELUM_DIKERJAKAN',
    '2026-12-08',
    '2026-12-15T23:59:59+07:00',
    'Lab Basis Data 2',
    'Nadia Putri, S.T',
    'AUTO_JADWAL'
),
(
    '11111111-1111-4111-8111-111111111103',
    3,
    'IF303',
    'Pemrograman Web Modern',
    'Laporan Praktikum Modul 3: Serverless Deployment di Vercel',
    'Tugas otomatis dari jadwal praktikum Pemrograman Web Modern (Rabu, 2026-12-09 10:00-12:30) di Lab Rekayasa Perangkat Lunak. Topik: Konfigurasi Environment Variable dan Serverless Route.',
    'LAPORAN_PRAKTIKUM',
    'SEDANG',
    'SELESAI',
    '2026-12-09',
    '2026-12-16T23:59:59+07:00',
    'Lab Rekayasa Perangkat Lunak',
    'Bagas Santoso',
    'AUTO_JADWAL'
),
(
    '11111111-1111-4111-8111-111111111104',
    NULL,
    'IF301',
    'Sistem Terintegrasi',
    'Pre-Lab Persiapan Postman & Swagger OpenAPI',
    'Siapkan workspace Postman dan pelajari spesifikasi OpenAPI 3.0 sebelum praktikum integrasi dimulai.',
    'PRE_LAB',
    'RENDAH',
    'BELUM_DIKERJAKAN',
    '2026-12-10',
    '2026-12-11T17:00:00+07:00',
    'Lab Komputasi Terpadu 1',
    'Rizky Pratama, S.Kom',
    'MANUAL'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pengumpulan_tugas (
    id, tugas_id, nim, nama_mahasiswa, link_berkas, catatan, status_review, nilai, komentar_asisten
) VALUES
(
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111103',
    '220102001',
    'Andi Wijaya',
    'https://github.com/andi-wijaya/praktikum-modul-3-vercel',
    'Sudah deploy ke Vercel dan lolos testing endpoint CRUD.',
    'DITERIMA',
    95.00,
    'Deployment rapi, struktur endpoint sudah sesuai standar REST.'
)
ON CONFLICT (id) DO NOTHING;

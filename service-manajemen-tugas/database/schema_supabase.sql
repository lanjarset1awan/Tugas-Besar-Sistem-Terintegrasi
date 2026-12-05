-- ============================================================================
-- SCHEMA DATABASE CLOUD (SUPABASE / POSTGRESQL)
-- Service 2: Manajemen Tugas Praktikum Mahasiswa (service-manajemen-tugas)
-- Data disesuaikan dengan 3 SOP Praktikum Departemen Teknik Komputer UNDIP 2026:
--   1. SOP Praktikum Elektronika Dasar 2026 (ELDAS - Batas ACC 9 Hari)
--   2. SOP Praktikum Pemrograman Perangkat Bergerak 2026 (PPB - Batas ACC 9 Hari)
--   3. SOP Praktikum Pemrograman Dasar 2026 (PROGDAS - Batas ACC 10 Hari)
-- Format ID Mudah Diakses (tanpa UUID):
--   - Jadwal Praktikum: ELDAS-M1..M7, PPB-M1..M6, PROGDAS-M1..M8
--   - Tugas Praktikum: LAPRAK-ELDAS-M1..M7, LAPRAK-PPB-M1..M6, LAPRAK-PROGDAS-M1..M8,
--                      TP-ELDAS-M7, TA-PPB, TA-PROGDAS
--   - Pengumpulan Tugas: KUMPUL-001, KUMPUL-002, dst.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Reset tabel & view lama agar migrasi tipe kolom dari UUID/INTEGER ke VARCHAR berjalan bersih
DROP VIEW IF EXISTS public.v_ringkasan_tugas CASCADE;
DROP TABLE IF EXISTS public.pengumpulan_tugas CASCADE;
DROP TABLE IF EXISTS public.tugas_praktikum CASCADE;

-- ============================================================================
-- 1. TABEL UTAMA: tugas_praktikum
-- ============================================================================
CREATE TABLE public.tugas_praktikum (
    id VARCHAR(60) PRIMARY KEY
        DEFAULT ('TGS-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 8))),
    jadwal_id VARCHAR(40) NULL,
    kode_mk VARCHAR(20) NOT NULL,
    nama_mk VARCHAR(120) NOT NULL,
    judul_tugas VARCHAR(220) NOT NULL,
    deskripsi TEXT,
    kategori VARCHAR(40) NOT NULL DEFAULT 'LAPORAN_PRAKTIKUM'
        CHECK (kategori IN ('PRE_LAB', 'LAPORAN_PRAKTIKUM', 'POST_LAB', 'PROJECT', 'TUGAS_TAMBAHAN')),
    prioritas VARCHAR(20) NOT NULL DEFAULT 'SEDANG'
        CHECK (prioritas IN ('RENDAH', 'SEDANG', 'TINGGI', 'MENDESAK')),
    status VARCHAR(30) NOT NULL DEFAULT 'BELUM_DIKERJAKAN'
        CHECK (status IN ('BELUM_DIKERJAKAN', 'SEDANG_DIKERJAKAN', 'SELESAI', 'TERLAMBAT', 'DIBATALKAN')),
    tanggal_praktikum DATE NULL,
    deadline TIMESTAMPTZ NOT NULL,
    ruang_lab VARCHAR(100),
    asisten_lab VARCHAR(160),
    sumber VARCHAR(20) NOT NULL DEFAULT 'MANUAL'
        CHECK (sumber IN ('AUTO_JADWAL', 'MANUAL')),
    catatan_mahasiswa TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tugas_auto_jadwal_unique
    ON public.tugas_praktikum (jadwal_id)
    WHERE jadwal_id IS NOT NULL AND sumber = 'AUTO_JADWAL';

CREATE INDEX IF NOT EXISTS idx_tugas_jadwal_id ON public.tugas_praktikum (jadwal_id);
CREATE INDEX IF NOT EXISTS idx_tugas_status ON public.tugas_praktikum (status);
CREATE INDEX IF NOT EXISTS idx_tugas_kode_mk ON public.tugas_praktikum (kode_mk);
CREATE INDEX IF NOT EXISTS idx_tugas_deadline ON public.tugas_praktikum (deadline);

-- ============================================================================
-- 2. TABEL RELASIONAL: pengumpulan_tugas
-- ============================================================================
CREATE TABLE public.pengumpulan_tugas (
    id VARCHAR(60) PRIMARY KEY
        DEFAULT ('KUMPUL-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 8))),
    tugas_id VARCHAR(60) NOT NULL REFERENCES public.tugas_praktikum(id) ON DELETE CASCADE,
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
-- 6. SEED DATA AWAL SESUAI 3 SOP PRAKTIKUM 2026 (21 AUTO_JADWAL + 3 MANUAL)
-- ============================================================================
INSERT INTO public.tugas_praktikum (
    id, jadwal_id, kode_mk, nama_mk, judul_tugas, deskripsi,
    kategori, prioritas, status, tanggal_praktikum, deadline,
    ruang_lab, asisten_lab, sumber
) VALUES
-- ELDAS (Modul 1..7, batas ACC laporan 9 hari, Lab. Sistem Tertanam dan Robotika)
('LAPRAK-ELDAS-M1', 'ELDAS-M1', 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 1: Pengenalan Simulator EasyEDA, Hukum Ohm, dan Kirchoff', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-09-05 09:00-10:30) di Lab. Sistem Tertanam dan Robotika. Batas ACC laporan 9 hari (7 hari AC + 2 hari ACC/responsi).', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-05', '2026-09-14T23:59:59+07:00', 'Lab. Sistem Tertanam dan Robotika', 'Farrel Alfat''han, Arga Mulyana Saputra', 'AUTO_JADWAL'),
('LAPRAK-ELDAS-M2', 'ELDAS-M2', 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 2: Rangkaian Pembagi Arus, Tegangan, serta Transformasi Delta Star', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-09-12 09:00-10:30) di Lab. Sistem Tertanam dan Robotika. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-12', '2026-09-21T23:59:59+07:00', 'Lab. Sistem Tertanam dan Robotika', 'Wan Azka Khairi Muhammad, Reizal Haidar Akmal', 'AUTO_JADWAL'),
('LAPRAK-ELDAS-M3', 'ELDAS-M3', 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 3: Daya, Kapasitor, Induktor', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-09-19 10:40-12:10) di Lab. Sistem Tertanam dan Robotika. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-19', '2026-09-28T23:59:59+07:00', 'Lab. Sistem Tertanam dan Robotika', 'Anisa Anastasya, Yasmin Haniyya', 'AUTO_JADWAL'),
('LAPRAK-ELDAS-M4', 'ELDAS-M4', 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 4: Rangkaian Penyearah', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-09-26 10:40-12:10) di Lab. Sistem Tertanam dan Robotika. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-26', '2026-10-05T23:59:59+07:00', 'Lab. Sistem Tertanam dan Robotika', 'Rhea Alya Khaerunnisa, Sharon Tabitha Santoso', 'AUTO_JADWAL'),
('LAPRAK-ELDAS-M5', 'ELDAS-M5', 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 5: Transistor Bipolar', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-10-03 13:00-14:30) di Lab. Sistem Tertanam dan Robotika. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-10-03', '2026-10-12T23:59:59+07:00', 'Lab. Sistem Tertanam dan Robotika', 'Gyda Marva Adriono, Muhammad Faris Revansyah', 'AUTO_JADWAL'),
('LAPRAK-ELDAS-M6', 'ELDAS-M6', 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 6: Dioda Transistor Logic dan Transistor-Transistor Logic', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-10-24 13:00-14:30) di Lab. Sistem Tertanam dan Robotika. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'SEDANG_DIKERJAKAN', '2026-10-24', '2026-11-02T23:59:59+07:00', 'Lab. Sistem Tertanam dan Robotika', 'Erghy Refasya Daniella Putra, Lanjar Setiawan', 'AUTO_JADWAL'),
('LAPRAK-ELDAS-M7', 'ELDAS-M7', 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 7: Relay dan Half-Adder, Full-Adder', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-10-31 09:00-10:30) di Lab. Sistem Tertanam dan Robotika. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-10-31', '2026-11-09T23:59:59+07:00', 'Lab. Sistem Tertanam dan Robotika', 'Cielo Reksana Jaya, Farrel Adhi Pratama', 'AUTO_JADWAL'),

-- PPB (Modul 1..6, batas ACC laporan 9 hari)
('LAPRAK-PPB-M1', 'PPB-M1', 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 1: Application Programming Interface (API)', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-09-05 08:00-10:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'SELESAI', '2026-09-05', '2026-09-14T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Rafael Ardiansyah, Syafik Barda', 'AUTO_JADWAL'),
('LAPRAK-PPB-M2', 'PPB-M2', 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 2: Android Studio', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-09-12 08:00-10:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-12', '2026-09-21T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Gibson Lasoni Gea, Celino Matande Wardana', 'AUTO_JADWAL'),
('LAPRAK-PPB-M3', 'PPB-M3', 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 3: Flutter', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-09-19 10:10-12:10) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-19', '2026-09-28T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Fadia Nur Fatimah, Rayvan Bayu Abhinowo', 'AUTO_JADWAL'),
('LAPRAK-PPB-M4', 'PPB-M4', 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 4: PWA (Progressive Web App) I', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-09-26 10:10-12:10) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-26', '2026-10-05T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Muhammad Arif Maulana, Darren Nathanael Melakha', 'AUTO_JADWAL'),
('LAPRAK-PPB-M5', 'PPB-M5', 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 5: PWA (Progressive Web App) II', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-10-03 13:00-15:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'SEDANG_DIKERJAKAN', '2026-10-03', '2026-10-12T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Sekar Bestari Nindita Yasmin, Zulfa Salsabila', 'AUTO_JADWAL'),
('LAPRAK-PPB-M6', 'PPB-M6', 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 6: React Native', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-10-24 13:00-15:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-10-24', '2026-11-02T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Naufal Labib Nugroho, Gavrila Samana Ahmad', 'AUTO_JADWAL'),

-- PROGDAS (Modul 1..8, batas ACC laporan 10 hari)
('LAPRAK-PROGDAS-M1', 'PROGDAS-M1', 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 1: Variabel, Tipe Data, dan Array', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-09-04 08:30-10:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari (7 hari AC + 3 hari ACC/responsi).', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-04', '2026-09-14T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Adriel Christoper Widya, Ravly Bonus Ramdhani', 'AUTO_JADWAL'),
('LAPRAK-PROGDAS-M2', 'PROGDAS-M2', 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 2: Pengkondisian', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-09-11 08:30-10:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-11', '2026-09-21T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Clara Mela Pristina, Rafsanjani Raffa Syahzidan', 'AUTO_JADWAL'),
('LAPRAK-PROGDAS-M3', 'PROGDAS-M3', 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 3: Perulangan', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-09-18 10:00-11:30) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-18', '2026-09-28T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Diaz Ridho Yuristianto, Radhitya Kurnia Asmara', 'AUTO_JADWAL'),
('LAPRAK-PROGDAS-M4', 'PROGDAS-M4', 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 4: Function dan Method', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-09-25 10:00-11:30) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-25', '2026-10-05T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Lanjar Setiawan, Habib Mukhlis Triatmojo', 'AUTO_JADWAL'),
('LAPRAK-PROGDAS-M5', 'PROGDAS-M5', 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 5: Object Oriented Programming I', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-10-02 13:00-14:30) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-10-02', '2026-10-12T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Daniel Alfatha Cameron Prayudia, Massea Kresna Aravena Putra Febrianto', 'AUTO_JADWAL'),
('LAPRAK-PROGDAS-M6', 'PROGDAS-M6', 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 6: Object Oriented Programming II', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-10-23 13:00-14:30) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'SEDANG_DIKERJAKAN', '2026-10-23', '2026-11-02T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Fransiskus F. Sinaga, Muhammad Yusuf Sintara', 'AUTO_JADWAL'),
('LAPRAK-PROGDAS-M7', 'PROGDAS-M7', 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 7: Struktur Data Stack dan Queue', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-10-30 14:30-16:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-10-30', '2026-11-09T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Safira Zahra Asshifa, Rakyan Bhumi Nagari', 'AUTO_JADWAL'),
('LAPRAK-PROGDAS-M8', 'PROGDAS-M8', 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 8: GUI Programming', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-11-06 14:30-16:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-11-06', '2026-11-16T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Muhamad Salimul Qolbi, Najma Qurratu''aini', 'AUTO_JADWAL'),

-- Tugas Tambahan / Pre-Lab / Tugas Akhir sesuai SOP
('TP-ELDAS-M7', NULL, 'ELDAS', 'Praktikum Elektronika Dasar', 'Tugas Pendahuluan Modul 7: Relay dan Half-Adder, Full-Adder', 'Dikerjakan individu dan dikumpulkan berkelompok format PDF sebelum praktikum dimulai (Times New Roman 12pt, spasi 1.5, margin 4-4-3-3).', 'PRE_LAB', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-10-31', '2026-10-31T08:59:59+07:00', 'Lab. Sistem Tertanam dan Robotika', 'Cielo Reksana Jaya, Farrel Adhi Pratama', 'MANUAL'),
('TA-PPB', NULL, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Tugas Akhir PPB: Aplikasi Perangkat Bergerak Terintegrasi API', 'Menerapkan seluruh materi PPB (API, Android/Flutter/PWA/React Native) dalam bentuk aplikasi yang diperagakan ke asisten/dosen pengampu.', 'PROJECT', 'MENDESAK', 'SEDANG_DIKERJAKAN', NULL, '2026-12-12T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Rafael Ardiansyah', 'MANUAL'),
('TA-PROGDAS', NULL, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Makalah & Video Demonstrasi Tugas Akhir ProgDas', 'Pembuatan makalah Tugas Akhir serta upload video demonstrasi aplikasi ke YouTube untuk penilaian dosen pengampu.', 'PROJECT', 'TINGGI', 'SELESAI', NULL, '2026-11-22T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Fransiskus F. Sinaga', 'MANUAL')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pengumpulan_tugas (
    id, tugas_id, nim, nama_mahasiswa, link_berkas, catatan, status_review, nilai, komentar_asisten
) VALUES
(
    'KUMPUL-001',
    'LAPRAK-PPB-M1',
    '21120124130044',
    'Kayla Radhiya Putri Ghaisani',
    'https://drive.google.com/drive/folders/ppb-modul-1-api-kelompok8',
    'Laporan Modul 1 API telah diunggah dan lolos asistensi.',
    'DITERIMA',
    95.00,
    'Implementasi REST API rapi dan sesuai format SOP Lab RPL.'
),
(
    'KUMPUL-002',
    'LAPRAK-PROGDAS-M4',
    '21120124130076',
    'Amanda Lalita Tri Gunawan',
    'https://drive.google.com/drive/folders/progdas-modul-4-function',
    'Laporan Modul 4 Function dan Method beserta source code.',
    'DITERIMA',
    94.00,
    'Modularisasi fungsi baik, format laporan lengkap.'
)
ON CONFLICT (id) DO NOTHING;

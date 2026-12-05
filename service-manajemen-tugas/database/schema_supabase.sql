-- ============================================================================
-- SCHEMA DATABASE CLOUD (SUPABASE / POSTGRESQL)
-- Service 2: Manajemen Tugas Praktikum Mahasiswa (service-manajemen-tugas)
-- Data disesuaikan dengan 3 SOP Praktikum Departemen Teknik Komputer UNDIP 2026:
--   1. SOP Praktikum Elektronika Dasar 2026 (ELDAS - Batas ACC 9 Hari)
--   2. SOP Praktikum Pemrograman Perangkat Bergerak 2026 (PPB - Batas ACC 9 Hari)
--   3. SOP Praktikum Pemrograman Dasar 2026 (PROGDAS - Batas ACC 10 Hari)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABEL UTAMA: tugas_praktikum
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tugas_praktikum (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    jadwal_id INTEGER NULL,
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
-- 6. SEED DATA AWAL SESUAI 3 SOP PRAKTIKUM 2026 (jadwal_id 1..21 + MANUAL)
-- ============================================================================
INSERT INTO public.tugas_praktikum (
    id, jadwal_id, kode_mk, nama_mk, judul_tugas, deskripsi,
    kategori, prioritas, status, tanggal_praktikum, deadline,
    ruang_lab, asisten_lab, sumber
) VALUES
-- ELDAS (Modul 1..7, batas ACC laporan 9 hari)
('11111111-1111-4111-8111-111111111101', 1, 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 1: Pengenalan Simulator EasyEDA, Hukum Ohm, dan Kirchoff', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-09-05 09:00-10:30) di Ruang Dexlite R.408. Batas ACC laporan 9 hari (7 hari AC + 2 hari ACC/responsi).', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-05', '2026-09-14T23:59:59+07:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Farrel Alfat''han, Arga Mulyana Saputra', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111102', 2, 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 2: Rangkaian Pembagi Arus, Tegangan, serta Transformasi Delta Star', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-09-12 09:00-10:30) di Ruang Dexlite R.408. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-12', '2026-09-21T23:59:59+07:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Wan Azka Khairi Muhammad, Reizal Haidar Akmal', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111103', 3, 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 3: Daya, Kapasitor, Induktor', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-09-19 10:40-12:10) di Ruang Dexlite R.408. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-19', '2026-09-28T23:59:59+07:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Anisa Anastasya, Yasmin Haniyya', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111104', 4, 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 4: Rangkaian Penyearah', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-09-26 10:40-12:10) di Ruang Dexlite R.408. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-26', '2026-10-05T23:59:59+07:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Rhea Alya Khaerunnisa, Sharon Tabitha Santoso', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111105', 5, 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 5: Transistor Bipolar', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-10-03 13:00-14:30) di Ruang Dexlite R.408. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-10-03', '2026-10-12T23:59:59+07:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Gyda Marva Adriono, Muhammad Faris Revansyah', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111106', 6, 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 6: Dioda Transistor Logic dan Transistor-Transistor Logic', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-10-24 13:00-14:30) di Ruang Dexlite R.408. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'SEDANG_DIKERJAKAN', '2026-10-24', '2026-11-02T23:59:59+07:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Erghy Refasya Daniella Putra, Lanjar Setiawan', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111107', 7, 'ELDAS', 'Praktikum Elektronika Dasar', 'Laporan Praktikum Modul 7: Relay dan Half-Adder, Full-Adder', 'Tugas otomatis dari jadwal Praktikum Elektronika Dasar (Sabtu, 2026-10-31 09:00-10:30) di Ruang Dexlite R.408. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-10-31', '2026-11-09T23:59:59+07:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Cielo Reksana Jaya, Farrel Adhi Pratama', 'AUTO_JADWAL'),

-- PPB (Modul 1..6, batas ACC laporan 9 hari)
('11111111-1111-4111-8111-111111111108', 8, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 1: Application Programming Interface (API)', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-09-05 08:00-10:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'SELESAI', '2026-09-05', '2026-09-14T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Rafael Ardiansyah, Syafik Barda', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111109', 9, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 2: Android Studio', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-09-12 08:00-10:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-12', '2026-09-21T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Gibson Lasoni Gea, Celino Matande Wardana', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111110', 10, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 3: Flutter', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-09-19 10:10-12:10) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-19', '2026-09-28T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Fadia Nur Fatimah, Rayvan Bayu Abhinowo', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111111', 11, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 4: PWA (Progressive Web App) I', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-09-26 10:10-12:10) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-26', '2026-10-05T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Muhammad Arif Maulana, Darren Nathanael Melakha', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111112', 12, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 5: PWA (Progressive Web App) II', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-10-03 13:00-15:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'SEDANG_DIKERJAKAN', '2026-10-03', '2026-10-12T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Sekar Bestari Nindita Yasmin, Zulfa Salsabila', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111113', 13, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Laporan Praktikum Modul 6: React Native', 'Tugas otomatis dari jadwal Praktikum PPB (Sabtu, 2026-10-24 13:00-15:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 9 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-10-24', '2026-11-02T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Naufal Labib Nugroho, Gavrila Samana Ahmad', 'AUTO_JADWAL'),

-- PROGDAS (Modul 1..8, batas ACC laporan 10 hari)
('11111111-1111-4111-8111-111111111114', 14, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 1: Variabel, Tipe Data, dan Array', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-09-04 08:30-10:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari (7 hari AC + 3 hari ACC/responsi).', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-04', '2026-09-14T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Adriel Christoper Widya, Ravly Bonus Ramdhani', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111115', 15, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 2: Pengkondisian', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-09-11 08:30-10:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-11', '2026-09-21T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Clara Mela Pristina, Rafsanjani Raffa Syahzidan', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111116', 16, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 3: Perulangan', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-09-18 10:00-11:30) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-18', '2026-09-28T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Diaz Ridho Yuristianto, Radhitya Kurnia Asmara', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111117', 17, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 4: Function dan Method', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-09-25 10:00-11:30) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-09-25', '2026-10-05T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Lanjar Setiawan, Habib Mukhlis Triatmojo', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111118', 18, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 5: Object Oriented Programming I', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-10-02 13:00-14:30) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'SEDANG', 'SELESAI', '2026-10-02', '2026-10-12T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Daniel Alfatha Cameron Prayudia, Massea Kresna Aravena Putra Febrianto', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111119', 19, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 6: Object Oriented Programming II', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-10-23 13:00-14:30) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'SEDANG_DIKERJAKAN', '2026-10-23', '2026-11-02T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Fransiskus F. Sinaga, Muhammad Yusuf Sintara', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111120', 20, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 7: Struktur Data Stack dan Queue', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-10-30 14:30-16:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-10-30', '2026-11-09T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Safira Zahra Asshifa, Rakyan Bhumi Nagari', 'AUTO_JADWAL'),
('11111111-1111-4111-8111-111111111121', 21, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Laporan Praktikum Modul 8: GUI Programming', 'Tugas otomatis dari jadwal Praktikum ProgDas (Jumat, 2026-11-06 14:30-16:00) di Lab. Rekayasa Perangkat Lunak. Batas ACC laporan 10 hari.', 'LAPORAN_PRAKTIKUM', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-11-06', '2026-11-16T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Muhamad Salimul Qolbi, Najma Qurratu''aini', 'AUTO_JADWAL'),

-- Tugas Tambahan / Pre-Lab / Tugas Akhir sesuai SOP
('11111111-1111-4111-8111-111111111122', NULL, 'ELDAS', 'Praktikum Elektronika Dasar', 'Tugas Pendahuluan Modul 7: Relay dan Half-Adder, Full-Adder', 'Dikerjakan individu dan dikumpulkan berkelompok format PDF sebelum praktikum dimulai (Times New Roman 12pt, spasi 1.5, margin 4-4-3-3).', 'PRE_LAB', 'TINGGI', 'BELUM_DIKERJAKAN', '2026-10-31', '2026-10-31T08:59:59+07:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Cielo Reksana Jaya, Farrel Adhi Pratama', 'MANUAL'),
('11111111-1111-4111-8111-111111111123', NULL, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 'Tugas Akhir PPB: Aplikasi Perangkat Bergerak Terintegrasi API', 'Menerapkan seluruh materi PPB (API, Android/Flutter/PWA/React Native) dalam bentuk aplikasi yang diperagakan ke asisten/dosen pengampu.', 'PROJECT', 'MENDESAK', 'SEDANG_DIKERJAKAN', NULL, '2026-12-12T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Rafael Ardiansyah', 'MANUAL'),
('11111111-1111-4111-8111-111111111124', NULL, 'PROGDAS', 'Praktikum Pemrograman Dasar', 'Makalah & Video Demonstrasi Tugas Akhir ProgDas', 'Pembuatan makalah Tugas Akhir serta upload video demonstrasi aplikasi ke YouTube untuk penilaian dosen pengampu.', 'PROJECT', 'TINGGI', 'SELESAI', NULL, '2026-11-22T23:59:59+07:00', 'Lab. Rekayasa Perangkat Lunak', 'Fransiskus F. Sinaga', 'MANUAL')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pengumpulan_tugas (
    id, tugas_id, nim, nama_mahasiswa, link_berkas, catatan, status_review, nilai, komentar_asisten
) VALUES
(
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111108',
    '21120124130044',
    'Kayla Radhiya Putri Ghaisani',
    'https://drive.google.com/drive/folders/ppb-modul-1-api-kelompok8',
    'Laporan Modul 1 API telah diunggah dan lolos asistensi.',
    'DITERIMA',
    95.00,
    'Implementasi REST API rapi dan sesuai format SOP Lab RPL.'
),
(
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111117',
    '21120124130076',
    'Amanda Lalita Tri Gunawan',
    'https://drive.google.com/drive/folders/progdas-modul-4-function',
    'Laporan Modul 4 Function dan Method beserta source code.',
    'DITERIMA',
    94.00,
    'Modularisasi fungsi baik, format laporan lengkap.'
)
ON CONFLICT (id) DO NOTHING;

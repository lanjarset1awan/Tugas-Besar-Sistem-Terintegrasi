-- ============================================================================
-- SCHEMA DATABASE LOKAL (MySQL / MariaDB XAMPP)
-- Service 1: Penjadwalan Praktikum Mahasiswa (service-jadwal-praktikum)
-- Data disesuaikan dengan 3 SOP Praktikum Departemen Teknik Komputer UNDIP 2026:
--   1. SOP Praktikum Elektronika Dasar 2026 (ELDAS)
--   2. SOP Praktikum Pemrograman Perangkat Bergerak 2026 (PPB)
--   3. SOP Praktikum Pemrograman Dasar 2026 (PROGDAS)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `db_jadwal_praktikum`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `db_jadwal_praktikum`;

-- ============================================================================
-- 1. TABEL MASTER: mata_kuliah
-- ============================================================================
CREATE TABLE IF NOT EXISTS `mata_kuliah` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `kode_mk` VARCHAR(20) NOT NULL,
  `nama_mk` VARCHAR(120) NOT NULL,
  `sks` TINYINT NOT NULL DEFAULT 1,
  `semester` TINYINT NOT NULL DEFAULT 5,
  `dosen_pengampu` VARCHAR(160) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mata_kuliah_kode` (`kode_mk`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. TABEL UTAMA: jadwal_praktikum
-- ============================================================================
CREATE TABLE IF NOT EXISTS `jadwal_praktikum` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `mata_kuliah_id` INT NOT NULL,
  `modul_ke` INT NOT NULL DEFAULT 1,
  `judul_pertemuan` VARCHAR(180) NOT NULL,
  `topik` TEXT NULL,
  `hari` ENUM('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu') NOT NULL,
  `tanggal_praktikum` DATE NOT NULL,
  `jam_mulai` TIME NOT NULL,
  `jam_selesai` TIME NOT NULL,
  `ruang_lab` VARCHAR(100) NOT NULL,
  `asisten_lab` VARCHAR(160) NOT NULL,
  `kelas` VARCHAR(30) NOT NULL DEFAULT 'Shift 1',
  `kuota` INT NOT NULL DEFAULT 30,
  `status` ENUM('TERJADWAL', 'BERLANGSUNG', 'SELESAI', 'DIBATALKAN') NOT NULL DEFAULT 'TERJADWAL',
  `auto_create_tugas` TINYINT(1) NOT NULL DEFAULT 1,
  `deadline_tugas_hari` INT NOT NULL DEFAULT 9,
  `cloud_tugas_id` VARCHAR(64) NULL,
  `cloud_tugas_status` VARCHAR(40) NULL,
  `sync_status` ENUM('PENDING', 'SYNCED', 'FAILED', 'SKIPPED') NOT NULL DEFAULT 'PENDING',
  `last_sync_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_jadwal_mk` (`mata_kuliah_id`),
  KEY `idx_jadwal_tanggal` (`tanggal_praktikum`),
  KEY `idx_jadwal_sync_status` (`sync_status`),
  CONSTRAINT `fk_jadwal_mata_kuliah`
    FOREIGN KEY (`mata_kuliah_id`) REFERENCES `mata_kuliah` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. TABEL AUDIT INTEGRASI: log_sinkronisasi
-- ============================================================================
CREATE TABLE IF NOT EXISTS `log_sinkronisasi` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `jadwal_id` INT NULL,
  `http_method` ENUM('GET', 'POST', 'PUT', 'DELETE') NOT NULL,
  `target_url` VARCHAR(255) NOT NULL,
  `request_payload` LONGTEXT NULL,
  `response_status` INT NULL,
  `response_body` LONGTEXT NULL,
  `latency_ms` INT NULL,
  `status` ENUM('SUCCESS', 'FAILED') NOT NULL,
  `error_message` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_log_jadwal_id` (`jadwal_id`),
  KEY `idx_log_method` (`http_method`),
  KEY `idx_log_created` (`created_at`),
  CONSTRAINT `fk_log_jadwal`
    FOREIGN KEY (`jadwal_id`) REFERENCES `jadwal_praktikum` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. VIEW GABUNGAN: v_jadwal_lengkap
-- ============================================================================
CREATE OR REPLACE VIEW `v_jadwal_lengkap` AS
SELECT
  j.*,
  m.kode_mk,
  m.nama_mk,
  m.sks,
  m.semester,
  m.dosen_pengampu
FROM `jadwal_praktikum` j
INNER JOIN `mata_kuliah` m ON m.id = j.mata_kuliah_id;

-- ============================================================================
-- 5. SEED DATA AWAL SESUAI 3 SOP PRAKTIKUM 2026
-- ============================================================================
INSERT IGNORE INTO `mata_kuliah` (`id`, `kode_mk`, `nama_mk`, `sks`, `semester`, `dosen_pengampu`) VALUES
(1, 'ELDAS', 'Praktikum Elektronika Dasar', 1, 3, 'Erwin Adriono, S.T., M.T.'),
(2, 'PPB', 'Praktikum Pemrograman Perangkat Bergerak', 1, 5, 'Eko Didik Widianto, S.T., M.T.'),
(3, 'PROGDAS', 'Praktikum Pemrograman Dasar', 1, 1, 'Rinta Kridalukmana, S.Kom., M.T., Ph.D. & Ilmam Fauzi Hashbil Alim, S.T., M.Kom.');

INSERT IGNORE INTO `jadwal_praktikum` (
  `id`, `mata_kuliah_id`, `modul_ke`, `judul_pertemuan`, `topik`, `hari`,
  `tanggal_praktikum`, `jam_mulai`, `jam_selesai`, `ruang_lab`, `asisten_lab`,
  `kelas`, `kuota`, `status`, `auto_create_tugas`, `deadline_tugas_hari`,
  `cloud_tugas_id`, `cloud_tugas_status`, `sync_status`, `last_sync_at`
) VALUES
-- Praktikum Elektronika Dasar 2026 (Batas ACC Laporan: 9 Hari, Ruang Dexlite R.408)
(1, 1, 1, 'Pengenalan Simulator EasyEDA, Hukum Ohm, dan Kirchoff', 'Simulasi rangkaian dasar menggunakan EasyEDA serta pembuktian Hukum Ohm dan Kirchoff (Shift 1).', 'Sabtu', '2026-09-05', '09:00:00', '10:30:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Farrel Alfat''han, Arga Mulyana Saputra', 'Shift 1', 30, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111101', 'SELESAI', 'SYNCED', NOW()),
(2, 1, 2, 'Rangkaian Pembagi Arus, Tegangan, serta Transformasi Delta Star', 'Analisis pembagi arus/tegangan dan transformasi rangkaian Delta-Star.', 'Sabtu', '2026-09-12', '09:00:00', '10:30:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Wan Azka Khairi Muhammad, Reizal Haidar Akmal', 'Shift 1', 30, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111102', 'SELESAI', 'SYNCED', NOW()),
(3, 1, 3, 'Daya, Kapasitor, Induktor', 'Pengukuran daya listrik dan karakteristik pengisian-pengosongan kapasitor serta induktor.', 'Sabtu', '2026-09-19', '10:40:00', '12:10:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Anisa Anastasya, Yasmin Haniyya', 'Shift 2', 30, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111103', 'SELESAI', 'SYNCED', NOW()),
(4, 1, 4, 'Rangkaian Penyearah', 'Implementasi penyearah setengah gelombang dan gelombang penuh menggunakan dioda.', 'Sabtu', '2026-09-26', '10:40:00', '12:10:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Rhea Alya Khaerunnisa, Sharon Tabitha Santoso', 'Shift 2', 30, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111104', 'SELESAI', 'SYNCED', NOW()),
(5, 1, 5, 'Transistor Bipolar', 'Karakteristik transistor BJT sebagai saklar dan penguat sinyal.', 'Sabtu', '2026-10-03', '13:00:00', '14:30:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Gyda Marva Adriono, Muhammad Faris Revansyah', 'Shift 3', 30, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111105', 'SELESAI', 'SYNCED', NOW()),
(6, 1, 6, 'Dioda Transistor Logic dan Transistor-Transistor Logic', 'Perancangan gerbang logika berbasis DTL dan TTL.', 'Sabtu', '2026-10-24', '13:00:00', '14:30:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Erghy Refasya Daniella Putra, Lanjar Setiawan', 'Shift 3', 30, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111106', 'SEDANG_DIKERJAKAN', 'SYNCED', NOW()),
(7, 1, 7, 'Relay dan Half-Adder, Full-Adder', 'Rangkaian pengendali relay serta penjumlah biner Half-Adder dan Full-Adder.', 'Sabtu', '2026-10-31', '09:00:00', '10:30:00', 'Ruang Dexlite R.408 (Lab. Sistem Tertanam dan Robotika)', 'Cielo Reksana Jaya, Farrel Adhi Pratama', 'Shift 1', 30, 'TERJADWAL', 1, 9, '11111111-1111-4111-8111-111111111107', 'BELUM_DIKERJAKAN', 'SYNCED', NOW()),

-- Praktikum Pemrograman Perangkat Bergerak 2026 (Batas ACC Laporan: 9 Hari, Lab. RPL)
(8, 2, 1, 'Application Programming Interface (API)', 'Perancangan dan konsumsi REST API pada aplikasi perangkat bergerak.', 'Sabtu', '2026-09-05', '08:00:00', '10:00:00', 'Lab. Rekayasa Perangkat Lunak', 'Rafael Ardiansyah, Syafik Barda', 'Shift 1', 32, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111108', 'SELESAI', 'SYNCED', NOW()),
(9, 2, 2, 'Android Studio', 'Pengembangan aplikasi Android native menggunakan Android Studio.', 'Sabtu', '2026-09-12', '08:00:00', '10:00:00', 'Lab. Rekayasa Perangkat Lunak', 'Gibson Lasoni Gea, Celino Matande Wardana', 'Shift 1', 32, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111109', 'SELESAI', 'SYNCED', NOW()),
(10, 2, 3, 'Flutter', 'Pembangunan antarmuka lintas platform dan state management menggunakan Flutter.', 'Sabtu', '2026-09-19', '10:10:00', '12:10:00', 'Lab. Rekayasa Perangkat Lunak', 'Fadia Nur Fatimah, Rayvan Bayu Abhinowo', 'Shift 2', 32, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111110', 'SELESAI', 'SYNCED', NOW()),
(11, 2, 4, 'PWA (Progressive Web App) I', 'Implementasi Web App Manifest, Service Worker, dan konsep offline-first.', 'Sabtu', '2026-09-26', '10:10:00', '12:10:00', 'Lab. Rekayasa Perangkat Lunak', 'Muhammad Arif Maulana, Darren Nathanael Melakha', 'Shift 2', 32, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111111', 'SELESAI', 'SYNCED', NOW()),
(12, 2, 5, 'PWA (Progressive Web App) II', 'Caching lanjutan, push notification, dan integrasi API pada Progressive Web App.', 'Sabtu', '2026-10-03', '13:00:00', '15:00:00', 'Lab. Rekayasa Perangkat Lunak', 'Sekar Bestari Nindita Yasmin, Zulfa Salsabila', 'Shift 3', 32, 'SELESAI', 1, 9, '11111111-1111-4111-8111-111111111112', 'SEDANG_DIKERJAKAN', 'SYNCED', NOW()),
(13, 2, 6, 'React Native', 'Pengembangan aplikasi mobile hybrid berbasis React Native dan konsumsi REST API.', 'Sabtu', '2026-10-24', '13:00:00', '15:00:00', 'Lab. Rekayasa Perangkat Lunak', 'Naufal Labib Nugroho, Gavrila Samana Ahmad', 'Shift 3', 32, 'TERJADWAL', 1, 9, '11111111-1111-4111-8111-111111111113', 'BELUM_DIKERJAKAN', 'SYNCED', NOW()),

-- Praktikum Pemrograman Dasar 2026 (Batas ACC Laporan: 10 Hari, Lab. RPL)
(14, 3, 1, 'Variabel, Tipe Data, dan Array', 'Deklarasi variabel, tipe data primitif, dan struktur array dasar.', 'Jumat', '2026-09-04', '08:30:00', '10:00:00', 'Lab. Rekayasa Perangkat Lunak', 'Adriel Christoper Widya, Ravly Bonus Ramdhani', 'Shift 1', 32, 'SELESAI', 1, 10, '11111111-1111-4111-8111-111111111114', 'SELESAI', 'SYNCED', NOW()),
(15, 3, 2, 'Pengkondisian', 'Implementasi percabangan if-else, nested if, dan switch-case.', 'Jumat', '2026-09-11', '08:30:00', '10:00:00', 'Lab. Rekayasa Perangkat Lunak', 'Clara Mela Pristina, Rafsanjani Raffa Syahzidan', 'Shift 1', 32, 'SELESAI', 1, 10, '11111111-1111-4111-8111-111111111115', 'SELESAI', 'SYNCED', NOW()),
(16, 3, 3, 'Perulangan', 'Penggunaan perulangan for, while, dan do-while dalam pemecahan masalah.', 'Jumat', '2026-09-18', '10:00:00', '11:30:00', 'Lab. Rekayasa Perangkat Lunak', 'Diaz Ridho Yuristianto, Radhitya Kurnia Asmara', 'Shift 2', 32, 'SELESAI', 1, 10, '11111111-1111-4111-8111-111111111116', 'SELESAI', 'SYNCED', NOW()),
(17, 3, 4, 'Function dan Method', 'Modularisasi program menggunakan fungsi, parameter, dan method.', 'Jumat', '2026-09-25', '10:00:00', '11:30:00', 'Lab. Rekayasa Perangkat Lunak', 'Lanjar Setiawan, Habib Mukhlis Triatmojo', 'Shift 2', 32, 'SELESAI', 1, 10, '11111111-1111-4111-8111-111111111117', 'SELESAI', 'SYNCED', NOW()),
(18, 3, 5, 'Object Oriented Programming I', 'Pengenalan class, object, constructor, dan encapsulation.', 'Jumat', '2026-10-02', '13:00:00', '14:30:00', 'Lab. Rekayasa Perangkat Lunak', 'Daniel Alfatha Cameron Prayudia, Massea Kresna Aravena Putra Febrianto', 'Shift 3', 32, 'SELESAI', 1, 10, '11111111-1111-4111-8111-111111111118', 'SELESAI', 'SYNCED', NOW()),
(19, 3, 6, 'Object Oriented Programming II', 'Penerapan inheritance, polymorphism, dan abstraction.', 'Jumat', '2026-10-23', '13:00:00', '14:30:00', 'Lab. Rekayasa Perangkat Lunak', 'Fransiskus F. Sinaga, Muhammad Yusuf Sintara', 'Shift 3', 32, 'SELESAI', 1, 10, '11111111-1111-4111-8111-111111111119', 'SEDANG_DIKERJAKAN', 'SYNCED', NOW()),
(20, 3, 7, 'Struktur Data Stack dan Queue', 'Implementasi struktur data tumpukan (Stack) dan antrean (Queue).', 'Jumat', '2026-10-30', '14:30:00', '16:00:00', 'Lab. Rekayasa Perangkat Lunak', 'Safira Zahra Asshifa, Rakyan Bhumi Nagari', 'Shift 4', 32, 'TERJADWAL', 1, 10, '11111111-1111-4111-8111-111111111120', 'BELUM_DIKERJAKAN', 'SYNCED', NOW()),
(21, 3, 8, 'GUI Programming', 'Pembuatan antarmuka grafis desktop untuk aplikasi Pemrograman Dasar.', 'Jumat', '2026-11-06', '14:30:00', '16:00:00', 'Lab. Rekayasa Perangkat Lunak', 'Muhamad Salimul Qolbi, Najma Qurratu''aini', 'Shift 4', 32, 'TERJADWAL', 1, 10, '11111111-1111-4111-8111-111111111121', 'BELUM_DIKERJAKAN', 'SYNCED', NOW());

INSERT IGNORE INTO `log_sinkronisasi` (
  `id`, `jadwal_id`, `http_method`, `target_url`, `request_payload`,
  `response_status`, `response_body`, `latency_ms`, `status`, `error_message`
) VALUES
(
  1, 8, 'POST', 'https://tugas-besar-sistem-terintegrasi.vercel.app/api/tugas',
  '{"jadwal_id":8,"kode_mk":"PPB","judul_tugas":"Laporan Praktikum Modul 1: Application Programming Interface (API)"}',
  201, '{"success":true,"data":{"id":"11111111-1111-4111-8111-111111111108"}}',
  165, 'SUCCESS', NULL
),
(
  2, 17, 'POST', 'https://tugas-besar-sistem-terintegrasi.vercel.app/api/tugas',
  '{"jadwal_id":17,"kode_mk":"PROGDAS","judul_tugas":"Laporan Praktikum Modul 4: Function dan Method"}',
  201, '{"success":true,"data":{"id":"11111111-1111-4111-8111-111111111117"}}',
  152, 'SUCCESS', NULL
),
(
  3, 6, 'POST', 'https://tugas-besar-sistem-terintegrasi.vercel.app/api/tugas',
  '{"jadwal_id":6,"kode_mk":"ELDAS","judul_tugas":"Laporan Praktikum Modul 6: Dioda Transistor Logic dan Transistor-Transistor Logic"}',
  201, '{"success":true,"data":{"id":"11111111-1111-4111-8111-111111111106"}}',
  174, 'SUCCESS', NULL
);

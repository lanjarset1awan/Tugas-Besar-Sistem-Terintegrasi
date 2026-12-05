-- ============================================================================
-- SCHEMA DATABASE LOKAL (MySQL / MariaDB XAMPP)
-- Service 1: Penjadwalan Praktikum Mahasiswa (service-jadwal-praktikum)
-- Jalankan di phpMyAdmin (Import) atau MySQL CLI:
--   mysql -u root < database/schema_mysql.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `db_jadwal_praktikum`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `db_jadwal_praktikum`;

-- ============================================================================
-- 1. TABEL MASTER: mata_kuliah
-- Menyimpan daftar mata kuliah praktikum.
-- ============================================================================
CREATE TABLE IF NOT EXISTS `mata_kuliah` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `kode_mk` VARCHAR(20) NOT NULL,
  `nama_mk` VARCHAR(120) NOT NULL,
  `sks` TINYINT NOT NULL DEFAULT 1,
  `semester` TINYINT NOT NULL DEFAULT 5,
  `dosen_pengampu` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mata_kuliah_kode` (`kode_mk`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 2. TABEL UTAMA: jadwal_praktikum
-- Menyimpan jadwal praktikum & metadata sinkronisasi ke Cloud Service Tugas.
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
  `ruang_lab` VARCHAR(80) NOT NULL,
  `asisten_lab` VARCHAR(120) NOT NULL,
  `kelas` VARCHAR(20) NOT NULL DEFAULT 'A',
  `kuota` INT NOT NULL DEFAULT 30,
  `status` ENUM('TERJADWAL', 'BERLANGSUNG', 'SELESAI', 'DIBATALKAN') NOT NULL DEFAULT 'TERJADWAL',
  `auto_create_tugas` TINYINT(1) NOT NULL DEFAULT 1,
  `deadline_tugas_hari` INT NOT NULL DEFAULT 7,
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
-- Mencatat seluruh komunikasi HTTP REST API (GET, POST, PUT, DELETE) ke Cloud.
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
-- 5. SEED DATA AWAL
-- ============================================================================
INSERT IGNORE INTO `mata_kuliah` (`id`, `kode_mk`, `nama_mk`, `sks`, `semester`, `dosen_pengampu`) VALUES
(1, 'IF301', 'Sistem Terintegrasi', 3, 5, 'Dr. Hendra Kusuma, M.Kom'),
(2, 'IF302', 'Basis Data Lanjut', 3, 5, 'Ir. Dewi Lestari, M.T'),
(3, 'IF303', 'Pemrograman Web Modern', 3, 5, 'Fajar Nugroho, S.Kom, M.Cs');

INSERT IGNORE INTO `jadwal_praktikum` (
  `id`, `mata_kuliah_id`, `modul_ke`, `judul_pertemuan`, `topik`, `hari`,
  `tanggal_praktikum`, `jam_mulai`, `jam_selesai`, `ruang_lab`, `asisten_lab`,
  `kelas`, `kuota`, `status`, `auto_create_tugas`, `deadline_tugas_hari`,
  `cloud_tugas_id`, `cloud_tugas_status`, `sync_status`, `last_sync_at`
) VALUES
(
  1, 1, 1, 'Arsitektur REST API & JSON',
  'Perancangan endpoint RESTful CRUD dan pertukaran data antar-service.',
  'Senin', '2026-12-07', '08:00:00', '10:30:00',
  'Lab Komputasi Terpadu 1', 'Rizky Pratama, S.Kom',
  'A', 30, 'TERJADWAL', 1, 7,
  '11111111-1111-4111-8111-111111111101', 'SEDANG_DIKERJAKAN', 'SYNCED', NOW()
),
(
  2, 2, 2, 'Optimasi Query & Indexing PostgreSQL',
  'Analisis EXPLAIN ANALYZE dan implementasi B-Tree Index pada PostgreSQL.',
  'Selasa', '2026-12-08', '13:00:00', '15:30:00',
  'Lab Basis Data 2', 'Nadia Putri, S.T',
  'A', 28, 'TERJADWAL', 1, 7,
  '11111111-1111-4111-8111-111111111102', 'BELUM_DIKERJAKAN', 'SYNCED', NOW()
),
(
  3, 3, 3, 'Serverless Deployment di Vercel',
  'Konfigurasi Environment Variable dan Serverless Route Express.js di Vercel.',
  'Rabu', '2026-12-09', '10:00:00', '12:30:00',
  'Lab Rekayasa Perangkat Lunak', 'Bagas Santoso',
  'B', 32, 'SELESAI', 1, 7,
  '11111111-1111-4111-8111-111111111103', 'SELESAI', 'SYNCED', NOW()
);

INSERT IGNORE INTO `log_sinkronisasi` (
  `id`, `jadwal_id`, `http_method`, `target_url`, `request_payload`,
  `response_status`, `response_body`, `latency_ms`, `status`, `error_message`
) VALUES
(
  1, 1, 'POST', 'https://service-manajemen-tugas.vercel.app/api/tugas',
  '{"jadwal_id":1,"kode_mk":"IF301","judul_tugas":"Laporan Praktikum Modul 1: Arsitektur REST API & JSON"}',
  201, '{"success":true,"data":{"id":"11111111-1111-4111-8111-111111111101"}}',
  142, 'SUCCESS', NULL
),
(
  2, 2, 'POST', 'https://service-manajemen-tugas.vercel.app/api/tugas',
  '{"jadwal_id":2,"kode_mk":"IF302","judul_tugas":"Laporan Praktikum Modul 2: Optimasi Query & Indexing PostgreSQL"}',
  201, '{"success":true,"data":{"id":"11111111-1111-4111-8111-111111111102"}}',
  128, 'SUCCESS', NULL
);

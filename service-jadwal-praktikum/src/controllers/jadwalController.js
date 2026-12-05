const { getDbPool } = require('../config/database');
const env = require('../config/env');
const cloudTaskClient = require('../services/cloudTaskClient');

const VALID_HARI = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
];
const VALID_STATUS_JADWAL = ['TERJADWAL', 'BERLANGSUNG', 'SELESAI', 'DIBATALKAN'];
const INDO_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];
const JADWAL_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/;

function isValidJadwalId(val) {
  const trimmed = String(val || '').trim();
  return (
    trimmed.length >= 2 &&
    trimmed.length <= 40 &&
    JADWAL_ID_REGEX.test(trimmed) &&
    trimmed.toLowerCase() !== 'sync-all'
  );
}

function inferHariFromDate(dateStr) {
  const date = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return INDO_DAYS[date.getUTCDay()];
}

function computeDeadlineIso(tanggalPraktikum, offsetHari = 7) {
  const baseDate = new Date(`${tanggalPraktikum}T00:00:00Z`);
  if (Number.isNaN(baseDate.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + Number(offsetHari || 7));
    return `${fallback.toISOString().slice(0, 10)}T23:59:59+07:00`;
  }
  baseDate.setUTCDate(baseDate.getUTCDate() + Number(offsetHari || 7));
  return `${baseDate.toISOString().slice(0, 10)}T23:59:59+07:00`;
}

function safeJsonStringify(obj) {
  if (obj === null || obj === undefined) return null;
  try {
    const str = typeof obj === 'string' ? obj : JSON.stringify(obj);
    return str.length > 8000 ? `${str.slice(0, 8000)}...` : str;
  } catch {
    return null;
  }
}

async function recordSyncLog(db, jadwalId, httpResult) {
  try {
    await db.query(
      `INSERT INTO log_sinkronisasi
       (jadwal_id, http_method, target_url, request_payload, response_status, response_body, latency_ms, status, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        jadwalId || null,
        httpResult.method,
        httpResult.targetUrl,
        safeJsonStringify(httpResult.requestPayload),
        httpResult.status,
        safeJsonStringify(httpResult.data),
        httpResult.latencyMs,
        httpResult.ok ? 'SUCCESS' : 'FAILED',
        httpResult.error || null,
      ]
    );
  } catch (logErr) {
    console.error('[log_sinkronisasi] Gagal mencatat log:', logErr.message);
  }
}

function buildAutoTaskPayload(jadwalRow, bodyOverrides = {}) {
  const judulTugas =
    bodyOverrides.judul_tugas ||
    `Laporan Praktikum Modul ${jadwalRow.modul_ke}: ${jadwalRow.judul_pertemuan}`;

  const deskripsi =
    bodyOverrides.deskripsi ||
    `Tugas otomatis dari jadwal praktikum ${jadwalRow.nama_mk} (${jadwalRow.hari}, ${jadwalRow.tanggal_praktikum} ${String(jadwalRow.jam_mulai).slice(0, 5)}-${String(jadwalRow.jam_selesai).slice(0, 5)}) di ${jadwalRow.ruang_lab}. Topik: ${jadwalRow.topik || jadwalRow.judul_pertemuan}`;

  const deadline =
    bodyOverrides.deadline_tugas ||
    computeDeadlineIso(
      jadwalRow.tanggal_praktikum,
      jadwalRow.deadline_tugas_hari ?? 7
    );

  return {
    jadwal_id: jadwalRow.id,
    kode_mk: jadwalRow.kode_mk,
    nama_mk: jadwalRow.nama_mk,
    judul_tugas: judulTugas,
    deskripsi,
    kategori: bodyOverrides.kategori_tugas || 'LAPORAN_PRAKTIKUM',
    prioritas: bodyOverrides.prioritas_tugas || 'SEDANG',
    status:
      jadwalRow.status === 'DIBATALKAN'
        ? 'DIBATALKAN'
        : bodyOverrides.status_tugas || undefined,
    tanggal_praktikum: jadwalRow.tanggal_praktikum,
    deadline,
    ruang_lab: jadwalRow.ruang_lab,
    asisten_lab: jadwalRow.asisten_lab,
    sumber: 'AUTO_JADWAL',
  };
}

async function fetchFullJadwalById(db, id) {
  const [rows] = await db.query(
    `SELECT j.*, m.kode_mk, m.nama_mk, m.sks, m.semester, m.dosen_pengampu
     FROM jadwal_praktikum j
     INNER JOIN mata_kuliah m ON m.id = j.mata_kuliah_id
     WHERE j.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function resolveMataKuliah(db, body) {
  if (body.mata_kuliah_id) {
    const id = Number(body.mata_kuliah_id);
    const [rows] = await db.query('SELECT * FROM mata_kuliah WHERE id = ?', [
      id,
    ]);
    if (rows.length === 0) {
      const err = new Error(
        `mata_kuliah_id=${id} tidak ditemukan di database lokal.`
      );
      err.statusCode = 400;
      throw err;
    }
    return rows[0];
  }

  if (body.kode_mk && body.nama_mk) {
    const kode = String(body.kode_mk).trim().toUpperCase();
    const [existing] = await db.query(
      'SELECT * FROM mata_kuliah WHERE kode_mk = ?',
      [kode]
    );
    if (existing.length > 0) {
      return existing[0];
    }

    const [inserted] = await db.query(
      `INSERT INTO mata_kuliah (kode_mk, nama_mk, sks, semester, dosen_pengampu)
       VALUES (?, ?, ?, ?, ?)`,
      [
        kode,
        String(body.nama_mk).trim(),
        Number(body.sks || 3),
        Number(body.semester || 5),
        String(body.dosen_pengampu || 'Tim Dosen Praktikum').trim(),
      ]
    );
    return {
      id: inserted.insertId,
      kode_mk: kode,
      nama_mk: String(body.nama_mk).trim(),
    };
  }

  const err = new Error(
    'Sertakan mata_kuliah_id atau pasangan (kode_mk dan nama_mk).'
  );
  err.statusCode = 400;
  throw err;
}

async function generateJadwalId(db, kodeMk, modulKe, customId) {
  if (customId !== undefined && customId !== null && String(customId).trim() !== '') {
    const cleaned = String(customId).trim().toUpperCase();
    const [exists] = await db.query(
      'SELECT id FROM jadwal_praktikum WHERE id = ?',
      [cleaned]
    );
    if (exists.length > 0) {
      const err = new Error(`Jadwal praktikum dengan ID ${cleaned} sudah ada.`);
      err.statusCode = 409;
      throw err;
    }
    return cleaned;
  }

  const safeKode = String(kodeMk || 'JADWAL')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/^-|-$/g, '') || 'JADWAL';
  const baseId = `${safeKode}-M${Number(modulKe)}`;
  const [rows] = await db.query(
    'SELECT id FROM jadwal_praktikum WHERE id = ? OR id LIKE ?',
    [baseId, `${baseId}-%`]
  );
  const used = new Set((rows || []).map((r) => String(r.id).toUpperCase()));
  if (!used.has(baseId)) {
    return baseId;
  }
  let suffix = 2;
  while (used.has(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

async function listJadwal(req, res, next) {
  try {
    const db = getDbPool();
    const {
      mata_kuliah_id,
      kode_mk,
      hari,
      status,
      sync_status,
      include_tugas,
    } = req.query;

    const conditions = [];
    const params = [];

    if (mata_kuliah_id) {
      conditions.push('j.mata_kuliah_id = ?');
      params.push(Number(mata_kuliah_id));
    }
    if (kode_mk) {
      conditions.push('m.kode_mk = ?');
      params.push(String(kode_mk).trim().toUpperCase());
    }
    if (hari) {
      conditions.push('j.hari = ?');
      params.push(hari);
    }
    if (status) {
      conditions.push('j.status = ?');
      params.push(status);
    }
    if (sync_status) {
      conditions.push('j.sync_status = ?');
      params.push(sync_status);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await db.query(
      `SELECT j.*, m.kode_mk, m.nama_mk, m.sks, m.semester, m.dosen_pengampu
       FROM jadwal_praktikum j
       INNER JOIN mata_kuliah m ON m.id = j.mata_kuliah_id
       ${whereClause}
       ORDER BY j.tanggal_praktikum ASC, j.jam_mulai ASC`,
      params
    );

    let cloudFetchMeta = null;
    let data = rows;

    if (include_tugas === 'true') {
      const cloudRes = await cloudTaskClient.listCloudTasks({
        sumber: 'AUTO_JADWAL',
        limit: 200,
      });
      await recordSyncLog(db, null, cloudRes);

      if (cloudRes.ok && Array.isArray(cloudRes.data?.data)) {
        const taskMap = new Map();
        for (const t of cloudRes.data.data) {
          if (t.jadwal_id) taskMap.set(String(t.jadwal_id), t);
        }
        data = rows.map((row) => ({
          ...row,
          tugas_cloud: taskMap.get(String(row.id)) || null,
        }));
      }

      cloudFetchMeta = {
        attempted: true,
        ok: cloudRes.ok,
        status: cloudRes.status,
        latency_ms: cloudRes.latencyMs,
        error: cloudRes.error,
      };
    }

    return res.json({
      success: true,
      message: 'Daftar jadwal praktikum berhasil diambil dari MySQL lokal.',
      total: data.length,
      ...(cloudFetchMeta ? { integrasi_cloud: cloudFetchMeta } : {}),
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getJadwalById(req, res, next) {
  try {
    const id = String(req.params.id || '').trim();
    if (!isValidJadwalId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID jadwal tidak valid (contoh: PROGDAS-M1, ELDAS-M1, PPB-M1).',
      });
    }

    const db = getDbPool();
    const jadwal = await fetchFullJadwalById(db, id);
    if (!jadwal) {
      return res.status(404).json({
        success: false,
        message: `Jadwal praktikum dengan ID ${id} tidak ditemukan.`,
      });
    }

    let tugasCloud = null;
    let integrasiCloud = { attempted: false };

    if (req.query.include_tugas !== 'false') {
      const cloudRes = await cloudTaskClient.getCloudTaskByJadwal(id);
      await recordSyncLog(db, id, cloudRes);

      if (cloudRes.ok) {
        tugasCloud = cloudRes.data?.primary_task || null;
        if (tugasCloud) {
          await db.query(
            `UPDATE jadwal_praktikum
             SET cloud_tugas_id = ?, cloud_tugas_status = ?, sync_status = 'SYNCED', last_sync_at = NOW()
             WHERE id = ?`,
            [tugasCloud.id, tugasCloud.status, id]
          );
          jadwal.cloud_tugas_id = tugasCloud.id;
          jadwal.cloud_tugas_status = tugasCloud.status;
          jadwal.sync_status = 'SYNCED';
        }
      }

      integrasiCloud = {
        attempted: true,
        ok: cloudRes.ok,
        http_method: 'GET',
        target_url: cloudRes.targetUrl,
        status: cloudRes.status,
        latency_ms: cloudRes.latencyMs,
        error: cloudRes.error,
      };
    }

    return res.json({
      success: true,
      message: 'Detail jadwal praktikum berhasil diambil.',
      data: {
        ...jadwal,
        tugas_cloud: tugasCloud,
      },
      integrasi_cloud: integrasiCloud,
    });
  } catch (err) {
    return next(err);
  }
}

async function syncJadwalToCloud(db, jadwalRow, bodyOverrides = {}) {
  const taskPayload = buildAutoTaskPayload(jadwalRow, bodyOverrides);
  const cloudRes = await cloudTaskClient.createCloudTask(taskPayload);
  await recordSyncLog(db, jadwalRow.id, cloudRes);

  if (cloudRes.ok && cloudRes.data?.data?.id) {
    const createdTask = cloudRes.data.data;
    await db.query(
      `UPDATE jadwal_praktikum
       SET cloud_tugas_id = ?, cloud_tugas_status = ?, sync_status = 'SYNCED', last_sync_at = NOW()
       WHERE id = ?`,
      [createdTask.id, createdTask.status, jadwalRow.id]
    );
    return {
      synced: true,
      action: 'POST',
      status: cloudRes.status,
      latency_ms: cloudRes.latencyMs,
      tugas: createdTask,
    };
  }

  // Jika tugas sudah ada di Cloud (409 Conflict), lakukan rekonsiliasi ID
  if (cloudRes.status === 409 && cloudRes.data?.existing_tugas?.id) {
    const existingTask = cloudRes.data.existing_tugas;
    await db.query(
      `UPDATE jadwal_praktikum
       SET cloud_tugas_id = ?, cloud_tugas_status = ?, sync_status = 'SYNCED', last_sync_at = NOW()
       WHERE id = ?`,
      [existingTask.id, existingTask.status, jadwalRow.id]
    );
    return {
      synced: true,
      action: 'POST_RECONCILED',
      status: cloudRes.status,
      latency_ms: cloudRes.latencyMs,
      tugas: existingTask,
    };
  }

  await db.query(
    `UPDATE jadwal_praktikum SET sync_status = 'FAILED' WHERE id = ?`,
    [jadwalRow.id]
  );

  return {
    synced: false,
    action: 'POST',
    status: cloudRes.status,
    latency_ms: cloudRes.latencyMs,
    error: cloudRes.error,
    hint: 'Jadwal tersimpan di MySQL lokal. Jalankan POST /api/jadwal/:id/sync saat Cloud Service aktif.',
  };
}

async function createJadwal(req, res, next) {
  try {
    const {
      modul_ke = 1,
      judul_pertemuan,
      topik = null,
      hari,
      tanggal_praktikum,
      jam_mulai,
      jam_selesai,
      ruang_lab,
      asisten_lab,
      kelas = 'A',
      kuota = 30,
      status = 'TERJADWAL',
      auto_create_tugas = true,
      deadline_tugas_hari = 7,
    } = req.body;

    const errors = [];
    if (
      req.body.id !== undefined &&
      req.body.id !== null &&
      String(req.body.id).trim() !== '' &&
      !isValidJadwalId(req.body.id)
    ) {
      errors.push('id jadwal harus alfanumerik dengan "-" atau "_" (2-40 karakter)');
    }
    if (!Number.isInteger(Number(modul_ke)) || Number(modul_ke) <= 0) {
      errors.push('modul_ke harus berupa bilangan bulat positif');
    }
    if (!judul_pertemuan || String(judul_pertemuan).trim() === '') {
      errors.push('judul_pertemuan wajib diisi');
    }
    if (!tanggal_praktikum || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal_praktikum)) {
      errors.push('tanggal_praktikum wajib diisi dengan format YYYY-MM-DD');
    }
    if (!jam_mulai) errors.push('jam_mulai wajib diisi (contoh: 08:00:00)');
    if (!jam_selesai) errors.push('jam_selesai wajib diisi (contoh: 10:30:00)');
    if (!ruang_lab) errors.push('ruang_lab wajib diisi');
    if (!asisten_lab) errors.push('asisten_lab wajib diisi');
    if (status && !VALID_STATUS_JADWAL.includes(status)) {
      errors.push(
        `status harus salah satu dari: ${VALID_STATUS_JADWAL.join(', ')}`
      );
    }

    const resolvedHari = hari || inferHariFromDate(tanggal_praktikum);
    if (!resolvedHari || !VALID_HARI.includes(resolvedHari)) {
      errors.push(`hari harus salah satu dari: ${VALID_HARI.join(', ')}`);
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validasi jadwal praktikum gagal.',
        errors,
      });
    }

    const db = getDbPool();
    const mataKuliah = await resolveMataKuliah(db, req.body);
    const jadwalId = await generateJadwalId(
      db,
      mataKuliah.kode_mk,
      modul_ke,
      req.body.id
    );
    const shouldAutoCreate =
      auto_create_tugas !== false &&
      auto_create_tugas !== 0 &&
      auto_create_tugas !== 'false';

    await db.query(
      `INSERT INTO jadwal_praktikum (
        id, mata_kuliah_id, modul_ke, judul_pertemuan, topik, hari,
        tanggal_praktikum, jam_mulai, jam_selesai, ruang_lab, asisten_lab,
        kelas, kuota, status, auto_create_tugas, deadline_tugas_hari, sync_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        jadwalId,
        mataKuliah.id,
        Number(modul_ke),
        String(judul_pertemuan).trim(),
        topik ? String(topik).trim() : null,
        resolvedHari,
        tanggal_praktikum,
        jam_mulai,
        jam_selesai,
        String(ruang_lab).trim(),
        String(asisten_lab).trim(),
        String(kelas).trim(),
        Number(kuota),
        status,
        shouldAutoCreate ? 1 : 0,
        Number(deadline_tugas_hari),
        shouldAutoCreate ? 'PENDING' : 'SKIPPED',
      ]
    );

    let jadwal = await fetchFullJadwalById(db, jadwalId);
    let integrasiCloud = {
      synced: false,
      action: 'SKIPPED',
      reason: 'auto_create_tugas bernilai false',
    };

    if (shouldAutoCreate) {
      integrasiCloud = await syncJadwalToCloud(db, jadwal, req.body);
      jadwal = await fetchFullJadwalById(db, jadwalId);
    }

    return res.status(201).json({
      success: true,
      message: integrasiCloud.synced
        ? 'Jadwal praktikum berhasil dibuat di MySQL lokal dan tugas otomatis berhasil dibuat di Cloud Supabase!'
        : 'Jadwal praktikum berhasil disimpan di MySQL lokal.',
      data: jadwal,
      integrasi_cloud: integrasiCloud,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateJadwal(req, res, next) {
  try {
    const id = String(req.params.id || '').trim();
    if (!isValidJadwalId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID jadwal tidak valid (contoh: PROGDAS-M1, ELDAS-M1, PPB-M1).',
      });
    }

    const db = getDbPool();
    const existing = await fetchFullJadwalById(db, id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `Jadwal praktikum dengan ID ${id} tidak ditemukan.`,
      });
    }

    const allowed = [
      'mata_kuliah_id',
      'modul_ke',
      'judul_pertemuan',
      'topik',
      'hari',
      'tanggal_praktikum',
      'jam_mulai',
      'jam_selesai',
      'ruang_lab',
      'asisten_lab',
      'kelas',
      'kuota',
      'status',
      'auto_create_tugas',
      'deadline_tugas_hari',
    ];

    const fields = [];
    const values = [];

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        if (key === 'auto_create_tugas') {
          fields.push(`${key} = ?`);
          values.push(req.body[key] ? 1 : 0);
        } else {
          fields.push(`${key} = ?`);
          values.push(req.body[key]);
        }
      }
    }

    if (req.body.tanggal_praktikum && !req.body.hari) {
      const inferredHari = inferHariFromDate(req.body.tanggal_praktikum);
      if (inferredHari) {
        fields.push('hari = ?');
        values.push(inferredHari);
      }
    }

    if (fields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Tidak ada field yang dikirim untuk diperbarui.',
      });
    }

    values.push(id);
    await db.query(
      `UPDATE jadwal_praktikum SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    let updated = await fetchFullJadwalById(db, id);
    let integrasiCloud = { synced: false, action: 'SKIPPED' };

    if (updated.auto_create_tugas) {
      const syncPayload = buildAutoTaskPayload(updated, req.body);
      delete syncPayload.jadwal_id;
      delete syncPayload.sumber;
      if (syncPayload.status === undefined) {
        delete syncPayload.status;
      }

      const cloudRes = await cloudTaskClient.updateCloudTaskByJadwal(
        id,
        syncPayload
      );
      await recordSyncLog(db, id, cloudRes);

      if (cloudRes.ok && cloudRes.data?.data) {
        const syncedTask = cloudRes.data.data;
        await db.query(
          `UPDATE jadwal_praktikum
           SET cloud_tugas_id = ?, cloud_tugas_status = ?, sync_status = 'SYNCED', last_sync_at = NOW()
           WHERE id = ?`,
          [syncedTask.id, syncedTask.status, id]
        );
        integrasiCloud = {
          synced: true,
          action: 'PUT',
          status: cloudRes.status,
          latency_ms: cloudRes.latencyMs,
          tugas: syncedTask,
        };
      } else if (cloudRes.status === 404) {
        // Jika di Cloud belum ada tugasnya, otomatis buatkan lewat POST
        integrasiCloud = await syncJadwalToCloud(db, updated, req.body);
      } else {
        await db.query(
          `UPDATE jadwal_praktikum SET sync_status = 'FAILED' WHERE id = ?`,
          [id]
        );
        integrasiCloud = {
          synced: false,
          action: 'PUT',
          status: cloudRes.status,
          latency_ms: cloudRes.latencyMs,
          error: cloudRes.error,
        };
      }

      updated = await fetchFullJadwalById(db, id);
    }

    return res.json({
      success: true,
      message: integrasiCloud.synced
        ? 'Jadwal diperbarui di MySQL lokal dan tugas di Cloud ikut tersinkronisasi.'
        : 'Jadwal diperbarui di MySQL lokal.',
      data: updated,
      integrasi_cloud: integrasiCloud,
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteJadwal(req, res, next) {
  try {
    const id = String(req.params.id || '').trim();
    if (!isValidJadwalId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID jadwal tidak valid (contoh: PROGDAS-M1, ELDAS-M1, PPB-M1).',
      });
    }

    const db = getDbPool();
    const existing = await fetchFullJadwalById(db, id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: `Jadwal praktikum dengan ID ${id} tidak ditemukan.`,
      });
    }

    const keepTugas = req.query.keep_tugas === 'true';
    let integrasiCloud = { deleted: false, action: 'SKIPPED' };

    if (!keepTugas && (existing.auto_create_tugas || existing.cloud_tugas_id)) {
      let cloudRes = await cloudTaskClient.deleteCloudTaskByJadwal(id);
      await recordSyncLog(db, id, cloudRes);

      if (!cloudRes.ok && cloudRes.status === 404 && existing.cloud_tugas_id) {
        cloudRes = await cloudTaskClient.deleteCloudTaskById(
          existing.cloud_tugas_id
        );
        await recordSyncLog(db, id, cloudRes);
      }

      integrasiCloud = {
        deleted: cloudRes.ok,
        action: 'DELETE',
        status: cloudRes.status,
        latency_ms: cloudRes.latencyMs,
        error: cloudRes.error,
      };
    }

    await db.query('DELETE FROM jadwal_praktikum WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: integrasiCloud.deleted
        ? 'Jadwal lokal dan tugas terkait di Cloud berhasil dihapus.'
        : 'Jadwal praktikum berhasil dihapus dari MySQL lokal.',
      deleted_jadwal: existing,
      integrasi_cloud: integrasiCloud,
    });
  } catch (err) {
    return next(err);
  }
}

async function retrySyncJadwal(req, res, next) {
  try {
    const id = String(req.params.id || '').trim();
    if (!isValidJadwalId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID jadwal tidak valid (contoh: PROGDAS-M1, ELDAS-M1, PPB-M1).',
      });
    }

    const db = getDbPool();
    const jadwal = await fetchFullJadwalById(db, id);
    if (!jadwal) {
      return res.status(404).json({
        success: false,
        message: `Jadwal dengan ID ${id} tidak ditemukan.`,
      });
    }

    let integrasiCloud;
    if (jadwal.cloud_tugas_id) {
      const payload = buildAutoTaskPayload(jadwal);
      delete payload.jadwal_id;
      delete payload.sumber;
      if (payload.status === undefined) delete payload.status;

      const putRes = await cloudTaskClient.updateCloudTaskByJadwal(id, payload);
      await recordSyncLog(db, id, putRes);

      if (putRes.ok) {
        const syncedTask = putRes.data?.data;
        await db.query(
          `UPDATE jadwal_praktikum
           SET cloud_tugas_id = ?, cloud_tugas_status = ?, sync_status = 'SYNCED', last_sync_at = NOW()
           WHERE id = ?`,
          [syncedTask?.id || jadwal.cloud_tugas_id, syncedTask?.status || null, id]
        );
        integrasiCloud = {
          synced: true,
          action: 'PUT',
          status: putRes.status,
          latency_ms: putRes.latencyMs,
          tugas: syncedTask,
        };
      } else if (putRes.status === 404) {
        integrasiCloud = await syncJadwalToCloud(db, jadwal);
      } else {
        await db.query(
          `UPDATE jadwal_praktikum SET sync_status = 'FAILED' WHERE id = ?`,
          [id]
        );
        integrasiCloud = {
          synced: false,
          action: 'PUT',
          status: putRes.status,
          error: putRes.error,
        };
      }
    } else {
      integrasiCloud = await syncJadwalToCloud(db, jadwal);
    }

    const updated = await fetchFullJadwalById(db, id);
    return res.status(integrasiCloud.synced ? 200 : 502).json({
      success: integrasiCloud.synced,
      message: integrasiCloud.synced
        ? 'Sinkronisasi manual ke Cloud berhasil.'
        : 'Sinkronisasi ke Cloud gagal.',
      data: updated,
      integrasi_cloud: integrasiCloud,
    });
  } catch (err) {
    return next(err);
  }
}

async function syncAllPendingJadwal(req, res, next) {
  try {
    const db = getDbPool();
    const [pendingRows] = await db.query(
      `SELECT j.*, m.kode_mk, m.nama_mk, m.sks, m.semester, m.dosen_pengampu
       FROM jadwal_praktikum j
       INNER JOIN mata_kuliah m ON m.id = j.mata_kuliah_id
       WHERE j.auto_create_tugas = 1 AND j.sync_status IN ('PENDING', 'FAILED')`
    );

    const results = [];
    for (const row of pendingRows) {
      const outcome = await syncJadwalToCloud(db, row);
      results.push({ jadwal_id: row.id, ...outcome });
    }

    return res.json({
      success: true,
      message: `Proses sinkronisasi batch selesai untuk ${pendingRows.length} jadwal.`,
      total_processed: pendingRows.length,
      results,
    });
  } catch (err) {
    return next(err);
  }
}

async function receiveWebhookTugas(req, res, next) {
  try {
    const providedKey = req.headers['x-api-key'];
    if (env.webhookApiKey && providedKey !== env.webhookApiKey) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized webhook x-api-key.',
      });
    }

    const id = String(req.params.id || '').trim();
    if (!isValidJadwalId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID jadwal tidak valid.',
      });
    }
    const { cloud_tugas_id, status_tugas } = req.body;
    const db = getDbPool();

    const [result] = await db.query(
      `UPDATE jadwal_praktikum
       SET cloud_tugas_id = COALESCE(?, cloud_tugas_id),
           cloud_tugas_status = ?,
           last_sync_at = NOW()
       WHERE id = ?`,
      [cloud_tugas_id || null, status_tugas || null, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: `Jadwal ID ${id} tidak ditemukan.`,
      });
    }

    return res.json({
      success: true,
      message: 'Status tugas dari Cloud berhasil diterima melalui webhook.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listJadwal,
  getJadwalById,
  createJadwal,
  updateJadwal,
  deleteJadwal,
  retrySyncJadwal,
  syncAllPendingJadwal,
  receiveWebhookTugas,
};

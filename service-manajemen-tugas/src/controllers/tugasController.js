const { getSupabaseClient } = require('../config/supabase');
const {
  fetchLocalSchedule,
  notifyLocalScheduleTaskUpdate,
} = require('../services/localScheduleClient');

const VALID_KATEGORI = [
  'PRE_LAB',
  'LAPORAN_PRAKTIKUM',
  'POST_LAB',
  'PROJECT',
  'TUGAS_TAMBAHAN',
];
const VALID_PRIORITAS = ['RENDAH', 'SEDANG', 'TINGGI', 'MENDESAK'];
const VALID_STATUS = [
  'BELUM_DIKERJAKAN',
  'SEDANG_DIKERJAKAN',
  'SELESAI',
  'TERLAMBAT',
  'DIBATALKAN',
];
const VALID_SUMBER = ['AUTO_JADWAL', 'MANUAL'];

const TASK_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{1,59}$/;
const JADWAL_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/;

function isValidTaskId(val) {
  const trimmed = String(val || '').trim();
  return (
    TASK_ID_REGEX.test(trimmed) &&
    !['statistik', 'by-jadwal'].includes(trimmed.toLowerCase())
  );
}

function isValidJadwalId(val) {
  const trimmed = String(val || '').trim();
  return JADWAL_ID_REGEX.test(trimmed);
}

function sanitizeCode(raw, fallback = 'TUGAS') {
  return (
    String(raw || fallback)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '') || fallback
  );
}

async function generateTaskId(supabase, body, sumber, parsedJadwalId) {
  if (body.id !== undefined && body.id !== null && String(body.id).trim() !== '') {
    return String(body.id).trim().toUpperCase();
  }

  if (sumber === 'AUTO_JADWAL' && parsedJadwalId) {
    const cleanJadwal = parsedJadwalId.trim();
    return cleanJadwal.toUpperCase().startsWith('LAPRAK-')
      ? cleanJadwal
      : `LAPRAK-${cleanJadwal}`;
  }

  const kodeClean = sanitizeCode(body.kode_mk, 'TUGAS');
  const prefixMap = {
    PRE_LAB: `TP-${kodeClean}`,
    PROJECT: `TA-${kodeClean}`,
    POST_LAB: `POSTLAB-${kodeClean}`,
    LAPORAN_PRAKTIKUM: `LAPRAK-${kodeClean}`,
    TUGAS_TAMBAHAN: `TUGAS-${kodeClean}`,
  };
  const prefix = prefixMap[body.kategori] || `TUGAS-${kodeClean}`;

  const { data: existingRows } = await supabase
    .from('tugas_praktikum')
    .select('id')
    .ilike('id', `${prefix}%`);

  const used = new Set((existingRows || []).map((r) => String(r.id).toUpperCase()));
  if (body.modul_ke && Number.isInteger(Number(body.modul_ke)) && Number(body.modul_ke) > 0) {
    const modCandidate = `${prefix}-M${Number(body.modul_ke)}`;
    if (!used.has(modCandidate)) return modCandidate;
  }

  let seq = 1;
  while (used.has(`${prefix}-${seq}`)) {
    seq += 1;
  }
  return `${prefix}-${seq}`;
}

function enrichTaskMetadata(task) {
  if (!task) return task;
  const now = new Date();
  const deadlineDate = new Date(task.deadline);
  const isOverdue =
    !Number.isNaN(deadlineDate.getTime()) &&
    deadlineDate < now &&
    !['SELESAI', 'DIBATALKAN'].includes(task.status);

  return {
    ...task,
    is_overdue: isOverdue,
  };
}

function buildSupabaseError(error, defaultMessage) {
  const err = new Error(error.message || defaultMessage);
  err.statusCode = error.code === '23505' ? 409 : 500;
  err.code = error.code;
  err.details = error.details || error.hint;
  return err;
}

function validateTaskPayload(body, isUpdate = false) {
  const errors = [];

  if (!isUpdate) {
    if (!body.kode_mk || String(body.kode_mk).trim() === '') {
      errors.push('kode_mk wajib diisi');
    }
    if (!body.nama_mk || String(body.nama_mk).trim() === '') {
      errors.push('nama_mk wajib diisi');
    }
    if (!body.judul_tugas || String(body.judul_tugas).trim() === '') {
      errors.push('judul_tugas wajib diisi');
    }
    if (!body.deadline || Number.isNaN(Date.parse(body.deadline))) {
      errors.push('deadline wajib diisi dengan format tanggal/ISO-8601 yang valid');
    }
  } else if (
    body.deadline !== undefined &&
    Number.isNaN(Date.parse(body.deadline))
  ) {
    errors.push('deadline harus berupa format tanggal/ISO-8601 yang valid');
  }

  if (body.kategori && !VALID_KATEGORI.includes(body.kategori)) {
    errors.push(`kategori harus salah satu dari: ${VALID_KATEGORI.join(', ')}`);
  }
  if (body.prioritas && !VALID_PRIORITAS.includes(body.prioritas)) {
    errors.push(`prioritas harus salah satu dari: ${VALID_PRIORITAS.join(', ')}`);
  }
  if (body.status && !VALID_STATUS.includes(body.status)) {
    errors.push(`status harus salah satu dari: ${VALID_STATUS.join(', ')}`);
  }
  if (body.sumber && !VALID_SUMBER.includes(body.sumber)) {
    errors.push(`sumber harus salah satu dari: ${VALID_SUMBER.join(', ')}`);
  }
  if (
    body.id !== undefined &&
    body.id !== null &&
    String(body.id).trim() !== '' &&
    !isValidTaskId(body.id)
  ) {
    errors.push('id tugas harus alfanumerik dengan "-" atau "_" (2-60 karakter)');
  }
  if (
    body.jadwal_id !== undefined &&
    body.jadwal_id !== null &&
    String(body.jadwal_id).trim() !== '' &&
    !isValidJadwalId(body.jadwal_id)
  ) {
    errors.push('jadwal_id harus alfanumerik dengan "-" atau "_" (contoh: PROGDAS-M1)');
  }

  return errors;
}

async function listTugas(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const {
      status,
      kode_mk,
      prioritas,
      kategori,
      sumber,
      jadwal_id,
      q,
      limit = '50',
      offset = '0',
    } = req.query;

    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    const parsedOffset = Math.max(parseInt(offset, 10) || 0, 0);

    let query = supabase
      .from('tugas_praktikum')
      .select('*', { count: 'exact' })
      .order('deadline', { ascending: true })
      .range(parsedOffset, parsedOffset + parsedLimit - 1);

    if (status) query = query.eq('status', status);
    if (kode_mk) query = query.eq('kode_mk', kode_mk);
    if (prioritas) query = query.eq('prioritas', prioritas);
    if (kategori) query = query.eq('kategori', kategori);
    if (sumber) query = query.eq('sumber', sumber);
    if (jadwal_id !== undefined && jadwal_id !== '') {
      query = query.eq('jadwal_id', String(jadwal_id).trim());
    }
    if (q) {
      const sanitized = String(q).replace(/[,%()]/g, ' ').trim();
      if (sanitized) {
        query = query.or(
          `judul_tugas.ilike.%${sanitized}%,nama_mk.ilike.%${sanitized}%,kode_mk.ilike.%${sanitized}%`
        );
      }
    }

    const { data, count, error } = await query;
    if (error) {
      throw buildSupabaseError(error, 'Gagal mengambil daftar tugas.');
    }

    const enriched = (data || []).map(enrichTaskMetadata);

    res.json({
      success: true,
      message: 'Daftar tugas praktikum berhasil diambil dari Supabase.',
      meta: {
        total: count ?? enriched.length,
        limit: parsedLimit,
        offset: parsedOffset,
      },
      data: enriched,
    });
  } catch (err) {
    next(err);
  }
}

async function getStatistik(req, res, next) {
  try {
    const supabase = getSupabaseClient();
    const { data: tasks, error: taskErr } = await supabase
      .from('tugas_praktikum')
      .select('id, status, prioritas, sumber, deadline');

    if (taskErr) {
      throw buildSupabaseError(taskErr, 'Gagal mengambil statistik tugas.');
    }

    const { count: submissionCount, error: subErr } = await supabase
      .from('pengumpulan_tugas')
      .select('id', { count: 'exact', head: true });

    if (subErr) {
      throw buildSupabaseError(subErr, 'Gagal menghitung jumlah pengumpulan.');
    }

    const now = new Date();
    const stats = {
      total_tugas: (tasks || []).length,
      total_pengumpulan: submissionCount || 0,
      overdue_aktif: 0,
      per_status: {
        BELUM_DIKERJAKAN: 0,
        SEDANG_DIKERJAKAN: 0,
        SELESAI: 0,
        TERLAMBAT: 0,
        DIBATALKAN: 0,
      },
      per_prioritas: {
        RENDAH: 0,
        SEDANG: 0,
        TINGGI: 0,
        MENDESAK: 0,
      },
      per_sumber: {
        AUTO_JADWAL: 0,
        MANUAL: 0,
      },
    };

    for (const item of tasks || []) {
      if (stats.per_status[item.status] !== undefined) {
        stats.per_status[item.status] += 1;
      }
      if (stats.per_prioritas[item.prioritas] !== undefined) {
        stats.per_prioritas[item.prioritas] += 1;
      }
      if (stats.per_sumber[item.sumber] !== undefined) {
        stats.per_sumber[item.sumber] += 1;
      }
      if (
        new Date(item.deadline) < now &&
        !['SELESAI', 'DIBATALKAN'].includes(item.status)
      ) {
        stats.overdue_aktif += 1;
      }
    }

    res.json({
      success: true,
      message: 'Statistik manajemen tugas berhasil dihitung.',
      data: stats,
    });
  } catch (err) {
    next(err);
  }
}

async function getTugasById(req, res, next) {
  try {
    const id = String(req.params.id || '').trim();
    if (!isValidTaskId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID tugas tidak valid (contoh: LAPRAK-PROGDAS-M1).',
      });
    }

    const supabase = getSupabaseClient();
    const { data: task, error } = await supabase
      .from('tugas_praktikum')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw buildSupabaseError(error, 'Gagal mengambil detail tugas.');
    }

    if (!task) {
      return res.status(404).json({
        success: false,
        message: `Tugas dengan ID ${id} tidak ditemukan.`,
      });
    }

    const { data: submissions } = await supabase
      .from('pengumpulan_tugas')
      .select('*')
      .eq('tugas_id', id)
      .order('submitted_at', { ascending: false });

    const localSchedule =
      task.jadwal_id && req.query.include_jadwal === 'true'
        ? await fetchLocalSchedule(task.jadwal_id)
        : undefined;

    return res.json({
      success: true,
      message: 'Detail tugas berhasil diambil.',
      data: {
        ...enrichTaskMetadata(task),
        pengumpulan: submissions || [],
        ...(localSchedule ? { jadwal_lokal_live: localSchedule } : {}),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getTugasByJadwalId(req, res, next) {
  try {
    const jadwalId = String(req.params.jadwalId || '').trim();
    if (!isValidJadwalId(jadwalId)) {
      return res.status(400).json({
        success: false,
        message: 'Format jadwalId tidak valid (contoh: PROGDAS-M1, ELDAS-M1, PPB-M1).',
      });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('tugas_praktikum')
      .select('*')
      .eq('jadwal_id', jadwalId)
      .order('created_at', { ascending: true });

    if (error) {
      throw buildSupabaseError(error, 'Gagal mencari tugas berdasarkan jadwal_id.');
    }

    const tasks = (data || []).map(enrichTaskMetadata);
    if (tasks.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Belum ada tugas di Cloud yang terhubung dengan jadwal_id=${jadwalId}.`,
        data: [],
        primary_task: null,
      });
    }

    const primaryTask =
      tasks.find((item) => item.sumber === 'AUTO_JADWAL') || tasks[0];

    return res.json({
      success: true,
      message: `Ditemukan ${tasks.length} tugas untuk jadwal_id=${jadwalId}.`,
      total: tasks.length,
      primary_task: primaryTask,
      data: tasks,
    });
  } catch (err) {
    return next(err);
  }
}

async function createTugas(req, res, next) {
  try {
    const errors = validateTaskPayload(req.body, false);
    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validasi payload tugas gagal.',
        errors,
      });
    }

    const supabase = getSupabaseClient();
    const sumber = req.body.sumber || (req.body.jadwal_id ? 'AUTO_JADWAL' : 'MANUAL');
    const parsedJadwalId =
      req.body.jadwal_id !== undefined &&
      req.body.jadwal_id !== null &&
      String(req.body.jadwal_id).trim() !== ''
        ? String(req.body.jadwal_id).trim()
        : null;

    if (sumber === 'AUTO_JADWAL' && parsedJadwalId) {
      const { data: existing } = await supabase
        .from('tugas_praktikum')
        .select('*')
        .eq('jadwal_id', parsedJadwalId)
        .eq('sumber', 'AUTO_JADWAL')
        .maybeSingle();

      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Tugas otomatis untuk jadwal_id=${parsedJadwalId} sudah tersedia di Cloud.`,
          existing_tugas: enrichTaskMetadata(existing),
        });
      }
    }

    const taskId = await generateTaskId(supabase, req.body, sumber, parsedJadwalId);

    const newRecord = {
      id: taskId,
      jadwal_id: parsedJadwalId,
      kode_mk: String(req.body.kode_mk).trim(),
      nama_mk: String(req.body.nama_mk).trim(),
      judul_tugas: String(req.body.judul_tugas).trim(),
      deskripsi: req.body.deskripsi ? String(req.body.deskripsi).trim() : null,
      kategori: req.body.kategori || 'LAPORAN_PRAKTIKUM',
      prioritas: req.body.prioritas || 'SEDANG',
      status: req.body.status || 'BELUM_DIKERJAKAN',
      tanggal_praktikum: req.body.tanggal_praktikum || null,
      deadline: new Date(req.body.deadline).toISOString(),
      ruang_lab: req.body.ruang_lab ? String(req.body.ruang_lab).trim() : null,
      asisten_lab: req.body.asisten_lab
        ? String(req.body.asisten_lab).trim()
        : null,
      sumber,
      catatan_mahasiswa: req.body.catatan_mahasiswa || null,
    };

    const { data, error } = await supabase
      .from('tugas_praktikum')
      .insert(newRecord)
      .select()
      .single();

    if (error) {
      throw buildSupabaseError(error, 'Gagal menyimpan tugas ke Supabase.');
    }

    return res.status(201).json({
      success: true,
      message:
        sumber === 'AUTO_JADWAL'
          ? 'Tugas praktikum otomatis berhasil dibuat di Cloud Supabase dari jadwal lokal.'
          : 'Tugas praktikum manual berhasil ditambahkan ke Cloud Supabase.',
      data: enrichTaskMetadata(data),
    });
  } catch (err) {
    return next(err);
  }
}

function buildUpdateFields(body) {
  const allowedFields = [
    'kode_mk',
    'nama_mk',
    'judul_tugas',
    'deskripsi',
    'kategori',
    'prioritas',
    'status',
    'tanggal_praktikum',
    'deadline',
    'ruang_lab',
    'asisten_lab',
    'catatan_mahasiswa',
  ];

  const payload = {};
  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      if (field === 'deadline' && body[field] !== null) {
        payload[field] = new Date(body[field]).toISOString();
      } else {
        payload[field] = body[field];
      }
    }
  }
  return payload;
}

async function updateTugas(req, res, next) {
  try {
    const id = String(req.params.id || '').trim();
    if (!isValidTaskId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID tugas tidak valid (contoh: LAPRAK-PROGDAS-M1).',
      });
    }

    const errors = validateTaskPayload(req.body, true);
    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validasi pembaruan tugas gagal.',
        errors,
      });
    }

    const updates = buildUpdateFields(req.body);
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Tidak ada field yang dikirim untuk diperbarui.',
      });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('tugas_praktikum')
      .update(updates)
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      throw buildSupabaseError(error, 'Gagal memperbarui tugas di Supabase.');
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: `Tugas dengan ID ${id} tidak ditemukan.`,
      });
    }

    let localCallback = null;
    if (data.jadwal_id && req.body.status !== undefined) {
      localCallback = await notifyLocalScheduleTaskUpdate(data.jadwal_id, {
        cloud_tugas_id: data.id,
        status_tugas: data.status,
        updated_at: data.updated_at,
      });
    }

    return res.json({
      success: true,
      message: 'Tugas praktikum berhasil diperbarui.',
      data: enrichTaskMetadata(data),
      ...(localCallback ? { local_callback: localCallback } : {}),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateTugasByJadwalId(req, res, next) {
  try {
    const jadwalId = String(req.params.jadwalId || '').trim();
    if (!isValidJadwalId(jadwalId)) {
      return res.status(400).json({
        success: false,
        message: 'Format jadwalId tidak valid (contoh: PROGDAS-M1, ELDAS-M1, PPB-M1).',
      });
    }

    const errors = validateTaskPayload(req.body, true);
    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validasi sinkronisasi pembaruan tugas gagal.',
        errors,
      });
    }

    const updates = buildUpdateFields(req.body);
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Tidak ada field pembaruan yang dikirim.',
      });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('tugas_praktikum')
      .update(updates)
      .eq('jadwal_id', jadwalId)
      .eq('sumber', 'AUTO_JADWAL')
      .select()
      .maybeSingle();

    if (error) {
      throw buildSupabaseError(error, 'Gagal menyinkronkan pembaruan tugas.');
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: `Tugas otomatis untuk jadwal_id=${jadwalId} tidak ditemukan di Cloud.`,
      });
    }

    return res.json({
      success: true,
      message: `Tugas untuk jadwal_id=${jadwalId} berhasil disinkronkan.`,
      data: enrichTaskMetadata(data),
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteTugas(req, res, next) {
  try {
    const id = String(req.params.id || '').trim();
    if (!isValidTaskId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID tugas tidak valid (contoh: LAPRAK-PROGDAS-M1).',
      });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('tugas_praktikum')
      .delete()
      .eq('id', id)
      .select()
      .maybeSingle();

    if (error) {
      throw buildSupabaseError(error, 'Gagal menghapus tugas dari Supabase.');
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: `Tugas dengan ID ${id} tidak ditemukan.`,
      });
    }

    return res.json({
      success: true,
      message: 'Tugas praktikum berhasil dihapus dari Cloud Supabase.',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteTugasByJadwalId(req, res, next) {
  try {
    const jadwalId = String(req.params.jadwalId || '').trim();
    if (!isValidJadwalId(jadwalId)) {
      return res.status(400).json({
        success: false,
        message: 'Format jadwalId tidak valid (contoh: PROGDAS-M1, ELDAS-M1, PPB-M1).',
      });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('tugas_praktikum')
      .delete()
      .eq('jadwal_id', jadwalId)
      .eq('sumber', 'AUTO_JADWAL')
      .select();

    if (error) {
      throw buildSupabaseError(
        error,
        'Gagal menghapus tugas berdasarkan jadwal_id.'
      );
    }

    if (!data || data.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Tidak ditemukan tugas otomatis untuk jadwal_id=${jadwalId}.`,
      });
    }

    return res.json({
      success: true,
      message: `${data.length} tugas otomatis untuk jadwal_id=${jadwalId} berhasil dihapus dari Cloud.`,
      deleted_count: data.length,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listTugas,
  getStatistik,
  getTugasById,
  getTugasByJadwalId,
  createTugas,
  updateTugas,
  updateTugasByJadwalId,
  deleteTugas,
  deleteTugasByJadwalId,
};

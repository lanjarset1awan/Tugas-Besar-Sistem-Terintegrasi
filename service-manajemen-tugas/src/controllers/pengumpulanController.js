const crypto = require('node:crypto');
const { getSupabaseClient } = require('../config/supabase');

const ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{1,59}$/;
const VALID_REVIEW_STATUS = ['MENUNGGU', 'DITERIMA', 'REVISI'];

async function listPengumpulanByTugas(req, res, next) {
  try {
    const tugasId = String(req.params.tugasId || '').trim();
    if (!ID_REGEX.test(tugasId)) {
      return res.status(400).json({
        success: false,
        message: 'Format tugasId tidak valid (contoh: LAPRAK-PROGDAS-M1).',
      });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('pengumpulan_tugas')
      .select('*')
      .eq('tugas_id', tugasId)
      .order('submitted_at', { ascending: false });

    if (error) {
      const err = new Error(error.message || 'Gagal mengambil daftar pengumpulan.');
      err.statusCode = 500;
      throw err;
    }

    return res.json({
      success: true,
      message: 'Daftar pengumpulan tugas berhasil diambil.',
      total: (data || []).length,
      data: data || [],
    });
  } catch (err) {
    return next(err);
  }
}

async function submitPengumpulan(req, res, next) {
  try {
    const tugasId = String(req.params.tugasId || '').trim();
    if (!ID_REGEX.test(tugasId)) {
      return res.status(400).json({
        success: false,
        message: 'Format tugasId tidak valid (contoh: LAPRAK-PROGDAS-M1).',
      });
    }

    const { nim, nama_mahasiswa, link_berkas, catatan } = req.body;
    const errors = [];
    if (!nim || String(nim).trim() === '') errors.push('nim wajib diisi');
    if (!nama_mahasiswa || String(nama_mahasiswa).trim() === '') {
      errors.push('nama_mahasiswa wajib diisi');
    }
    if (!link_berkas || String(link_berkas).trim() === '') {
      errors.push('link_berkas wajib diisi');
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validasi pengumpulan tugas gagal.',
        errors,
      });
    }

    const supabase = getSupabaseClient();

    const { data: task, error: taskError } = await supabase
      .from('tugas_praktikum')
      .select('id, status')
      .eq('id', tugasId)
      .maybeSingle();

    if (taskError) {
      const err = new Error(taskError.message);
      err.statusCode = 500;
      throw err;
    }
    if (!task) {
      return res.status(404).json({
        success: false,
        message: `Tugas dengan ID ${tugasId} tidak ditemukan.`,
      });
    }

    const cleanNim = String(nim).trim();
    const { data: existingSub } = await supabase
      .from('pengumpulan_tugas')
      .select('id')
      .eq('tugas_id', tugasId)
      .eq('nim', cleanNim)
      .maybeSingle();

    const submissionId =
      existingSub?.id ||
      `KUMPUL-${cleanNim.slice(-4)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const payload = {
      id: submissionId,
      tugas_id: tugasId,
      nim: cleanNim,
      nama_mahasiswa: String(nama_mahasiswa).trim(),
      link_berkas: String(link_berkas).trim(),
      catatan: catatan ? String(catatan).trim() : null,
      status_review: 'MENUNGGU',
      submitted_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('pengumpulan_tugas')
      .upsert(payload, { onConflict: 'tugas_id,nim' })
      .select()
      .single();

    if (error) {
      const err = new Error(error.message || 'Gagal menyimpan pengumpulan tugas.');
      err.statusCode = 500;
      throw err;
    }

    // Jika status tugas masih BELUM_DIKERJAKAN, otomatis naikkan ke SELESAI saat mahasiswa mengumpulkan
    if (['BELUM_DIKERJAKAN', 'SEDANG_DIKERJAKAN'].includes(task.status)) {
      await supabase
        .from('tugas_praktikum')
        .update({ status: 'SELESAI' })
        .eq('id', tugasId);
    }

    return res.status(201).json({
      success: true,
      message: 'Pengumpulan tugas berhasil disimpan ke Cloud Supabase.',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function reviewPengumpulan(req, res, next) {
  try {
    const submissionId = String(req.params.submissionId || '').trim();
    if (!ID_REGEX.test(submissionId)) {
      return res.status(400).json({
        success: false,
        message: 'Format submissionId tidak valid (contoh: KUMPUL-001).',
      });
    }

    const { status_review, nilai, komentar_asisten } = req.body;
    const errors = [];

    if (status_review && !VALID_REVIEW_STATUS.includes(status_review)) {
      errors.push(
        `status_review harus salah satu dari: ${VALID_REVIEW_STATUS.join(', ')}`
      );
    }
    if (nilai !== undefined && nilai !== null) {
      const numNilai = Number(nilai);
      if (Number.isNaN(numNilai) || numNilai < 0 || numNilai > 100) {
        errors.push('nilai harus berada di antara 0 dan 100');
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validasi penilaian gagal.',
        errors,
      });
    }

    const updates = {};
    if (status_review !== undefined) updates.status_review = status_review;
    if (nilai !== undefined) updates.nilai = nilai === null ? null : Number(nilai);
    if (komentar_asisten !== undefined) updates.komentar_asisten = komentar_asisten;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Minimal satu field review harus dikirim.',
      });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('pengumpulan_tugas')
      .update(updates)
      .eq('id', submissionId)
      .select()
      .maybeSingle();

    if (error) {
      const err = new Error(error.message || 'Gagal memperbarui penilaian.');
      err.statusCode = 500;
      throw err;
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: `Data pengumpulan ${submissionId} tidak ditemukan.`,
      });
    }

    return res.json({
      success: true,
      message: 'Penilaian pengumpulan tugas berhasil diperbarui.',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function deletePengumpulan(req, res, next) {
  try {
    const submissionId = String(req.params.submissionId || '').trim();
    if (!ID_REGEX.test(submissionId)) {
      return res.status(400).json({
        success: false,
        message: 'Format submissionId tidak valid (contoh: KUMPUL-001).',
      });
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('pengumpulan_tugas')
      .delete()
      .eq('id', submissionId)
      .select()
      .maybeSingle();

    if (error) {
      const err = new Error(error.message || 'Gagal menghapus pengumpulan.');
      err.statusCode = 500;
      throw err;
    }

    if (!data) {
      return res.status(404).json({
        success: false,
        message: `Data pengumpulan ${submissionId} tidak ditemukan.`,
      });
    }

    return res.json({
      success: true,
      message: 'Data pengumpulan tugas berhasil dihapus.',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listPengumpulanByTugas,
  submitPengumpulan,
  reviewPengumpulan,
  deletePengumpulan,
};

const { getDbPool } = require('../config/database');

async function listMataKuliah(req, res, next) {
  try {
    const db = getDbPool();
    const [rows] = await db.query(
      'SELECT * FROM mata_kuliah ORDER BY kode_mk ASC'
    );
    res.json({
      success: true,
      message: 'Daftar mata kuliah praktikum berhasil diambil.',
      total: rows.length,
      data: rows,
    });
  } catch (err) {
    next(err);
  }
}

async function getMataKuliahById(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID mata kuliah harus berupa bilangan bulat positif.',
      });
    }

    const db = getDbPool();
    const [rows] = await db.query('SELECT * FROM mata_kuliah WHERE id = ?', [
      id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Mata kuliah dengan ID ${id} tidak ditemukan.`,
      });
    }

    return res.json({
      success: true,
      data: rows[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function createMataKuliah(req, res, next) {
  try {
    const { kode_mk, nama_mk, sks = 2, semester = 5, dosen_pengampu } = req.body;
    const errors = [];
    if (!kode_mk || String(kode_mk).trim() === '') errors.push('kode_mk wajib diisi');
    if (!nama_mk || String(nama_mk).trim() === '') errors.push('nama_mk wajib diisi');
    if (!dosen_pengampu || String(dosen_pengampu).trim() === '') {
      errors.push('dosen_pengampu wajib diisi');
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Validasi mata kuliah gagal.',
        errors,
      });
    }

    const db = getDbPool();
    const [result] = await db.query(
      `INSERT INTO mata_kuliah (kode_mk, nama_mk, sks, semester, dosen_pengampu)
       VALUES (?, ?, ?, ?, ?)`,
      [
        String(kode_mk).trim().toUpperCase(),
        String(nama_mk).trim(),
        Number(sks),
        Number(semester),
        String(dosen_pengampu).trim(),
      ]
    );

    const [created] = await db.query('SELECT * FROM mata_kuliah WHERE id = ?', [
      result.insertId,
    ]);

    return res.status(201).json({
      success: true,
      message: 'Mata kuliah praktikum berhasil ditambahkan.',
      data: created[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function updateMataKuliah(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID mata kuliah harus berupa bilangan bulat positif.',
      });
    }

    const allowed = ['kode_mk', 'nama_mk', 'sks', 'semester', 'dosen_pengampu'];
    const fields = [];
    const values = [];

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        fields.push(`${key} = ?`);
        values.push(
          key === 'kode_mk'
            ? String(req.body[key]).trim().toUpperCase()
            : req.body[key]
        );
      }
    }

    if (fields.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Tidak ada field yang dikirim untuk diperbarui.',
      });
    }

    values.push(id);
    const db = getDbPool();
    const [result] = await db.query(
      `UPDATE mata_kuliah SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: `Mata kuliah dengan ID ${id} tidak ditemukan.`,
      });
    }

    const [updated] = await db.query('SELECT * FROM mata_kuliah WHERE id = ?', [
      id,
    ]);

    return res.json({
      success: true,
      message: 'Mata kuliah berhasil diperbarui.',
      data: updated[0],
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteMataKuliah(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID mata kuliah harus berupa bilangan bulat positif.',
      });
    }

    const db = getDbPool();
    const [usage] = await db.query(
      'SELECT COUNT(*) AS total FROM jadwal_praktikum WHERE mata_kuliah_id = ?',
      [id]
    );
    if (usage[0]?.total > 0) {
      return res.status(409).json({
        success: false,
        message:
          'Mata kuliah tidak dapat dihapus karena masih memiliki jadwal praktikum aktif.',
      });
    }

    const [result] = await db.query('DELETE FROM mata_kuliah WHERE id = ?', [
      id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: `Mata kuliah dengan ID ${id} tidak ditemukan.`,
      });
    }

    return res.json({
      success: true,
      message: 'Mata kuliah berhasil dihapus.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listMataKuliah,
  getMataKuliahById,
  createMataKuliah,
  updateMataKuliah,
  deleteMataKuliah,
};

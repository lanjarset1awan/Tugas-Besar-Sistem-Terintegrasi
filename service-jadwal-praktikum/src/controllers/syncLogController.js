const { getDbPool } = require('../config/database');

async function listSyncLogs(req, res, next) {
  try {
    const db = getDbPool();
    const { method, status, jadwal_id, limit = '50' } = req.query;
    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);

    const conditions = [];
    const params = [];

    if (method) {
      conditions.push('http_method = ?');
      params.push(String(method).toUpperCase());
    }
    if (status) {
      conditions.push('status = ?');
      params.push(String(status).toUpperCase());
    }
    if (jadwal_id) {
      conditions.push('jadwal_id = ?');
      params.push(String(jadwal_id).trim());
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(parsedLimit);

    const [rows] = await db.query(
      `SELECT * FROM log_sinkronisasi ${whereClause} ORDER BY id DESC LIMIT ?`,
      params
    );

    res.json({
      success: true,
      message: 'Log komunikasi HTTP REST API ke Cloud Service berhasil diambil.',
      total: rows.length,
      data: rows,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listSyncLogs,
};

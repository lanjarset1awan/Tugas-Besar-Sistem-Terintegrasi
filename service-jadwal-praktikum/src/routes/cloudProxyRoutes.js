const express = require('express');
const cloudTaskClient = require('../services/cloudTaskClient');
const { getDbPool } = require('../config/database');

const router = express.Router();

// Proxy read ke Cloud Service untuk dashboard monitoring lokal
router.get('/tugas', async (req, res, next) => {
  try {
    const result = await cloudTaskClient.listCloudTasks(req.query);
    if (!result.ok) {
      return res.status(result.status || 502).json({
        success: false,
        message: 'Gagal mengambil daftar tugas dari Cloud Service.',
        error: result.error,
        latency_ms: result.latencyMs,
      });
    }
    return res.json({
      ...result.data,
      latency_ms: result.latencyMs,
    });
  } catch (err) {
    return next(err);
  }
});

// Proxy update status tugas di Cloud dari dashboard lokal (tanpa mengekspos x-api-key di browser)
router.put('/tugas/:tugasId', async (req, res, next) => {
  try {
    const { tugasId } = req.params;
    const result = await cloudTaskClient.updateCloudTaskById(tugasId, req.body);

    try {
      const db = getDbPool();
      const jadwalId = result.data?.data?.jadwal_id || null;
      await db.query(
        `INSERT INTO log_sinkronisasi
         (jadwal_id, http_method, target_url, request_payload, response_status, response_body, latency_ms, status, error_message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          jadwalId,
          result.method,
          result.targetUrl,
          JSON.stringify(req.body),
          result.status,
          JSON.stringify(result.data),
          result.latencyMs,
          result.ok ? 'SUCCESS' : 'FAILED',
          result.error || null,
        ]
      );
      if (result.ok && jadwalId && result.data?.data?.status) {
        await db.query(
          `UPDATE jadwal_praktikum SET cloud_tugas_status = ?, last_sync_at = NOW() WHERE id = ?`,
          [result.data.data.status, jadwalId]
        );
      }
    } catch {
      // Abaikan error logging agar response tetap terkirim
    }

    if (!result.ok) {
      return res.status(result.status || 502).json({
        success: false,
        message: 'Gagal memperbarui tugas di Cloud Service.',
        error: result.error,
      });
    }

    return res.json(result.data);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;

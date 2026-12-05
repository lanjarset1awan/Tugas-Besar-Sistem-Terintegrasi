const axios = require('axios');
const env = require('../config/env');

const TIMEOUT_MS = 2500;

/**
 * Mengambil detail jadwal praktikum langsung dari Service Lokal (jika LOCAL_SERVICE_URL diatur,
 * misalnya via ngrok/Cloudflare Tunnel saat demo komunikasi dua arah dari Vercel).
 */
async function fetchLocalSchedule(jadwalId) {
  if (!env.localServiceUrl || !jadwalId) {
    return { attempted: false, reason: 'LOCAL_SERVICE_URL tidak dikonfigurasi' };
  }

  const url = `${env.localServiceUrl}/api/jadwal/${jadwalId}?include_tugas=false`;
  try {
    const resp = await axios.get(url, { timeout: TIMEOUT_MS });
    return {
      attempted: true,
      reachable: true,
      status: resp.status,
      data: resp.data?.data || null,
    };
  } catch (err) {
    return {
      attempted: true,
      reachable: false,
      status: err.response?.status || null,
      error: err.message,
    };
  }
}

/**
 * Mengirim notifikasi webhook ke Service Lokal saat status tugas berubah di Cloud.
 */
async function notifyLocalScheduleTaskUpdate(jadwalId, payload) {
  if (!env.localServiceUrl || !jadwalId) {
    return { attempted: false, reason: 'LOCAL_SERVICE_URL tidak dikonfigurasi' };
  }

  const url = `${env.localServiceUrl}/api/jadwal/${jadwalId}/webhook-tugas`;
  try {
    const resp = await axios.put(url, payload, {
      timeout: TIMEOUT_MS,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.internalApiKey,
      },
    });
    return {
      attempted: true,
      delivered: true,
      status: resp.status,
      data: resp.data,
    };
  } catch (err) {
    return {
      attempted: true,
      delivered: false,
      status: err.response?.status || null,
      error: err.message,
    };
  }
}

module.exports = {
  fetchLocalSchedule,
  notifyLocalScheduleTaskUpdate,
};

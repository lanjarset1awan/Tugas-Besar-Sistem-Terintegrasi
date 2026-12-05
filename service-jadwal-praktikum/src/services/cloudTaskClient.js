const axios = require('axios');
const env = require('../config/env');

let customHttpClient = null;

function setHttpClientForTest(client) {
  customHttpClient = client;
}

function getHttpClient() {
  if (customHttpClient) return customHttpClient;
  return axios;
}

function getHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-api-key': env.cloudApiKey,
  };
}

async function executeRequest(method, path, payload = null) {
  const targetUrl = `${env.cloudServiceUrl}${path}`;
  const startedAt = Date.now();
  const httpClient = getHttpClient();

  try {
    const config = {
      method,
      url: targetUrl,
      timeout: env.cloudTimeoutMs,
      headers: getHeaders(),
      ...(payload !== null ? { data: payload } : {}),
    };

    const response = await httpClient.request(config);
    return {
      ok: true,
      method,
      targetUrl,
      status: response.status,
      latencyMs: Date.now() - startedAt,
      requestPayload: payload,
      data: response.data,
      error: null,
    };
  } catch (err) {
    return {
      ok: false,
      method,
      targetUrl,
      status: err.response?.status || null,
      latencyMs: Date.now() - startedAt,
      requestPayload: payload,
      data: err.response?.data || null,
      error:
        err.response?.data?.message ||
        err.message ||
        'Gagal terhubung ke Cloud Service Manajemen Tugas',
    };
  }
}

async function checkCloudHealth() {
  return executeRequest('GET', '/health');
}

async function listCloudTasks(query = {}) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      params.append(key, String(val));
    }
  });
  const qs = params.toString();
  return executeRequest('GET', `/api/tugas${qs ? `?${qs}` : ''}`);
}

async function getCloudTaskByJadwal(jadwalId) {
  return executeRequest('GET', `/api/tugas/by-jadwal/${encodeURIComponent(jadwalId)}`);
}

async function createCloudTask(payload) {
  return executeRequest('POST', '/api/tugas', payload);
}

async function updateCloudTaskByJadwal(jadwalId, payload) {
  return executeRequest('PUT', `/api/tugas/by-jadwal/${encodeURIComponent(jadwalId)}`, payload);
}

async function updateCloudTaskById(cloudTugasId, payload) {
  return executeRequest('PUT', `/api/tugas/${encodeURIComponent(cloudTugasId)}`, payload);
}

async function deleteCloudTaskByJadwal(jadwalId) {
  return executeRequest('DELETE', `/api/tugas/by-jadwal/${encodeURIComponent(jadwalId)}`);
}

async function deleteCloudTaskById(cloudTugasId) {
  return executeRequest('DELETE', `/api/tugas/${encodeURIComponent(cloudTugasId)}`);
}

module.exports = {
  setHttpClientForTest,
  checkCloudHealth,
  listCloudTasks,
  getCloudTaskByJadwal,
  createCloudTask,
  updateCloudTaskByJadwal,
  updateCloudTaskById,
  deleteCloudTaskByJadwal,
  deleteCloudTaskById,
};

require('dotenv').config();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3001', 10),
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'db_jadwal_praktikum',
  },
  cloudServiceUrl: (process.env.CLOUD_SERVICE_URL || 'http://localhost:3002')
    .trim()
    .replace(/\/+$/, ''),
  cloudApiKey: (
    process.env.CLOUD_API_KEY || 'rahasia-integrasi-praktikum-2026'
  ).trim(),
  cloudTimeoutMs: parseInt(process.env.CLOUD_TIMEOUT_MS || '8000', 10),
  webhookApiKey: (
    process.env.WEBHOOK_API_KEY ||
    process.env.CLOUD_API_KEY ||
    'rahasia-integrasi-praktikum-2026'
  ).trim(),
};

module.exports = env;

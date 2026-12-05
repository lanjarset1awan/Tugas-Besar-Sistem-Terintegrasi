require('dotenv').config();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '3002', 10),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabaseKey: (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim(),
  internalApiKey: (
    process.env.INTERNAL_API_KEY || 'rahasia-integrasi-praktikum-2026'
  ).trim(),
  requireApiKey:
    String(process.env.REQUIRE_API_KEY || 'true').toLowerCase() !== 'false',
  localServiceUrl: (process.env.LOCAL_SERVICE_URL || '').trim().replace(/\/+$/, ''),
};

module.exports = env;

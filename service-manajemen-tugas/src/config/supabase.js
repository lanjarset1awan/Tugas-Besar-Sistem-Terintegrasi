const { createClient } = require('@supabase/supabase-js');
const env = require('./env');

let cachedClient = null;
let overrideClient = null;

function isSupabaseConfigured() {
  return Boolean(
    env.supabaseUrl &&
      env.supabaseKey &&
      !env.supabaseUrl.includes('your-project-id') &&
      !env.supabaseKey.includes('your-supabase')
  );
}

function getSupabaseClient() {
  if (overrideClient) {
    return overrideClient;
  }

  if (!isSupabaseConfigured()) {
    const err = new Error(
      'Konfigurasi Supabase belum lengkap. Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di file .env atau Environment Variables Vercel.'
    );
    err.statusCode = 503;
    err.code = 'SUPABASE_NOT_CONFIGURED';
    throw err;
  }

  if (!cachedClient) {
    cachedClient = createClient(env.supabaseUrl, env.supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return cachedClient;
}

function setSupabaseClientForTest(mockClient) {
  overrideClient = mockClient;
}

module.exports = {
  getSupabaseClient,
  isSupabaseConfigured,
  setSupabaseClientForTest,
};

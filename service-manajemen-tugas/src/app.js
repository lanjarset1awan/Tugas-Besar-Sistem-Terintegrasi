const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { getSupabaseClient, isSupabaseConfigured } = require('./config/supabase');
const tugasRoutes = require('./routes/tugasRoutes');
const pengumpulanRoutes = require('./routes/pengumpulanRoutes');
const openapiSpec = require('./docs/openapi.json');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

function renderSwaggerHtml() {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Swagger UI - Service Manajemen Tugas (Cloud)</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; background: #fafafa; }
    .topbar { display: none; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({
        url: '/api-docs.json',
        dom_id: '#swagger-ui',
        deepLinking: true,
        presets: [SwaggerUIBundle.presets.apis]
      });
    };
  </script>
</body>
</html>`;
}

function renderLandingHtml(configured) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Service Manajemen Tugas Praktikum (Cloud - Vercel + Supabase)</title>
  <style>
    :root { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color-scheme: dark; }
    body { margin: 0; min-height: 100vh; background: #0b1120; color: #e2e8f0; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 760px; width: 100%; background: #111827; border: 1px solid #1f2937; border-radius: 16px; padding: 32px; box-shadow: 0 20px 50px rgba(0,0,0,.45); }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; background: ${configured ? '#064e3b' : '#7c2d12'}; color: ${configured ? '#6ee7b7' : '#fdba74'}; }
    h1 { margin: 12px 0 8px; font-size: 24px; color: #f8fafc; }
    p { color: #94a3b8; line-height: 1.6; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin: 24px 0; }
    .box { background: #0f172a; border: 1px solid #1e293b; border-radius: 10px; padding: 14px; }
    .box strong { display: block; color: #38bdf8; margin-bottom: 4px; font-size: 13px; }
    .actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 20px; }
    a.btn { text-decoration: none; padding: 10px 16px; border-radius: 8px; font-weight: 600; font-size: 14px; }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-secondary { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    code { background: #1e293b; padding: 2px 6px; border-radius: 4px; color: #93c5fd; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">${configured ? 'Cloud Service Online • Supabase Connected' : 'Menunggu Konfigurasi Supabase (.env)'}</span>
    <h1>Service Manajemen Tugas Praktikum (Cloud)</h1>
    <p>Layanan REST API berbasis <strong>Node.js + Express + Supabase PostgreSQL</strong> yang di-deploy di <strong>Vercel</strong>. Menerima sinkronisasi otomatis (<code>POST</code>, <code>PUT</code>, <code>DELETE</code>, <code>GET</code>) dari Service Jadwal Praktikum Lokal (MySQL).</p>
    <div class="grid">
      <div class="box"><strong>Endpoint Tugas</strong><code>GET/POST/PUT/DELETE /api/tugas</code></div>
      <div class="box"><strong>Sinkronisasi Jadwal</strong><code>/api/tugas/by-jadwal/:jadwalId</code></div>
      <div class="box"><strong>Pengumpulan Mahasiswa</strong><code>/api/tugas/:id/pengumpulan</code></div>
    </div>
    <div class="actions">
      <a class="btn btn-primary" href="/api-docs">Buka Swagger API Docs</a>
      <a class="btn btn-secondary" href="/health">Cek /health</a>
      <a class="btn btn-secondary" href="/api/tugas">Lihat /api/tugas</a>
      <a class="btn btn-secondary" href="/api/tugas/statistik">Statistik Tugas</a>
    </div>
  </div>
</body>
</html>`;
}

app.get('/', (req, res) => {
  const configured = isSupabaseConfigured();
  if (
    req.headers.accept &&
    req.headers.accept.includes('text/html') &&
    req.query.format !== 'json'
  ) {
    return res.status(200).send(renderLandingHtml(configured));
  }

  return res.json({
    success: true,
    service: 'service-manajemen-tugas',
    environment: env.nodeEnv,
    platform: 'Vercel Serverless + Supabase PostgreSQL',
    supabase_configured: configured,
    docs: '/api-docs',
    openapi_spec: '/api-docs.json',
    health: '/health',
  });
});

app.get('/health', async (req, res) => {
  const configured = isSupabaseConfigured();
  if (!configured) {
    return res.status(200).json({
      success: true,
      service: 'service-manajemen-tugas',
      status: 'DEGRADED',
      database: 'Supabase (belum dikonfigurasi)',
      timestamp: new Date().toISOString(),
    });
  }

  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('tugas_praktikum')
      .select('id', { head: true, count: 'exact' });

    if (error) {
      return res.status(503).json({
        success: false,
        service: 'service-manajemen-tugas',
        status: 'ERROR',
        database: 'Supabase query gagal',
        error: error.message,
        timestamp: new Date().toISOString(),
      });
    }

    return res.json({
      success: true,
      service: 'service-manajemen-tugas',
      status: 'UP',
      database: 'Supabase PostgreSQL Connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      service: 'service-manajemen-tugas',
      status: 'ERROR',
      error: err.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.get('/api-docs.json', (req, res) => {
  res.json(openapiSpec);
});

app.get('/api-docs', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(renderSwaggerHtml());
});

app.use('/api/tugas', tugasRoutes);
app.use('/api/pengumpulan', pengumpulanRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

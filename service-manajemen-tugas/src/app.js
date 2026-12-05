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
  <title>Service Manajemen Tugas Praktikum</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      padding: 24px;
      background: #0a0a0a;
      color: #ededed;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.6;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .wrap {
      width: 100%;
      max-width: 720px;
      background: #121212;
      border: 1px solid #2b2b2b;
      padding: 32px;
    }
    .status {
      display: inline-block;
      font-size: 12px;
      padding: 2px 8px;
      border: 1px solid #444444;
      color: #d4d4d4;
      margin-bottom: 12px;
    }
    h1 { margin: 0 0 8px; font-size: 22px; font-weight: 600; color: #ffffff; }
    p { margin: 0 0 20px; color: #a3a3a3; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0 24px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #262626; }
    th { font-weight: 600; color: #ffffff; border-top: 1px solid #404040; border-bottom: 1px solid #404040; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; background: #1e1e1e; color: #e5e5e5; padding: 2px 5px; }
    .links { display: flex; flex-wrap: wrap; gap: 10px; }
    a.btn {
      text-decoration: none;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 500;
      border: 1px solid #3a3a3a;
      color: #ededed;
      background: #181818;
    }
    a.btn:hover { background: #262626; }
    a.btn-primary { background: #ededed; color: #0a0a0a; border-color: #ededed; }
    a.btn-primary:hover { background: #d4d4d4; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="status">Status: ${configured ? 'Online (Supabase Terhubung)' : 'Belum Dikonfigurasi'}</div>
    <h1>Service Manajemen Tugas Praktikum</h1>
    <p>REST API Cloud berbasis Node.js, Express, dan Supabase PostgreSQL yang di-deploy di Vercel untuk menerima sinkronisasi (GET, POST, PUT, DELETE) dari Service Jadwal Praktikum Lokal.</p>

    <table>
      <thead>
        <tr>
          <th>Fitur</th>
          <th>Endpoint</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Manajemen Tugas</td>
          <td><code>GET / POST / PUT / DELETE /api/tugas</code></td>
        </tr>
        <tr>
          <td>Sinkronisasi Jadwal Lokal</td>
          <td><code>GET / PUT / DELETE /api/tugas/by-jadwal/:jadwalId</code></td>
        </tr>
        <tr>
          <td>Pengumpulan Mahasiswa</td>
          <td><code>GET / POST /api/tugas/:id/pengumpulan</code></td>
        </tr>
        <tr>
          <td>Statistik Tugas</td>
          <td><code>GET /api/tugas/statistik</code></td>
        </tr>
      </tbody>
    </table>

    <div class="links">
      <a class="btn btn-primary" href="/api-docs">Swagger API Docs</a>
      <a class="btn" href="/health">Health Check</a>
      <a class="btn" href="/api/tugas">Data Tugas (JSON)</a>
      <a class="btn" href="/api/tugas/statistik">Statistik</a>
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

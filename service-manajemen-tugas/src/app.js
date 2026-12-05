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
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: #fafafa;
      color: #3b4151;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      max-width: 780px;
      width: 100%;
      background: #ffffff;
      border: 1px solid #d9dee6;
      border-radius: 6px;
      padding: 32px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.05);
    }
    .top-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 700;
      border: 1px solid ${configured ? '#49cc90' : '#fca130'};
      background: ${configured ? '#ecfdf5' : '#fffbeb'};
      color: ${configured ? '#1e6f4c' : '#92400e'};
    }
    .oas-badge {
      display: inline-block;
      padding: 3px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
      background: #7d8492;
      color: #ffffff;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 24px;
      font-weight: 700;
      color: #3b4151;
    }
    p {
      margin: 0;
      color: #525968;
      line-height: 1.6;
      font-size: 14px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin: 24px 0;
    }
    .box {
      background: #fafafa;
      border: 1px solid #d9dee6;
      border-radius: 4px;
      padding: 14px;
    }
    .box strong {
      display: block;
      color: #3b4151;
      margin-bottom: 8px;
      font-size: 13px;
    }
    .methods {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 8px;
    }
    .m {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 3px;
      font-size: 10px;
      font-weight: 700;
      color: #ffffff;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .m-get { background: #61affe; }
    .m-post { background: #49cc90; }
    .m-put { background: #fca130; }
    .m-delete { background: #f93e3e; }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      background: #eef1f6;
      color: #3b4151;
      padding: 2px 6px;
      border-radius: 3px;
      word-break: break-all;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 20px;
    }
    a.btn {
      text-decoration: none;
      padding: 9px 15px;
      border-radius: 4px;
      font-weight: 600;
      font-size: 13px;
      transition: background 0.15s ease;
    }
    .btn-primary {
      background: #4990e2;
      border: 1px solid #4990e2;
      color: #ffffff;
    }
    .btn-primary:hover { background: #357abd; }
    .btn-secondary {
      background: #ffffff;
      color: #3b4151;
      border: 1px solid #cfd6e0;
    }
    .btn-secondary:hover { background: #f3f5f8; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top-meta">
      <span class="badge">${configured ? 'Cloud Service Online &bull; Supabase Connected' : 'Menunggu Konfigurasi Supabase (.env)'}</span>
      <span class="oas-badge">OAS 3.0</span>
    </div>
    <h1>Service Manajemen Tugas Praktikum (Cloud)</h1>
    <p>Layanan REST API berbasis <strong>Node.js + Express + Supabase PostgreSQL</strong> yang di-deploy di <strong>Vercel</strong>. Menerima sinkronisasi otomatis (<code>POST</code>, <code>PUT</code>, <code>DELETE</code>, <code>GET</code>) dari Service Jadwal Praktikum Lokal (MySQL).</p>

    <div class="grid">
      <div class="box">
        <strong>Endpoint Tugas</strong>
        <div class="methods">
          <span class="m m-get">GET</span>
          <span class="m m-post">POST</span>
          <span class="m m-put">PUT</span>
          <span class="m m-delete">DELETE</span>
        </div>
        <code>/api/tugas</code>
      </div>
      <div class="box">
        <strong>Sinkronisasi Jadwal</strong>
        <div class="methods">
          <span class="m m-get">GET</span>
          <span class="m m-put">PUT</span>
          <span class="m m-delete">DELETE</span>
        </div>
        <code>/api/tugas/by-jadwal/:jadwalId</code>
      </div>
      <div class="box">
        <strong>Pengumpulan Mahasiswa</strong>
        <div class="methods">
          <span class="m m-get">GET</span>
          <span class="m m-post">POST</span>
        </div>
        <code>/api/tugas/:id/pengumpulan</code>
      </div>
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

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
<html lang="id" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Swagger UI - Service Manajemen Tugas (Cloud)</title>
  <script>
    (function () {
      var saved = localStorage.getItem('theme') || 'dark';
      document.documentElement.setAttribute('data-theme', saved);
    })();
  </script>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>
    body { margin: 0; background: #fafafa; color: #111111; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    .swagger-ui .topbar { display: none; }
    .custom-nav {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 24px;
      border-bottom: 1px solid #d4d4d4;
      background: #ffffff;
      font-size: 13px;
    }
    .custom-nav a, .custom-nav button {
      text-decoration: none;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 500;
      border: 1px solid #111111;
      color: #111111;
      background: #ffffff;
      cursor: pointer;
    }
    .custom-nav a:hover, .custom-nav button:hover { background: #f4f4f4; }

    html[data-theme="dark"] body { background: #0a0a0a; color: #ededed; color-scheme: dark; }
    html[data-theme="dark"] .custom-nav { background: #121212; border-bottom-color: #2b2b2b; }
    html[data-theme="dark"] .custom-nav a, html[data-theme="dark"] .custom-nav button {
      background: #181818;
      border-color: #3a3a3a;
      color: #ededed;
    }
    html[data-theme="dark"] .custom-nav a:hover, html[data-theme="dark"] .custom-nav button:hover { background: #262626; }

    html[data-theme="dark"] .swagger-ui,
    html[data-theme="dark"] .swagger-ui .info .title,
    html[data-theme="dark"] .swagger-ui .info li,
    html[data-theme="dark"] .swagger-ui .info p,
    html[data-theme="dark"] .swagger-ui .info table,
    html[data-theme="dark"] .swagger-ui .opblock-tag,
    html[data-theme="dark"] .swagger-ui .opblock .opblock-summary-path,
    html[data-theme="dark"] .swagger-ui .opblock .opblock-summary-description,
    html[data-theme="dark"] .swagger-ui .opblock-description-wrapper p,
    html[data-theme="dark"] .swagger-ui .opblock-title_normal p,
    html[data-theme="dark"] .swagger-ui .parameter__name,
    html[data-theme="dark"] .swagger-ui .parameter__type,
    html[data-theme="dark"] .swagger-ui .parameter__in,
    html[data-theme="dark"] .swagger-ui table thead tr th,
    html[data-theme="dark"] .swagger-ui table thead tr td,
    html[data-theme="dark"] .swagger-ui .response-col_status,
    html[data-theme="dark"] .swagger-ui .response-col_description,
    html[data-theme="dark"] .swagger-ui .responses-inner h4,
    html[data-theme="dark"] .swagger-ui .responses-inner h5,
    html[data-theme="dark"] .swagger-ui .tab li,
    html[data-theme="dark"] .swagger-ui label,
    html[data-theme="dark"] .swagger-ui .model-title,
    html[data-theme="dark"] .swagger-ui .model,
    html[data-theme="dark"] .swagger-ui .prop-type,
    html[data-theme="dark"] .swagger-ui span.model-box-control { color: #e5e5e5 !important; }

    html[data-theme="dark"] .swagger-ui .scheme-container {
      background: #121212;
      border-top: 1px solid #2b2b2b;
      border-bottom: 1px solid #2b2b2b;
      box-shadow: none;
    }
    html[data-theme="dark"] .swagger-ui .opblock-tag { border-bottom-color: #2b2b2b; }
    html[data-theme="dark"] .swagger-ui .opblock { background: #121212; border-color: #2e2e2e; }
    html[data-theme="dark"] .swagger-ui .opblock .opblock-section-header {
      background: #181818;
      border-bottom: 1px solid #2b2b2b;
      box-shadow: none;
    }
    html[data-theme="dark"] .swagger-ui .opblock .opblock-section-header h4 { color: #ffffff; }
    html[data-theme="dark"] .swagger-ui section.models { border-color: #2b2b2b; background: #121212; }
    html[data-theme="dark"] .swagger-ui section.models .model-container { background: #181818; }
    html[data-theme="dark"] .swagger-ui input,
    html[data-theme="dark"] .swagger-ui select,
    html[data-theme="dark"] .swagger-ui textarea {
      background: #181818;
      color: #ededed;
      border-color: #3a3a3a;
    }
    html[data-theme="dark"] .swagger-ui .btn { color: #ededed; border-color: #404040; background: #1a1a1a; }
    html[data-theme="dark"] .swagger-ui .btn.authorize { color: #49cc90; border-color: #49cc90; background: #121212; }
    html[data-theme="dark"] .swagger-ui .btn.execute { background: #4990e2; border-color: #4990e2; color: #ffffff; }
    html[data-theme="dark"] .swagger-ui .dialog-ux .modal-ux { background: #121212; border-color: #333333; color: #ededed; }
    html[data-theme="dark"] .swagger-ui .dialog-ux .modal-ux-header { border-bottom-color: #2b2b2b; }
    html[data-theme="dark"] .swagger-ui .dialog-ux .modal-ux-header h3,
    html[data-theme="dark"] .swagger-ui .dialog-ux .modal-ux-content h4,
    html[data-theme="dark"] .swagger-ui .dialog-ux .modal-ux-content p { color: #ededed; }
    html[data-theme="dark"] .swagger-ui .microlight,
    html[data-theme="dark"] .swagger-ui pre.example {
      background: #161616 !important;
      color: #e5e5e5 !important;
      border: 1px solid #2b2b2b;
    }
    html[data-theme="dark"] .swagger-ui svg.arrow,
    html[data-theme="dark"] .swagger-ui .expand-operation svg { fill: #d4d4d4; }
  </style>
</head>
<body>
  <div class="custom-nav">
    <a href="/">&larr; Halaman Utama</a>
    <button type="button" id="theme-toggle">Mode Terang</button>
  </div>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    function syncThemeButton() {
      var current = document.documentElement.getAttribute('data-theme') || 'dark';
      document.getElementById('theme-toggle').textContent =
        current === 'dark' ? 'Mode Terang' : 'Mode Gelap';
    }
    document.getElementById('theme-toggle').addEventListener('click', function () {
      var current = document.documentElement.getAttribute('data-theme') || 'dark';
      var next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('theme', next);
      syncThemeButton();
    });
    syncThemeButton();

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
<html lang="id" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Service Manajemen Tugas Praktikum</title>
  <script>
    (function () {
      var saved = localStorage.getItem('theme') || 'dark';
      document.documentElement.setAttribute('data-theme', saved);
    })();
  </script>
  <style>
    :root {
      --bg: #fafafa;
      --surface: #ffffff;
      --border: #d4d4d4;
      --border-strong: #111111;
      --text: #111111;
      --muted: #444444;
      --row-border: #dddddd;
      --code-bg: #f4f4f4;
      --btn-bg: #ffffff;
      --btn-border: #111111;
      --btn-hover: #f4f4f4;
      --btn-primary-bg: #111111;
      --btn-primary-text: #ffffff;
      --btn-primary-hover: #333333;
    }
    html[data-theme="dark"] {
      --bg: #0a0a0a;
      --surface: #121212;
      --border: #2b2b2b;
      --border-strong: #404040;
      --text: #ededed;
      --muted: #a3a3a3;
      --row-border: #262626;
      --code-bg: #1e1e1e;
      --btn-bg: #181818;
      --btn-border: #3a3a3a;
      --btn-hover: #262626;
      --btn-primary-bg: #ededed;
      --btn-primary-text: #0a0a0a;
      --btn-primary-hover: #d4d4d4;
      color-scheme: dark;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      padding: 24px;
      background: var(--bg);
      color: var(--text);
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
      background: var(--surface);
      border: 1px solid var(--border);
      padding: 32px;
    }
    .top-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .status {
      display: inline-block;
      font-size: 12px;
      padding: 2px 8px;
      border: 1px solid var(--border-strong);
      color: var(--text);
    }
    .theme-btn {
      cursor: pointer;
      padding: 4px 10px;
      font-size: 12px;
      font-weight: 500;
      border: 1px solid var(--btn-border);
      background: var(--btn-bg);
      color: var(--text);
    }
    .theme-btn:hover { background: var(--btn-hover); }
    h1 { margin: 0 0 8px; font-size: 22px; font-weight: 600; color: var(--text); }
    p { margin: 0 0 20px; color: var(--muted); }
    table { width: 100%; border-collapse: collapse; margin: 20px 0 24px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--row-border); }
    th { font-weight: 600; color: var(--text); border-top: 1px solid var(--border-strong); border-bottom: 1px solid var(--border-strong); }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; background: var(--code-bg); color: var(--text); padding: 2px 5px; }
    .links { display: flex; flex-wrap: wrap; gap: 10px; }
    a.btn {
      text-decoration: none;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 500;
      border: 1px solid var(--btn-border);
      color: var(--text);
      background: var(--btn-bg);
    }
    a.btn:hover { background: var(--btn-hover); }
    a.btn-primary { background: var(--btn-primary-bg); color: var(--btn-primary-text); border-color: var(--btn-primary-bg); }
    a.btn-primary:hover { background: var(--btn-primary-hover); }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top-bar">
      <div class="status">Status: ${configured ? 'Online (Supabase Terhubung)' : 'Belum Dikonfigurasi'}</div>
      <button type="button" class="theme-btn" id="theme-toggle">Mode Terang</button>
    </div>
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
  <script>
    function syncThemeButton() {
      var current = document.documentElement.getAttribute('data-theme') || 'dark';
      document.getElementById('theme-toggle').textContent =
        current === 'dark' ? 'Mode Terang' : 'Mode Gelap';
    }
    document.getElementById('theme-toggle').addEventListener('click', function () {
      var current = document.documentElement.getAttribute('data-theme') || 'dark';
      var next = current === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('theme', next);
      syncThemeButton();
    });
    syncThemeButton();
  </script>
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

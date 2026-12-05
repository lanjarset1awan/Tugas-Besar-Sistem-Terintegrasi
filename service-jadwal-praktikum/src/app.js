const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { testDbConnection } = require('./config/database');
const cloudTaskClient = require('./services/cloudTaskClient');
const jadwalRoutes = require('./routes/jadwalRoutes');
const mataKuliahRoutes = require('./routes/mataKuliahRoutes');
const syncLogRoutes = require('./routes/syncLogRoutes');
const cloudProxyRoutes = require('./routes/cloudProxyRoutes');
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
  <title>Swagger UI - Service Jadwal Praktikum (Lokal)</title>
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
    <a href="/">&larr; Dashboard Lokal</a>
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

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/info', (req, res) => {
  res.json({
    success: true,
    service: 'service-jadwal-praktikum',
    environment: env.nodeEnv,
    database: 'MySQL Lokal',
    cloud_service_url: env.cloudServiceUrl,
    docs: '/api-docs',
    openapi_spec: '/api-docs.json',
    health: '/health',
  });
});

app.get('/health', async (req, res) => {
  let localDbStatus = 'Disconnected';
  let localDbError = null;
  try {
    const ok = await testDbConnection();
    localDbStatus = ok ? 'Connected' : 'Disconnected';
  } catch (err) {
    localDbError = err.message;
  }

  const cloudCheck = await cloudTaskClient.checkCloudHealth();

  res.status(localDbStatus === 'Connected' ? 200 : 503).json({
    success: localDbStatus === 'Connected',
    service: 'service-jadwal-praktikum',
    local_database: localDbStatus,
    ...(localDbError ? { local_database_error: localDbError } : {}),
    cloud_service: {
      url: env.cloudServiceUrl,
      reachable: cloudCheck.ok,
      status: cloudCheck.status,
      latency_ms: cloudCheck.latencyMs,
      ...(cloudCheck.error ? { error: cloudCheck.error } : {}),
    },
    timestamp: new Date().toISOString(),
  });
});

app.get('/api-docs.json', (req, res) => {
  res.json(openapiSpec);
});

app.get('/api-docs', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(renderSwaggerHtml());
});

app.use('/api/mata-kuliah', mataKuliahRoutes);
app.use('/api/jadwal', jadwalRoutes);
app.use('/api/sync-logs', syncLogRoutes);
app.use('/api/cloud', cloudProxyRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

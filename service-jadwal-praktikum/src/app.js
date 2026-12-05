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
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Swagger UI - Service Jadwal Praktikum (Lokal)</title>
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

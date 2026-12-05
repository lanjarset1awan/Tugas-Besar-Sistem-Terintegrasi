const env = require('./config/env');
const app = require('./app');

app.listen(env.port, () => {
  console.log(
    `[service-jadwal-praktikum] Service lokal berjalan di http://localhost:${env.port}`
  );
  console.log(
    `[service-jadwal-praktikum] Dashboard Web UI: http://localhost:${env.port}/`
  );
  console.log(
    `[service-jadwal-praktikum] Swagger API Docs: http://localhost:${env.port}/api-docs`
  );
  console.log(
    `[service-jadwal-praktikum] Target Cloud Service: ${env.cloudServiceUrl}`
  );
});

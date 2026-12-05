const env = require('./config/env');
const app = require('./app');

app.listen(env.port, () => {
  console.log(
    `[service-manajemen-tugas] Cloud service berjalan di http://localhost:${env.port}`
  );
  console.log(
    `[service-manajemen-tugas] Swagger API Docs: http://localhost:${env.port}/api-docs`
  );
});

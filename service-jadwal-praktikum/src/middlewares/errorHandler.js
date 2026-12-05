function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan pada Service Jadwal Praktikum.`,
  });
}

function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Terjadi kesalahan internal pada server lokal.';

  if (err.code === 'ECONNREFUSED') {
    statusCode = 503;
    message =
      'Gagal terhubung ke database MySQL lokal. Pastikan layanan MySQL (XAMPP) sudah dijalankan.';
  } else if (err.code === 'ER_BAD_DB_ERROR') {
    statusCode = 503;
    message =
      'Database MySQL belum ditemukan. Jalankan/import file database/schema_mysql.sql terlebih dahulu.';
  } else if (err.code === 'ER_DUP_ENTRY') {
    statusCode = 409;
    message = `Data duplikat terdeteksi: ${err.sqlMessage || err.message}`;
  }

  const response = {
    success: false,
    message,
  };

  if (err.code) response.code = err.code;
  if (err.details) response.details = err.details;
  if (process.env.NODE_ENV !== 'production' && statusCode >= 500) {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};

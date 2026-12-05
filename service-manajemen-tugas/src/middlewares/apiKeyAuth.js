const env = require('../config/env');

/**
 * Middleware autentikasi ringan berbasis header x-api-key
 * untuk mengamankan operasi tulis (POST, PUT, DELETE) antar-service.
 */
function apiKeyAuth(req, res, next) {
  if (!env.requireApiKey) {
    return next();
  }

  const providedKey =
    req.headers['x-api-key'] ||
    (req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '');

  if (!providedKey || providedKey !== env.internalApiKey) {
    return res.status(401).json({
      success: false,
      message:
        'Unauthorized: Header x-api-key tidak valid atau tidak disertakan.',
      hint: 'Pastikan INTERNAL_API_KEY di Service Cloud sama dengan CLOUD_API_KEY di Service Lokal.',
    });
  }

  return next();
}

module.exports = apiKeyAuth;

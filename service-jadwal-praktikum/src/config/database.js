const mysql = require('mysql2/promise');
const env = require('./env');

let pool = null;
let overridePool = null;

function getDbPool() {
  if (overridePool) {
    return overridePool;
  }

  if (!pool) {
    pool = mysql.createPool({
      host: env.db.host,
      port: env.db.port,
      user: env.db.user,
      password: env.db.password,
      database: env.db.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      dateStrings: true,
    });
  }

  return pool;
}

function setDbPoolForTest(mockPool) {
  overridePool = mockPool;
}

async function testDbConnection() {
  const db = getDbPool();
  const [rows] = await db.query('SELECT 1 AS ok');
  return rows && rows[0] && rows[0].ok === 1;
}

module.exports = {
  getDbPool,
  setDbPoolForTest,
  testDbConnection,
};

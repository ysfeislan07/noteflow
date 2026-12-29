const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

function buildPoolConfig() {
  const rejectUnauthorized =
    String(process.env.DB_SSL_REJECT_UNAUTHORIZED || '').toLowerCase() ===
    'true';

  if (process.env.DATABASE_URL) {
    const parsed = new URL(process.env.DATABASE_URL);
    const sslMode = (parsed.searchParams.get('ssl-mode') || '').toUpperCase();
    const useSsl =
      sslMode === 'REQUIRED' ||
      sslMode === 'VERIFY_CA' ||
      sslMode === 'VERIFY_IDENTITY' ||
      String(process.env.DB_SSL || '').toLowerCase() === 'true';

    return {
      host: parsed.hostname,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, '') || 'defaultdb',
      ssl: useSsl
        ? {
            minVersion: 'TLSv1.2',
            rejectUnauthorized,
            ...(process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA } : {}),
          }
        : undefined,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    };
  }

  const useSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true';
  return {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'noteflow_db',
    ssl: useSsl
      ? {
          minVersion: 'TLSv1.2',
          rejectUnauthorized,
          ...(process.env.DB_SSL_CA ? { ca: process.env.DB_SSL_CA } : {}),
        }
      : undefined,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  };
}

const pool = mysql.createPool(buildPoolConfig());

let schemaPromise = null;

function ensureNotesTable() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS notes (
          id VARCHAR(64) PRIMARY KEY,
          workspace_key VARCHAR(64) NOT NULL,
          folder VARCHAR(64) NOT NULL DEFAULT '',
          title VARCHAR(255) NOT NULL DEFAULT '',
          content LONGTEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_notes_workspace_key (workspace_key),
          INDEX idx_notes_workspace_folder (workspace_key, folder)
        )
      `);

      // Ensure folder column exists for existing databases (compatible with MySQL 8 & MariaDB)
      const [cols] = await pool.query(
        `SELECT COUNT(*) AS cnt
         FROM information_schema.columns
         WHERE table_schema = DATABASE()
           AND table_name = 'notes'
           AND column_name = 'folder'`
      );
      if (Number(cols[0]?.cnt ?? 0) === 0) {
        await pool.query(
          "ALTER TABLE notes ADD COLUMN folder VARCHAR(64) NOT NULL DEFAULT '' AFTER workspace_key"
        );
        await pool.query(
          'CREATE INDEX idx_notes_workspace_folder ON notes (workspace_key, folder)'
        );
      }
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log(
      `[DB] Terhubung ke MySQL (${process.env.DATABASE_URL ? 'DATABASE_URL' : `${process.env.DB_HOST || 'localhost'}/${process.env.DB_NAME || 'noteflow_db'}`})`
    );
    connection.release();
    return true;
  } catch (error) {
    console.error('[DB] Gagal terhubung ke MySQL:', error.message);
    return false;
  }
}

module.exports = {
  pool,
  ensureNotesTable,
  testConnection,
};

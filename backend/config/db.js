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
    ...(process.env.DB_SOCKET
      ? { socketPath: process.env.DB_SOCKET }
      : {
          host: process.env.DB_HOST || 'localhost',
          port: Number(process.env.DB_PORT || 3306),
        }),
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
          folder VARCHAR(255) NOT NULL DEFAULT '',
          is_pinned TINYINT(1) NOT NULL DEFAULT 0,
          title VARCHAR(255) NOT NULL DEFAULT '',
          content LONGTEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_notes_workspace_key (workspace_key),
          INDEX idx_notes_workspace_folder (workspace_key, folder)
        )
      `);

      // Ensure folder & is_pinned columns exist for existing databases
      const [cols] = await pool.query(
        `SELECT column_name AS columnName, character_maximum_length AS maxLen
         FROM information_schema.columns
         WHERE table_schema = DATABASE()
           AND table_name = 'notes'
           AND column_name IN ('folder', 'is_pinned')`
      );
      const colMap = new Map(cols.map((c) => [c.columnName, Number(c.maxLen || 0)]));

      if (!colMap.has('folder')) {
        await pool.query(
          "ALTER TABLE notes ADD COLUMN folder VARCHAR(255) NOT NULL DEFAULT '' AFTER workspace_key"
        );
        await pool.query(
          'CREATE INDEX idx_notes_workspace_folder ON notes (workspace_key, folder)'
        );
      } else if ((colMap.get('folder') ?? 0) < 255) {
        await pool.query(
          "ALTER TABLE notes MODIFY COLUMN folder VARCHAR(255) NOT NULL DEFAULT ''"
        );
      }

      if (!colMap.has('is_pinned')) {
        await pool.query(
          'ALTER TABLE notes ADD COLUMN is_pinned TINYINT(1) NOT NULL DEFAULT 0 AFTER folder'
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

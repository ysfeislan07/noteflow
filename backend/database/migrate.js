const { pool } = require('../config/db');

async function migrate() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notes (
        id VARCHAR(64) PRIMARY KEY,
        workspace_key VARCHAR(64) NOT NULL,
        title VARCHAR(255) NOT NULL DEFAULT '',
        content LONGTEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_notes_workspace_key (workspace_key)
      )
    `);
    console.log('[Migrate] Tabel notes berhasil disiapkan.');
    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error('[Migrate] Gagal menjalankan migrasi:', error.message);
    process.exit(1);
  }
}

migrate();

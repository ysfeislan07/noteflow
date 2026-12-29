const { pool, ensureNotesTable } = require('../config/db');

async function migrate() {
  try {
    await ensureNotesTable();
    console.log('[Migrate] Tabel notes berhasil disiapkan.');
    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error('[Migrate] Gagal menjalankan migrasi:', error.message);
    process.exit(1);
  }
}

migrate();

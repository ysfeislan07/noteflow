const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { pool, ensureNotesTable, testConnection } = require('./config/db');
const notesRouter = require('./routes/notes');
const { parseWorkspaceKey } = require('./routes/notes');

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : null;

app.use(
  cors(
    allowedOrigins && allowedOrigins.length > 0
      ? { origin: allowedOrigins }
      : undefined
  )
);
app.use(express.json({ limit: '2mb' }));

// Health check endpoint (server + MySQL)
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({
      status: 'ok',
      service: 'noteflow-backend',
      database: 'connected',
    });
  } catch (error) {
    return res.status(503).json({
      status: 'error',
      service: 'noteflow-backend',
      database: 'disconnected',
      error: error.message,
    });
  }
});

// Verify Workspace Key & return note count
app.get('/api/workspace/verify', async (req, res, next) => {
  try {
    const rawKey = req.headers['x-workspace-key'] ?? req.query?.key;
    const workspaceKey = parseWorkspaceKey(rawKey);

    if (!workspaceKey) {
      return res.status(400).json({
        valid: false,
        error: 'Format Workspace Key tidak valid (contoh: NF-A2B3-C4D5).',
      });
    }

    await ensureNotesTable();
    const [rows] = await pool.execute(
      'SELECT COUNT(*) AS noteCount FROM notes WHERE workspace_key = ?',
      [workspaceKey]
    );

    return res.json({
      valid: true,
      workspaceKey,
      noteCount: Number(rows[0]?.noteCount ?? 0),
    });
  } catch (error) {
    return next(error);
  }
});

// Notes CRUD routes (scoped by x-workspace-key)
app.use('/api/notes', notesRouter);

// 404 fallback
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ditemukan' });
});

// Global JSON error handler
app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Terjadi kesalahan pada server',
  });
});

if (require.main === module) {
  app.listen(PORT, async () => {
    console.log(`[Server] NOTEFLOW backend berjalan di http://localhost:${PORT}`);
    await testConnection();
  });
}

module.exports = app;

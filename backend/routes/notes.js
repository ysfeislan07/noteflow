const express = require('express');
const crypto = require('crypto');
const { pool, ensureNotesTable } = require('../config/db');

const router = express.Router();

const NOTE_SELECT =
  'SELECT id, workspace_key AS workspaceKey, folder, is_pinned AS isPinned, title, content, created_at AS createdAt, updated_at AS updatedAt FROM notes';

const WORKSPACE_KEY_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

function normalizeNote(row) {
  if (!row) return row;
  return {
    ...row,
    isPinned: Boolean(row.isPinned),
  };
}

function normalizeFolderPath(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .split('/')
    .map((seg) => seg.trim())
    .filter(Boolean)
    .join('/')
    .slice(0, 255);
}

function parseWorkspaceKey(raw) {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim();
  return WORKSPACE_KEY_REGEX.test(normalized) ? normalized : null;
}

async function requireWorkspaceKey(req, res, next) {
  const rawKey =
    req.headers['x-workspace-key'] ??
    req.query?.workspace_key ??
    req.body?.workspace_key;

  const workspaceKey = parseWorkspaceKey(rawKey);
  if (!workspaceKey) {
    return res.status(400).json({
      error:
        'Workspace Key tidak valid atau belum disertakan (header x-workspace-key).',
    });
  }

  try {
    await ensureNotesTable();
    req.workspaceKey = workspaceKey;
    return next();
  } catch (error) {
    return next(error);
  }
}

router.use(requireWorkspaceKey);

// POST /api/notes/workspace/rotate
router.post('/workspace/rotate', async (req, res, next) => {
  try {
    const oldWorkspaceKey = req.workspaceKey;
    const newWorkspaceKey = `nf_${crypto.randomBytes(8).toString('hex')}`;

    const [result] = await pool.execute(
      'UPDATE notes SET workspace_key = ? WHERE workspace_key = ?',
      [newWorkspaceKey, oldWorkspaceKey]
    );

    return res.json({
      oldWorkspaceKey,
      newWorkspaceKey,
      movedCount: Number(result.affectedRows ?? 0),
    });
  } catch (error) {
    return next(error);
  }
});

// PUT /api/notes/folders/rename
router.put('/folders/rename', async (req, res, next) => {
  try {
    const { workspaceKey } = req;
    const oldFolder = normalizeFolderPath(req.body?.oldFolder);
    const newFolder = normalizeFolderPath(req.body?.newFolder);

    if (!oldFolder || !newFolder) {
      return res
        .status(400)
        .json({ error: 'Nama grup lama dan baru wajib diisi.' });
    }

    // Update exact folder and any nested sub-folder paths
    await pool.execute(
      `UPDATE notes
       SET folder = CASE
         WHEN folder = ? THEN ?
         ELSE CONCAT(?, SUBSTRING(folder, CHAR_LENGTH(?) + 1))
       END
       WHERE workspace_key = ? AND (folder = ? OR folder LIKE ?)`,
      [
        oldFolder,
        newFolder,
        newFolder,
        oldFolder,
        workspaceKey,
        oldFolder,
        `${oldFolder}/%`,
      ]
    );

    return res.json({ oldFolder, newFolder });
  } catch (error) {
    return next(error);
  }
});

// DELETE /api/notes/folders?folder=... (ungroups notes safely)
router.delete('/folders', async (req, res, next) => {
  try {
    const { workspaceKey } = req;
    const folder = normalizeFolderPath(
      req.query?.folder ?? req.body?.folder
    );
    if (!folder) {
      return res.status(400).json({ error: 'Nama grup tidak valid.' });
    }

    const parts = folder.split('/');
    parts.pop();
    const parentFolder = parts.join('/');

    await pool.execute(
      `UPDATE notes
       SET folder = ?
       WHERE workspace_key = ? AND (folder = ? OR folder LIKE ?)`,
      [parentFolder, workspaceKey, folder, `${folder}/%`]
    );

    return res.json({ message: 'Grup dihapus', folder, parentFolder });
  } catch (error) {
    return next(error);
  }
});

// DELETE /api/notes/folders/:folder (fallback for single-segment)
router.delete('/folders/:folder', async (req, res, next) => {
  try {
    const { workspaceKey } = req;
    const folder = normalizeFolderPath(req.params.folder);
    if (!folder) {
      return res.status(400).json({ error: 'Nama grup tidak valid.' });
    }

    await pool.execute(
      "UPDATE notes SET folder = '' WHERE workspace_key = ? AND (folder = ? OR folder LIKE ?)",
      [workspaceKey, folder, `${folder}/%`]
    );

    return res.json({ message: 'Grup dihapus', folder });
  } catch (error) {
    return next(error);
  }
});

// GET /api/notes?q=
router.get('/', async (req, res, next) => {
  try {
    const { workspaceKey } = req;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    if (q) {
      const pattern = `%${q}%`;
      const [rows] = await pool.execute(
        `${NOTE_SELECT} WHERE workspace_key = ? AND (title LIKE ? OR content LIKE ?) ORDER BY is_pinned DESC, updated_at DESC, created_at DESC`,
        [workspaceKey, pattern, pattern]
      );
      return res.json(rows.map(normalizeNote));
    }

    const [rows] = await pool.execute(
      `${NOTE_SELECT} WHERE workspace_key = ? ORDER BY is_pinned DESC, updated_at DESC, created_at DESC`,
      [workspaceKey]
    );
    return res.json(rows.map(normalizeNote));
  } catch (error) {
    return next(error);
  }
});

// GET /api/notes/:id
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `${NOTE_SELECT} WHERE id = ? AND workspace_key = ?`,
      [req.params.id, req.workspaceKey]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Catatan tidak ditemukan' });
    }

    return res.json(normalizeNote(rows[0]));
  } catch (error) {
    return next(error);
  }
});

// POST /api/notes
router.post('/', async (req, res, next) => {
  try {
    const { workspaceKey } = req;
    const id =
      typeof req.body?.id === 'string' && req.body.id.trim()
        ? req.body.id.trim().slice(0, 64)
        : `note-${crypto.randomUUID()}`;
    const folder = normalizeFolderPath(req.body?.folder);
    const isPinned = req.body?.isPinned ? 1 : 0;
    const title = typeof req.body?.title === 'string' ? req.body.title : '';
    const content = typeof req.body?.content === 'string' ? req.body.content : '';

    await pool.execute(
      'INSERT INTO notes (id, workspace_key, folder, is_pinned, title, content) VALUES (?, ?, ?, ?, ?, ?)',
      [id, workspaceKey, folder, isPinned, title, content]
    );

    const [rows] = await pool.execute(
      `${NOTE_SELECT} WHERE id = ? AND workspace_key = ?`,
      [id, workspaceKey]
    );
    return res.status(201).json(normalizeNote(rows[0]));
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'ID catatan sudah digunakan' });
    }
    return next(error);
  }
});

// PUT /api/notes/:id
router.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { workspaceKey } = req;
    const [existing] = await pool.execute(
      `${NOTE_SELECT} WHERE id = ? AND workspace_key = ?`,
      [id, workspaceKey]
    );

    if (existing.length === 0) {
      return res.status(404).json({ error: 'Catatan tidak ditemukan' });
    }

    const current = existing[0];
    const folder =
      typeof req.body?.folder === 'string'
        ? normalizeFolderPath(req.body.folder)
        : current.folder;
    const isPinned =
      typeof req.body?.isPinned === 'boolean'
        ? req.body.isPinned
          ? 1
          : 0
        : current.isPinned
          ? 1
          : 0;
    const title =
      typeof req.body?.title === 'string' ? req.body.title : current.title;
    const content =
      typeof req.body?.content === 'string' ? req.body.content : current.content;

    await pool.execute(
      'UPDATE notes SET folder = ?, is_pinned = ?, title = ?, content = ? WHERE id = ? AND workspace_key = ?',
      [folder, isPinned, title, content, id, workspaceKey]
    );

    const [updated] = await pool.execute(
      `${NOTE_SELECT} WHERE id = ? AND workspace_key = ?`,
      [id, workspaceKey]
    );
    return res.json(normalizeNote(updated[0]));
  } catch (error) {
    return next(error);
  }
});

// DELETE /api/notes/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { workspaceKey } = req;
    const [result] = await pool.execute(
      'DELETE FROM notes WHERE id = ? AND workspace_key = ?',
      [id, workspaceKey]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Catatan tidak ditemukan' });
    }

    return res.json({ message: 'Catatan berhasil dihapus', id });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
module.exports.parseWorkspaceKey = parseWorkspaceKey;

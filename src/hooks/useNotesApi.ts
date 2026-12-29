import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createNoteApi,
  deleteFolderApi,
  deleteNoteApi,
  fetchNotes,
  renameFolderApi,
  updateNoteApi,
} from '../services/api';
import type { Note, SaveStatus } from '../types/note';

const SAVE_DEBOUNCE_MS = 450;
const SYNC_POLL_INTERVAL_MS = 3000;
const LOCAL_EDIT_GRACE_MS = 2000;
const UNDO_DELETE_WINDOW_MS = 4500;

export function useNotesApi(
  workspaceKey: string | null,
  onError?: (message: string) => void
) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(workspaceKey));
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  const saveTimersRef = useRef<Map<string, number>>(new Map());
  const pendingPatchesRef = useRef<
    Map<string, Partial<Pick<Note, 'folder' | 'isPinned' | 'title' | 'content'>>>
  >(new Map());
  const lastLocalEditAtRef = useRef<Map<string, number>>(new Map());
  const pendingDeletesRef = useRef<
    Map<string, { note: Note; timerId: number }>
  >(new Map());

  const applyLoadedNotes = useCallback((data: Note[]) => {
    setNotes((prevNotes) => {
      const prevMap = new Map(prevNotes.map((n) => [n.id, n]));
      const now = Date.now();

      return data
        .filter((remoteNote) => !pendingDeletesRef.current.has(remoteNote.id))
        .map((remoteNote) => {
          const hasPending = pendingPatchesRef.current.has(remoteNote.id);
          const lastEdit = lastLocalEditAtRef.current.get(remoteNote.id) ?? 0;
          const recentlyEdited = now - lastEdit < LOCAL_EDIT_GRACE_MS;

          if (hasPending || recentlyEdited) {
            return prevMap.get(remoteNote.id) ?? remoteNote;
          }
          return remoteNote;
        });
    });

    setActiveNoteId((prev) => {
      if (
        prev &&
        !pendingDeletesRef.current.has(prev) &&
        data.some((n) => n.id === prev)
      ) {
        return prev;
      }
      const firstVisible = data.find(
        (n) => !pendingDeletesRef.current.has(n.id)
      );
      return firstVisible?.id ?? null;
    });
  }, []);

  const loadNotes = useCallback(async () => {
    if (!workspaceKey) return;
    setIsLoading(true);
    setConnectionError(null);
    try {
      const data = await fetchNotes(undefined, workspaceKey);
      applyLoadedNotes(data);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memuat catatan dari server';
      setConnectionError(msg);
      onError?.(msg);
    } finally {
      setIsLoading(false);
    }
  }, [applyLoadedNotes, onError, workspaceKey]);

  // Initial load
  useEffect(() => {
    saveTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    saveTimersRef.current.clear();
    pendingPatchesRef.current.clear();
    lastLocalEditAtRef.current.clear();
    pendingDeletesRef.current.forEach(({ timerId }) =>
      window.clearTimeout(timerId)
    );
    pendingDeletesRef.current.clear();

    if (!workspaceKey) {
      return;
    }

    let ignore = false;

    fetchNotes(undefined, workspaceKey)
      .then((data) => {
        if (!ignore) {
          applyLoadedNotes(data);
          setConnectionError(null);
        }
      })
      .catch((err) => {
        if (!ignore) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Gagal memuat catatan dari server';
          setConnectionError(msg);
          onError?.(msg);
        }
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [applyLoadedNotes, onError, workspaceKey]);

  // Silent background auto-sync every 3s (when visible) + on window focus
  useEffect(() => {
    if (!workspaceKey) return;

    let isSyncing = false;
    const syncSilently = async () => {
      if (isSyncing || document.visibilityState !== 'visible') return;
      isSyncing = true;
      try {
        const data = await fetchNotes(undefined, workspaceKey);
        applyLoadedNotes(data);
      } catch {
        // Silent background sync: ignore transient errors
      } finally {
        isSyncing = false;
      }
    };

    const intervalId = window.setInterval(syncSilently, SYNC_POLL_INTERVAL_MS);
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncSilently();
      }
    };

    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    };
  }, [applyLoadedNotes, workspaceKey]);

  useEffect(() => {
    const timers = saveTimersRef.current;
    const deletes = pendingDeletesRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      deletes.forEach(({ timerId }) => window.clearTimeout(timerId));
      deletes.clear();
    };
  }, []);

  const createNote = useCallback(
    async (folder = '', initial?: { title?: string; content?: string }) => {
      if (!workspaceKey) return null;
      try {
        const created = await createNoteApi({
          folder,
          title: initial?.title ?? '',
          content: initial?.content ?? '',
        });
        setNotes((prev) => [created, ...prev]);
        setActiveNoteId(created.id);
        setConnectionError(null);
        return created;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal membuat catatan baru';
        setSaveStatus('error');
        onError?.(msg);
        return null;
      }
    },
    [onError, workspaceKey]
  );

  const updateNote = useCallback(
    (
      id: string,
      patch: Partial<Pick<Note, 'folder' | 'isPinned' | 'title' | 'content'>>
    ) => {
      if (!workspaceKey) return;

      lastLocalEditAtRef.current.set(id, Date.now());

      // Optimistic local state update for responsive typing
      setNotes((prev) =>
        prev.map((note) =>
          note.id === id
            ? { ...note, ...patch, updatedAt: new Date().toISOString() }
            : note
        )
      );

      const mergedPatch = {
        ...(pendingPatchesRef.current.get(id) ?? {}),
        ...patch,
      };
      pendingPatchesRef.current.set(id, mergedPatch);

      const existingTimer = saveTimersRef.current.get(id);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }

      setSaveStatus('saving');

      const timerId = window.setTimeout(async () => {
        const payload = pendingPatchesRef.current.get(id);
        pendingPatchesRef.current.delete(id);
        saveTimersRef.current.delete(id);

        if (!payload) return;

        try {
          const updated = await updateNoteApi(id, payload);
          lastLocalEditAtRef.current.set(id, Date.now());
          setNotes((prev) =>
            prev.map((note) =>
              note.id === id ? { ...note, updatedAt: updated.updatedAt } : note
            )
          );
          setSaveStatus('saved');
          setConnectionError(null);
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Gagal menyimpan ke server';
          setSaveStatus('error');
          onError?.(msg);
        }
      }, SAVE_DEBOUNCE_MS);

      saveTimersRef.current.set(id, timerId);
    },
    [onError, workspaceKey]
  );

  const deleteNote = useCallback(
    (id: string): Note | null => {
      const target = notes.find((n) => n.id === id);
      if (!target) return null;

      const pendingTimer = saveTimersRef.current.get(id);
      if (pendingTimer) {
        window.clearTimeout(pendingTimer);
        saveTimersRef.current.delete(id);
      }
      pendingPatchesRef.current.delete(id);
      lastLocalEditAtRef.current.delete(id);

      setNotes((prev) => {
        const idx = prev.findIndex((n) => n.id === id);
        if (idx === -1) return prev;
        const next = prev.filter((n) => n.id !== id);
        if (activeNoteId === id) {
          const fallback = next[idx] ?? next[idx - 1] ?? null;
          setActiveNoteId(fallback ? fallback.id : null);
        }
        return next;
      });

      const timerId = window.setTimeout(async () => {
        pendingDeletesRef.current.delete(id);
        try {
          await deleteNoteApi(id);
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : 'Gagal menghapus catatan';
          onError?.(msg);
          setNotes((prev) => [target, ...prev]);
        }
      }, UNDO_DELETE_WINDOW_MS);

      pendingDeletesRef.current.set(id, { note: target, timerId });
      return target;
    },
    [activeNoteId, notes, onError]
  );

  const undoDeleteNote = useCallback((id: string) => {
    const entry = pendingDeletesRef.current.get(id);
    if (!entry) return false;
    window.clearTimeout(entry.timerId);
    pendingDeletesRef.current.delete(id);
    setNotes((prev) => {
      if (prev.some((n) => n.id === id)) return prev;
      return [entry.note, ...prev];
    });
    setActiveNoteId(entry.note.id);
    return true;
  }, []);

  const renameFolder = useCallback(
    async (oldFolder: string, newFolder: string) => {
      const trimmedOld = oldFolder.trim();
      const trimmedNew = newFolder.trim().slice(0, 255);
      if (!trimmedOld || !trimmedNew || trimmedOld === trimmedNew) return false;

      setNotes((prev) =>
        prev.map((n) => {
          const cur = n.folder?.trim() || '';
          if (cur === trimmedOld) {
            return { ...n, folder: trimmedNew };
          }
          if (cur.startsWith(`${trimmedOld}/`)) {
            return {
              ...n,
              folder: `${trimmedNew}${cur.slice(trimmedOld.length)}`,
            };
          }
          return n;
        })
      );

      try {
        await renameFolderApi(trimmedOld, trimmedNew);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal mengganti nama grup';
        onError?.(msg);
        await loadNotes();
        return false;
      }
    },
    [loadNotes, onError]
  );

  const deleteFolder = useCallback(
    async (folder: string) => {
      const trimmed = folder.trim();
      if (!trimmed) return false;

      const parts = trimmed.split('/');
      parts.pop();
      const parentFolder = parts.join('/');

      setNotes((prev) =>
        prev.map((n) => {
          const cur = n.folder?.trim() || '';
          if (cur === trimmed || cur.startsWith(`${trimmed}/`)) {
            return { ...n, folder: parentFolder };
          }
          return n;
        })
      );

      try {
        await deleteFolderApi(trimmed);
        return true;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal menghapus grup';
        onError?.(msg);
        await loadNotes();
        return false;
      }
    },
    [loadNotes, onError]
  );

  const visibleNotes = workspaceKey ? notes : [];
  const activeNote = visibleNotes.find((n) => n.id === activeNoteId);

  return {
    notes: visibleNotes,
    activeNote,
    activeNoteId,
    setActiveNoteId,
    isLoading: Boolean(workspaceKey) && isLoading,
    connectionError: workspaceKey ? connectionError : null,
    saveStatus,
    reloadNotes: loadNotes,
    createNote,
    updateNote,
    deleteNote,
    undoDeleteNote,
    renameFolder,
    deleteFolder,
  };
}

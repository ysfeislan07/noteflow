import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createNoteApi,
  deleteNoteApi,
  fetchNotes,
  updateNoteApi,
} from '../services/api';
import type { Note, SaveStatus } from '../types/note';

const SAVE_DEBOUNCE_MS = 450;
const SYNC_POLL_INTERVAL_MS = 3000;
const LOCAL_EDIT_GRACE_MS = 2000;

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
    Map<string, Partial<Pick<Note, 'folder' | 'title' | 'content'>>>
  >(new Map());
  const lastLocalEditAtRef = useRef<Map<string, number>>(new Map());

  const applyLoadedNotes = useCallback((data: Note[]) => {
    setNotes((prevNotes) => {
      const prevMap = new Map(prevNotes.map((n) => [n.id, n]));
      const now = Date.now();

      return data.map((remoteNote) => {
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
      if (prev && data.some((n) => n.id === prev)) return prev;
      return data[0]?.id ?? null;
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
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const createNote = useCallback(
    async (folder = '') => {
      if (!workspaceKey) return null;
      try {
        const created = await createNoteApi({
          folder,
          title: '',
          content: '',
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
    (id: string, patch: Partial<Pick<Note, 'folder' | 'title' | 'content'>>) => {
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
            err instanceof Error ? err.message : 'Gagal menyimpan ke MySQL';
          setSaveStatus('error');
          onError?.(msg);
        }
      }, SAVE_DEBOUNCE_MS);

      saveTimersRef.current.set(id, timerId);
    },
    [onError, workspaceKey]
  );

  const deleteNote = useCallback(
    async (id: string) => {
      const pendingTimer = saveTimersRef.current.get(id);
      if (pendingTimer) {
        window.clearTimeout(pendingTimer);
        saveTimersRef.current.delete(id);
      }
      pendingPatchesRef.current.delete(id);
      lastLocalEditAtRef.current.delete(id);

      try {
        await deleteNoteApi(id);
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
        return true;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Gagal menghapus catatan';
        onError?.(msg);
        return false;
      }
    },
    [activeNoteId, onError]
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
  };
}

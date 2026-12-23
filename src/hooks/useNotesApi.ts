import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createNoteApi,
  deleteNoteApi,
  fetchNotes,
  updateNoteApi,
} from '../services/api';
import type { Note, SaveStatus } from '../types/note';

const SAVE_DEBOUNCE_MS = 450;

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
    Map<string, Partial<Pick<Note, 'title' | 'content'>>>
  >(new Map());

  const applyLoadedNotes = useCallback((data: Note[]) => {
    setNotes(data);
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

  useEffect(() => {
    // Clear pending debounced saves when workspace changes
    saveTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    saveTimersRef.current.clear();
    pendingPatchesRef.current.clear();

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

  useEffect(() => {
    const timers = saveTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const createNote = useCallback(async () => {
    if (!workspaceKey) return null;
    try {
      const created = await createNoteApi({ title: '', content: '' });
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
  }, [onError, workspaceKey]);

  const updateNote = useCallback(
    (id: string, patch: Partial<Pick<Note, 'title' | 'content'>>) => {
      if (!workspaceKey) return;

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

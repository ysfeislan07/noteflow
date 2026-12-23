import { useCallback, useEffect, useRef, useState } from 'react';
import { createOnboardingNote } from '../data/initialNotes';
import type { Note, SaveStatus } from '../types/note';

const NOTES_STORAGE_KEY = 'noteflow_notes_v1';
const ACTIVE_ID_STORAGE_KEY = 'noteflow_active_note_v1';
const SAVE_DEBOUNCE_MS = 300;

function loadInitialNotes(): Note[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (raw === null) {
      const seed = [createOnboardingNote()];
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback to onboarding note if storage is corrupted
  }
  return [createOnboardingNote()];
}

function loadInitialActiveId(notes: Note[]): string | null {
  try {
    const savedId = localStorage.getItem(ACTIVE_ID_STORAGE_KEY);
    if (savedId && notes.some((n) => n.id === savedId)) {
      return savedId;
    }
  } catch {
    // Ignore storage read error
  }
  return notes[0]?.id ?? null;
}

export function useLocalNotes() {
  const [notes, setNotes] = useState<Note[]>(loadInitialNotes);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(() =>
    loadInitialActiveId(notes)
  );
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  const isFirstRender = useRef(true);
  const saveTimerRef = useRef<number | null>(null);

  // Debounced auto-save to localStorage
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    setSaveStatus('saving');
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(() => {
      try {
        localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
      } catch {
        // Storage quota exceeded or unavailable
      }
      setSaveStatus('saved');
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [notes]);

  // Persist active note ID immediately
  useEffect(() => {
    try {
      if (activeNoteId) {
        localStorage.setItem(ACTIVE_ID_STORAGE_KEY, activeNoteId);
      } else {
        localStorage.removeItem(ACTIVE_ID_STORAGE_KEY);
      }
    } catch {
      // Ignore storage error
    }
  }, [activeNoteId]);

  const createNote = useCallback(() => {
    const newNote: Note = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: '',
      content: '',
      updatedAt: new Date().toISOString(),
    };
    setNotes((prev) => [newNote, ...prev]);
    setActiveNoteId(newNote.id);
    return newNote;
  }, []);

  const updateNote = useCallback(
    (id: string, patch: Partial<Pick<Note, 'title' | 'content'>>) => {
      setNotes((prev) =>
        prev.map((note) =>
          note.id === id
            ? { ...note, ...patch, updatedAt: new Date().toISOString() }
            : note
        )
      );
    },
    []
  );

  const deleteNote = useCallback(
    (id: string) => {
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
    },
    [activeNoteId]
  );

  const activeNote = notes.find((n) => n.id === activeNoteId);

  return {
    notes,
    activeNote,
    activeNoteId,
    setActiveNoteId,
    saveStatus,
    createNote,
    updateNote,
    deleteNote,
  };
}

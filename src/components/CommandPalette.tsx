import { AnimatePresence, motion } from 'framer-motion';
import {
  FileText,
  Folder,
  Maximize2,
  Moon,
  Pin,
  Plus,
  Search,
  Sun,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Note } from '../types/note';

interface CommandPaletteProps {
  isOpen: boolean;
  notes: Note[];
  theme: 'dark' | 'light';
  onClose: () => void;
  onSelectNote: (id: string) => void;
  onCreateNote: () => void;
  onToggleFocusMode: () => void;
  onToggleTheme: () => void;
}

type PaletteItem =
  | {
      kind: 'note';
      id: string;
      title: string;
      folder?: string;
      isPinned?: boolean;
      noteId: string;
    }
  | {
      kind: 'action';
      id: string;
      title: string;
      shortcut?: string;
      icon: 'plus' | 'focus' | 'theme';
      run: () => void;
    };

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function CommandPalette({
  isOpen,
  notes,
  theme,
  onClose,
  onSelectNote,
  onCreateNote,
  onToggleFocusMode,
  onToggleTheme,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items: PaletteItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchedNotes: PaletteItem[] = notes
      .filter((note) => {
        if (!q) return true;
        const t = note.title.toLowerCase();
        const f = (note.folder ?? '').toLowerCase();
        const b = stripHtml(note.content).toLowerCase();
        return t.includes(q) || f.includes(q) || b.includes(q);
      })
      .slice(0, 8)
      .map((note) => ({
        kind: 'note',
        id: `note-${note.id}`,
        title: note.title.trim() || 'Tanpa Judul',
        folder: note.folder?.trim() || undefined,
        isPinned: note.isPinned,
        noteId: note.id,
      }));

    const allActions: PaletteItem[] = [
      {
        kind: 'action',
        id: 'action-new-note',
        title: 'Buat Catatan Baru',
        shortcut: 'Alt+N',
        icon: 'plus',
        run: onCreateNote,
      },
      {
        kind: 'action',
        id: 'action-focus',
        title: 'Aktifkan / Keluar Focus Mode',
        shortcut: 'Ctrl+\\',
        icon: 'focus',
        run: onToggleFocusMode,
      },
      {
        kind: 'action',
        id: 'action-theme',
        title:
          theme === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap',
        icon: 'theme',
        run: onToggleTheme,
      },
    ];
    const actions = allActions.filter(
      (act) => !q || act.title.toLowerCase().includes(q)
    );

    return [...matchedNotes, ...actions];
  }, [notes, onCreateNote, onToggleFocusMode, onToggleTheme, query, theme]);

  const safeIndex =
    items.length === 0 ? 0 : Math.min(activeIndex, items.length - 1);

  const handleClose = () => {
    setQuery('');
    setActiveIndex(0);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setQuery('');
        setActiveIndex(0);
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length === 0 ? 0 : (prev + 1) % items.length
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length === 0 ? 0 : (prev - 1 + items.length) % items.length
        );
        return;
      }
      if (e.key === 'Enter' && items[safeIndex]) {
        e.preventDefault();
        const item = items[safeIndex];
        setQuery('');
        setActiveIndex(0);
        if (item.kind === 'note') {
          onSelectNote(item.noteId);
        } else {
          item.run();
        }
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, items, onClose, onSelectNote, safeIndex]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="cmd-palette-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={handleClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 pt-[14vh] backdrop-blur-xs"
        >
          <motion.div
            key="cmd-palette-card"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Command Palette"
            className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--nf-border)] bg-[var(--nf-surface)] shadow-2xl"
          >
            {/* Search Input */}
            <div className="flex items-center gap-2.5 border-b border-[var(--nf-border)] px-3.5 py-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--nf-subtle)]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Cari catatan, grup, atau aksi..."
                className="min-w-0 flex-1 bg-transparent text-sm text-[var(--nf-text)] placeholder-[var(--nf-subtle)] focus:outline-none"
              />
              <kbd className="rounded border border-[var(--nf-border)] px-1.5 py-0.5 text-[10px] text-[var(--nf-subtle)]">
                Esc
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-[52dvh] overflow-y-auto p-1.5">
              {items.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--nf-subtle)]">
                  Tidak ada hasil yang cocok.
                </p>
              ) : (
                items.map((item, idx) => {
                  const active = idx === safeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        setQuery('');
                        setActiveIndex(0);
                        if (item.kind === 'note') {
                          onSelectNote(item.noteId);
                        } else {
                          item.run();
                        }
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'bg-[#6366F1]/15 text-[var(--nf-text)]'
                          : 'text-[var(--nf-muted)] hover:bg-[var(--nf-surface-hover)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {item.kind === 'note' ? (
                          <FileText
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active
                                ? 'text-[#6366F1]'
                                : 'text-[var(--nf-subtle)]'
                            }`}
                          />
                        ) : item.icon === 'plus' ? (
                          <Plus className="h-3.5 w-3.5 shrink-0 text-[#6366F1]" />
                        ) : item.icon === 'focus' ? (
                          <Maximize2 className="h-3.5 w-3.5 shrink-0 text-[var(--nf-subtle)]" />
                        ) : theme === 'dark' ? (
                          <Sun className="h-3.5 w-3.5 shrink-0 text-[var(--nf-subtle)]" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 shrink-0 text-[var(--nf-subtle)]" />
                        )}
                        <span className="truncate font-medium text-[var(--nf-text)]">
                          {item.title}
                        </span>
                      </span>

                      {item.kind === 'note' ? (
                        <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--nf-subtle)]">
                          {item.isPinned && (
                            <Pin className="h-3 w-3 text-[#6366F1]" />
                          )}
                          {item.folder && (
                            <span className="inline-flex items-center gap-1 rounded bg-[var(--nf-bg)] px-1.5 py-0.5">
                              <Folder className="h-2.5 w-2.5 text-[#6366F1]" />
                              <span>{item.folder}</span>
                            </span>
                          )}
                        </span>
                      ) : (
                        item.shortcut && (
                          <kbd className="shrink-0 rounded border border-[var(--nf-border)] px-1.5 py-0.5 text-[10px] text-[var(--nf-subtle)]">
                            {item.shortcut}
                          </kbd>
                        )
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

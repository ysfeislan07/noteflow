import Placeholder from '@tiptap/extension-placeholder';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  CheckCheck,
  Copy,
  Eraser,
  FileDown,
  FileText,
  Folder,
  FolderPlus,
  ListTodo,
  Loader2,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  MoreHorizontal,
  PanelLeftOpen,
  Pin,
  Plus,
  RefreshCw,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { NOTE_TEMPLATES, type NoteTemplate } from '../data/templates';
import type { Note, SaveStatus } from '../types/note';
import {
  downloadNoteAsMarkdown,
  downloadNoteAsText,
} from '../utils/exportNote';
import { formatRelativeTime } from '../utils/formatTime';
import { EditorToolbar } from './EditorToolbar';

interface EditorAreaProps {
  note: Note | undefined;
  folders: string[];
  theme: 'dark' | 'light';
  isLoading: boolean;
  connectionError: string | null;
  isSidebarCollapsed: boolean;
  isFocusMode: boolean;
  saveStatus: SaveStatus;
  onExpandSidebar: () => void;
  onToggleFocusMode: () => void;
  onToggleTheme: () => void;
  onUpdateNote: (
    id: string,
    patch: Partial<Pick<Note, 'folder' | 'isPinned' | 'title' | 'content'>>
  ) => void;
  onCopyNote: (note: Note, plainText: string) => void;
  onCopyUnchecked: (note: Note) => void;
  onCreateNote: () => void;
  onClearNote: (id: string) => void;
  onClearCompletedTasks: (id: string, nextHtml: string) => void;
  onRetryConnection: () => void;
}

interface NoteEditorCanvasProps {
  note: Note;
  folders: string[];
  onUpdateNote: (
    id: string,
    patch: Partial<Pick<Note, 'folder' | 'isPinned' | 'title' | 'content'>>
  ) => void;
  onEditorReady: (editor: Editor | null) => void;
}

function NoteEditorCanvas({
  note,
  folders,
  onUpdateNote,
  onEditorReady,
}: NoteEditorCanvasProps) {
  const [isFolderMenuOpen, setIsFolderMenuOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const folderMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isFolderMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        folderMenuRef.current &&
        !folderMenuRef.current.contains(e.target as Node)
      ) {
        setIsFolderMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFolderMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFolderMenuOpen]);

  const handleAssignFolder = (folder: string) => {
    onUpdateNote(note.id, { folder: folder.trim() });
    setNewFolderName('');
    setIsFolderMenuOpen(false);
  };

  const handleCreateFolderSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    handleAssignFolder(trimmed);
  };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Placeholder.configure({
        placeholder:
          'Mulai ketik catatan meeting, poin penting, atau ketik "# ", "- ", "[] " untuk format cepat...',
      }),
    ],
    content: note.content,
    onUpdate: ({ editor: currentEditor }) => {
      onUpdateNote(note.id, { content: currentEditor.getHTML() });
    },
  });

  useEffect(() => {
    onEditorReady(editor);
    return () => onEditorReady(null);
  }, [editor, onEditorReady]);

  // Sync remote content updates (e.g. from phone) when editor is not focused
  useEffect(() => {
    if (!editor || editor.isFocused) return;
    const currentHtml = editor.getHTML();
    if (note.content !== currentHtml) {
      editor.commands.setContent(note.content, { emitUpdate: false });
    }
  }, [editor, note.content]);

  const handleApplyTemplate = (tpl: NoteTemplate) => {
    if (!editor) return;
    editor.commands.setContent(tpl.content, { emitUpdate: true });
    if (!note.title.trim()) {
      onUpdateNote(note.id, {
        title: tpl.defaultTitle(),
        content: editor.getHTML(),
      });
    } else {
      onUpdateNote(note.id, { content: editor.getHTML() });
    }
    editor.commands.focus('end');
  };

  const isNoteBodyEmpty =
    !editor?.getText({ blockSeparator: '\n' }).trim() &&
    !note.content.includes('data-type="taskList"') &&
    !note.content.includes('<li>');

  return (
    <motion.div
      key={note.id}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      className="mx-auto flex w-full max-w-3xl flex-col"
    >
      <input
        type="text"
        value={note.title}
        onChange={(e) => onUpdateNote(note.id, { title: e.target.value })}
        placeholder="Judul catatan atau nama meeting..."
        aria-label="Judul catatan"
        className="w-full bg-transparent text-xl font-semibold tracking-tight text-[var(--nf-text)] placeholder-[var(--nf-subtle)] focus:outline-none sm:text-3xl"
      />

      <div className="mt-1.5 mb-5 flex flex-wrap items-center gap-2 text-xs text-[var(--nf-subtle)] sm:mt-2 sm:mb-6">
        <span>Diubah {formatRelativeTime(note.updatedAt)}</span>
        <span>·</span>

        <div className="relative" ref={folderMenuRef}>
          <button
            type="button"
            onClick={() => setIsFolderMenuOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
              note.folder?.trim()
                ? 'border-[#6366F1]/30 bg-[#6366F1]/10 text-[#6366F1] hover:bg-[#6366F1]/15'
                : 'border-[var(--nf-border)] bg-[var(--nf-surface)] text-[var(--nf-muted)] hover:border-[var(--nf-border-hover)] hover:text-[var(--nf-text)]'
            }`}
          >
            <Folder className="h-3 w-3" />
            <span>{note.folder?.trim() || 'Tambah ke grup'}</span>
          </button>

          <AnimatePresence>
            {isFolderMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: 4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                className="absolute left-0 z-30 mt-1.5 w-56 overflow-hidden rounded-lg border border-[var(--nf-border)] bg-[var(--nf-surface)] p-1.5 shadow-xl"
              >
                <form onSubmit={handleCreateFolderSubmit} className="mb-1.5 flex gap-1">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Grup atau Induk/Sub..."
                    maxLength={255}
                    className="min-w-0 flex-1 rounded-md border border-[var(--nf-border)] bg-[var(--nf-bg)] px-2 py-1 text-xs text-[var(--nf-text)] placeholder-[var(--nf-subtle)] focus:border-[#6366F1]/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newFolderName.trim()}
                    title="Buat grup"
                    aria-label="Buat grup baru"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#6366F1] text-white transition-colors hover:bg-[#5558E6] disabled:opacity-40"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                </form>

                {folders.length > 0 && (
                  <div className="max-h-40 space-y-0.5 overflow-y-auto border-t border-[var(--nf-border)] pt-1">
                    {folders.map((folder) => {
                      const active = note.folder?.trim() === folder;
                      return (
                        <button
                          key={folder}
                          type="button"
                          onClick={() => handleAssignFolder(folder)}
                          className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-[var(--nf-text)] transition-colors hover:bg-[var(--nf-surface-hover)]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Folder className="h-3.5 w-3.5 shrink-0 text-[#6366F1]" />
                            <span className="truncate">{folder}</span>
                          </span>
                          {active && <Check className="h-3 w-3 shrink-0 text-[#6366F1]" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                {note.folder?.trim() && (
                  <div className="mt-1 border-t border-[var(--nf-border)] pt-1">
                    <button
                      type="button"
                      onClick={() => handleAssignFolder('')}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-[var(--nf-muted)] transition-colors hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
                    >
                      <span>Keluarkan dari grup</span>
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button
          type="button"
          onClick={() =>
            onUpdateNote(note.id, { isPinned: !note.isPinned })
          }
          title={note.isPinned ? 'Lepas pin catatan' : 'Sematkan catatan'}
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
            note.isPinned
              ? 'border-[#6366F1]/30 bg-[#6366F1]/10 text-[#6366F1] hover:bg-[#6366F1]/15'
              : 'border-[var(--nf-border)] bg-[var(--nf-surface)] text-[var(--nf-muted)] hover:border-[var(--nf-border-hover)] hover:text-[var(--nf-text)]'
          }`}
        >
          <Pin className="h-3 w-3" />
          <span>{note.isPinned ? 'Disematkan' : 'Pin'}</span>
        </button>
      </div>

      <EditorContent editor={editor} />

      {isNoteBodyEmpty && (
        <div className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-[var(--nf-border)]/60 pt-4">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] text-[var(--nf-subtle)]">
            <Sparkles className="h-3 w-3 text-[#6366F1]" />
            <span>Template cepat:</span>
          </span>
          {NOTE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleApplyTemplate(tpl)}
              className="rounded-md border border-[var(--nf-border)] bg-[var(--nf-surface)] px-2.5 py-1 text-[11px] text-[var(--nf-muted)] transition-colors hover:border-[var(--nf-border-hover)] hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      )}
    </motion.div>
  );
}

export function EditorArea({
  note,
  folders,
  theme,
  isLoading,
  connectionError,
  isSidebarCollapsed,
  isFocusMode,
  saveStatus,
  onExpandSidebar,
  onToggleFocusMode,
  onToggleTheme,
  onUpdateNote,
  onCopyNote,
  onCopyUnchecked,
  onCreateNote,
  onClearNote,
  onClearCompletedTasks,
  onRetryConnection,
}: EditorAreaProps) {
  const [activeEditor, setActiveEditor] = useState<Editor | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const plainText = activeEditor?.getText({ blockSeparator: '\n' }) ?? '';
  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const charCount = plainText.length;

  const handleInsertTimestamp = useCallback(() => {
    if (!activeEditor) return;
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    activeEditor.chain().focus().insertContent(`[${hours}:${minutes}] `).run();
  }, [activeEditor]);

  // Shortcut: Ctrl+Shift+T (or Cmd+Shift+T) to insert timestamp
  useEffect(() => {
    if (!activeEditor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 't'
      ) {
        e.preventDefault();
        handleInsertTimestamp();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeEditor, handleInsertTimestamp]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!isMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isMenuOpen]);

  const handleClearCurrentNote = () => {
    if (!note) return;
    activeEditor?.commands.clearContent(true);
    onClearNote(note.id);
    setIsMenuOpen(false);
  };

  const handleClearCheckedTasks = () => {
    if (!note) return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(note.content, 'text/html');
    const checkedItems = doc.querySelectorAll(
      'ul[data-type="taskList"] > li[data-checked="true"]'
    );
    if (checkedItems.length === 0) {
      setIsMenuOpen(false);
      return;
    }
    checkedItems.forEach((item) => item.remove());
    doc.querySelectorAll('ul[data-type="taskList"]').forEach((list) => {
      if (list.children.length === 0) {
        list.remove();
      }
    });
    const nextHtml = doc.body.innerHTML;
    activeEditor?.commands.setContent(nextHtml, { emitUpdate: false });
    onClearCompletedTasks(note.id, nextHtml);
    setIsMenuOpen(false);
  };

  return (
    <main className="relative flex h-full min-w-0 flex-1 flex-col bg-[var(--nf-bg)]">
      {/* Floating Exit Focus Mode Pill */}
      <AnimatePresence>
        {isFocusMode && (
          <motion.button
            key="exit-focus"
            type="button"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            onClick={onToggleFocusMode}
            title="Keluar Focus Mode (Esc)"
            aria-label="Keluar Focus Mode"
            className="fixed top-4 right-4 z-30 inline-flex items-center gap-1.5 rounded-lg border border-[var(--nf-border)] bg-[var(--nf-surface)]/90 px-2.5 py-1.5 text-xs text-[var(--nf-muted)] backdrop-blur-sm transition-colors hover:border-[var(--nf-border-hover)] hover:text-[var(--nf-text)]"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Keluar Focus</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Top Bar (hidden in Focus Mode) */}
      {!isFocusMode && (
        <header className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--nf-border)] px-3 pt-[env(safe-area-inset-top)] sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {/* Mobile drawer toggle */}
            <button
              type="button"
              onClick={onExpandSidebar}
              title="Buka daftar catatan"
              aria-label="Buka daftar catatan"
              className="inline-flex shrink-0 rounded-md p-1.5 text-[var(--nf-muted)] transition-colors hover:bg-[var(--nf-surface)] hover:text-[var(--nf-text)] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Desktop sidebar expand toggle */}
            {isSidebarCollapsed && (
              <button
                type="button"
                onClick={onExpandSidebar}
                title="Buka sidebar"
                aria-label="Buka sidebar"
                className="hidden shrink-0 rounded-md p-1.5 text-[var(--nf-muted)] transition-colors hover:bg-[var(--nf-surface)] hover:text-[var(--nf-text)] md:inline-flex"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            {note && (
              <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs">
                {saveStatus === 'saving' ? (
                  <>
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin text-[#6366F1]" />
                    <span className="truncate text-[var(--nf-muted)]">
                      Menyinkronkan...
                    </span>
                  </>
                ) : saveStatus === 'error' ? (
                  <>
                    <AlertCircle className="h-3 w-3 shrink-0 text-red-500" />
                    <span className="truncate text-red-500 sm:hidden">
                      Gagal
                    </span>
                    <span className="hidden truncate text-red-500 sm:inline">
                      Gagal sinkronisasi
                    </span>
                  </>
                ) : (
                  <>
                    <Check className="h-3 w-3 shrink-0 text-[var(--nf-subtle)]" />
                    <span className="truncate text-[var(--nf-subtle)]">
                      Tersinkronisasi
                    </span>
                  </>
                )}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {note && (
              <>
                <button
                  type="button"
                  onClick={onToggleFocusMode}
                  title="Focus Mode (Ctrl+\)"
                  aria-label="Aktifkan Focus Mode"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--nf-border)] bg-[var(--nf-surface)] px-2 text-xs text-[var(--nf-muted)] transition-colors hover:border-[var(--nf-border-hover)] hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)] sm:px-2.5"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Focus</span>
                </button>

                <button
                  type="button"
                  onClick={() => onCopyNote(note, plainText)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#6366F1] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#5558E6] active:scale-[0.99] sm:px-3"
                >
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                  <span className="sm:hidden">Salin Docs</span>
                  <span className="hidden sm:inline">Copy untuk Docs</span>
                </button>
              </>
            )}

            {/* Theme Toggle (Light / Dark) right next to Copy untuk Docs */}
            <button
              type="button"
              onClick={onToggleTheme}
              title={
                theme === 'dark'
                  ? 'Ganti ke Mode Terang'
                  : 'Ganti ke Mode Gelap'
              }
              aria-label={
                theme === 'dark'
                  ? 'Ganti ke Mode Terang'
                  : 'Ganti ke Mode Gelap'
              }
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--nf-border)] bg-[var(--nf-surface)] text-[var(--nf-muted)] transition-colors hover:border-[var(--nf-border-hover)] hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {note && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setIsMenuOpen((prev) => !prev)}
                  title="Opsi catatan"
                  aria-label="Opsi catatan"
                  aria-expanded={isMenuOpen}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--nf-border)] bg-[var(--nf-surface)] text-[var(--nf-muted)] transition-colors hover:border-[var(--nf-border-hover)] hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>

                <AnimatePresence>
                  {isMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.14, ease: 'easeOut' }}
                      role="menu"
                      className="absolute right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-lg border border-[var(--nf-border)] bg-[var(--nf-surface)] p-1 shadow-xl"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onCopyUnchecked(note);
                          setIsMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-[var(--nf-text)] transition-colors hover:bg-[var(--nf-surface-hover)]"
                      >
                        <ListTodo className="h-3.5 w-3.5 text-[var(--nf-muted)]" />
                        <span>Salin Checklist Belum Selesai</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleClearCheckedTasks}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-[var(--nf-text)] transition-colors hover:bg-[var(--nf-surface-hover)]"
                      >
                        <CheckCheck className="h-3.5 w-3.5 text-[var(--nf-muted)]" />
                        <span>Bersihkan Checklist Selesai</span>
                      </button>

                      <div className="my-1 border-t border-[var(--nf-border)]" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          downloadNoteAsMarkdown(note);
                          setIsMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-[var(--nf-text)] transition-colors hover:bg-[var(--nf-surface-hover)]"
                      >
                        <FileDown className="h-3.5 w-3.5 text-[var(--nf-muted)]" />
                        <span>Download .md</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          downloadNoteAsText(note, plainText);
                          setIsMenuOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-[var(--nf-text)] transition-colors hover:bg-[var(--nf-surface-hover)]"
                      >
                        <FileText className="h-3.5 w-3.5 text-[var(--nf-muted)]" />
                        <span>Download .txt</span>
                      </button>

                      <div className="my-1 border-t border-[var(--nf-border)]" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleClearCurrentNote}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs text-red-500 transition-colors hover:bg-red-500/10"
                      >
                        <Eraser className="h-3.5 w-3.5" />
                        <span>Kosongkan Catatan</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </header>
      )}

      {/* Minimal Formatting Toolbar (hidden in Focus Mode) */}
      {note && !isFocusMode && (
        <EditorToolbar
          editor={activeEditor}
          onInsertTimestamp={handleInsertTimestamp}
        />
      )}

      {/* Spacious Writing Canvas */}
      <div
        className={`flex-1 overflow-y-auto px-4 sm:px-10 ${
          isFocusMode ? 'py-10 sm:py-16' : 'py-5 sm:py-10'
        }`}
      >
        <AnimatePresence mode="wait">
          {isLoading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mx-auto flex h-full max-w-md flex-col items-center justify-center gap-2.5 text-center"
            >
              <Loader2 className="h-5 w-5 animate-spin text-[#6366F1]" />
              <p className="text-xs text-[var(--nf-muted)]">
                Memuat catatan...
              </p>
            </motion.div>
          ) : connectionError && !note ? (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mx-auto flex h-full max-w-md flex-col items-center justify-center text-center"
            >
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-full bg-red-500/15 text-red-500">
                <AlertCircle className="h-4 w-4" />
              </div>
              <p className="text-sm font-medium text-[var(--nf-text)]">
                Koneksi ke Backend / MySQL Terputus
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--nf-muted)]">
                {connectionError}
              </p>
              <button
                type="button"
                onClick={onRetryConnection}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--nf-border)] bg-[var(--nf-surface)] px-3.5 py-2 text-xs font-medium text-[var(--nf-text)] transition-colors hover:border-[var(--nf-border-hover)] hover:bg-[var(--nf-surface-hover)]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[var(--nf-muted)]" />
                <span>Coba Lagi</span>
              </button>
            </motion.div>
          ) : note ? (
            <NoteEditorCanvas
              key={note.id}
              note={note}
              folders={folders}
              onUpdateNote={onUpdateNote}
              onEditorReady={setActiveEditor}
            />
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mx-auto flex h-full max-w-md flex-col items-center justify-center text-center"
            >
              <p className="text-sm text-[var(--nf-muted)]">
                Belum ada catatan aktif. Buat catatan baru untuk mulai menulis.
              </p>
              <button
                type="button"
                onClick={onCreateNote}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#5558E6]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Note (Alt+N)</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Thin Editor Footer (hidden in Focus Mode) */}
      {note && !isFocusMode && (
        <footer className="flex min-h-8 shrink-0 items-center justify-end border-t border-[var(--nf-border)]/70 px-6 pb-[env(safe-area-inset-bottom)] text-[11px] text-[var(--nf-subtle)] sm:justify-between">
          <span className="hidden sm:inline">
            Ctrl+K cari cepat · Ctrl+Shift+T timestamp · Ctrl+\ Focus Mode
          </span>
          <span>
            {wordCount} kata · {charCount} karakter
          </span>
        </footer>
      )}
    </main>
  );
}

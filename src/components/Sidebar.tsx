import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpDown,
  Check,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  PanelLeftClose,
  Pencil,
  Pin,
  Plus,
  QrCode,
  Search,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Note } from '../types/note';
import { formatRelativeTime } from '../utils/formatTime';
import {
  buildFolderTree,
  FOLDER_SORT_LABELS,
  NOTE_SORT_LABELS,
  normalizeFolderPath,
  type FolderSortOption,
  type FolderTreeNode,
  type NoteSortOption,
} from '../utils/sortNotes';

interface SidebarProps {
  notes: Note[];
  activeNoteId: string | null;
  folders: string[];
  customFolders: string[];
  noteSort: NoteSortOption;
  folderSort: FolderSortOption;
  sidebarWidth: number;
  isCollapsed: boolean;
  onSelectNote: (id: string) => void;
  onChangeNoteSort: (sort: NoteSortOption) => void;
  onChangeFolderSort: (sort: FolderSortOption) => void;
  onResizeSidebar: (width: number) => void;
  onCreateNote: (folder?: string) => void;
  onDeleteNote: (id: string) => void;
  onTogglePinNote: (id: string, nextPinned: boolean) => void;
  onCreateFolder: (folderPath: string) => void;
  onRenameFolder: (oldFolder: string, newFolder: string) => void;
  onDeleteFolder: (folder: string) => void;
  onToggleCollapse: () => void;
  onOpenQrSync: () => void;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function Sidebar({
  notes,
  activeNoteId,
  folders,
  customFolders,
  noteSort,
  folderSort,
  sidebarWidth,
  isCollapsed,
  onSelectNote,
  onChangeNoteSort,
  onChangeFolderSort,
  onResizeSidebar,
  onCreateNote,
  onDeleteNote,
  onTogglePinNote,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onToggleCollapse,
  onOpenQrSync,
}: SidebarProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [editingFolderValue, setEditingFolderValue] = useState('');
  const [creatingSubfolderIn, setCreatingSubfolderIn] = useState<string | null>(
    null
  );
  const [newSubfolderName, setNewSubfolderName] = useState('');
  const [confirmDeleteFolder, setConfirmDeleteFolder] = useState<string | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFolders, setExpandedFolders] = useState<
    Record<string, boolean>
  >({});
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isResizing) return;

    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (e: MouseEvent) => {
      onResizeSidebar(e.clientX);
    };

    const onMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [isResizing, onResizeSidebar]);

  useEffect(() => {
    if (!isSortMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (
        sortMenuRef.current &&
        !sortMenuRef.current.contains(e.target as Node)
      ) {
        setIsSortMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSortMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSortMenuOpen]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((note) => {
      const noteFolder = note.folder?.trim() || '';
      const titleMatch = note.title.toLowerCase().includes(q);
      const bodyMatch = stripHtml(note.content).toLowerCase().includes(q);
      const folderMatch = noteFolder.toLowerCase().includes(q);
      return titleMatch || bodyMatch || folderMatch;
    });
  }, [notes, searchQuery]);

  const { rootFolders, ungroupedNotes } = useMemo(() => {
    const extra = searchQuery.trim() ? [] : customFolders;
    return buildFolderTree(filteredNotes, extra, noteSort, folderSort);
  }, [customFolders, filteredNotes, folderSort, noteSort, searchQuery]);

  const toggleFolder = (fullPath: string) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [fullPath]: !(prev[fullPath] ?? false),
    }));
  };

  const renderNoteRow = (note: Note) => {
    const isActive = note.id === activeNoteId;
    const isConfirming = confirmDeleteId === note.id;

    return (
      <div
        key={note.id}
        className={`group relative flex items-center rounded-lg transition-colors ${
          isActive
            ? 'bg-[var(--nf-surface-hover)] text-[var(--nf-text)]'
            : 'text-[var(--nf-muted)] hover:bg-[var(--nf-surface-hover)]/60 hover:text-[var(--nf-text)]'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setConfirmDeleteId(null);
            onSelectNote(note.id);
          }}
          className="flex min-w-0 flex-1 items-start gap-2.5 px-2.5 py-2 text-left"
        >
          <FileText
            className={`mt-0.5 h-3.5 w-3.5 shrink-0 transition-colors ${
              isActive
                ? 'text-[#6366F1]'
                : 'text-[var(--nf-subtle)] group-hover:text-[var(--nf-muted)]'
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[13px] font-medium leading-snug">
                {note.title.trim() || 'Tanpa Judul'}
              </p>
              {note.isPinned && (
                <Pin className="h-3 w-3 shrink-0 text-[#6366F1]" />
              )}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[var(--nf-subtle)]">
              {formatRelativeTime(note.updatedAt)}
            </p>
          </div>
        </button>

        {/* Hover pin / delete & inline lightweight confirmation */}
        <div className="flex shrink-0 items-center pr-1.5">
          {isConfirming ? (
            <div className="flex items-center gap-0.5 rounded-md border border-[var(--nf-border)] bg-[var(--nf-surface)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  onDeleteNote(note.id);
                  setConfirmDeleteId(null);
                }}
                title="Konfirmasi hapus"
                aria-label="Konfirmasi hapus catatan"
                className="rounded p-1 text-red-500 transition-colors hover:bg-red-500/15"
              >
                <Check className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                title="Batal"
                aria-label="Batal hapus"
                className="rounded p-1 text-[var(--nf-muted)] transition-colors hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePinNote(note.id, !note.isPinned);
                }}
                title={note.isPinned ? 'Lepas pin' : 'Sematkan catatan'}
                aria-label={
                  note.isPinned ? 'Lepas pin catatan' : 'Sematkan catatan'
                }
                className={`rounded-md p-1 transition-opacity hover:bg-[var(--nf-border)] hover:text-[#6366F1] focus:opacity-100 ${
                  note.isPinned
                    ? 'text-[#6366F1] opacity-100'
                    : 'text-[var(--nf-subtle)] opacity-100 md:opacity-0 md:group-hover:opacity-100'
                }`}
              >
                <Pin className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setConfirmDeleteId(note.id);
                }}
                title="Hapus catatan"
                aria-label={`Hapus ${note.title.trim() || 'catatan'}`}
                className="rounded-md p-1 text-[var(--nf-subtle)] opacity-100 transition-opacity hover:bg-[var(--nf-border)] hover:text-red-500 focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderSubfolderForm = (parentPath: string) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const segment = newSubfolderName.trim().replace(/\//g, '-');
        if (segment) {
          const full = parentPath ? `${parentPath}/${segment}` : segment;
          onCreateFolder(normalizeFolderPath(full));
          if (parentPath) {
            setExpandedFolders((prev) => ({ ...prev, [parentPath]: true }));
          }
        }
        setCreatingSubfolderIn(null);
        setNewSubfolderName('');
      }}
      className="my-1 flex items-center gap-1 rounded-lg border border-[#6366F1]/50 bg-[var(--nf-bg)] px-2 py-1"
    >
      <FolderPlus className="h-3 w-3 shrink-0 text-[#6366F1]" />
      <input
        type="text"
        autoFocus
        value={newSubfolderName}
        onChange={(e) => setNewSubfolderName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setCreatingSubfolderIn(null);
            setNewSubfolderName('');
          }
        }}
        placeholder={parentPath ? 'Nama sub-grup...' : 'Nama grup baru...'}
        maxLength={64}
        className="min-w-0 flex-1 bg-transparent text-xs text-[var(--nf-text)] placeholder-[var(--nf-subtle)] focus:outline-none"
      />
      <button
        type="submit"
        title="Buat grup"
        className="rounded p-1 text-[#6366F1] hover:bg-[#6366F1]/15"
      >
        <Check className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={() => {
          setCreatingSubfolderIn(null);
          setNewSubfolderName('');
        }}
        title="Batal"
        className="rounded p-1 text-[var(--nf-subtle)] hover:text-[var(--nf-text)]"
      >
        <X className="h-3 w-3" />
      </button>
    </form>
  );

  const hasActiveDescendant = (node: FolderTreeNode): boolean => {
    if (node.notes.some((n) => n.id === activeNoteId)) return true;
    return node.children.some((c) => hasActiveDescendant(c));
  };

  const renderFolderNode = (node: FolderTreeNode) => {
    const isExpanded = searchQuery.trim()
      ? node.totalCount > 0
      : Boolean(expandedFolders[node.fullPath]) ||
        creatingSubfolderIn === node.fullPath;
    const hasActiveChild = hasActiveDescendant(node);

    return (
      <div key={node.fullPath} className="space-y-0.5">
        {editingFolder === node.fullPath ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleanSegment = editingFolderValue.trim().replace(/\//g, '-');
              if (cleanSegment && cleanSegment !== node.name) {
                const parts = node.fullPath.split('/');
                parts[parts.length - 1] = cleanSegment;
                onRenameFolder(node.fullPath, parts.join('/'));
              }
              setEditingFolder(null);
            }}
            className="flex items-center gap-1 rounded-lg border border-[#6366F1]/50 bg-[var(--nf-bg)] px-2 py-1"
          >
            <input
              type="text"
              autoFocus
              value={editingFolderValue}
              onChange={(e) => setEditingFolderValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditingFolder(null);
                }
              }}
              maxLength={64}
              aria-label="Nama grup baru"
              className="min-w-0 flex-1 bg-transparent text-xs text-[var(--nf-text)] focus:outline-none"
            />
            <button
              type="submit"
              title="Simpan nama grup"
              className="rounded p-1 text-[#6366F1] hover:bg-[#6366F1]/15"
            >
              <Check className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setEditingFolder(null)}
              title="Batal"
              className="rounded p-1 text-[var(--nf-subtle)] hover:text-[var(--nf-text)]"
            >
              <X className="h-3 w-3" />
            </button>
          </form>
        ) : (
          <div
            className={`group flex items-center rounded-lg transition-colors ${
              hasActiveChild && !isExpanded
                ? 'bg-[var(--nf-surface-hover)]/80 text-[var(--nf-text)]'
                : 'text-[var(--nf-muted)] hover:bg-[var(--nf-surface-hover)]/60 hover:text-[var(--nf-text)]'
            }`}
          >
            <button
              type="button"
              onClick={() => toggleFolder(node.fullPath)}
              aria-expanded={isExpanded}
              className="flex min-w-0 flex-1 items-center gap-2 py-2 pr-2.5 pl-2 text-left transition-all duration-150 md:group-hover:pr-1"
            >
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 text-[var(--nf-subtle)] transition-transform duration-150 ${
                  isExpanded ? 'rotate-90 text-[var(--nf-muted)]' : ''
                }`}
              />
              {isExpanded ? (
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#6366F1]" />
              ) : (
                <Folder className="h-3.5 w-3.5 shrink-0 text-[#6366F1]" />
              )}
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                {node.name}
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-[var(--nf-subtle)]">
                {node.totalCount}
              </span>
            </button>

            {confirmDeleteFolder === node.fullPath ? (
              <div className="mr-1.5 flex items-center gap-0.5 rounded-md border border-[var(--nf-border)] bg-[var(--nf-surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteFolder(node.fullPath);
                    setConfirmDeleteFolder(null);
                  }}
                  title="Hapus grup (catatan tetap aman)"
                  aria-label="Konfirmasi hapus grup"
                  className="rounded p-1 text-red-500 transition-colors hover:bg-red-500/15"
                >
                  <Check className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteFolder(null)}
                  title="Batal"
                  aria-label="Batal hapus grup"
                  className="rounded p-1 text-[var(--nf-muted)] transition-colors hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex shrink-0 items-center overflow-hidden transition-all duration-150 md:w-0 md:opacity-0 md:group-hover:mr-1 md:group-hover:w-auto md:group-hover:opacity-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedFolders((prev) => ({
                      ...prev,
                      [node.fullPath]: true,
                    }));
                    onCreateNote(node.fullPath);
                  }}
                  title={`Buat catatan di ${node.name}`}
                  aria-label={`Buat catatan baru di grup ${node.name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--nf-subtle)] hover:bg-[var(--nf-border)] hover:text-[var(--nf-text)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpandedFolders((prev) => ({
                      ...prev,
                      [node.fullPath]: true,
                    }));
                    setCreatingSubfolderIn(node.fullPath);
                    setNewSubfolderName('');
                  }}
                  title={`Buat sub-grup di ${node.name}`}
                  aria-label={`Buat sub-grup di ${node.name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--nf-subtle)] hover:bg-[var(--nf-border)] hover:text-[var(--nf-text)]"
                >
                  <FolderPlus className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingFolder(node.fullPath);
                    setEditingFolderValue(node.name);
                  }}
                  title={`Ganti nama grup ${node.name}`}
                  aria-label={`Ganti nama grup ${node.name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--nf-subtle)] hover:bg-[var(--nf-border)] hover:text-[var(--nf-text)]"
                >
                  <Pencil className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmDeleteFolder(node.fullPath);
                  }}
                  title={`Hapus grup ${node.name}`}
                  aria-label={`Hapus grup ${node.name}`}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--nf-subtle)] hover:bg-[var(--nf-border)] hover:text-red-500"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        )}

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              key={`${node.fullPath}-items`}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="ml-2.5 space-y-0.5 overflow-hidden border-l border-[var(--nf-border)] pl-1"
            >
              {creatingSubfolderIn === node.fullPath &&
                renderSubfolderForm(node.fullPath)}
              {node.children.map((child) => renderFolderNode(child))}
              {node.notes.map((note) => renderNoteRow(note))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  const sidebarContent = (
    <div className="flex h-full w-full flex-col">
      {/* Header */}
      <div className="flex min-h-14 shrink-0 items-center justify-between border-b border-[var(--nf-border)] px-4 pt-[env(safe-area-inset-top)]">
        <div className="flex flex-col leading-none">
          <div className="flex items-baseline text-[15px] font-semibold tracking-tight">
            <span className="text-[var(--nf-text)]">Note</span>
            <span className="text-[#6366F1]">Flow</span>
          </div>
          <span className="mt-1 text-[10px] tracking-wide text-[var(--nf-subtle)]">
            Crafted by{' '}
            <span className="font-medium text-[var(--nf-muted)]">
              yusufeislan
            </span>
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          title="Tutup sidebar"
          aria-label="Tutup sidebar"
          className="rounded-md p-1.5 text-[var(--nf-muted)] transition-colors hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Action + Quick Search */}
      <div className="space-y-2.5 p-3">
        <button
          type="button"
          onClick={() => onCreateNote('')}
          className="flex w-full items-center justify-between rounded-lg bg-[#6366F1] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#5558E6] active:scale-[0.99]"
        >
          <span className="flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            <span>New Note</span>
          </span>
          <kbd className="hidden rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-normal text-white/85 md:inline-block">
            Alt+N
          </kbd>
        </button>

        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--nf-subtle)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari catatan..."
            aria-label="Cari catatan"
            className="w-full rounded-lg border border-[var(--nf-border)] bg-[var(--nf-bg)] py-1.5 pr-7 pl-8 text-xs text-[var(--nf-text)] placeholder-[var(--nf-subtle)] transition-colors focus:border-[#6366F1]/60 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              title="Bersihkan pencarian"
              aria-label="Bersihkan pencarian"
              className="absolute right-1.5 rounded p-0.5 text-[var(--nf-subtle)] hover:text-[var(--nf-text)]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Notes & Nested Groups List */}
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        <div className="flex items-center justify-between px-2 py-1">
          <span className="truncate text-[11px] font-medium tracking-wider text-[var(--nf-subtle)] uppercase">
            {searchQuery
              ? `Hasil (${filteredNotes.length})`
              : `Scratchpad (${filteredNotes.length})`}
          </span>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                setCreatingSubfolderIn('');
                setNewSubfolderName('');
              }}
              title="Buat grup baru"
              aria-label="Buat grup baru"
              className="inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[11px] text-[var(--nf-subtle)] transition-colors hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
            >
              <FolderPlus className="h-3 w-3" />
            </button>

            <div className="relative" ref={sortMenuRef}>
              <button
                type="button"
                onClick={() => setIsSortMenuOpen((prev) => !prev)}
                title="Urutkan catatan & grup"
                aria-label="Urutkan catatan dan grup"
                aria-expanded={isSortMenuOpen}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] transition-colors ${
                  isSortMenuOpen
                    ? 'bg-[var(--nf-surface-hover)] text-[var(--nf-text)]'
                    : 'text-[var(--nf-subtle)] hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]'
                }`}
              >
                <ArrowUpDown className="h-3 w-3" />
              </button>

              <AnimatePresence>
                {isSortMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14, ease: 'easeOut' }}
                    className="absolute right-0 z-30 mt-1 w-48 overflow-hidden rounded-lg border border-[var(--nf-border)] bg-[var(--nf-surface)] p-1.5 shadow-xl"
                  >
                    <div className="px-2 py-1 text-[10px] font-semibold tracking-wider text-[var(--nf-subtle)] uppercase">
                      Urutkan Catatan
                    </div>
                    {(Object.keys(NOTE_SORT_LABELS) as NoteSortOption[]).map(
                      (opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            onChangeNoteSort(opt);
                            setIsSortMenuOpen(false);
                          }}
                          className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-[var(--nf-text)] transition-colors hover:bg-[var(--nf-surface-hover)]"
                        >
                          <span>{NOTE_SORT_LABELS[opt]}</span>
                          {noteSort === opt && (
                            <Check className="h-3 w-3 text-[#6366F1]" />
                          )}
                        </button>
                      )
                    )}

                    {folders.length > 1 && (
                      <>
                        <div className="my-1 border-t border-[var(--nf-border)]" />
                        <div className="px-2 py-1 text-[10px] font-semibold tracking-wider text-[var(--nf-subtle)] uppercase">
                          Urutkan Grup
                        </div>
                        {(
                          Object.keys(FOLDER_SORT_LABELS) as FolderSortOption[]
                        ).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              onChangeFolderSort(opt);
                              setIsSortMenuOpen(false);
                            }}
                            className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-[var(--nf-text)] transition-colors hover:bg-[var(--nf-surface-hover)]"
                          >
                            <span>{FOLDER_SORT_LABELS[opt]}</span>
                            {folderSort === opt && (
                              <Check className="h-3 w-3 text-[#6366F1]" />
                            )}
                          </button>
                        ))}
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {creatingSubfolderIn === '' && renderSubfolderForm('')}

        {rootFolders.length === 0 && ungroupedNotes.length === 0 ? (
          <p className="px-2.5 py-6 text-center text-xs text-[var(--nf-subtle)]">
            {searchQuery
              ? 'Tidak ada catatan yang cocok.'
              : 'Belum ada catatan.'}
          </p>
        ) : (
          <nav className="mt-1 space-y-1" aria-label="Daftar catatan">
            {rootFolders.map((node) => renderFolderNode(node))}

            {ungroupedNotes.length > 0 && (
              <div className="space-y-0.5 pt-0.5">
                {ungroupedNotes.map((note) => renderNoteRow(note))}
              </div>
            )}
          </nav>
        )}
      </div>

      {/* Footer: Sync Other Device (QR) */}
      <div className="shrink-0 border-t border-[var(--nf-border)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onOpenQrSync}
          className="flex w-full items-center justify-between rounded-lg border border-[var(--nf-border)] bg-[var(--nf-bg)] px-3 py-2 text-xs text-[var(--nf-muted)] transition-colors hover:border-[var(--nf-border-hover)] hover:bg-[var(--nf-surface-hover)] hover:text-[var(--nf-text)]"
        >
          <span className="flex items-center gap-2">
            <Smartphone className="h-3.5 w-3.5 text-[#6366F1]" />
            <span>Sync Other Device</span>
          </span>
          <QrCode className="h-3.5 w-3.5 text-[var(--nf-subtle)]" />
        </button>
      </div>
    </div>
  );

  return (
    <AnimatePresence initial={false}>
      {!isCollapsed && (
        <>
          {/* Mobile Drawer (< md) */}
          <motion.div
            key="mobile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onToggleCollapse}
            className="fixed inset-0 z-30 bg-black/50 md:hidden"
            aria-hidden="true"
          />
          <motion.aside
            key="mobile-drawer"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 left-0 z-40 h-dvh w-[82vw] max-w-[280px] border-r border-[var(--nf-border)] bg-[var(--nf-surface)] select-none md:hidden"
          >
            {sidebarContent}
          </motion.aside>

          {/* Desktop Collapsible & Resizable Sidebar (>= md) */}
          <motion.aside
            key="desktop-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: sidebarWidth, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={
              isResizing
                ? { duration: 0 }
                : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
            className="relative hidden h-full shrink-0 overflow-hidden border-r border-[var(--nf-border)] bg-[var(--nf-surface)] select-none md:block"
          >
            {sidebarContent}

            {/* Drag Resize Handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Ubah lebar sidebar"
              onMouseDown={(e) => {
                e.preventDefault();
                setIsResizing(true);
              }}
              className={`absolute inset-y-0 right-0 z-20 w-1.5 cursor-col-resize transition-colors ${
                isResizing
                  ? 'bg-[#6366F1]/70'
                  : 'bg-transparent hover:bg-[#6366F1]/40'
              }`}
            />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

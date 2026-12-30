import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { EditorArea } from './components/EditorArea';
import { QrSyncModal } from './components/QrSyncModal';
import { Sidebar } from './components/Sidebar';
import { Toast, type ToastState } from './components/Toast';
import { useNotesApi } from './hooks/useNotesApi';
import { rotateWorkspaceKeyApi } from './services/api';
import type { Note } from './types/note';
import {
  sortFolders,
  type FolderSortOption,
  type NoteSortOption,
} from './utils/sortNotes';
import {
  resolveInitialWorkspaceKey,
  saveStoredWorkspaceKey,
} from './utils/workspaceKey';

const SORT_PREFS_KEY = 'noteflow_sort_prefs_v1';
const SIDEBAR_WIDTH_KEY = 'noteflow_sidebar_width_v1';
const THEME_STORAGE_KEY = 'noteflow_theme_v1';
const CUSTOM_FOLDERS_KEY = 'noteflow_custom_folders_v1';
const DEFAULT_SIDEBAR_WIDTH = 256;
export const MIN_SIDEBAR_WIDTH = 200;
export const MAX_SIDEBAR_WIDTH = 460;

async function copyToClipboard(
  plainText: string,
  htmlContent?: string
): Promise<void> {
  if (
    htmlContent &&
    typeof ClipboardItem !== 'undefined' &&
    window.isSecureContext &&
    navigator.clipboard?.write
  ) {
    const htmlBlob = new Blob([htmlContent], { type: 'text/html' });
    const textBlob = new Blob([plainText], { type: 'text/plain' });
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': htmlBlob,
        'text/plain': textBlob,
      }),
    ]);
    return;
  }

  if (window.isSecureContext && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(plainText);
    return;
  }

  const textarea = document.createElement('textarea');
  textarea.value = plainText;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) {
    throw new Error('Clipboard copy failed');
  }
}

function loadCustomFolders(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FOLDERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is string => typeof x === 'string');
      }
    }
  } catch {
    // Ignore storage error
  }
  return [];
}

type ThemeMode = 'dark' | 'light';

function loadTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light'
      ? 'light'
      : 'dark';
  } catch {
    return 'dark';
  }
}

function clampSidebarWidth(width: number): number {
  return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, width));
}

function loadSidebarWidth(): number {
  try {
    const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (!Number.isNaN(parsed) && parsed > 0) {
        return clampSidebarWidth(parsed);
      }
    }
  } catch {
    // Ignore storage error
  }
  return DEFAULT_SIDEBAR_WIDTH;
}

function loadSortPrefs(): {
  noteSort: NoteSortOption;
  folderSort: FolderSortOption;
} {
  try {
    const raw = localStorage.getItem(SORT_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        noteSort: parsed.noteSort || 'updated-desc',
        folderSort: parsed.folderSort || 'alpha-asc',
      };
    }
  } catch {
    // Ignore storage error
  }
  return { noteSort: 'updated-desc', folderSort: 'alpha-asc' };
}

function prepareForDocsAndExcel(html: string): {
  html: string;
  plainText: string;
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  // Convert Tiptap task lists into line-by-line <div> items with Unicode checkboxes
  doc.querySelectorAll('ul[data-type="taskList"]').forEach((taskList) => {
    const fragment = doc.createDocumentFragment();
    taskList.querySelectorAll(':scope > li').forEach((item) => {
      const checked = item.getAttribute('data-checked') === 'true';
      const contentDiv = item.querySelector(':scope > div');
      const inner = (contentDiv ? contentDiv.innerHTML : item.innerHTML).trim();
      if (!inner || inner === '<br>') return;
      const lineDiv = doc.createElement('div');
      lineDiv.innerHTML = `${checked ? '☑' : '☐'} ${inner}`;
      fragment.appendChild(lineDiv);
    });
    taskList.replaceWith(fragment);
  });

  // Unwrap <p> inside <li> so lists don't get extra blank lines in Docs/Excel
  doc.querySelectorAll('li > p').forEach((p) => {
    const parent = p.parentElement;
    if (!parent) return;
    while (p.firstChild) {
      parent.insertBefore(p.firstChild, p);
    }
    p.remove();
  });

  // Replace <p> with <div> and skip empty paragraphs so rows stay compact
  doc.querySelectorAll('p').forEach((p) => {
    const textOnly = (p.textContent ?? '').trim();
    const hasContent = textOnly.length > 0 || p.querySelector('img, code');
    if (!hasContent) {
      p.remove();
      return;
    }
    const div = doc.createElement('div');
    div.innerHTML = p.innerHTML;
    p.replaceWith(div);
  });

  // Build matching line-by-line plain text fallback
  const lines: string[] = [];
  Array.from(doc.body.children).forEach((el) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'ul') {
      el.querySelectorAll(':scope > li').forEach((li) => {
        const text = (li.textContent ?? '').trim();
        if (text) lines.push(`• ${text}`);
      });
    } else if (tag === 'ol') {
      el.querySelectorAll(':scope > li').forEach((li, idx) => {
        const text = (li.textContent ?? '').trim();
        if (text) lines.push(`${idx + 1}. ${text}`);
      });
    } else {
      const text = (el.textContent ?? '').trim();
      if (text) lines.push(text);
    }
  });

  return {
    html: doc.body.innerHTML,
    plainText: lines.join('\n'),
  };
}

function extractUncheckedChecklist(html: string): {
  html: string;
  plainText: string;
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const unchecked = doc.querySelectorAll(
    'ul[data-type="taskList"] > li[data-checked="false"]'
  );

  const lines: string[] = [];
  const wrapper = doc.createElement('div');

  unchecked.forEach((item) => {
    const contentDiv = item.querySelector(':scope > div');
    const inner = (contentDiv ? contentDiv.innerHTML : item.innerHTML).trim();
    const text = (contentDiv ? contentDiv.textContent : item.textContent)?.trim();
    if (!inner || !text) return;

    const lineDiv = doc.createElement('div');
    lineDiv.innerHTML = `☐ ${inner}`;
    wrapper.appendChild(lineDiv);
    lines.push(`☐ ${text}`);
  });

  return {
    html: wrapper.innerHTML,
    plainText: lines.join('\n'),
  };
}

export function App() {
  const [workspaceKey, setWorkspaceKey] = useState<string>(() =>
    resolveInitialWorkspaceKey()
  );
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (
      message: string,
      variant: 'success' | 'error' = 'success',
      action?: { label: string; onAction: () => void }
    ) => {
      setToast({
        message,
        variant,
        actionLabel: action?.label,
        onAction: action?.onAction,
      });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const duration = action ? 4500 : variant === 'error' ? 3600 : 2400;
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, duration);
    },
    []
  );

  const handleApiError = useCallback(
    (message: string) => {
      showToast(message, 'error');
    },
    [showToast]
  );

  const {
    notes,
    activeNote,
    activeNoteId,
    setActiveNoteId,
    isLoading,
    connectionError,
    saveStatus,
    reloadNotes,
    createNote,
    updateNote,
    deleteNote,
    undoDeleteNote,
    renameFolder,
    deleteFolder,
  } = useNotesApi(workspaceKey, handleApiError);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [noteSort, setNoteSort] = useState<NoteSortOption>(
    () => loadSortPrefs().noteSort
  );
  const [folderSort, setFolderSort] = useState<FolderSortOption>(
    () => loadSortPrefs().folderSort
  );
  const [sidebarWidth, setSidebarWidth] = useState<number>(loadSidebarWidth);
  const [theme, setTheme] = useState<ThemeMode>(loadTheme);
  const [customFolders, setCustomFolders] =
    useState<string[]>(loadCustomFolders);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(customFolders));
    } catch {
      // Ignore storage error
    }
  }, [customFolders]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0A0A0C' : '#FFFFFF');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    } catch {
      // Ignore storage error
    }
  }, [sidebarWidth]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SORT_PREFS_KEY,
        JSON.stringify({ noteSort, folderSort })
      );
    } catch {
      // Ignore storage error
    }
  }, [noteSort, folderSort]);

  const folders = useMemo(
    () => sortFolders(notes, folderSort, customFolders),
    [customFolders, folderSort, notes]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleCopySyncLink = useCallback(
    async (syncUrl: string) => {
      try {
        await copyToClipboard(syncUrl);
        showToast('Link sync berhasil disalin');
      } catch {
        showToast('Gagal menyalin link sync', 'error');
      }
    },
    [showToast]
  );

  const handleRotateWorkspaceKey = useCallback(async () => {
    try {
      const { newWorkspaceKey } = await rotateWorkspaceKeyApi();
      const saved = saveStoredWorkspaceKey(newWorkspaceKey);
      setWorkspaceKey(saved);
      showToast('Kode sync diperbarui — link lama sudah tidak aktif');
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memperbarui kode sync';
      showToast(msg, 'error');
      return false;
    }
  }, [showToast]);

  const handleCreateNote = useCallback(
    async (folder = '') => {
      const created = await createNote(folder);
      if (created && window.innerWidth < 768) {
        setIsSidebarCollapsed(true);
      }
    },
    [createNote]
  );

  // Global shortcuts: Ctrl+K (Command Palette), Alt+N (New Note), Ctrl+\ (Focus Mode), Escape (Exit Focus Mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isQrModalOpen) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (isCommandPaletteOpen) return;

      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleCreateNote();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        setIsFocusMode((prev) => !prev);
        return;
      }

      if (e.key === 'Escape' && isFocusMode) {
        setIsFocusMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCreateNote, isCommandPaletteOpen, isFocusMode, isQrModalOpen]);

  const handleSelectNote = (id: string) => {
    setActiveNoteId(id);
    if (window.innerWidth < 768) {
      setIsSidebarCollapsed(true);
    }
  };

  const handleDeleteNote = (id: string) => {
    const removed = deleteNote(id);
    if (removed) {
      showToast('Catatan dihapus', 'success', {
        label: 'Urungkan',
        onAction: () => {
          undoDeleteNote(id);
          setToast(null);
        },
      });
    }
  };

  const handleClearNote = (id: string) => {
    updateNote(id, { content: '' });
    showToast('Isi catatan dikosongkan');
  };

  const handleClearCompletedTasks = (id: string, nextHtml: string) => {
    updateNote(id, { content: nextHtml });
    showToast('Checklist selesai dibersihkan');
  };

  const handleCopyUnchecked = async (note: Note) => {
    const { html: htmlContent, plainText } = extractUncheckedChecklist(
      note.content
    );
    if (!plainText) {
      showToast('Tidak ada checklist yang belum selesai');
      return;
    }

    try {
      await copyToClipboard(plainText, htmlContent);
      showToast('Checklist belum selesai disalin');
    } catch {
      showToast('Gagal menyalin ke clipboard', 'error');
    }
  };

  const handleCopyNote = async (note: Note, fallbackPlainText: string) => {
    const { html: htmlContent, plainText } = prepareForDocsAndExcel(
      note.content
    );
    const textContent = plainText || fallbackPlainText;

    try {
      await copyToClipboard(textContent, htmlContent);
      showToast('Isi catatan disalin per baris untuk Docs/Excel');
    } catch {
      showToast('Gagal menyalin ke clipboard', 'error');
    }
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--nf-bg)] text-[var(--nf-text)]">
      <Sidebar
        notes={notes}
        activeNoteId={activeNoteId}
        folders={folders}
        customFolders={customFolders}
        noteSort={noteSort}
        folderSort={folderSort}
        sidebarWidth={sidebarWidth}
        isCollapsed={isSidebarCollapsed || isFocusMode}
        onSelectNote={handleSelectNote}
        onChangeNoteSort={setNoteSort}
        onChangeFolderSort={setFolderSort}
        onResizeSidebar={(w) => setSidebarWidth(clampSidebarWidth(w))}
        onCreateNote={handleCreateNote}
        onDeleteNote={handleDeleteNote}
        onTogglePinNote={(id, nextPinned) =>
          updateNote(id, { isPinned: nextPinned })
        }
        onCreateFolder={(folderPath) => {
          if (!folderPath) return;
          setCustomFolders((prev) =>
            prev.includes(folderPath) ? prev : [...prev, folderPath]
          );
        }}
        onRenameFolder={(oldFolder, newFolder) => {
          setCustomFolders((prev) =>
            prev.map((f) => {
              if (f === oldFolder) return newFolder;
              if (f.startsWith(`${oldFolder}/`)) {
                return `${newFolder}${f.slice(oldFolder.length)}`;
              }
              return f;
            })
          );
          void renameFolder(oldFolder, newFolder).then((ok) => {
            if (ok) showToast(`Grup diubah menjadi "${newFolder}"`);
          });
        }}
        onDeleteFolder={(folder) => {
          setCustomFolders((prev) =>
            prev.filter((f) => f !== folder && !f.startsWith(`${folder}/`))
          );
          void deleteFolder(folder).then((ok) => {
            if (ok) showToast(`Grup "${folder}" dihapus`);
          });
        }}
        onToggleCollapse={() => setIsSidebarCollapsed(true)}
        onOpenQrSync={() => setIsQrModalOpen(true)}
      />

      <EditorArea
        note={activeNote}
        folders={folders}
        theme={theme}
        isLoading={isLoading}
        connectionError={connectionError}
        isSidebarCollapsed={isSidebarCollapsed}
        isFocusMode={isFocusMode}
        saveStatus={saveStatus}
        onExpandSidebar={() => setIsSidebarCollapsed(false)}
        onToggleFocusMode={() => setIsFocusMode((prev) => !prev)}
        onToggleTheme={() =>
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
        }
        onUpdateNote={updateNote}
        onCopyNote={handleCopyNote}
        onCopyUnchecked={handleCopyUnchecked}
        onCreateNote={handleCreateNote}
        onClearNote={handleClearNote}
        onClearCompletedTasks={handleClearCompletedTasks}
        onRetryConnection={reloadNotes}
      />

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        notes={notes}
        theme={theme}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectNote={handleSelectNote}
        onCreateNote={() => void handleCreateNote()}
        onToggleFocusMode={() => setIsFocusMode((prev) => !prev)}
        onToggleTheme={() =>
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
        }
      />

      <QrSyncModal
        isOpen={isQrModalOpen}
        workspaceKey={workspaceKey}
        onClose={() => setIsQrModalOpen(false)}
        onCopySyncLink={handleCopySyncLink}
        onRotateWorkspaceKey={handleRotateWorkspaceKey}
      />

      <Toast toast={toast} />
    </div>
  );
}

export default App;

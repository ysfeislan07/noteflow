import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorArea } from './components/EditorArea';
import { QrSyncModal } from './components/QrSyncModal';
import { Sidebar } from './components/Sidebar';
import { Toast, type ToastState } from './components/Toast';
import { useNotesApi } from './hooks/useNotesApi';
import type { Note } from './types/note';
import {
  sortFolders,
  type FolderSortOption,
  type NoteSortOption,
} from './utils/sortNotes';
import { resolveInitialWorkspaceKey } from './utils/workspaceKey';

const SORT_PREFS_KEY = 'noteflow_sort_prefs_v1';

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

function prepareHtmlForGoogleDocs(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  // Convert Tiptap task lists into clean bullet items with Unicode checkboxes
  doc.querySelectorAll('ul[data-type="taskList"]').forEach((taskList) => {
    const cleanList = doc.createElement('ul');
    taskList.querySelectorAll(':scope > li').forEach((item) => {
      const checked = item.getAttribute('data-checked') === 'true';
      const newLi = doc.createElement('li');
      const contentDiv = item.querySelector(':scope > div');
      const inner = contentDiv ? contentDiv.innerHTML : item.innerHTML;
      newLi.innerHTML = `${checked ? '☑' : '☐'} ${inner}`;
      cleanList.appendChild(newLi);
    });
    taskList.replaceWith(cleanList);
  });

  // Unwrap <p> inside <li> so lists don't get extra blank lines in Docs/Sheets
  doc.querySelectorAll('li > p').forEach((p) => {
    const parent = p.parentElement;
    if (!parent) return;
    while (p.firstChild) {
      parent.insertBefore(p.firstChild, p);
    }
    p.remove();
  });

  // Replace <p> with <div> so Google Docs/Sheets don't insert blank-line gaps between paragraphs
  doc.querySelectorAll('p').forEach((p) => {
    const div = doc.createElement('div');
    div.innerHTML = p.innerHTML.trim() ? p.innerHTML : '<br>';
    p.replaceWith(div);
  });

  return doc.body.innerHTML;
}

export function App() {
  const [workspaceKey] = useState<string>(() => resolveInitialWorkspaceKey());
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, variant: 'success' | 'error' = 'success') => {
      setToast({ message, variant });
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, variant === 'error' ? 3600 : 2400);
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
  } = useNotesApi(workspaceKey, handleApiError);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');
  const [noteSort, setNoteSort] = useState<NoteSortOption>(
    () => loadSortPrefs().noteSort
  );
  const [folderSort, setFolderSort] = useState<FolderSortOption>(
    () => loadSortPrefs().folderSort
  );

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
    () => sortFolders(notes, folderSort),
    [notes, folderSort]
  );

  const activeFolderFilter =
    selectedFolder === 'ALL' ||
    selectedFolder === 'NONE' ||
    folders.includes(selectedFolder)
      ? selectedFolder
      : 'ALL';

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
        await navigator.clipboard.writeText(syncUrl);
        showToast('Link sync berhasil disalin');
      } catch {
        showToast('Gagal menyalin link sync', 'error');
      }
    },
    [showToast]
  );

  const handleCreateNote = useCallback(async () => {
    const defaultFolder =
      activeFolderFilter !== 'ALL' && activeFolderFilter !== 'NONE'
        ? activeFolderFilter
        : '';
    const created = await createNote(defaultFolder);
    if (created && window.innerWidth < 768) {
      setIsSidebarCollapsed(true);
    }
  }, [activeFolderFilter, createNote]);

  // Global shortcuts: Alt+N (New Note), Ctrl+\ (Focus Mode), Escape (Exit Focus Mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isQrModalOpen) return;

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
  }, [handleCreateNote, isFocusMode, isQrModalOpen]);

  const handleSelectNote = (id: string) => {
    setActiveNoteId(id);
    if (window.innerWidth < 768) {
      setIsSidebarCollapsed(true);
    }
  };

  const handleDeleteNote = async (id: string) => {
    const ok = await deleteNote(id);
    if (ok) {
      showToast('Catatan dihapus');
    }
  };

  const handleClearNote = (id: string) => {
    updateNote(id, { content: '' });
    showToast('Isi catatan dikosongkan');
  };

  const handleCopyNote = async (note: Note, plainText: string) => {
    const title = note.title.trim();
    const docsHtmlBody = prepareHtmlForGoogleDocs(note.content);
    const htmlContent = title
      ? `<h1>${title.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</h1>${docsHtmlBody}`
      : docsHtmlBody;
    const textContent = title ? `${title}\n\n${plainText}` : plainText;

    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
        const htmlBlob = new Blob([htmlContent], { type: 'text/html' });
        const textBlob = new Blob([textContent], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob,
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(textContent);
      }
      showToast('Berhasil disalin untuk Google Docs');
    } catch {
      showToast('Gagal menyalin ke clipboard', 'error');
    }
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#0A0A0C] text-[#F4F4F5]">
      <Sidebar
        notes={notes}
        activeNoteId={activeNoteId}
        folders={folders}
        selectedFolder={activeFolderFilter}
        noteSort={noteSort}
        folderSort={folderSort}
        isCollapsed={isSidebarCollapsed || isFocusMode}
        onSelectNote={handleSelectNote}
        onSelectFolder={setSelectedFolder}
        onChangeNoteSort={setNoteSort}
        onChangeFolderSort={setFolderSort}
        onCreateNote={handleCreateNote}
        onDeleteNote={handleDeleteNote}
        onToggleCollapse={() => setIsSidebarCollapsed(true)}
        onOpenQrSync={() => setIsQrModalOpen(true)}
      />

      <EditorArea
        note={activeNote}
        folders={folders}
        isLoading={isLoading}
        connectionError={connectionError}
        isSidebarCollapsed={isSidebarCollapsed}
        isFocusMode={isFocusMode}
        saveStatus={saveStatus}
        onExpandSidebar={() => setIsSidebarCollapsed(false)}
        onToggleFocusMode={() => setIsFocusMode((prev) => !prev)}
        onUpdateNote={updateNote}
        onCopyNote={handleCopyNote}
        onCreateNote={handleCreateNote}
        onClearNote={handleClearNote}
        onRetryConnection={reloadNotes}
      />

      <QrSyncModal
        isOpen={isQrModalOpen}
        workspaceKey={workspaceKey}
        onClose={() => setIsQrModalOpen(false)}
        onCopySyncLink={handleCopySyncLink}
      />

      <Toast toast={toast} />
    </div>
  );
}

export default App;

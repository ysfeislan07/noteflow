import type { Note } from '../types/note';

export type NoteSortOption =
  | 'updated-desc'
  | 'updated-asc'
  | 'title-asc'
  | 'title-desc'
  | 'created-desc';

export type FolderSortOption = 'alpha-asc' | 'alpha-desc' | 'recent';

export const NOTE_SORT_LABELS: Record<NoteSortOption, string> = {
  'updated-desc': 'Terbaru diubah',
  'updated-asc': 'Terlama diubah',
  'title-asc': 'Judul A–Z',
  'title-desc': 'Judul Z–A',
  'created-desc': 'Terbaru dibuat',
};

export const FOLDER_SORT_LABELS: Record<FolderSortOption, string> = {
  'alpha-asc': 'Abjad A–Z',
  'alpha-desc': 'Abjad Z–A',
  recent: 'Aktivitas terbaru',
};

export interface FolderTreeNode {
  name: string;
  fullPath: string;
  children: FolderTreeNode[];
  notes: Note[];
  totalCount: number;
  latestUpdatedAt: number;
}

export function normalizeFolderPath(raw: string): string {
  return raw
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)
    .join('/')
    .slice(0, 255);
}

function toTimestamp(iso?: string): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

export function sortNotes(notes: Note[], sortBy: NoteSortOption): Note[] {
  const copy = [...notes];
  const pinCompare = (a: Note, b: Note) =>
    Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));

  switch (sortBy) {
    case 'updated-asc':
      return copy.sort(
        (a, b) =>
          pinCompare(a, b) ||
          toTimestamp(a.updatedAt) - toTimestamp(b.updatedAt)
      );
    case 'title-asc':
      return copy.sort(
        (a, b) =>
          pinCompare(a, b) ||
          (a.title.trim() || 'Tanpa Judul').localeCompare(
            b.title.trim() || 'Tanpa Judul',
            'id',
            { sensitivity: 'base' }
          )
      );
    case 'title-desc':
      return copy.sort(
        (a, b) =>
          pinCompare(a, b) ||
          (b.title.trim() || 'Tanpa Judul').localeCompare(
            a.title.trim() || 'Tanpa Judul',
            'id',
            { sensitivity: 'base' }
          )
      );
    case 'created-desc':
      return copy.sort(
        (a, b) =>
          pinCompare(a, b) ||
          toTimestamp(b.createdAt ?? b.updatedAt) -
            toTimestamp(a.createdAt ?? a.updatedAt)
      );
    case 'updated-desc':
    default:
      return copy.sort(
        (a, b) =>
          pinCompare(a, b) ||
          toTimestamp(b.updatedAt) - toTimestamp(a.updatedAt)
      );
  }
}

export function sortFolders(
  notes: Note[],
  sortBy: FolderSortOption,
  extraFolders: string[] = []
): string[] {
  const latestByFolder = new Map<string, number>();

  extraFolders.forEach((raw) => {
    const f = normalizeFolderPath(raw);
    if (f && !latestByFolder.has(f)) {
      latestByFolder.set(f, 0);
    }
  });

  notes.forEach((n) => {
    const folder = normalizeFolderPath(n.folder ?? '');
    if (!folder) return;
    const ts = toTimestamp(n.updatedAt);
    const prev = latestByFolder.get(folder) ?? 0;
    if (ts > prev) {
      latestByFolder.set(folder, ts);
    }
  });

  const folderNames = Array.from(latestByFolder.keys());

  switch (sortBy) {
    case 'alpha-desc':
      return folderNames.sort((a, b) =>
        b.localeCompare(a, 'id', { sensitivity: 'base' })
      );
    case 'recent':
      return folderNames.sort(
        (a, b) =>
          (latestByFolder.get(b) ?? 0) - (latestByFolder.get(a) ?? 0)
      );
    case 'alpha-asc':
    default:
      return folderNames.sort((a, b) =>
        a.localeCompare(b, 'id', { sensitivity: 'base' })
      );
  }
}

function finalizeTree(
  node: FolderTreeNode,
  noteSort: NoteSortOption,
  folderSort: FolderSortOption
): FolderTreeNode {
  const sortedNotes = sortNotes(node.notes, noteSort);
  const finalizedChildren = node.children.map((child) =>
    finalizeTree(child, noteSort, folderSort)
  );

  switch (folderSort) {
    case 'alpha-desc':
      finalizedChildren.sort((a, b) =>
        b.name.localeCompare(a.name, 'id', { sensitivity: 'base' })
      );
      break;
    case 'recent':
      finalizedChildren.sort(
        (a, b) =>
          b.latestUpdatedAt - a.latestUpdatedAt ||
          a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })
      );
      break;
    case 'alpha-asc':
    default:
      finalizedChildren.sort((a, b) =>
        a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })
      );
      break;
  }

  let totalCount = sortedNotes.length;
  let latestUpdatedAt = sortedNotes.reduce(
    (max, n) => Math.max(max, toTimestamp(n.updatedAt)),
    0
  );

  finalizedChildren.forEach((child) => {
    totalCount += child.totalCount;
    if (child.latestUpdatedAt > latestUpdatedAt) {
      latestUpdatedAt = child.latestUpdatedAt;
    }
  });

  return {
    ...node,
    children: finalizedChildren,
    notes: sortedNotes,
    totalCount,
    latestUpdatedAt,
  };
}

export function buildFolderTree(
  notes: Note[],
  extraFolders: string[],
  noteSort: NoteSortOption,
  folderSort: FolderSortOption
): { rootFolders: FolderTreeNode[]; ungroupedNotes: Note[] } {
  const root: FolderTreeNode = {
    name: '',
    fullPath: '',
    children: [],
    notes: [],
    totalCount: 0,
    latestUpdatedAt: 0,
  };

  const ensurePath = (rawPath: string): FolderTreeNode => {
    const normalized = normalizeFolderPath(rawPath);
    if (!normalized) return root;
    const parts = normalized.split('/');
    let current = root;
    let builtPath = '';

    for (const part of parts) {
      builtPath = builtPath ? `${builtPath}/${part}` : part;
      let child = current.children.find((c) => c.name === part);
      if (!child) {
        child = {
          name: part,
          fullPath: builtPath,
          children: [],
          notes: [],
          totalCount: 0,
          latestUpdatedAt: 0,
        };
        current.children.push(child);
      }
      current = child;
    }

    return current;
  };

  extraFolders.forEach((path) => {
    ensurePath(path);
  });

  notes.forEach((note) => {
    const folderPath = normalizeFolderPath(note.folder ?? '');
    if (!folderPath) {
      root.notes.push(note);
    } else {
      const targetNode = ensurePath(folderPath);
      targetNode.notes.push(note);
    }
  });

  const finalizedRoot = finalizeTree(root, noteSort, folderSort);
  return {
    rootFolders: finalizedRoot.children,
    ungroupedNotes: finalizedRoot.notes,
  };
}

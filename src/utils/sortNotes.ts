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
  sortBy: FolderSortOption
): string[] {
  const latestByFolder = new Map<string, number>();

  notes.forEach((n) => {
    const folder = n.folder?.trim();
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

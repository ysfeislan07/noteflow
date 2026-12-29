export interface NoteTemplate {
  id: string;
  label: string;
  defaultTitle: () => string;
  content: string;
}

function todayFormatted(): string {
  return new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'meeting',
    label: 'Notulensi Meeting',
    defaultTitle: () => `Meeting — ${todayFormatted()}`,
    content: `
      <h2>Poin Diskusi</h2>
      <ul>
        <li><p></p></li>
      </ul>
      <h2>Keputusan &amp; Action Items</h2>
      <ul data-type="taskList">
        <li data-type="taskItem" data-checked="false"><p></p></li>
      </ul>
    `.trim(),
  },
  {
    id: 'daily',
    label: 'Daily Log',
    defaultTitle: () => `Daily Log — ${todayFormatted()}`,
    content: `
      <h2>Fokus Hari Ini</h2>
      <ul data-type="taskList">
        <li data-type="taskItem" data-checked="false"><p></p></li>
      </ul>
      <h2>Catatan / Kendala</h2>
      <ul>
        <li><p></p></li>
      </ul>
    `.trim(),
  },
  {
    id: 'checklist',
    label: 'Checklist Tugas',
    defaultTitle: () => `Daftar Tugas — ${todayFormatted()}`,
    content: `
      <ul data-type="taskList">
        <li data-type="taskItem" data-checked="false"><p></p></li>
        <li data-type="taskItem" data-checked="false"><p></p></li>
      </ul>
    `.trim(),
  },
];

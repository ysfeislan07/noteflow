import type { Note } from '../types/note';

export function createOnboardingNote(): Note {
  return {
    id: 'welcome-note',
    title: 'Selamat datang di NOTEFLOW',
    updatedAt: new Date().toISOString(),
    content: `
      <p>Scratchpad cepat untuk mencatat saat meeting atau Zoom sebelum dirapikan ke <strong>Google Docs</strong>.</p>
      <h2>Cara Pakai Cepat</h2>
      <ul>
        <li>Tekan <strong>Alt + N</strong> atau klik <strong>+ New Note</strong> di sidebar untuk membuat catatan baru.</li>
        <li>Gunakan toolbar tipis di atas atau pintasan Markdown seperti <code>#</code>, <code>-</code>, <code>1.</code>, dan <code>[]</code> untuk <em>checklist</em>.</li>
        <li>Semua ketikan otomatis tersimpan lokal di browser Anda.</li>
      </ul>
      <h2>Contoh Action Items</h2>
      <ul data-type="taskList">
        <li data-type="taskItem" data-checked="true"><p>Buka NOTEFLOW berdampingan dengan Zoom</p></li>
        <li data-type="taskItem" data-checked="false"><p>Catat poin diskusi utama &amp; keputusan tim</p></li>
        <li data-type="taskItem" data-checked="false"><p>Salin catatan ke Google Docs setelah meeting selesai</p></li>
      </ul>
    `.trim(),
  };
}

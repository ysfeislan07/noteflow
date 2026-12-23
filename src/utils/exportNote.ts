import type { Note } from '../types/note';

function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-_]/g, '')
    .replace(/\s+/g, '-');
  return cleaned || 'noteflow-catatan';
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function nodeToMarkdown(node: ChildNode): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const childrenMd = Array.from(el.childNodes).map(nodeToMarkdown).join('');

  switch (tag) {
    case 'h1':
      return `# ${childrenMd.trim()}\n\n`;
    case 'h2':
      return `## ${childrenMd.trim()}\n\n`;
    case 'h3':
      return `### ${childrenMd.trim()}\n\n`;
    case 'p':
      return `${childrenMd}\n\n`;
    case 'strong':
    case 'b':
      return `**${childrenMd}**`;
    case 'em':
    case 'i':
      return `*${childrenMd}*`;
    case 'code':
      return `\`${childrenMd}\``;
    case 'blockquote':
      return `${childrenMd
        .trim()
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n')}\n\n`;
    case 'ul': {
      const isTaskList = el.getAttribute('data-type') === 'taskList';
      const items = Array.from(el.children)
        .map((li) => {
          const text = Array.from(li.childNodes)
            .map(nodeToMarkdown)
            .join('')
            .trim();
          if (isTaskList) {
            const checked = li.getAttribute('data-checked') === 'true';
            return `- [${checked ? 'x' : ' '}] ${text}`;
          }
          return `- ${text}`;
        })
        .join('\n');
      return `${items}\n\n`;
    }
    case 'ol': {
      const items = Array.from(el.children)
        .map((li, index) => {
          const text = Array.from(li.childNodes)
            .map(nodeToMarkdown)
            .join('')
            .trim();
          return `${index + 1}. ${text}`;
        })
        .join('\n');
      return `${items}\n\n`;
    }
    case 'br':
      return '\n';
    default:
      return childrenMd;
  }
}

export function htmlToMarkdown(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const bodyMd = Array.from(doc.body.childNodes)
    .map(nodeToMarkdown)
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return bodyMd;
}

export function downloadNoteAsMarkdown(note: Note) {
  const title = note.title.trim();
  const body = htmlToMarkdown(note.content);
  const fullContent = title ? `# ${title}\n\n${body}` : body;
  triggerDownload(
    `${sanitizeFilename(title)}.md`,
    `${fullContent}\n`,
    'text/markdown;charset=utf-8'
  );
}

export function downloadNoteAsText(note: Note, plainText: string) {
  const title = note.title.trim();
  const fullContent = title ? `${title}\n\n${plainText}` : plainText;
  triggerDownload(
    `${sanitizeFilename(title)}.txt`,
    `${fullContent.trim()}\n`,
    'text/plain;charset=utf-8'
  );
}

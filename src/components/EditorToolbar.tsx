import type { Editor } from '@tiptap/react';
import {
  Bold,
  CheckSquare,
  Clock,
  Heading2,
  Italic,
  List,
  ListOrdered,
} from 'lucide-react';

interface EditorToolbarProps {
  editor: Editor | null;
  onInsertTimestamp: () => void;
}

interface ToolbarItem {
  label: string;
  shortcut: string;
  icon: typeof Bold;
  isActive: () => boolean;
  onClick: () => void;
}

export function EditorToolbar({
  editor,
  onInsertTimestamp,
}: EditorToolbarProps) {
  if (!editor) return null;

  const items: ToolbarItem[] = [
    {
      label: 'Heading',
      shortcut: 'Ctrl+Alt+2',
      icon: Heading2,
      isActive: () => editor.isActive('heading', { level: 2 }),
      onClick: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: 'Bold',
      shortcut: 'Ctrl+B',
      icon: Bold,
      isActive: () => editor.isActive('bold'),
      onClick: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: 'Italic',
      shortcut: 'Ctrl+I',
      icon: Italic,
      isActive: () => editor.isActive('italic'),
      onClick: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: 'Bullet List',
      shortcut: 'Ctrl+Shift+8',
      icon: List,
      isActive: () => editor.isActive('bulletList'),
      onClick: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: 'Numbered List',
      shortcut: 'Ctrl+Shift+7',
      icon: ListOrdered,
      isActive: () => editor.isActive('orderedList'),
      onClick: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: 'Checklist',
      shortcut: '[]',
      icon: CheckSquare,
      isActive: () => editor.isActive('taskList'),
      onClick: () => editor.chain().focus().toggleTaskList().run(),
    },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Format teks"
      className="flex touch-pan-x items-center gap-0.5 overflow-x-auto border-b border-[var(--nf-border)]/70 bg-[var(--nf-bg)]/90 px-3 py-1.5 backdrop-blur-sm sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-3xl items-center gap-1">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.isActive();
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              title={`${item.label} (${item.shortcut})`}
              aria-label={item.label}
              aria-pressed={active}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors sm:h-7 sm:w-7 ${
                active
                  ? 'bg-[#6366F1]/18 text-[#6366F1]'
                  : 'text-[var(--nf-muted)] hover:bg-[var(--nf-surface)] hover:text-[var(--nf-text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          );
        })}

        <span
          className="mx-1 h-4 w-px shrink-0 bg-[var(--nf-border)]"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={onInsertTimestamp}
          title="Sisipkan Timestamp (Ctrl+Shift+T)"
          aria-label="Sisipkan Timestamp"
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs text-[var(--nf-muted)] transition-colors hover:bg-[var(--nf-surface)] hover:text-[var(--nf-text)] sm:h-7 sm:px-2"
        >
          <Clock className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Timestamp</span>
        </button>
      </div>
    </div>
  );
}

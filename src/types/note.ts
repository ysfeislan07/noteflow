export interface Note {
  id: string;
  folder?: string;
  title: string;
  content: string;
  createdAt?: string;
  updatedAt: string;
}

export type SaveStatus = 'saved' | 'saving' | 'error';

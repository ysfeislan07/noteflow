import type { Note } from '../types/note';
import { getStoredWorkspaceKey } from '../utils/workspaceKey';

const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

async function request<T>(
  path: string,
  options?: RequestInit,
  workspaceKeyOverride?: string
): Promise<T> {
  const workspaceKey = workspaceKeyOverride ?? getStoredWorkspaceKey();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(workspaceKey ? { 'x-workspace-key': workspaceKey } : {}),
  };

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        ...headers,
        ...((options?.headers as Record<string, string> | undefined) ?? {}),
      },
    });
  } catch {
    throw new Error(
      'Tidak dapat terhubung ke server backend/MySQL. Pastikan backend berjalan di port 5000.'
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      data?.error || `Terjadi kesalahan server (${response.status})`
    );
  }

  return data as T;
}

export interface WorkspaceVerifyResponse {
  valid: boolean;
  workspaceKey: string;
  noteCount: number;
}

export async function verifyWorkspaceKeyApi(
  key: string
): Promise<WorkspaceVerifyResponse> {
  return request<WorkspaceVerifyResponse>(
    '/workspace/verify',
    { method: 'GET' },
    key
  );
}

export async function fetchNotes(
  query?: string,
  workspaceKey?: string
): Promise<Note[]> {
  const qs = query?.trim()
    ? `?q=${encodeURIComponent(query.trim())}`
    : '';
  return request<Note[]>(`/notes${qs}`, undefined, workspaceKey);
}

export async function createNoteApi(payload?: {
  id?: string;
  folder?: string;
  isPinned?: boolean;
  title?: string;
  content?: string;
}): Promise<Note> {
  return request<Note>('/notes', {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  });
}

export async function updateNoteApi(
  id: string,
  payload: Partial<Pick<Note, 'folder' | 'isPinned' | 'title' | 'content'>>
): Promise<Note> {
  return request<Note>(`/notes/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function renameFolderApi(
  oldFolder: string,
  newFolder: string
): Promise<{ oldFolder: string; newFolder: string }> {
  return request<{ oldFolder: string; newFolder: string }>(
    '/notes/folders/rename',
    {
      method: 'PUT',
      body: JSON.stringify({ oldFolder, newFolder }),
    }
  );
}

export async function deleteFolderApi(folder: string): Promise<void> {
  await request<{ message: string; folder: string }>(
    `/notes/folders?folder=${encodeURIComponent(folder)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function rotateWorkspaceKeyApi(): Promise<{
  oldWorkspaceKey: string;
  newWorkspaceKey: string;
  movedCount: number;
}> {
  return request<{
    oldWorkspaceKey: string;
    newWorkspaceKey: string;
    movedCount: number;
  }>('/notes/workspace/rotate', {
    method: 'POST',
  });
}

export async function deleteNoteApi(id: string): Promise<void> {
  await request<{ message: string; id: string }>(
    `/notes/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    }
  );
}

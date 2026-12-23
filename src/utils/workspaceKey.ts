export const WORKSPACE_STORAGE_KEY = 'noteflow_workspace_key';

const KEY_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const WORKSPACE_KEY_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;

function randomChars(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return out;
}

export function generateWorkspaceKey(): string {
  return `nf_${randomChars(16)}`;
}

export function isValidWorkspaceKey(raw: string): boolean {
  return WORKSPACE_KEY_REGEX.test(raw.trim());
}

export function getStoredWorkspaceKey(): string | null {
  try {
    const val = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (val && isValidWorkspaceKey(val)) {
      return val.trim();
    }
  } catch {
    // Ignore localStorage error
  }
  return null;
}

export function saveStoredWorkspaceKey(key: string): string {
  const normalized = key.trim();
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, normalized);
  } catch {
    // Ignore localStorage error
  }
  return normalized;
}

/**
 * Zero-friction initialization:
 * 1. Check `?sync=KODE_KEY` in URL -> save to localStorage & clean URL
 * 2. Check localStorage (`noteflow_workspace_key`)
 * 3. Generate `nf_` + 16 random chars & save to localStorage
 */
export function resolveInitialWorkspaceKey(): string {
  if (typeof window !== 'undefined') {
    const url = new URL(window.location.href);
    const syncParam = url.searchParams.get('sync');

    if (syncParam && isValidWorkspaceKey(syncParam)) {
      const saved = saveStoredWorkspaceKey(syncParam);
      url.searchParams.delete('sync');
      const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', cleanUrl);
      return saved;
    }
  }

  const existing = getStoredWorkspaceKey();
  if (existing) {
    return existing;
  }

  const fresh = generateWorkspaceKey();
  return saveStoredWorkspaceKey(fresh);
}

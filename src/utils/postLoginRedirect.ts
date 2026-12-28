const STORAGE_KEY = 'myfin.postLoginRedirect';
const ALLOWED_PREFIXES = ['/oauth/authorize'];

/** Remembers an in-app route to return to after signing in. */
export const savePostLoginRedirect = (path: string) => {
  if (!ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix))) return;
  try {
    sessionStorage.setItem(STORAGE_KEY, path);
  } catch {
    // Storage may be unavailable (private mode); the user lands on the dashboard instead.
  }
};

/** Returns and forgets the saved route, if any. */
export const consumePostLoginRedirect = (): string | null => {
  try {
    const path = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    if (path && ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix))) {
      return path;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
};

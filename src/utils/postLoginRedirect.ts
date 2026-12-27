const STORAGE_KEY = 'myfin.postLoginRedirect';
export const YEAR_COMPARISON_PATH = '/stats/year-by-year?compare=years';
const allowed = (path: string) =>
  path === YEAR_COMPARISON_PATH || path.startsWith('/oauth/authorize');

/** Remembers an in-app route to return to after signing in. */
export const savePostLoginRedirect = (path: string) => {
  if (!allowed(path)) return;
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
    if (path && allowed(path)) {
      return path;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
};

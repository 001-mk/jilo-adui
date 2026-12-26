const RELOAD_KEY = "chunk-reload-at";

export const isChunkError = (error: unknown) =>
  error instanceof Error && /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i.test(error.message);

/** Only reload automatically if the next page can detect the previous attempt. */
export function reserveReload(): boolean {
  try {
    const now = Date.now();
    const last = Number(sessionStorage.getItem(RELOAD_KEY));
    if (now - last <= 30_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

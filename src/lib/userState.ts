const FAVORITES_KEY = "pinnote:favorites:v1";
const VISITED_KEY = "pinnote:visited:v1";
const NOTES_KEY = "pinnote:notes:v1";

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function loadFavorites(): string[] {
  const data = safeReadJson<unknown>(FAVORITES_KEY, []);
  return Array.isArray(data) ? data.filter((x): x is string => typeof x === "string") : [];
}

export function saveFavorites(ids: string[]): void {
  safeWriteJson(FAVORITES_KEY, ids);
}

export function loadVisited(): string[] {
  const data = safeReadJson<unknown>(VISITED_KEY, []);
  return Array.isArray(data) ? data.filter((x): x is string => typeof x === "string") : [];
}

export function saveVisited(ids: string[]): void {
  safeWriteJson(VISITED_KEY, ids);
}

export function loadNotes(): Record<string, string> {
  const data = safeReadJson<unknown>(NOTES_KEY, {});
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) {
    if (typeof v === "string" && v.trim()) {
      result[k] = v;
    }
  }
  return result;
}

export function saveNotes(notes: Record<string, string>): void {
  safeWriteJson(NOTES_KEY, notes);
}

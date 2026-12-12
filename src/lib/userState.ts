const FAVORITES_KEY = "pinnote:favorites:v1";
const VISITED_KEY = "pinnote:visited:v1";
const NOTES_KEY = "pinnote:notes:v1";
const ITINERARY_LEGACY_KEY = "pinnote:itinerary:v1";
const ITINERARY_CITY_PREFIX = "pinnote:itinerary:v2:";

export type TimeSlot = "morning" | "lunch" | "afternoon" | "evening";

export const TIME_SLOT_META: Record<
  TimeSlot,
  { emoji: string; label: string; badgeClass: string }
> = {
  morning: { emoji: "🌅", label: "오전", badgeClass: "bg-amber-50 text-amber-800 border-amber-200" },
  lunch: { emoji: "🍽️", label: "점심", badgeClass: "bg-orange-50 text-orange-800 border-orange-200" },
  afternoon: { emoji: "☕", label: "오후", badgeClass: "bg-sky-50 text-sky-800 border-sky-200" },
  evening: { emoji: "🌙", label: "저녁", badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200" },
};

export const TIME_SLOT_ORDER: TimeSlot[] = ["morning", "lunch", "afternoon", "evening"];

export interface DayPlan {
  id: string;
  label: string;
  spotIds: string[];
  timeSlots?: Record<string, TimeSlot>;
}

export const DEFAULT_ITINERARY: DayPlan[] = [
  { id: "day-1", label: "Day 1", spotIds: [] },
  { id: "day-2", label: "Day 2", spotIds: [] },
  { id: "day-3", label: "Day 3", spotIds: [] },
];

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

function parseDayPlans(data: unknown): DayPlan[] | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  const valid = data.filter(
    (d): d is DayPlan =>
      typeof d === "object" &&
      d !== null &&
      typeof (d as DayPlan).id === "string" &&
      typeof (d as DayPlan).label === "string" &&
      Array.isArray((d as DayPlan).spotIds)
  );
  return valid.length > 0 ? valid : null;
}

export function loadItineraryForCity(city: string): DayPlan[] {
  const key = `${ITINERARY_CITY_PREFIX}${city}`;
  const stored = parseDayPlans(safeReadJson<unknown>(key, null));
  if (stored) return stored;

  // Seamless one-time migration of legacy v1 itinerary into London
  if (city === "런던") {
    const legacy = parseDayPlans(safeReadJson<unknown>(ITINERARY_LEGACY_KEY, null));
    if (legacy) {
      safeWriteJson(key, legacy);
      return legacy;
    }
  }
  return DEFAULT_ITINERARY.map((d) => ({ ...d, spotIds: [] }));
}

export function saveItineraryForCity(city: string, days: DayPlan[]): void {
  safeWriteJson(`${ITINERARY_CITY_PREFIX}${city}`, days);
}

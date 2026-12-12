const FAVORITES_KEY = "pinnote:favorites:v1";
const VISITED_KEY = "pinnote:visited:v1";
const NOTES_KEY = "pinnote:notes:v1";
const ITINERARY_LEGACY_KEY = "pinnote:itinerary:v1";
const ITINERARY_CITY_PREFIX = "pinnote:itinerary:v2:";
const TRIP_ROUTE_KEY = "pinnote:trip-route:v1";

export type TransportMode = "train" | "flight" | "ferry" | "car";

export const TRANSPORT_META: Record<
  TransportMode,
  { emoji: string; label: string; speedKmh: number }
> = {
  train: { emoji: "🚆", label: "기차", speedKmh: 160 },
  flight: { emoji: "✈️", label: "비행기", speedKmh: 750 },
  ferry: { emoji: "⛴️", label: "배", speedKmh: 45 },
  car: { emoji: "🚗", label: "차량", speedKmh: 85 },
};

export const TRANSPORT_ORDER: TransportMode[] = ["train", "flight", "ferry", "car"];

export interface TripLeg {
  city: string;
  country: string;
  transportToNext?: TransportMode;
}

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

export function getCityItinerarySummary(city: string): { spotCount: number; dayCount: number } {
  const days = loadItineraryForCity(city);
  let spotCount = 0;
  let dayCount = 0;
  for (const d of days) {
    if (d.spotIds.length > 0) {
      spotCount += d.spotIds.length;
      dayCount += 1;
    }
  }
  return { spotCount, dayCount };
}

export function loadTripRoute(): TripLeg[] {
  const data = safeReadJson<unknown>(TRIP_ROUTE_KEY, []);
  if (!Array.isArray(data)) return [];
  return data.filter(
    (item): item is TripLeg =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as TripLeg).city === "string" &&
      typeof (item as TripLeg).country === "string"
  );
}

export function saveTripRoute(legs: TripLeg[]): void {
  safeWriteJson(TRIP_ROUTE_KEY, legs);
}

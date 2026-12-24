const FAVORITES_KEY = "pinnote:favorites:v1";
const VISITED_KEY = "pinnote:visited:v1";
const NOTES_KEY = "pinnote:notes:v1";
const ITINERARY_LEGACY_KEY = "pinnote:itinerary:v1";
const ITINERARY_CITY_PREFIX = "pinnote:itinerary:v2:";
const ITINERARY_UNIFIED_KEY = "pinnote:itinerary:v3";
const TRIP_ROUTE_KEY = "pinnote:trip-route:v1";
const TRIPS_STORE_KEY = "pinnote:trips:v1";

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

/**
 * Unified multi-city itinerary (v3) so Day 1 can hold London spots and Day 2 can hold
 * Edinburgh spots in one continuous trip. Migrates any existing v2 per-city plans once.
 */
export function loadUnifiedItinerary(knownCities: string[] = []): DayPlan[] {
  const stored = parseDayPlans(safeReadJson<unknown>(ITINERARY_UNIFIED_KEY, null));
  if (stored) return stored;

  // One-time migration from v2 per-city keys (or v1 legacy) into unified Day 1..N
  const mergedByIdx: DayPlan[] = DEFAULT_ITINERARY.map((d) => ({
    ...d,
    spotIds: [],
    timeSlots: {},
  }));

  const cityKeys = new Set<string>(knownCities);
  if (typeof window !== "undefined") {
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(ITINERARY_CITY_PREFIX)) {
          cityKeys.add(k.slice(ITINERARY_CITY_PREFIX.length));
        }
      }
    } catch {
      // Ignore storage enumeration errors
    }
  }

  let migratedAny = false;
  for (const city of cityKeys) {
    const cityDays = parseDayPlans(
      safeReadJson<unknown>(`${ITINERARY_CITY_PREFIX}${city}`, null)
    );
    if (!cityDays) continue;
    cityDays.forEach((d, idx) => {
      if (d.spotIds.length === 0) return;
      migratedAny = true;
      while (mergedByIdx.length <= idx) {
        const n = mergedByIdx.length + 1;
        mergedByIdx.push({ id: `day-${n}`, label: `Day ${n}`, spotIds: [], timeSlots: {} });
      }
      const target = mergedByIdx[idx];
      for (const sid of d.spotIds) {
        if (!target.spotIds.includes(sid)) {
          target.spotIds.push(sid);
        }
      }
      if (d.timeSlots) {
        target.timeSlots = { ...(target.timeSlots ?? {}), ...d.timeSlots };
      }
    });
  }

  if (!migratedAny) {
    const legacy = parseDayPlans(safeReadJson<unknown>(ITINERARY_LEGACY_KEY, null));
    if (legacy) {
      saveUnifiedItinerary(legacy);
      return legacy;
    }
  } else {
    saveUnifiedItinerary(mergedByIdx);
  }
  return mergedByIdx;
}

export function saveUnifiedItinerary(days: DayPlan[]): void {
  safeWriteJson(ITINERARY_UNIFIED_KEY, days);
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

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
  group: "booking" | "packing" | "custom";
  spotId?: string;
}

export interface TripPlan {
  id: string;
  name: string;
  days: DayPlan[];
  tripRoute: TripLeg[];
  startDate?: string; // YYYY-MM-DD
  checklist?: ChecklistItem[];
  createdAt: string;
}

const WEEKDAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];

/** Format Day N's calendar label given an ISO YYYY-MM-DD startDate (e.g. "5/12 화"). */
export function formatDayCalendarDate(startDate: string | undefined, dayIndex: number): string {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return "";
  const [y, m, d] = startDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d + dayIndex);
  if (Number.isNaN(dt.getTime())) return "";
  return `${dt.getMonth() + 1}/${dt.getDate()} ${WEEKDAYS_KO[dt.getDay()]}`;
}

/** Compute compact D-Day label relative to local today. */
export function computeDDayLabel(startDate: string | undefined, dayCount: number): string {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return "";
  const [y, m, d] = startDate.split("-").map(Number);
  const start = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((start.getTime() - today.getTime()) / 86_400_000);
  if (diffDays > 0) return `D-${diffDays}`;
  if (diffDays === 0) return "D-Day ✈️";
  if (diffDays < 0 && Math.abs(diffDays) < Math.max(1, dayCount)) {
    return `여행 ${Math.abs(diffDays) + 1}일차`;
  }
  return "다녀온 여행";
}

export interface TripsStore {
  activeTripId: string;
  trips: TripPlan[];
}

export function createEmptyTrip(name: string): TripPlan {
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id: `trip-${uid}`,
    name: name.trim() || "새 여행",
    days: [{ id: `day-1-${uid}`, label: "Day 1", spotIds: [], timeSlots: {} }],
    tripRoute: [],
    checklist: [],
    createdAt: new Date().toISOString(),
  };
}

/**
 * Multi-trip itinerary store (v1). Each trip keeps its own Days & connected cities.
 * Seamlessly migrates any existing v3 unified itinerary + tripRoute on first load.
 */
export function loadTripsStore(knownCities: string[] = []): TripsStore {
  const raw = safeReadJson<unknown>(TRIPS_STORE_KEY, null);
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const candidate = raw as Partial<TripsStore>;
    if (Array.isArray(candidate.trips) && candidate.trips.length > 0) {
      const validTrips = candidate.trips
        .filter(
          (t): t is TripPlan =>
            typeof t === "object" &&
            t !== null &&
            typeof t.id === "string" &&
            typeof t.name === "string" &&
            Array.isArray(t.days)
        )
        .map((t) => ({
          ...t,
          days: parseDayPlans(t.days) ?? DEFAULT_ITINERARY.map((d) => ({ ...d, spotIds: [] })),
          tripRoute: Array.isArray(t.tripRoute) ? t.tripRoute : [],
          startDate: typeof t.startDate === "string" ? t.startDate : undefined,
          checklist: Array.isArray(t.checklist) ? t.checklist : [],
          createdAt: typeof t.createdAt === "string" ? t.createdAt : new Date().toISOString(),
        }));
      if (validTrips.length > 0) {
        const activeId = validTrips.some((t) => t.id === candidate.activeTripId)
          ? (candidate.activeTripId as string)
          : validTrips[0].id;
        return { activeTripId: activeId, trips: validTrips };
      }
    }
  }

  // First-time migration from existing unified itinerary + tripRoute
  const existingDays = loadUnifiedItinerary(knownCities);
  const existingRoute = loadTripRoute();
  const initialTrip: TripPlan = {
    id: "trip-default",
    name: "내 여행 1",
    days: existingDays,
    tripRoute: existingRoute,
    createdAt: new Date().toISOString(),
  };
  const store: TripsStore = {
    activeTripId: initialTrip.id,
    trips: [initialTrip],
  };
  saveTripsStore(store);
  return store;
}

export function saveTripsStore(store: TripsStore): void {
  safeWriteJson(TRIPS_STORE_KEY, store);
  const active = store.trips.find((t) => t.id === store.activeTripId) ?? store.trips[0];
  if (active) {
    saveUnifiedItinerary(active.days);
    saveTripRoute(active.tripRoute);
  }
}

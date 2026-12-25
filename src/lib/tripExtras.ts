import type { Spot } from "@/types";
import { haversineMeters, type LatLngPoint } from "@/lib/geo";
import type { DayPlan, TimeSlot, TransportMode, TripLeg, TripPlan } from "@/lib/userState";

const BASECAMP_KEY = "pinnote:basecamps:v1";

export interface CityBasecamp {
  lat: number;
  lng: number;
  label: string;
}

export function loadBasecamps(): Record<string, CityBasecamp> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(BASECAMP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, CityBasecamp> = {};
    for (const [city, val] of Object.entries(parsed)) {
      const v = val as Partial<CityBasecamp>;
      if (
        v &&
        typeof v.lat === "number" &&
        typeof v.lng === "number" &&
        Number.isFinite(v.lat) &&
        Number.isFinite(v.lng)
      ) {
        out[city] = {
          lat: v.lat,
          lng: v.lng,
          label: typeof v.label === "string" && v.label.trim() ? v.label : "내 숙소",
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveBasecamps(map: Record<string, CityBasecamp>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BASECAMP_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

/**
 * Builds GeoJSON rings for 10-minute (~800m) and 20-minute (~1600m) walk radius circles
 * around a pinned hotel/station basecamp.
 */
export function buildWalkRadiusGeoJson(center: LatLngPoint): {
  innerFill: GeoJSON.Feature<GeoJSON.Polygon>;
  outerFill: GeoJSON.Feature<GeoJSON.Polygon>;
  rings: GeoJSON.FeatureCollection<GeoJSON.LineString>;
} {
  const makeCircle = (radiusMeters: number, steps = 64): [number, number][] => {
    const latDeg = radiusMeters / 111_320;
    const lngDeg =
      radiusMeters / (111_320 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180)));
    const coords: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const theta = (2 * Math.PI * i) / steps;
      coords.push([
        center.lng + Math.cos(theta) * lngDeg,
        center.lat + Math.sin(theta) * latDeg,
      ]);
    }
    return coords;
  };

  const r10 = makeCircle(800);
  const r20 = makeCircle(1600);

  return {
    innerFill: {
      type: "Feature",
      properties: { minutes: 10 },
      geometry: { type: "Polygon", coordinates: [r10] },
    },
    outerFill: {
      type: "Feature",
      properties: { minutes: 20 },
      geometry: { type: "Polygon", coordinates: [r20] },
    },
    rings: {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: { minutes: 10, label: "도보 10분" },
          geometry: { type: "LineString", coordinates: r10 },
        },
        {
          type: "Feature",
          properties: { minutes: 20, label: "도보 20분" },
          geometry: { type: "LineString", coordinates: r20 },
        },
      ],
    },
  };
}

/**
 * Computes approximate perpendicular distance (meters) from point P to segment AB,
 * plus whether P projects strictly between A and B (0 <= t <= 1).
 */
function pointToSegmentMeters(
  p: LatLngPoint,
  a: LatLngPoint,
  b: LatLngPoint
): { distMeters: number; t: number } {
  const cosLat = Math.max(0.2, Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180));
  const ax = a.lng * 111_320 * cosLat;
  const ay = a.lat * 111_320;
  const bx = b.lng * 111_320 * cosLat;
  const by = b.lat * 111_320;
  const px = p.lng * 111_320 * cosLat;
  const py = p.lat * 111_320;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) {
    return { distMeters: Math.hypot(px - ax, py - ay), t: 0.5 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return { distMeters: Math.hypot(px - projX, py - projY), t };
}

export interface CorridorRecommendation {
  spot: Spot;
  detourMeters: number;
  vibeTag: string;
}

/**
 * Smart Gap Filler: finds appealing stopovers (cafes, desserts, bakeries, photo spots, galleries)
 * within ~350m of the walking corridor between Spot A and Spot B.
 */
export function findCorridorSpots(
  a: Spot,
  b: Spot,
  candidates: Spot[],
  excludeIds: Set<string>,
  maxDetourMeters = 350,
  limit = 4
): CorridorRecommendation[] {
  const segMeters = haversineMeters(a, b);
  // Skip corridor suggestions for inter-city flights/long trips (> 12km) or adjacent doors (< 60m)
  if (segMeters < 60 || segMeters > 12_000) return [];

  const scored: { item: CorridorRecommendation; score: number }[] = [];

  for (const sp of candidates) {
    if (excludeIds.has(sp.id) || sp.id === a.id || sp.id === b.id) continue;
    if (sp.city !== a.city && sp.city !== b.city) continue;

    const { distMeters, t } = pointToSegmentMeters(sp, a, b);
    if (distMeters > maxDetourMeters) continue;
    // Prefer points genuinely along the middle of the path rather than right on top of A or B
    if (t < 0.08 || t > 0.92) continue;

    const text = `${sp.title} ${sp.subtitle} ${sp.tags.join(" ")} ${sp.highlights.join(" ")}`.toLowerCase();
    let bonus = 0;
    let vibeTag = "가는 길 스팟";
    if (
      sp.category === "food" &&
      /카페|커피|브런치|로스터리|라떼|cafe|coffee|espresso/.test(text)
    ) {
      bonus += 32;
      vibeTag = "☕ 가는 길 카페";
    } else if (
      sp.category === "food" &&
      /디저트|베이커리|젤라또|케이크|빵|크루아상|마카롱|쿠키|bakery|dessert|gelato|pastry/.test(text)
    ) {
      bonus += 30;
      vibeTag = "🥐 디저트·베이커리";
    } else if (/포토|골목|뮤즈|서점|편집샵|향수|perfume|bookshop|mews/.test(text)) {
      bonus += 24;
      vibeTag = "📸 감성 들르기";
    } else if (sp.category === "food") {
      bonus += 18;
      vibeTag = "🍽️ 미식 들르기";
    } else if (sp.category === "beauty") {
      bonus += 16;
      vibeTag = "🛍️ 쇼핑 들르기";
    } else {
      bonus += 12;
      vibeTag = "✨ 주변 명소";
    }
    if (sp.imageUrl) bonus += 12;
    if (sp.district) bonus += 6;

    const proximityScore = Math.max(0, 40 - (distMeters / maxDetourMeters) * 40);
    scored.push({
      item: {
        spot: sp,
        detourMeters: Math.max(10, Math.round(distMeters / 10) * 10),
        vibeTag,
      },
      score: bonus + proximityScore,
    });
  }

  scored.sort((x, y) => y.score - x.score);
  return scored.slice(0, limit).map((x) => x.item);
}

const OUTDOOR_TRAVEL_RE =
  /공원|정원|숲|히스|호수|강변|운하|광장|거리|골목|산책|전망|루프톱|루프탑|야외|해변|비치|다리|브리지|언덕|야경|뮤즈|벼룩시장|야시장|마켓|시장|park|garden|heath|square|plaza|piazza|street|road|lane|mews|bridge|hill|beach|promenade|canal|river|rooftop|viewpoint|pier|trail|market|place\s+(?:de|des|du)\b/i;

const OUTDOOR_FOOD_RE =
  /야시장|푸드트럭|노천|루프톱|루프탑|야외\s*테라스|야외\s*마켓|푸드\s*마켓|rooftop|street\s*food|outdoor\s*market|food\s*market/i;

const INDOOR_RE =
  /박물관|미술관|갤러리|백화점|아케이드|쇼핑몰|카페|커피|티룸|티\s*살롱|애프터눈\s*티|스파|마사지|사우나|향수|퍼퓸|서점|북숍|약국|드럭스토어|부티크|편집샵|레스토랑|비스트로|브라세리|펍|바|베이커리|디저트|오페라|극장|성당|궁전|museum|gallery|department|arcade|mall|cafe|coffee|tearoom|spa|bath|perfume|parfum|bookshop|bookstore|pharmacy|boutique|restaurant|bistro|brasserie|pub|bar|bakery|patisserie|theatre|theater|opera|palace|cathedral/i;

export function isIndoorSpot(spot: Spot): boolean {
  const text = `${spot.title} ${spot.subtitle} ${spot.tags.join(" ")} ${spot.highlights.join(" ")}`;
  if (spot.category === "beauty") {
    return !/벼룩시장|야외\s*마켓|flea\s*market|weekend\s*market|shopping\s*street/i.test(text);
  }
  if (spot.category === "food") {
    return !OUTDOOR_FOOD_RE.test(text);
  }
  return INDOOR_RE.test(text);
}

export function isOutdoorSpot(spot: Spot): boolean {
  if (spot.category === "beauty") return false;
  if (spot.category === "food") {
    // Only flag food spots that are genuinely outdoor (markets, rooftops, street-food),
    // never indoor cafes/chocolatiers just because they sit on "Regent Street"
    return OUTDOOR_FOOD_RE.test(`${spot.title} ${spot.subtitle}`);
  }
  const titleAndSub = `${spot.title} ${spot.subtitle}`;
  if (/박물관|미술관|갤러리|museum|gallery|department|백화점|아케이드|스파|spa/i.test(spot.title)) {
    return false;
  }
  return OUTDOOR_TRAVEL_RE.test(titleAndSub);
}

export interface RainyPlanBSuggestion {
  outdoorSpot: Spot;
  alternatives: { spot: Spot; meters: number; reason: string }[];
}

/**
 * Finds indoor rainy-day replacements within 1.5km for each outdoor spot in a Day plan.
 */
export function findRainyDayPlanB(
  daySpots: Spot[],
  cityCandidates: Spot[],
  maxRadiusMeters = 1500
): RainyPlanBSuggestion[] {
  const dayIds = new Set(daySpots.map((s) => s.id));
  const indoorPool = cityCandidates.filter(
    (s) => !dayIds.has(s.id) && isIndoorSpot(s) && !isOutdoorSpot(s)
  );

  const suggestions: RainyPlanBSuggestion[] = [];

  for (const sp of daySpots) {
    if (!isOutdoorSpot(sp)) continue;
    const alts: { spot: Spot; meters: number; reason: string; score: number }[] = [];

    for (const cand of indoorPool) {
      if (cand.city !== sp.city) continue;
      const meters = haversineMeters(sp, cand);
      if (meters > maxRadiusMeters) continue;

      const text = `${cand.title} ${cand.subtitle} ${cand.tags.join(" ")}`.toLowerCase();
      let reason = "☔ 실내 스팟";
      let bonus = 0;
      if (/박물관|미술관|갤러리|museum|gallery/.test(text)) {
        reason = "🏛️ 실내 전시·미술관";
        bonus += 30;
      } else if (/백화점|아케이드|쇼핑몰|부티크|편집샵|향수|department|arcade|mall|perfume/.test(text)) {
        reason = "🛍️ 실내 쇼핑·아케이드";
        bonus += 24;
      } else if (/애프터눈\s*티|티룸|카페|커피|베이커리|디저트|cafe|coffee|bakery|tea/.test(text)) {
        reason = "☕ 비 피하는 카페·티룸";
        bonus += 26;
      } else if (/스파|마사지|사우나|spa|bath/.test(text)) {
        reason = "🧖 실내 스파·힐링";
        bonus += 22;
      } else if (/서점|북숍|book/.test(text)) {
        reason = "📚 아늑한 서점";
        bonus += 22;
      } else if (cand.category === "food") {
        reason = "🍽️ 실내 다이닝";
        bonus += 16;
      }

      if (cand.imageUrl) bonus += 10;
      const distScore = Math.max(0, 45 - (meters / maxRadiusMeters) * 45);
      alts.push({ spot: cand, meters, reason, score: bonus + distScore });
    }

    alts.sort((a, b) => b.score - a.score);
    suggestions.push({
      outdoorSpot: sp,
      alternatives: alts.slice(0, 3).map(({ spot, meters, reason }) => ({
        spot,
        meters,
        reason,
      })),
    });
  }

  return suggestions;
}

/**
 * Compact URL-safe Trip Share Codec (?trip=...) so users can share an entire multi-day,
 * multi-city itinerary in 1 link with zero server storage or login.
 */
interface SharedTripPayloadV1 {
  v: 1;
  n: string; // trip name
  d: {
    l: string; // day label
    s: string[]; // spotIds
    t?: Record<string, TimeSlot>;
  }[];
  r?: { c: string; co: string; m?: TransportMode }[];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeTripShare(trip: TripPlan): string {
  const payload: SharedTripPayloadV1 = {
    v: 1,
    n: trip.name.slice(0, 48),
    d: trip.days.map((day) => {
      const entry: SharedTripPayloadV1["d"][number] = {
        l: day.label,
        s: day.spotIds.slice(0, 25),
      };
      if (day.timeSlots && Object.keys(day.timeSlots).length > 0) {
        entry.t = day.timeSlots;
      }
      return entry;
    }),
  };
  if (trip.tripRoute.length > 0) {
    payload.r = trip.tripRoute.map((leg) => ({
      c: leg.city,
      co: leg.country,
      ...(leg.transportToNext ? { m: leg.transportToNext } : {}),
    }));
  }
  return toBase64Url(JSON.stringify(payload));
}

export function decodeTripShare(encoded: string): TripPlan | null {
  try {
    const raw = fromBase64Url(encoded.trim());
    const parsed = JSON.parse(raw) as Partial<SharedTripPayloadV1>;
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.d) || parsed.d.length === 0) {
      return null;
    }
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const days: DayPlan[] = parsed.d
      .filter((x) => x && typeof x.l === "string" && Array.isArray(x.s))
      .map((x, idx) => ({
        id: `day-${idx + 1}-${uid}`,
        label: x.l || `Day ${idx + 1}`,
        spotIds: x.s.filter((id): id is string => typeof id === "string"),
        timeSlots: x.t && typeof x.t === "object" ? x.t : undefined,
      }));
    if (days.length === 0) return null;

    const tripRoute: TripLeg[] = Array.isArray(parsed.r)
      ? parsed.r
          .filter((x) => x && typeof x.c === "string" && typeof x.co === "string")
          .map((x) => ({
            city: x.c,
            country: x.co,
            transportToNext: x.m,
          }))
      : [];

    return {
      id: `trip-shared-${uid}`,
      name: typeof parsed.n === "string" && parsed.n.trim() ? parsed.n.trim() : "공유받은 여행",
      days,
      tripRoute,
      createdAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export interface PinNoteBackupV1 {
  app: "PinNote";
  v: 1;
  exportedAt: string;
  activeTripId: string;
  trips: TripPlan[];
  favorites: string[];
  visited: string[];
  notes: Record<string, string>;
  basecamps: Record<string, CityBasecamp>;
}

export function serializePinNoteBackup(data: Omit<PinNoteBackupV1, "app" | "v" | "exportedAt">): string {
  const payload: PinNoteBackupV1 = {
    app: "PinNote",
    v: 1,
    exportedAt: new Date().toISOString(),
    ...data,
  };
  return JSON.stringify(payload, null, 2);
}

export function parsePinNoteBackup(rawJson: string): PinNoteBackupV1 | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<PinNoteBackupV1>;
    if (
      !parsed ||
      parsed.app !== "PinNote" ||
      parsed.v !== 1 ||
      !Array.isArray(parsed.trips) ||
      parsed.trips.length === 0
    ) {
      return null;
    }
    const validTrips = parsed.trips.filter(
      (t): t is TripPlan =>
        Boolean(t) &&
        typeof t.id === "string" &&
        typeof t.name === "string" &&
        Array.isArray(t.days)
    );
    if (validTrips.length === 0) return null;
    const activeTripId =
      typeof parsed.activeTripId === "string" &&
      validTrips.some((t) => t.id === parsed.activeTripId)
        ? parsed.activeTripId
        : validTrips[0].id;
    return {
      app: "PinNote",
      v: 1,
      exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : new Date().toISOString(),
      activeTripId,
      trips: validTrips,
      favorites: Array.isArray(parsed.favorites)
        ? parsed.favorites.filter((x): x is string => typeof x === "string")
        : [],
      visited: Array.isArray(parsed.visited)
        ? parsed.visited.filter((x): x is string => typeof x === "string")
        : [],
      notes:
        parsed.notes && typeof parsed.notes === "object" && !Array.isArray(parsed.notes)
          ? (parsed.notes as Record<string, string>)
          : {},
      basecamps:
        parsed.basecamps && typeof parsed.basecamps === "object" && !Array.isArray(parsed.basecamps)
          ? (parsed.basecamps as Record<string, CityBasecamp>)
          : {},
    };
  } catch {
    return null;
  }
}

export interface PassportStamp {
  city: string;
  country: string;
  visitedCount: number;
  plannedCount: number;
  favoriteCount: number;
  status: "stamped" | "planned";
  accentColor: string;
  shape: "circle" | "oval" | "rect" | "hex";
  rotation: number;
}

export interface PassportSummary {
  stamps: PassportStamp[];
  visitedCityCount: number;
  plannedCityCount: number;
  countryCount: number;
  totalVisitedSpots: number;
  rankTitle: string;
  rankEmoji: string;
  nextMilestoneText: string;
}

const STAMP_COLORS = [
  "#e11d48",
  "#4f46e5",
  "#0284c7",
  "#059669",
  "#d97706",
  "#9333ea",
  "#db2777",
  "#0f766e",
];

const STAMP_SHAPES: PassportStamp["shape"][] = ["circle", "oval", "rect", "hex"];

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Builds the user's Passport Book stamps from all visited spots, planned itinerary cities,
 * and favorites across all trips.
 */
export function buildPassportSummary(
  visitedIds: string[],
  favoriteIds: string[],
  trips: TripPlan[],
  allSpotsById: Record<string, Spot>
): PassportSummary {
  const byCity = new Map<
    string,
    { country: string; visited: Set<string>; planned: Set<string>; fav: Set<string> }
  >();

  const ensure = (city: string, country: string) => {
    if (!byCity.has(city)) {
      byCity.set(city, {
        country: country || "기타",
        visited: new Set(),
        planned: new Set(),
        fav: new Set(),
      });
    }
    return byCity.get(city)!;
  };

  for (const id of visitedIds) {
    const sp = allSpotsById[id];
    if (sp) ensure(sp.city, sp.country).visited.add(id);
  }
  for (const id of favoriteIds) {
    const sp = allSpotsById[id];
    if (sp && byCity.has(sp.city)) {
      byCity.get(sp.city)!.fav.add(id);
    }
  }
  for (const trip of trips) {
    for (const day of trip.days) {
      for (const id of day.spotIds) {
        const sp = allSpotsById[id];
        if (sp) ensure(sp.city, sp.country).planned.add(id);
      }
    }
    for (const leg of trip.tripRoute) {
      ensure(leg.city, leg.country);
    }
  }

  const stamps: PassportStamp[] = [];
  const countries = new Set<string>();

  for (const [city, entry] of byCity.entries()) {
    countries.add(entry.country);
    const h = hashString(city);
    stamps.push({
      city,
      country: entry.country,
      visitedCount: entry.visited.size,
      plannedCount: entry.planned.size,
      favoriteCount: entry.fav.size,
      status: entry.visited.size > 0 ? "stamped" : "planned",
      accentColor: STAMP_COLORS[h % STAMP_COLORS.length],
      shape: STAMP_SHAPES[h % STAMP_SHAPES.length],
      rotation: ((h % 13) - 6) * 1.1,
    });
  }

  stamps.sort((a, b) => {
    if (a.status !== b.status) return a.status === "stamped" ? -1 : 1;
    if (b.visitedCount !== a.visitedCount) return b.visitedCount - a.visitedCount;
    return b.plannedCount - a.plannedCount;
  });

  const visitedCityCount = stamps.filter((s) => s.status === "stamped").length;
  const plannedCityCount = stamps.length;
  const totalVisitedSpots = visitedIds.length;

  let rankTitle = "새내기 여행가";
  let rankEmoji = "🌱";
  let nextMilestoneText = "첫 스팟을 '가본 곳'으로 체크해 첫 여권 스탬프를 찍어보세요!";

  if (visitedCityCount >= 10 || totalVisitedSpots >= 30) {
    rankTitle = "월드 노마드 마스터";
    rankEmoji = "👑";
    nextMilestoneText = `전 세계 ${countries.size}개국을 누비는 최고 등급 여행가입니다!`;
  } else if (visitedCityCount >= 5 || totalVisitedSpots >= 15) {
    rankTitle = "대륙 횡단 탐험가";
    rankEmoji = "🧭";
    nextMilestoneText = `마스터 등급까지 스탬프 ${Math.max(1, 10 - visitedCityCount)}도시 남음`;
  } else if (visitedCityCount >= 2 || totalVisitedSpots >= 5) {
    rankTitle = "도시 수집가";
    rankEmoji = "📮";
    nextMilestoneText = `탐험가 등급까지 스탬프 ${Math.max(1, 5 - visitedCityCount)}도시 남음`;
  } else if (visitedCityCount >= 1 || plannedCityCount >= 1) {
    rankTitle = "설레는 첫 여권";
    rankEmoji = "✈️";
    nextMilestoneText =
      visitedCityCount === 0
        ? "스팟 상세에서 '가본 곳'을 체크하면 정식 입국 스탬프가 찍혀요!"
        : "2번째 도시 스탬프를 모으면 '도시 수집가'로 승급해요!";
  }

  return {
    stamps,
    visitedCityCount,
    plannedCityCount,
    countryCount: countries.size,
    totalVisitedSpots,
    rankTitle,
    rankEmoji,
    nextMilestoneText,
  };
}

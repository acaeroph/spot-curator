import type { Spot } from "@/types";

export interface LatLngPoint {
  lat: number;
  lng: number;
}

/** Haversine distance in meters between two WGS84 coordinates. */
export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Human-friendly distance string. Returns "" for very far (> 100km) distances. */
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0 || meters > 100_000) return "";
  if (meters < 1000) {
    const rounded = Math.max(10, Math.round(meters / 10) * 10);
    return `${rounded}m`;
  }
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`;
}

export interface ThemeChip {
  id: string;
  label: string;
  match: (spot: Spot) => boolean;
}

function spotText(spot: Spot): string {
  return [
    spot.title,
    spot.subtitle,
    spot.tips,
    spot.priceRange ?? "",
    ...spot.summary,
    ...spot.highlights,
    ...spot.tags,
  ]
    .join(" ")
    .toLowerCase();
}

function isFreeSpot(spot: Spot): boolean {
  const price = (spot.priceRange ?? "").toLowerCase();
  if (price.includes("무료") || price.includes("free")) return true;
  return spot.tags.some((t) => /무료|free/i.test(t));
}

function isBudgetSpot(spot: Spot): boolean {
  if (isFreeSpot(spot)) return true;
  const price = spot.priceRange ?? "";
  // Match £, €, $ low-end price <= 20
  const m = price.match(/[£€$]\s*(\d+(?:\.\d+)?)/);
  if (m) return Number(m[1]) <= 20;
  // Match KRW <= 25000
  const krw = price.match(/₩\s*([\d,]+)/);
  if (krw) return Number(krw[1].replace(/,/g, "")) <= 25000;
  return false;
}

function isWalkInSpot(spot: Spot): boolean {
  const combined = `${spot.tips} ${spot.priceRange ?? ""} ${spot.summary.join(" ")}`;
  return !/예약\s*필수|사전\s*예약|워크인\s*불가|개월\s*전\s*예약|주\s*전\s*(?:온라인\s*)?(?:사전\s*)?예약/i.test(
    combined
  );
}

export const THEME_CHIPS: ThemeChip[] = [
  { id: "free", label: "무료 입장", match: isFreeSpot },
  { id: "budget", label: "가성비 £20↓", match: isBudgetSpot },
  { id: "walkin", label: "워크인", match: isWalkInSpot },
  {
    id: "afternoon-tea",
    label: "애프터눈 티",
    match: (s) => /애프터눈\s*티|크림\s*티|스콘|티\s*살롱|티\s*룸|afternoon\s*tea/.test(spotText(s)),
  },
  {
    id: "pub",
    label: "펍",
    match: (s) => /펍|pub|에일\s*맥주|파인트|브루어리/.test(spotText(s)),
  },
  {
    id: "perfume",
    label: "향수",
    match: (s) => /향수|퍼퓸|코롱|perfume|parfum|조향|시향/.test(spotText(s)),
  },
  {
    id: "spa",
    label: "스파",
    match: (s) => /스파|마사지|사우나|목욕|페이셜|spa|bath/.test(spotText(s)),
  },
  {
    id: "rooftop",
    label: "루프톱·전망",
    match: (s) => /루프톱|전망대|스카이라인|야경|일몰|파노라마|rooftop/.test(spotText(s)),
  },
  {
    id: "brunch",
    label: "브런치·카페",
    match: (s) => /브런치|베이커리|크루아상|플랫\s*화이트|스페셜티\s*커피|brunch/.test(spotText(s)),
  },
];

/** Estimate walking minutes between two coordinates (1.25x street factor, 80m/min). */
export function estimateWalkMinutes(meters: number): number {
  if (!Number.isFinite(meters) || meters <= 0) return 1;
  return Math.max(1, Math.round((meters * 1.25) / 80));
}

/** Optimize spot visiting order using nearest-neighbor from the first spot + 2-opt refinement. */
export function optimizeSpotOrder(spots: Spot[]): Spot[] {
  if (spots.length <= 2) return [...spots];

  const remaining = spots.slice(1);
  const route: Spot[] = [spots[0]];

  while (remaining.length > 0) {
    const last = route[route.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineMeters(
        { lat: last.lat, lng: last.lng },
        { lat: remaining[i].lat, lng: remaining[i].lng }
      );
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    route.push(remaining.splice(bestIdx, 1)[0]);
  }

  // Light 2-opt pass (keep start spot fixed at index 0)
  let improved = true;
  let guard = 0;
  while (improved && guard < 20) {
    improved = false;
    guard++;
    for (let i = 1; i < route.length - 2; i++) {
      for (let j = i + 1; j < route.length - 1; j++) {
        const dBefore =
          haversineMeters(route[i - 1], route[i]) +
          haversineMeters(route[j], route[j + 1]);
        const dAfter =
          haversineMeters(route[i - 1], route[j]) +
          haversineMeters(route[i], route[j + 1]);
        if (dAfter + 1 < dBefore) {
          const reversed = route.slice(i, j + 1).reverse();
          route.splice(i, j - i + 1, ...reversed);
          improved = true;
        }
      }
    }
  }

  return route;
}

/** Build a Google Maps multi-stop walking directions URL for a sequence of spots. */
export function buildGoogleMapsRouteUrl(spots: Spot[]): string {
  if (spots.length === 0) return "https://www.google.com/maps";
  const fmt = (s: Spot) => `${s.lat.toFixed(6)},${s.lng.toFixed(6)}`;
  if (spots.length === 1) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fmt(spots[0]))}`;
  }
  const origin = fmt(spots[0]);
  const destination = fmt(spots[spots.length - 1]);
  const waypoints = spots
    .slice(1, -1)
    .slice(0, 8) // Google Maps URL practical waypoint cap
    .map(fmt)
    .join("|");
  const params = new URLSearchParams({
    api: "1",
    origin,
    destination,
    travelmode: "walking",
  });
  if (waypoints) {
    params.set("waypoints", waypoints);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** Format a list of spots (or multi-day itinerary) into clean text for KakaoTalk / Notion. */
export function formatItineraryText(
  title: string,
  days: { dayLabel: string; spots: Spot[] }[],
  notesById: Record<string, string> = {}
): string {
  const lines: string[] = [`📍 ${title}`, ""];
  for (const { dayLabel, spots } of days) {
    if (spots.length === 0) continue;
    lines.push(`[${dayLabel}] (${spots.length}곳)`);
    spots.forEach((s, idx) => {
      const district = s.district ? ` · ${s.district}` : "";
      lines.push(`${idx + 1}. ${s.title} (${s.city}${district})`);
      if (s.address) lines.push(`   주소: ${s.address}`);
      if (notesById[s.id]) lines.push(`   메모: ${notesById[s.id]}`);
      if (idx < spots.length - 1) {
        const next = spots[idx + 1];
        const m = haversineMeters(s, next);
        const distStr = formatDistance(m);
        if (distStr) {
          lines.push(`   ↓ 도보 약 ${estimateWalkMinutes(m)}분 (${distStr})`);
        }
      }
    });
    if (spots.length >= 2) {
      lines.push(`🗺️ 구글 지도 경로: ${buildGoogleMapsRouteUrl(spots)}`);
    }
    lines.push("");
  }
  return lines.join("\n").trim();
}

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

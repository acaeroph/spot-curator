import type { Spot } from "@/types";
import {
  estimateInterCityTravel,
  haversineMeters,
  normalizeDistrictName,
  optimizeSpotOrder,
  type LatLngPoint,
} from "@/lib/geo";
import type { ChecklistItem, TimeSlot, TripPlan } from "@/lib/userState";

export type AutoPlanVibe =
  | "balanced"
  | "foodie"
  | "culture"
  | "beauty"
  | "photo"
  | "chill";

export type AutoPlanPace = "half" | "standard" | "packed";

export const AUTO_PLAN_VIBES: {
  id: AutoPlanVibe;
  emoji: string;
  label: string;
  desc: string;
}[] = [
  { id: "balanced", emoji: "⚖️", label: "알찬 밸런스", desc: "명소 + 맛집 + 카페/쇼핑 황금 비율" },
  { id: "foodie", emoji: "🥐", label: "미식·카페 투어", desc: "베이커리·브런치·로컬 맛집·바 중심" },
  { id: "culture", emoji: "🏛️", label: "핵심 랜드마크", desc: "박물관·궁전·대표 명소 위주 코스" },
  { id: "beauty", emoji: "🛍️", label: "쇼핑·트렌드", desc: "편집샵·백화점·향수·뷰티·카페 휴식" },
  { id: "photo", emoji: "📸", label: "감성·포토스팟", desc: "예쁜 골목·정원·전망대·카페" },
  { id: "chill", emoji: "🌿", label: "여유로운 산책", desc: "공원·서점·티룸·한적한 동네 산책" },
];

export const AUTO_PLAN_PACES: { id: AutoPlanPace; label: string; count: number }[] = [
  { id: "half", label: "반나절 (3곳)", count: 3 },
  { id: "standard", label: "여유 하루 (5곳)", count: 5 },
  { id: "packed", label: "알찬 하루 (7곳)", count: 7 },
];

export interface GeneratedDayPlan {
  spots: Spot[];
  timeSlots: Record<string, TimeSlot>;
  anchorLabel: string;
}

function spotFullText(s: Spot): string {
  return `${s.title} ${s.subtitle} ${s.tips ?? ""} ${s.tags.join(" ")} ${s.highlights.join(" ")}`.toLowerCase();
}

function scoreSpotForVibe(s: Spot, vibe: AutoPlanVibe, seed: number): number {
  const t = spotFullText(s);
  let score = 20;
  if (s.imageUrl) score += 16;
  if (s.district) score += 10;
  if (s.priceRange) score += 6;
  if (s.highlights.length >= 2) score += 4;
  // Favor city top-ranked spots smoothly
  if (s.cityRank && s.cityRank <= 30) {
    score += Math.max(0, 22 - s.cityRank * 0.65);
  }

  // Deterministic lightweight jitter for "다시 뽑기" shuffle
  let h = seed * 2654435761;
  for (let i = 0; i < s.id.length; i++) {
    h = Math.imul(h ^ s.id.charCodeAt(i), 1597334677);
  }
  const jitter = ((Math.abs(h) % 1000) / 1000) * 14;
  score += jitter;

  switch (vibe) {
    case "balanced":
      if (s.category === "travel") score += 14;
      if (s.category === "food") score += 14;
      if (s.category === "beauty") score += 10;
      break;
    case "foodie":
      if (s.category === "food") score += 36;
      if (/베이커리|카페|커피|브런치|디저트|미슐랭|레스토랑|펍|마켓|bakery|cafe|bistro|market/.test(t))
        score += 18;
      break;
    case "culture":
      if (s.category === "travel") score += 34;
      if (/박물관|미술관|궁전|성당|광장|랜드마크|역사|museum|gallery|palace|cathedral|landmark/.test(t))
        score += 20;
      break;
    case "beauty":
      if (s.category === "beauty") score += 38;
      if (/향수|스킨케어|약국|편집샵|백화점|스파|부티크|플래그십|패션|빈티지|컨셉\s*스토어|서점|문구|리빙|perfume|pharmacy|spa|department|boutique|flagship|fashion|vintage|concept\s*store/.test(t))
        score += 18;
      if (s.category === "food" && /카페|디저트|애프터눈|티/.test(t)) score += 14;
      break;
    case "photo":
      if (/포토|골목|뮤즈|전망|루프톱|야경|정원|광장|인생샷|mews|view|garden|rooftop|bridge|photo/.test(t))
        score += 32;
      if (s.imageUrl) score += 12;
      break;
    case "chill":
      if (/공원|정원|서점|북숍|티룸|애프터눈|카페|산책|운하|park|garden|book|tea|cafe|walk|canal/.test(t))
        score += 32;
      if (/워크인|한적|여유/.test(t)) score += 10;
      break;
  }

  return score;
}

function preferredSlotOrder(s: Spot): number {
  const t = spotFullText(s);
  if (/베이커리|브런치|공원|정원|궁전|성당|박물관|미술관|bakery|brunch|park|museum|palace/.test(t))
    return 0; // morning
  if (/레스토랑|마켓|푸드|식당|라멘|파스타|비스트로|restaurant|bistro|market/.test(t))
    return 1; // lunch
  if (s.category === "beauty" || /카페|디저트|애프터눈|티|서점|쇼핑|cafe|tea|shop|perfume/.test(t))
    return 2; // afternoon
  if (/바|칵테일|와인|펍|야경|루프톱|전망|디너|bar|cocktail|pub|rooftop|night/.test(t))
    return 3; // evening
  return s.category === "travel" ? 1 : 2;
}

function assignTimeSlots(ordered: Spot[]): Record<string, TimeSlot> {
  const slots: Record<string, TimeSlot> = {};
  const n = ordered.length;
  if (n === 0) return slots;
  if (n === 1) {
    slots[ordered[0].id] = "afternoon";
    return slots;
  }
  const templates: Record<number, TimeSlot[]> = {
    2: ["morning", "afternoon"],
    3: ["morning", "lunch", "afternoon"],
    4: ["morning", "lunch", "afternoon", "evening"],
    5: ["morning", "lunch", "afternoon", "afternoon", "evening"],
    6: ["morning", "morning", "lunch", "afternoon", "afternoon", "evening"],
    7: ["morning", "morning", "lunch", "afternoon", "afternoon", "evening", "evening"],
  };
  const seq = templates[n] ?? ordered.map((_, idx) => {
    const ratio = idx / Math.max(n - 1, 1);
    if (ratio < 0.28) return "morning";
    if (ratio < 0.52) return "lunch";
    if (ratio < 0.8) return "afternoon";
    return "evening";
  });
  ordered.forEach((sp, i) => {
    slots[sp.id] = seq[i] ?? "afternoon";
  });
  return slots;
}

/**
 * Generates an optimized, walkable, vibe-matched single-day itinerary for ANY city
 * using real coordinates, category diversity, 2-opt walking optimization, and time-of-day pacing.
 */
export function generateSmartDayPlan(options: {
  citySpots: Spot[];
  vibe: AutoPlanVibe;
  pace: AutoPlanPace;
  excludeIds?: Set<string>;
  anchorPoint?: LatLngPoint | null;
  anchorDistrict?: string | null;
  seed?: number;
}): GeneratedDayPlan {
  const {
    citySpots,
    vibe,
    pace,
    excludeIds = new Set<string>(),
    anchorPoint = null,
    anchorDistrict = null,
    seed = 1,
  } = options;

  const targetCount = AUTO_PLAN_PACES.find((p) => p.id === pace)?.count ?? 5;
  const pool = citySpots.filter((s) => !excludeIds.has(s.id));
  const usable = pool.length >= Math.min(3, targetCount) ? pool : citySpots;
  if (usable.length === 0) {
    return { spots: [], timeSlots: {}, anchorLabel: "" };
  }

  // 1. Choose geographic anchor (explicit basecamp -> chosen district -> highest-scoring spot near dense core)
  let center: LatLngPoint;
  let anchorLabel = "핵심 중심가";

  if (anchorPoint) {
    center = anchorPoint;
    anchorLabel = "내 숙소 기준";
  } else if (anchorDistrict) {
    const inDist = usable.filter((s) =>
      (s.district || "").toLowerCase().includes(anchorDistrict.toLowerCase())
    );
    if (inDist.length > 0) {
      center = {
        lat: inDist.reduce((sum, s) => sum + s.lat, 0) / inDist.length,
        lng: inDist.reduce((sum, s) => sum + s.lng, 0) / inDist.length,
      };
      anchorLabel = `${anchorDistrict} 중심`;
    } else {
      center = { lat: usable[0].lat, lng: usable[0].lng };
    }
  } else {
    // Score top candidates and pick an anchor among the top-ranked spots (varies with seed)
    const ranked = usable
      .map((s) => ({ s, sc: scoreSpotForVibe(s, vibe, seed) }))
      .sort((a, b) => b.sc - a.sc);
    const pickIdx = Math.min(ranked.length - 1, (seed - 1) % Math.min(8, ranked.length));
    const anchorSpot = ranked[pickIdx].s;
    center = { lat: anchorSpot.lat, lng: anchorSpot.lng };
    anchorLabel = anchorSpot.district || `${anchorSpot.city} 중심`;
  }

  // 2. Keep a walkable radius around center (start at 2.8km, expand gradually if sparse)
  let localPool = usable.filter((s) => haversineMeters(center, s) <= 2800);
  if (localPool.length < targetCount * 2) {
    localPool = usable.filter((s) => haversineMeters(center, s) <= 5500);
  }
  if (localPool.length < targetCount) {
    localPool = [...usable].sort(
      (a, b) => haversineMeters(center, a) - haversineMeters(center, b)
    ).slice(0, Math.max(targetCount * 3, 18));
  }

  // 3. Score candidates with proximity bonus & greedy diversity selection
  const scored = localPool
    .map((s) => {
      const distKm = haversineMeters(center, s) / 1000;
      const proxBonus = Math.max(0, 18 - distKm * 4.5);
      return {
        spot: s,
        score: scoreSpotForVibe(s, vibe, seed) + proxBonus,
      };
    })
    .sort((a, b) => b.score - a.score);

  const chosen: Spot[] = [];
  const catCounts: Record<string, number> = { travel: 0, food: 0, beauty: 0 };

  // Target category mix for balanced vibe
  const maxPerCat =
    vibe === "balanced"
      ? { travel: Math.ceil(targetCount * 0.45), food: Math.ceil(targetCount * 0.45), beauty: Math.max(1, Math.floor(targetCount * 0.35)) }
      : { travel: targetCount, food: targetCount, beauty: targetCount };

  for (const cand of scored) {
    if (chosen.length >= targetCount) break;
    // Avoid picking two spots literally on top of each other (< 45m) unless pool is tiny
    const tooClose = chosen.some((c) => haversineMeters(c, cand.spot) < 45);
    if (tooClose && scored.length > targetCount * 2) continue;

    if (vibe === "balanced" && catCounts[cand.spot.category] >= maxPerCat[cand.spot.category]) {
      continue;
    }
    chosen.push(cand.spot);
    catCounts[cand.spot.category] = (catCounts[cand.spot.category] || 0) + 1;
  }

  // Fill remainder if strict caps left room
  if (chosen.length < targetCount) {
    const chosenIds = new Set(chosen.map((s) => s.id));
    for (const cand of scored) {
      if (chosen.length >= targetCount) break;
      if (!chosenIds.has(cand.spot.id)) {
        chosen.push(cand.spot);
        chosenIds.add(cand.spot.id);
      }
    }
  }

  // 4. Pick the best morning-friendly start spot, then run 2-opt shortest-walk optimization
  chosen.sort((a, b) => preferredSlotOrder(a) - preferredSlotOrder(b));
  const optimized = optimizeSpotOrder(chosen);
  const timeSlots = assignTimeSlots(optimized);

  return {
    spots: optimized,
    timeSlots,
    anchorLabel,
  };
}

export interface ClusteredDayResult {
  districtSummary: string;
  spots: Spot[];
  timeSlots: Record<string, TimeSlot>;
}

/**
 * Splits a list of favorited spots in a city into `dayCount` geographically cohesive
 * daily itineraries using deterministic k-means++ clustering + 2-opt walking optimization.
 */
export function clusterFavoritesIntoDays(
  favSpots: Spot[],
  dayCount: number
): ClusteredDayResult[] {
  if (favSpots.length === 0) return [];
  const k = Math.max(1, Math.min(dayCount, favSpots.length));
  if (k === 1) {
    const ordered = optimizeSpotOrder(favSpots);
    return [
      {
        districtSummary: summarizeClusterDistricts(ordered),
        spots: ordered,
        timeSlots: assignTimeSlots(ordered),
      },
    ];
  }

  const avgLat = favSpots.reduce((s, p) => s + p.lat, 0) / favSpots.length;
  const cosLat = Math.max(0.2, Math.cos((avgLat * Math.PI) / 180));
  const pts = favSpots.map((s) => ({ x: s.lng * cosLat, y: s.lat, spot: s }));

  // Deterministic farthest-first centroid initialization (k-means++ style)
  const sortedByX = [...pts].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const centroids: { x: number; y: number }[] = [{ x: sortedByX[0].x, y: sortedByX[0].y }];

  while (centroids.length < k) {
    let bestPt = pts[0];
    let bestDist = -1;
    for (const p of pts) {
      let minD = Infinity;
      for (const c of centroids) {
        const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
        if (d < minD) minD = d;
      }
      if (minD > bestDist) {
        bestDist = minD;
        bestPt = p;
      }
    }
    centroids.push({ x: bestPt.x, y: bestPt.y });
  }

  const assign = new Array<number>(pts.length).fill(0);
  for (let iter = 0; iter < 18; iter++) {
    let changed = false;
    for (let i = 0; i < pts.length; i++) {
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const d = (pts[i].x - centroids[c].x) ** 2 + (pts[i].y - centroids[c].y) ** 2;
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      if (assign[i] !== bestC) {
        assign[i] = bestC;
        changed = true;
      }
    }
    if (!changed) break;
    for (let c = 0; c < k; c++) {
      let sx = 0;
      let sy = 0;
      let cnt = 0;
      for (let i = 0; i < pts.length; i++) {
        if (assign[i] === c) {
          sx += pts[i].x;
          sy += pts[i].y;
          cnt += 1;
        }
      }
      if (cnt > 0) {
        centroids[c] = { x: sx / cnt, y: sy / cnt };
      }
    }
  }

  // Group spots by cluster, ordered west-to-east for natural geographic flow
  const buckets = Array.from({ length: k }, (_, idx) => ({
    cx: centroids[idx].x,
    spots: [] as Spot[],
  }));
  pts.forEach((p, idx) => {
    buckets[assign[idx]].spots.push(p.spot);
  });

  return buckets
    .filter((b) => b.spots.length > 0)
    .sort((a, b) => a.cx - b.cx)
    .map((b) => {
      const sortedStart = [...b.spots].sort(
        (a, c) => preferredSlotOrder(a) - preferredSlotOrder(c)
      );
      const ordered = optimizeSpotOrder(sortedStart);
      return {
        districtSummary: summarizeClusterDistricts(ordered),
        spots: ordered,
        timeSlots: assignTimeSlots(ordered),
      };
    });
}

function summarizeClusterDistricts(spots: Spot[]): string {
  const counts = new Map<string, number>();
  for (const s of spots) {
    const d = normalizeDistrictName(s.district) || s.city;
    if (d) counts.set(d, (counts.get(d) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([name]) => name)
    .join("·");
}

export interface NearbyDayTripCity {
  city: string;
  country: string;
  km: number;
  timeLabel: string;
  spotCount: number;
}

/**
 * Recommends nearby day-trip cities (18km ~ 220km away) with train/car time estimates
 * so travelers can easily discover regional day-trips from ANY city worldwide.
 */
export function findNearbyDayTripCities(
  activeCity: string,
  activeCountry: string,
  activeCoord: LatLngPoint | null,
  allCities: { city: string; country: string; lat: number; lng: number }[],
  cityCounts: Record<string, number>,
  curatedPriority: Record<string, number> = {},
  limit = 6
): NearbyDayTripCity[] {
  if (!activeCoord) return [];

  const scored: { item: NearbyDayTripCity; score: number }[] = [];
  for (const cand of allCities) {
    if (cand.city === activeCity) continue;
    if (!cand.lat && !cand.lng) continue;
    const count = cityCounts[cand.city] || 0;
    if (count < 5) continue;

    const km = Math.round(haversineMeters(activeCoord, cand) / 1000);
    if (km < 18 || km > 220) continue;

    const travel = estimateInterCityTravel(activeCoord, cand, 110, false);
    const sameCountryBonus = cand.country === activeCountry ? 40 : 0;
    const prioBonus = (curatedPriority[`${cand.country}::${cand.city}`] ?? 0) > 0 ? 35 : 0;
    const countBonus = Math.min(30, Math.log10(count + 1) * 14);
    const distBonus = Math.max(0, 28 - Math.abs(km - 70) * 0.18);

    scored.push({
      item: {
        city: cand.city,
        country: cand.country,
        km,
        timeLabel: travel.timeLabel,
        spotCount: count,
      },
      score: sameCountryBonus + prioBonus + countBonus + distBonus,
    });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.item);
}

const COUNTRY_PACKING_ESSENTIALS: Record<string, string[]> = {
  영국: ["영국 G타입(3구) 멀티 어댑터", "컨택리스 카드 / 오이스터 교통카드", "접이식 튼튼한 우산 (변덕 날씨 대비)"],
  프랑스: ["유럽 C/E타입 어댑터", "나비고(Navigo) 교통카드 / 패스", "소매치기 방지 크로스백·지퍼백"],
  일본: ["일본 110V(돼지코) 어댑터", "교통 IC카드 (스이카/파스모/이코카)", "동전지갑 & 소액 현금"],
  이탈리아: ["유럽 어댑터", "편한 워킹화 (돌바닥 대비)", "성당 복장용 얇은 스카프/가디건"],
  스페인: ["유럽 어댑터", "선글라스 & 자외선 차단제", "주요 성당·궁전 사전 바우처"],
  독일: ["유럽 어댑터", "소액 유로 현금 (현금 전용 매장 대비)", "도이치반 앱 / 교통 티켓"],
  스위스: ["스위스 J타입 어댑터", "스위스 트래블 패스 / SBB 앱", "고산지대 방풍 겉옷"],
  미국: ["미국 110V 어댑터", "ESTA 승인서 사본", "신용카드 (팁·결제용)"],
  태국: ["방수팩 / 얇은 린넨 옷", "모기 기피제 & 선크림", "그랩(Grab) 앱 설치"],
  베트남: ["그랩(Grab) 앱 & 소액 현금", "자외선 차단제 & 휴대용 선풍기"],
  대만: ["이지카드(EasyCard) & 110V 어댑터", "접이식 우산 & 편한 신발"],
  싱가포르: ["영국식 G타입 어댑터", "실내 냉방 대비 얇은 가디건", "접이식 우산"],
  호주: ["호주 O타입 어댑터", "ETA 비자 승인 확인", "선글라스 & 고지수 선크림"],
};

const UNIVERSAL_ESSENTIALS = [
  "여권 & 항공권(E-티켓) 사본",
  "해외 eSIM / 유심 또는 로밍 설정",
  "보조배터리 & 충전 케이블",
  "해외 결제 수수료 없는 트래블 카드",
];

const BOOKING_HINT_RE =
  /예약\s*필수|사전\s*예약|워크인\s*불가|티켓\s*예매|온라인\s*예약|사전\s*예매|예약\s*추천|주\s*전\s*예약|개월\s*전/i;

/**
 * Generates contextual booking reminders + country-specific packing checklist items
 * merged cleanly with the user's saved checklist state.
 */
export function buildMergedTripChecklist(
  trip: TripPlan,
  allSpotsById: Record<string, Spot>
): ChecklistItem[] {
  const saved = trip.checklist ?? [];
  const savedById = new Map(saved.map((item) => [item.id, item]));
  const result: ChecklistItem[] = [];
  const seenIds = new Set<string>();

  const countries = new Set<string>();
  const plannedSpots: Spot[] = [];
  for (const day of trip.days) {
    for (const sid of day.spotIds) {
      const sp = allSpotsById[sid];
      if (sp) {
        plannedSpots.push(sp);
        if (sp.country) countries.add(sp.country);
      }
    }
  }
  for (const leg of trip.tripRoute) {
    if (leg.country) countries.add(leg.country);
  }

  // 1. Booking alerts auto-extracted from planned spots mentioning reservation/tickets
  for (const sp of plannedSpots) {
    const combined = `${sp.tips ?? ""} ${sp.summary.join(" ")} ${sp.priceRange ?? ""}`;
    if (!BOOKING_HINT_RE.test(combined)) continue;
    const id = `booking:${sp.id}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const existing = savedById.get(id);
    result.push({
      id,
      text: `${sp.title} 사전 예약·티켓 확인`,
      checked: existing?.checked ?? false,
      group: "booking",
      spotId: sp.id,
    });
  }

  // 2. Country-specific essentials
  const addedPackingTexts = new Set<string>();
  for (const country of countries) {
    const list = COUNTRY_PACKING_ESSENTIALS[country];
    if (!list) continue;
    for (const label of list) {
      if (addedPackingTexts.has(label)) continue;
      addedPackingTexts.add(label);
      const id = `pack:${country}:${label}`;
      seenIds.add(id);
      const existing = savedById.get(id);
      result.push({
        id,
        text: `${label}`,
        checked: existing?.checked ?? false,
        group: "packing",
      });
    }
  }

  // 3. Universal essentials
  for (const label of UNIVERSAL_ESSENTIALS) {
    const id = `pack:global:${label}`;
    seenIds.add(id);
    const existing = savedById.get(id);
    result.push({
      id,
      text: label,
      checked: existing?.checked ?? false,
      group: "packing",
    });
  }

  // 4. User custom items
  for (const item of saved) {
    if (item.group === "custom" && !seenIds.has(item.id)) {
      seenIds.add(item.id);
      result.push(item);
    }
  }

  return result;
}

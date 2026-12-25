import type { Spot } from "@/types";
import {
  estimateInterCityTravel,
  estimateTotalWalkMinutes,
  getPriceTier,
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
export type CompanionType = "solo" | "couple" | "friends" | "family";
export type BudgetStyle = "budget" | "moderate" | "luxury";
export type DiscoveryStyle = "iconic" | "balanced" | "hidden";

export interface TravelerProfile {
  companion: CompanionType;
  vibes: AutoPlanVibe[];
  budget: BudgetStyle;
  pace: AutoPlanPace;
  discovery: DiscoveryStyle;
}

export const AUTO_PLAN_COMPANIONS: {
  id: CompanionType;
  emoji: string;
  label: string;
  desc: string;
}[] = [
  { id: "solo", emoji: "🧳", label: "혼자 여행", desc: "카페·서점·편집샵·자유 산책" },
  { id: "couple", emoji: "💑", label: "커플·로맨틱", desc: "야경·감성 골목·향수·분위기 맛집" },
  { id: "friends", emoji: "👯", label: "친구들과", desc: "트렌드 쇼핑·핫플 카페·펍·인생샷" },
  { id: "family", emoji: "👨‍👩‍👧", label: "가족 여행", desc: "명소·공원·실내몰·편안한 동선" },
];

export const AUTO_PLAN_BUDGETS: {
  id: BudgetStyle;
  emoji: string;
  label: string;
}[] = [
  { id: "budget", emoji: "💸", label: "가성비 알뜰" },
  { id: "moderate", emoji: "💳", label: "적당히 밸런스" },
  { id: "luxury", emoji: "✨", label: "럭셔리 플렉스" },
];

export const AUTO_PLAN_DISCOVERY: {
  id: DiscoveryStyle;
  emoji: string;
  label: string;
}[] = [
  { id: "iconic", emoji: "🏆", label: "필수 TOP 명소" },
  { id: "balanced", emoji: "✨", label: "인기+로컬 믹스" },
  { id: "hidden", emoji: "🧭", label: "숨은 로컬 위주" },
];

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

export const AUTO_PLAN_PACES: { id: AutoPlanPace; label: string; shortLabel: string; count: number }[] = [
  { id: "half", label: "여유롭게 (하루 3~4곳)", shortLabel: "🐢 여유 (4곳)", count: 4 },
  { id: "standard", label: "적당하게 (하루 5곳)", shortLabel: "🚶 적당 (5곳)", count: 5 },
  { id: "packed", label: "알차게 (하루 7곳)", shortLabel: "⚡ 알차게 (7곳)", count: 7 },
];

export interface GeneratedDayPlan {
  spots: Spot[];
  timeSlots: Record<string, TimeSlot>;
  anchorLabel: string;
}

export interface GeneratedDayBundle {
  dayNumber: number;
  dayLabel: string;
  themeTitle: string;
  anchorLabel: string;
  spots: Spot[];
  timeSlots: Record<string, TimeSlot>;
  matchReasons: Record<string, string>;
  totalWalkMinutes: number;
}

export interface GeneratedMultiDayTrip {
  city: string;
  tripTitle: string;
  personaSummary: string;
  matchScore: number;
  days: GeneratedDayBundle[];
  totalSpots: number;
  totalWalkMinutes: number;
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

/**
 * Scores a spot against a rich multi-dimensional TravelerProfile
 * (companion type + multi-select vibes + budget preference + discovery style)
 * and explains WHY the spot was matched in a short human-readable badge.
 */
function scoreSpotForProfile(
  s: Spot,
  profile: TravelerProfile,
  seed: number
): { score: number; reason: string } {
  const t = spotFullText(s);
  let score = 20;
  let topReason = "";
  let topReasonWeight = 0;

  const setReason = (weight: number, label: string) => {
    if (weight > topReasonWeight) {
      topReasonWeight = weight;
      topReason = label;
    }
  };

  if (s.imageUrl) score += 14;
  if (s.district) score += 8;
  if (s.priceRange) score += 5;
  if (s.highlights.length >= 2) score += 4;

  // 1. Discovery style (iconic TOP spots vs balanced vs hidden local gems)
  const rank = s.cityRank ?? 9999;
  const isCurated = !s.id.includes("-web-q") && !s.id.startsWith("spot-osm-");
  if (profile.discovery === "iconic") {
    if (rank <= 10) {
      score += 32 - rank * 0.9;
      setReason(28, `🏆 인기 TOP ${rank}`);
    } else if (rank <= 25) {
      score += 18;
      setReason(16, "🏆 인기 명소");
    } else if (rank <= 50) {
      score += 8;
    }
  } else if (profile.discovery === "balanced") {
    if (rank <= 15) {
      score += 20 - rank * 0.5;
      setReason(18, `🏆 인기 TOP ${rank}`);
    } else if (rank <= 50) {
      score += 11;
    } else if (isCurated) {
      score += 10;
    }
  } else {
    // Hidden local gems: de-prioritize ultra-crowded top 8 and elevate curated local gems
    if (rank <= 8) {
      score -= 8;
    } else if (rank <= 120) {
      score += 18;
    }
    if (isCurated && rank > 8) {
      score += 18;
      setReason(24, "🧭 숨은 로컬 픽");
    }
    if (/골목|숨은|로컬|독립|빈티지|편집샵|아지트|공방|서점|히든|hidden|local|indie|vintage/.test(t)) {
      score += 14;
      setReason(25, "🧭 로컬 히든젬");
    }
  }

  // 2. Multi-vibe affinity (1..3 vibes)
  const vibes: AutoPlanVibe[] =
    profile.vibes.length > 0 ? profile.vibes : ["balanced"];
  let vibeSum = 0;
  let vibeHits = 0;
  for (const v of vibes) {
    let delta = 0;
    switch (v) {
      case "balanced":
        if (s.category === "travel") delta += 15;
        if (s.category === "food") delta += 15;
        if (s.category === "beauty") delta += 13;
        break;
      case "foodie":
        if (s.category === "food") {
          delta += 34;
          setReason(26, "🥐 미식 취향");
        }
        if (/베이커리|카페|커피|브런치|디저트|미슐랭|레스토랑|펍|마켓|bakery|cafe|bistro|market/.test(t)) {
          delta += 16;
          setReason(27, "☕ 미식·카페 픽");
        }
        break;
      case "culture":
        if (s.category === "travel") {
          delta += 32;
          setReason(25, "🏛️ 명소·예술");
        }
        if (/박물관|미술관|궁전|성당|광장|랜드마크|역사|museum|gallery|palace|cathedral|landmark/.test(t)) {
          delta += 18;
          setReason(28, "🏛️ 문화·랜드마크");
        }
        break;
      case "beauty":
        if (s.category === "beauty") {
          delta += 36;
          setReason(28, "🛍️ 쇼핑 취향");
        }
        if (/향수|스킨케어|약국|편집샵|백화점|스파|부티크|플래그십|패션|빈티지|컨셉\s*스토어|서점|문구|리빙|perfume|pharmacy|spa|department|boutique|flagship|fashion|vintage/.test(t)) {
          delta += 18;
          setReason(29, "🛍️ 트렌드 쇼핑");
        }
        break;
      case "photo":
        if (/포토|골목|뮤즈|전망|루프톱|야경|정원|광장|인생샷|다리|타워|mews|view|garden|rooftop|bridge|photo|tower/.test(t)) {
          delta += 30;
          setReason(27, "📸 포토스팟");
        }
        if (s.imageUrl) delta += 8;
        break;
      case "chill":
        if (/공원|정원|서점|북숍|티룸|애프터눈|카페|산책|운하|스파|park|garden|book|tea|cafe|walk|canal|spa/.test(t)) {
          delta += 30;
          setReason(26, "🌿 여유 힐링");
        }
        break;
    }
    if (delta >= 20) vibeHits += 1;
    vibeSum += delta;
  }
  score += vibeSum / vibes.length + (vibeHits >= 2 ? 10 : 0);

  // 3. Companion affinity
  switch (profile.companion) {
    case "solo":
      if (/카페|서점|박물관|미술관|편집샵|빈티지|바|산책|워크인|cafe|book|museum|vintage|solo/.test(t)) {
        score += 14;
        setReason(20, "🧳 혼행 추천");
      }
      break;
    case "couple":
      if (/야경|일몰|루프톱|전망|향수|애프터눈|정원|와인|칵테일|운하|부티크|디저트|rooftop|sunset|perfume|garden|wine|cocktail|romantic/.test(t)) {
        score += 16;
        setReason(22, "💑 로맨틱 픽");
      }
      break;
    case "friends":
      if (/편집샵|플래그십|스트리트웨어|빈티지|펍|칵테일|마켓|포토|디저트|브런치|쇼핑|flagship|vintage|pub|market|brunch|photo/.test(t)) {
        score += 15;
        setReason(21, "👯 친구와 핫플");
      }
      break;
    case "family":
      if (/공원|정원|박물관|수족관|동물원|백화점|쇼핑몰|궁전|광장|타워|전망대|베이커리|park|museum|aquarium|zoo|department|mall|palace/.test(t)) {
        score += 16;
        setReason(22, "👨‍👩‍👧 가족 추천");
      }
      if (/스피크이지|나이트클럽|칵테일\s*바|speakeasy|nightclub|cocktail\s*bar/.test(t)) {
        score -= 22;
      }
      break;
  }

  // 4. Budget preference
  const tier = getPriceTier(s);
  if (profile.budget === "budget") {
    if (tier === "free") {
      score += 22;
      setReason(24, "💸 무료 명소");
    } else if (tier === "low") {
      score += 16;
      setReason(19, "💸 가성비 픽");
    } else if (tier === "high") {
      score -= 20;
    }
  } else if (profile.budget === "luxury") {
    if (tier === "high") {
      score += 24;
      setReason(25, "✨ 럭셔리 픽");
    }
    if (/럭셔리|미슐랭|애프터눈\s*티|파인다이닝|백화점|스파|플래그십|luxury|michelin|afternoon\s*tea|fine\s*dining|department|spa/.test(t)) {
      score += 14;
      setReason(24, "✨ 프리미엄 픽");
    }
  }

  // 5. Deterministic jitter for "다른 조합 뽑기" (stronger on explicit per-day re-rolls so picks visibly refresh)
  let h = seed * 2654435761;
  for (let i = 0; i < s.id.length; i++) {
    h = Math.imul(h ^ s.id.charCodeAt(i), 1597334677);
  }
  const jitterAmp = seed > 100 ? 34 : 14;
  const jitter = ((Math.abs(h) % 1000) / 1000) * jitterAmp;
  score += jitter;

  return { score, reason: topReason || "✨ 맞춤 추천" };
}

function buildDayThemeTitle(spots: Spot[], areaLabel: string): string {
  const catCounts = { travel: 0, food: 0, beauty: 0 };
  for (const s of spots) catCounts[s.category] += 1;
  const parts: string[] = [];
  if (catCounts.travel >= 2) parts.push("핵심 명소");
  if (catCounts.beauty >= 2) parts.push("쇼핑·트렌드");
  if (catCounts.food >= 2) parts.push("미식·카페");
  if (parts.length === 0) {
    if (catCounts.beauty >= 1 && catCounts.food >= 1) parts.push("쇼핑 & 미식");
    else if (catCounts.travel >= 1 && catCounts.food >= 1) parts.push("명소 & 맛집");
    else parts.push("시그니처 투어");
  }
  const suffix = parts.slice(0, 2).join(" · ");
  return areaLabel ? `${areaLabel} — ${suffix}` : suffix;
}

/**
 * Generates a full N-day (1..7 days) personalized trip for ANY city based on
 * the traveler's companion type, multi-select vibes, budget, pace, and discovery preference.
 *
 * Guarantees:
 * - Zero duplicate spots across all days
 * - Geographically clustered daily zones (k-means++ partitioning) so travelers never zigzag
 * - Balanced daily category rhythm (meals + preferred vibes) & 2-opt shortest-walk routing
 * - Per-day independent re-roll support via `daySeeds`
 */
export function generateSmartMultiDayTrip(options: {
  city: string;
  citySpots: Spot[];
  days: number;
  profile: TravelerProfile;
  basecamp?: LatLngPoint | null;
  seed?: number;
  daySeeds?: Record<number, number>;
}): GeneratedMultiDayTrip {
  const {
    city,
    citySpots,
    days: rawDays,
    profile,
    basecamp = null,
    seed = 1,
    daySeeds = {},
  } = options;

  const numDays = Math.max(1, Math.min(7, Math.round(rawDays)));
  const perDay = AUTO_PLAN_PACES.find((p) => p.id === profile.pace)?.count ?? 5;

  const compMeta = AUTO_PLAN_COMPANIONS.find((c) => c.id === profile.companion) ?? AUTO_PLAN_COMPANIONS[0];
  const vibeLabels = (profile.vibes.length > 0 ? profile.vibes : ["balanced" as AutoPlanVibe])
    .map((v) => AUTO_PLAN_VIBES.find((m) => m.id === v)?.label ?? "")
    .filter(Boolean);
  const budgetMeta = AUTO_PLAN_BUDGETS.find((b) => b.id === profile.budget) ?? AUTO_PLAN_BUDGETS[1];
  const discMeta = AUTO_PLAN_DISCOVERY.find((d) => d.id === profile.discovery) ?? AUTO_PLAN_DISCOVERY[0];

  const primaryVibeShort = (vibeLabels[0] ?? "맞춤").split("·")[0].trim();
  const tripTitle = `${city} ${numDays}일 ${compMeta.label.split("·")[0]}·${primaryVibeShort} 여행`;
  const personaSummary = `${compMeta.emoji} ${compMeta.label} · ${vibeLabels.slice(0, 2).join("+")} · ${budgetMeta.label} · ${discMeta.label}`;

  if (citySpots.length === 0) {
    return {
      city,
      tripTitle,
      personaSummary,
      matchScore: 0,
      days: [],
      totalSpots: 0,
      totalWalkMinutes: 0,
    };
  }

  // 1. Score entire city pool against traveler profile
  const scoredAll = citySpots
    .map((spot) => {
      const { score, reason } = scoreSpotForProfile(spot, profile, seed);
      return { spot, score, reason };
    })
    .sort((a, b) => b.score - a.score);

  const scoreById = new Map(scoredAll.map((x) => [x.spot.id, x]));

  // 2. Build a category-healthy top candidate pool so every day has rich landmarks + meals + shopping
  const targetPoolSize = Math.min(
    scoredAll.length,
    Math.max(numDays * perDay * 3, 42)
  );
  const poolSet = new Set<string>();
  const candidatePool: Spot[] = [];
  const pushCand = (s: Spot) => {
    if (!poolSet.has(s.id)) {
      poolSet.add(s.id);
      candidatePool.push(s);
    }
  };

  // Ensure sufficient food, travel, and shopping representation in the candidate pool
  const minFood = Math.min(numDays * 2 + 2, Math.ceil(targetPoolSize * 0.35));
  const minShop = profile.vibes.includes("beauty")
    ? Math.min(numDays * 3 + 2, Math.ceil(targetPoolSize * 0.45))
    : Math.min(numDays + 2, Math.ceil(targetPoolSize * 0.2));

  let foodAdded = 0;
  let shopAdded = 0;
  for (const x of scoredAll) {
    if (x.spot.category === "food" && foodAdded < minFood) {
      pushCand(x.spot);
      foodAdded++;
    } else if (x.spot.category === "beauty" && shopAdded < minShop) {
      pushCand(x.spot);
      shopAdded++;
    }
    if (foodAdded >= minFood && shopAdded >= minShop) break;
  }
  for (const x of scoredAll) {
    if (candidatePool.length >= targetPoolSize) break;
    pushCand(x.spot);
  }

  // 3. Partition candidatePool into `numDays` cohesive geographic zones via k-means++
  const rawZones =
    numDays === 1
      ? [{ spots: candidatePool }]
      : clusterCandidatesIntoZones(candidatePool, numDays, seed);

  // Order zones so the zone with the strongest top-3 persona score is Day 1 (unforgettable start!)
  const rankedZones = rawZones
    .map((z) => {
      const top3 = [...z.spots]
        .sort((a, b) => (scoreById.get(b.id)?.score ?? 0) - (scoreById.get(a.id)?.score ?? 0))
        .slice(0, 3);
      const strength =
        top3.reduce((sum, s) => sum + (scoreById.get(s.id)?.score ?? 0), 0) /
        Math.max(1, top3.length);
      return { ...z, strength };
    })
    .sort((a, b) => b.strength - a.strength);

  // 4. Select `perDay` spots per day with strict cross-day deduplication & daily rhythm
  const usedIds = new Set<string>();
  const usedCoords: Spot[] = [];
  const isNearExisting = (cand: Spot) =>
    usedCoords.some((u) => haversineMeters(u, cand) < 120);
  const dayBundles: GeneratedDayBundle[] = [];

  for (let dIdx = 0; dIdx < numDays; dIdx++) {
    const dayNum = dIdx + 1;
    const explicitDaySeed = daySeeds[dayNum];
    const localSeed = explicitDaySeed ? 100 + explicitDaySeed * 31 + dayNum : seed + dIdx * 17;
    const zone = rankedZones[dIdx] ?? { spots: candidatePool };

    // Re-score zone candidates with this day's seed so per-day shuffle works smoothly
    const zoneCenter: LatLngPoint =
      numDays === 1 && basecamp
        ? basecamp
        : {
            lat: zone.spots.reduce((s, p) => s + p.lat, 0) / Math.max(1, zone.spots.length),
            lng: zone.spots.reduce((s, p) => s + p.lng, 0) / Math.max(1, zone.spots.length),
          };

    // Combine zone spots with nearby unused city spots as fallback if a zone is sparse
    const zonePoolIds = new Set(zone.spots.map((s) => s.id));
    const availableInZone = zone.spots.filter((s) => !usedIds.has(s.id));
    let workingPool = availableInZone;
    if (workingPool.length < perDay * 2) {
      const nearbyExtras = citySpots
        .filter((s) => !usedIds.has(s.id) && !zonePoolIds.has(s.id))
        .sort((a, b) => haversineMeters(zoneCenter, a) - haversineMeters(zoneCenter, b))
        .slice(0, Math.max(perDay * 3, 18));
      workingPool = [...workingPool, ...nearbyExtras];
    }

    const dayScored = workingPool
      .map((s) => {
        const { score, reason } = scoreSpotForProfile(s, profile, localSeed);
        const distKm = haversineMeters(zoneCenter, s) / 1000;
        const prox = Math.max(0, 16 - distKm * 3.8);
        return { spot: s, score: score + prox, reason };
      })
      .sort((a, b) => b.score - a.score);

    const chosen: Spot[] = [];
    const matchReasons: Record<string, string> = {};
    const catCount: Record<string, number> = { travel: 0, food: 0, beauty: 0 };

    const wantsShopping = profile.vibes.includes("beauty");
    const wantsFoodie = profile.vibes.includes("foodie");
    const wantsCulture = profile.vibes.includes("culture");

    // Ensure every full day (>= 4 stops) includes at least 1 meal/cafe spot
    if (perDay >= 4) {
      const bestFood = dayScored.find(
        (c) => c.spot.category === "food" && !usedIds.has(c.spot.id) && !isNearExisting(c.spot)
      );
      if (bestFood) {
        chosen.push(bestFood.spot);
        matchReasons[bestFood.spot.id] = bestFood.reason;
        catCount.food += 1;
        usedIds.add(bestFood.spot.id);
        usedCoords.push(bestFood.spot);
      }
    }

    // Ensure shopping lovers get at least 1-2 shopping spots every single day
    if (wantsShopping && perDay >= 3) {
      const shopTarget = perDay >= 5 ? 2 : 1;
      for (const c of dayScored) {
        if (catCount.beauty >= shopTarget || chosen.length >= perDay) break;
        if (c.spot.category === "beauty" && !usedIds.has(c.spot.id) && !isNearExisting(c.spot)) {
          chosen.push(c.spot);
          matchReasons[c.spot.id] = c.reason;
          catCount.beauty += 1;
          usedIds.add(c.spot.id);
          usedCoords.push(c.spot);
        }
      }
    }

    // Soft per-day category cap to keep each day fresh & varied
    const maxFood = wantsFoodie ? Math.ceil(perDay * 0.6) : Math.ceil(perDay * 0.45);
    const maxShop = wantsShopping ? Math.ceil(perDay * 0.6) : Math.max(1, Math.floor(perDay * 0.35));
    const maxTravel = wantsCulture ? Math.ceil(perDay * 0.7) : Math.ceil(perDay * 0.55);
    const caps: Record<string, number> = { food: maxFood, beauty: maxShop, travel: maxTravel };

    for (const c of dayScored) {
      if (chosen.length >= perDay) break;
      if (usedIds.has(c.spot.id)) continue;
      if (catCount[c.spot.category] >= caps[c.spot.category]) continue;
      if (isNearExisting(c.spot) && dayScored.length > perDay * 2) continue;

      chosen.push(c.spot);
      matchReasons[c.spot.id] = c.reason;
      catCount[c.spot.category] += 1;
      usedIds.add(c.spot.id);
      usedCoords.push(c.spot);
    }

    // Fill any remaining slots without strict caps
    if (chosen.length < perDay) {
      for (const c of dayScored) {
        if (chosen.length >= perDay) break;
        if (usedIds.has(c.spot.id)) continue;
        chosen.push(c.spot);
        matchReasons[c.spot.id] = c.reason;
        usedIds.add(c.spot.id);
        usedCoords.push(c.spot);
      }
    }

    if (chosen.length === 0) continue;

    // Order morning-first then 2-opt shortest-walk optimization
    chosen.sort((a, b) => preferredSlotOrder(a) - preferredSlotOrder(b));
    const optimized = optimizeSpotOrder(chosen);
    const timeSlots = assignTimeSlots(optimized);
    const anchorLabel = summarizeClusterDistricts(optimized) || city;
    const totalWalkMinutes =
      optimized.length >= 2 ? estimateTotalWalkMinutes(optimized) : 0;

    dayBundles.push({
      dayNumber: dayNum,
      dayLabel: `Day ${dayNum}`,
      themeTitle: buildDayThemeTitle(optimized, anchorLabel),
      anchorLabel,
      spots: optimized,
      timeSlots,
      matchReasons,
      totalWalkMinutes,
    });
  }

  const totalSpots = dayBundles.reduce((s, d) => s + d.spots.length, 0);
  const totalWalkMinutes = dayBundles.reduce((s, d) => s + d.totalWalkMinutes, 0);
  const avgStrength =
    totalSpots > 0
      ? dayBundles
          .flatMap((d) => d.spots)
          .reduce((sum, s) => sum + (scoreById.get(s.id)?.score ?? 50), 0) / totalSpots
      : 0;
  const matchScore = Math.max(85, Math.min(99, Math.round(78 + Math.min(21, avgStrength * 0.22))));

  return {
    city,
    tripTitle,
    personaSummary,
    matchScore,
    days: dayBundles,
    totalSpots,
    totalWalkMinutes,
  };
}

function clusterCandidatesIntoZones(
  candidates: Spot[],
  k: number,
  seed: number
): { spots: Spot[] }[] {
  if (candidates.length <= k) {
    return candidates.map((s) => ({ spots: [s] }));
  }

  const avgLat = candidates.reduce((s, p) => s + p.lat, 0) / candidates.length;
  const cosLat = Math.max(0.2, Math.cos((avgLat * Math.PI) / 180));
  const pts = candidates.map((s) => ({ x: s.lng * cosLat, y: s.lat, spot: s }));

  // Pick initial centroid deterministically varied by seed
  const sortedByX = [...pts].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const startIdx = ((seed - 1) * 3) % sortedByX.length;
  const centroids: { x: number; y: number }[] = [
    { x: sortedByX[startIdx].x, y: sortedByX[startIdx].y },
  ];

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
  for (let iter = 0; iter < 16; iter++) {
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
      if (cnt > 0) centroids[c] = { x: sx / cnt, y: sy / cnt };
    }
  }

  const buckets = Array.from({ length: k }, () => ({ spots: [] as Spot[] }));
  pts.forEach((p, i) => buckets[assign[i]].spots.push(p.spot));
  return buckets.filter((b) => b.spots.length > 0);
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

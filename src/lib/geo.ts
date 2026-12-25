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

export type PriceTier = "free" | "low" | "mid" | "high";

const EURO_COUNTRIES = new Set([
  "프랑스",
  "이탈리아",
  "스페인",
  "독일",
  "네덜란드",
  "벨기에",
  "오스트리아",
  "포르투갈",
  "그리스",
  "아일랜드",
  "핀란드",
  "룩셈부르크",
  "크로아티아",
  "슬로베니아",
  "슬로바키아",
  "에스토니아",
  "라트비아",
  "리투아니아",
  "몰타",
  "키프로스",
  "모나코",
  "바티칸",
  "산마리노",
  "안도라",
]);

export function getCurrencySymbol(country?: string): string {
  if (!country) return "$";
  if (country === "영국") return "£";
  if (EURO_COUNTRIES.has(country)) return "€";
  if (country === "일본" || country === "중국") return "¥";
  if (country === "대한민국") return "₩";
  if (country === "태국") return "฿";
  if (country === "스위스") return "CHF";
  return "$";
}

export function getPriceTierLabel(tier: PriceTier, country?: string): string {
  if (tier === "free") return "무료";
  const sym = getCurrencySymbol(country);
  if (sym.length > 1) {
    return tier === "low" ? `${sym}1` : tier === "mid" ? `${sym}2` : `${sym}3`;
  }
  return tier === "low" ? sym : tier === "mid" ? `${sym}${sym}` : `${sym}${sym}${sym}`;
}

export const PRICE_TIER_META: Record<
  PriceTier,
  { short: string; label: string; hint: string; badgeClass: string }
> = {
  free: {
    short: "무료",
    label: "무료",
    hint: "무료 입장 / 무료 관람",
    badgeClass: "bg-emerald-50 text-emerald-700",
  },
  low: {
    short: "£",
    label: "가성비",
    hint: "가성비 (저렴한 가격대)",
    badgeClass: "bg-slate-100 text-slate-700",
  },
  mid: {
    short: "££",
    label: "보통",
    hint: "보통 가격대",
    badgeClass: "bg-amber-50 text-amber-800",
  },
  high: {
    short: "£££",
    label: "럭셔리",
    hint: "하이엔드 / 파인다이닝",
    badgeClass: "bg-purple-50 text-purple-800",
  },
};

function isFreeSpot(spot: Spot): boolean {
  const price = (spot.priceRange ?? "").toLowerCase();
  if ((price.includes("무료") || price.includes("free")) && !/[£€$₩¥฿]\s*[1-9]/.test(price)) {
    return true;
  }
  return false;
}

/** Classify any global spot into 4 price tiers (free / low / mid / high). */
export function getPriceTier(spot: Spot): PriceTier | null {
  const p = (spot.priceRange ?? "").trim();
  if (!p) {
    return spot.tags.some((t) => /무료|free/i.test(t)) ? "free" : null;
  }
  if (isFreeSpot(spot)) return "free";

  // Extract GBP/EUR/USD numeric amounts
  const western = [...p.matchAll(/[£€$]\s*(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  if (western.length > 0) {
    const avg = western.reduce((a, b) => a + b, 0) / western.length;
    if (avg <= 20) return "low";
    if (avg <= 50) return "mid";
    return "high";
  }

  // Extract KRW
  const krw = [...p.matchAll(/₩\s*([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
  if (krw.length > 0) {
    const avg = krw.reduce((a, b) => a + b, 0) / krw.length;
    if (avg <= 25000) return "low";
    if (avg <= 70000) return "mid";
    return "high";
  }

  // Extract JPY / CNY (¥)
  const yen = [...p.matchAll(/¥\s*([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
  if (yen.length > 0) {
    const avg = yen.reduce((a, b) => a + b, 0) / yen.length;
    if (spot.country === "중국") {
      if (avg <= 150) return "low";
      if (avg <= 450) return "mid";
      return "high";
    }
    if (avg <= 2500) return "low";
    if (avg <= 7000) return "mid";
    return "high";
  }

  // Extract THB (฿)
  const thb = [...p.matchAll(/฿\s*([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
  if (thb.length > 0) {
    const avg = thb.reduce((a, b) => a + b, 0) / thb.length;
    if (avg <= 400) return "low";
    if (avg <= 1000) return "mid";
    return "high";
  }

  if (/무료|free/i.test(p)) return "free";
  return null;
}

function isWalkInSpot(spot: Spot): boolean {
  const combined = `${spot.tips} ${spot.priceRange ?? ""} ${spot.summary.join(" ")}`;
  return !/예약\s*필수|사전\s*예약|워크인\s*불가|개월\s*전\s*예약|주\s*전\s*(?:온라인\s*)?(?:사전\s*)?예약/i.test(
    combined
  );
}

export const THEME_CHIPS: ThemeChip[] = [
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
    label: "향수·뷰티",
    match: (s) => /향수|퍼퓸|코롱|perfume|parfum|조향|시향|화장품|스킨케어|약국|드럭스토어|올리브영|cosme/.test(spotText(s)),
  },
  {
    id: "fashion",
    label: "편집샵·패션",
    match: (s) => /편집샵|플래그십|부티크|패션|컨셉\s*스토어|스트리트웨어|빈티지|백화점|아케이드|boutique|flagship|concept\s*store|vintage|department\s*store/.test(spotText(s)),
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

export interface DayBudgetEstimate {
  minGbp: number;
  maxGbp: number;
  freeCount: number;
  pricedCount: number;
  label: string;
}

/** Estimate total GBP budget range for a list of spots in a Day plan. */
export function estimateDayBudget(spots: Spot[]): DayBudgetEstimate {
  let minGbp = 0;
  let maxGbp = 0;
  let freeCount = 0;
  let pricedCount = 0;

  for (const spot of spots) {
    const raw = (spot.priceRange ?? "").trim();
    if (!raw) continue;
    const lower = raw.toLowerCase();
    if (/무료|free|£0\b/.test(lower) && !/[1-9]/.test(lower)) {
      freeCount += 1;
      continue;
    }
    const nums = raw
      .replace(/,/g, "")
      .match(/\d+(?:\.\d+)?/g)
      ?.map((n) => Number(n))
      .filter((n) => Number.isFinite(n));
    if (!nums || nums.length === 0) continue;

    let factor = 1;
    if (/원|₩|krw/.test(lower)) factor = 1 / 1750;
    else if (/¥|엔|jpy/.test(lower)) factor = 1 / 195;
    else if (/€|eur/.test(lower)) factor = 0.85;
    else if (/\$|usd/.test(lower)) factor = 0.79;
    else if (/바트|฿|thb/.test(lower)) factor = 1 / 44;

    const lo = Math.min(...nums) * factor;
    const hi = Math.max(...nums) * factor;
    minGbp += lo;
    maxGbp += hi;
    pricedCount += 1;
  }

  const rMin = Math.round(minGbp / 5) * 5;
  const rMax = Math.round(maxGbp / 5) * 5;

  // Format day budget in the primary country's local currency for this Day's spots
  const countryCounts = new Map<string, number>();
  for (const s of spots) {
    if (s.country) countryCounts.set(s.country, (countryCounts.get(s.country) || 0) + 1);
  }
  let primaryCountry = "영국";
  let bestCount = 0;
  for (const [c, cnt] of countryCounts.entries()) {
    if (cnt > bestCount) {
      bestCount = cnt;
      primaryCountry = c;
    }
  }

  let label = "";
  if (pricedCount === 0 && freeCount > 0) {
    label = "무료 코스";
  } else if (pricedCount > 0) {
    const sym = getCurrencySymbol(primaryCountry);
    let rate = 1;
    let roundStep = 5;
    if (sym === "€") {
      rate = 1 / 0.85;
      roundStep = 5;
    } else if (sym === "$") {
      rate = 1 / 0.79;
      roundStep = 5;
    } else if (sym === "¥" && primaryCountry === "일본") {
      rate = 195;
      roundStep = 500;
    } else if (sym === "¥" && primaryCountry === "중국") {
      rate = 9.2;
      roundStep = 10;
    } else if (sym === "₩") {
      rate = 1750;
      roundStep = 5000;
    } else if (sym === "฿") {
      rate = 44;
      roundStep = 100;
    }
    const locMin = Math.max(roundStep, Math.round((minGbp * rate) / roundStep) * roundStep);
    const locMax = Math.max(roundStep, Math.round((maxGbp * rate) / roundStep) * roundStep);
    const fmtNum = (n: number) => `${sym}${n.toLocaleString()}`;
    label =
      locMin === locMax || locMax <= locMin + roundStep
        ? `약 ${fmtNum(locMax)}`
        : `약 ${fmtNum(locMin)} ~ ${fmtNum(locMax)}`;
  }

  return { minGbp: rMin, maxGbp: rMax, freeCount, pricedCount, label };
}

/** Sum inter-stop walking minutes for a sequence of spots. */
export function estimateTotalWalkMinutes(spots: Spot[]): number {
  let total = 0;
  for (let i = 0; i < spots.length - 1; i++) {
    total += estimateWalkMinutes(haversineMeters(spots[i], spots[i + 1]));
  }
  return total;
}

/** Format a list of spots (or multi-day itinerary) into clean text for KakaoTalk / Notion. */
export function formatItineraryText(
  title: string,
  days: { dayLabel: string; spots: Spot[]; timeSlots?: Record<string, string> }[],
  notesById: Record<string, string> = {}
): string {
  const slotLabels: Record<string, string> = {
    morning: "오전",
    lunch: "점심",
    afternoon: "오후",
    evening: "저녁",
  };
  const lines: string[] = [`📍 ${title}`, ""];
  for (const { dayLabel, spots, timeSlots } of days) {
    if (spots.length === 0) continue;
    const budget = estimateDayBudget(spots);
    const totalWalk = spots.length >= 2 ? estimateTotalWalkMinutes(spots) : 0;
    const metaBits = [`${spots.length}곳`];
    if (totalWalk > 0) metaBits.push(`총 도보 약 ${totalWalk}분`);
    if (budget.label) metaBits.push(`예상 ${budget.label}`);
    lines.push(`[${dayLabel}] (${metaBits.join(" · ")})`);
    spots.forEach((s, idx) => {
      const district = s.district ? ` · ${s.district}` : "";
      const slot = timeSlots?.[s.id] ? `[${slotLabels[timeSlots[s.id]] ?? timeSlots[s.id]}] ` : "";
      lines.push(`${idx + 1}. ${slot}${s.title} (${s.city}${district})`);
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

/** Infer a specific, user-friendly sub-type label for spot cards. */
export function getSpotSubType(spot: Spot): { emoji: string; label: string } {
  const t = spotText(spot);
  if (spot.category === "beauty") {
    // Classify primarily by title + tags + subtitle so tips mentioning nearby spots (e.g. "인근 올리브영", "면세") never misclassify
    const core = `${spot.title} ${spot.tags.join(" ")} ${spot.subtitle}`
      .toLowerCase()
      .replace(/가스파르/g, "");
    if (/빈티지|앤틱|벼룩시장|바자르|아울렛|vintage|antique|flea|bazaar|souk|outlet/.test(core))
      return { emoji: "💎", label: "빈티지·마켓" };
    if (/서점|북숍|책방|문구|만년필|bookstore|bookshop|stationery|itoya|eslite|ler\s*devagar|daunt\s*books|hatchards|foyles/.test(core))
      return { emoji: "📚", label: "서점·문구" };
    if (/백화점|쇼핑몰|쇼핑센터|아케이드|department\s*store|shopping\s*mall|shopping\s*cent|galleria|galeries|arcade|rinascente|harrods|selfridges|parco|hyundai|iconsiam|emsphere|k11|bon\s*marché|samaritaine|bijenkorf|bolighus/.test(core))
      return { emoji: "🏬", label: "백화점·몰" };
    if (/편집샵|패션|부티크|플래그십|스트리트웨어|디자이너|가방|스니커즈|아이웨어|컨셉\s*스토어|트위드|fashion|boutique|flagship|concept\s*store|select\s*shop|streetwear|apparel|eyewear|dover\s*street|polène|sézane|kith|acne|loewe|merci|10\s*corso|aimé|vivienne|musinsa|matin\s*kim|mardi|gentlewoman|beams|human\s*made|freitag|ganni|voo\s*store/.test(core) && !/향수|퍼퓸|perfume|parfum|diptyque|byredo|nonfiction|tamburins|buly|조보이|아베스탄|올리브영|cosme|glossier|lush|korres|omorovicza|mecca|manufaktura/.test(spot.title.toLowerCase()))
      return { emoji: "👗", label: "패션·편집샵" };
    if (/스파|마사지|사우나|목욕|페이셜|온천|spa|bath|onsen/.test(core))
      return { emoji: "🧖", label: "스파·웰니스" };
    if (/향수|퍼퓸|코롱|캔들|조향|시향|perfume|parfum|fragrance|apothecary/.test(core))
      return { emoji: "🧴", label: "향수·프래그런스" };
    if (/약국|드럭스토어|스킨케어|세럼|화장품|코스메틱|올리브영|메이크업|뷰티|pharmacy|cosme|skincare|makeup|glossier|beauty/.test(core))
      return { emoji: "💄", label: "뷰티·코스메틱" };
    if (/헤어|바버|살롱|hair|barber/.test(core)) return { emoji: "✂️", label: "헤어·그루밍" };
    if (/리빙|인테리어|가구|도자기|소품|홈웨어|라이프스타일|living|homeware|interior|ceramics|hay\s*house/.test(core))
      return { emoji: "🏠", label: "리빙·라이프스타일" };
    return { emoji: "🛍️", label: "쇼핑" };
  }
  if (spot.category === "food") {
    if (/애프터눈\s*티|크림\s*티|스콘|티\s*살롱|티\s*룸/.test(t)) return { emoji: "🫖", label: "애프터눈 티" };
    if (/펍|pub|에일\s*맥주|파인트|브루어리/.test(t)) return { emoji: "🍺", label: "펍" };
    if (/칵테일|스피크이지|마티니|네그로니|재즈\s*바|와인\s*바/.test(t)) return { emoji: "🍸", label: "칵테일·바" };
    if (/베이커리|크루아상|도넛|시나몬|카다멈|베이글|사워도우|마리토쪼|빵|bakery/.test(t))
      return { emoji: "🥐", label: "베이커리" };
    if (/아이스크림|젤라또|핫초코|초콜릿|케이크|디저트|쿠키|마카롱|말차/.test(t))
      return { emoji: "🍰", label: "디저트" };
    if (/커피|카페|플랫\s*화이트|라떼|에스프레소|브런치|coffee|cafe/.test(t))
      return { emoji: "☕", label: "카페·브런치" };
    if (/마켓|푸드홀|푸드\s*마켓|market/.test(t)) return { emoji: "🧺", label: "푸드 마켓" };
    return { emoji: "🍽️", label: "레스토랑" };
  }
  const titleLower = spot.title.toLowerCase();
  if (/광장|square|plaza|piazza|place\s+(?:de|des|du)\b/.test(titleLower)) {
    return { emoji: "🌳", label: "광장·산책" };
  }
  if (/박물관|미술관|갤러리|museum|gallery/.test(titleLower)) {
    return { emoji: "🏛️", label: "박물관·미술관" };
  }
  if (/공원|정원|숲|온실|park|garden/.test(titleLower)) {
    return { emoji: "🌳", label: "공원·정원" };
  }
  if (/박물관|미술관|갤러리|museum|gallery/.test(t)) return { emoji: "🏛️", label: "박물관·미술관" };
  if (/공원|정원|숲|온실|park|garden/.test(t)) return { emoji: "🌳", label: "공원·정원" };
  if (/전망대|루프톱|스카이라인|야경/.test(t)) return { emoji: "🌆", label: "전망·야경" };
  if (/마켓|시장|market/.test(t)) return { emoji: "🛍️", label: "마켓·거리" };
  if (/서점|북숍|book/.test(t)) return { emoji: "📚", label: "서점" };
  if (/뮤즈|골목|전화부스|포토|스냅|mews/.test(t)) return { emoji: "📸", label: "포토 스팟" };
  return { emoji: "✈️", label: "여행" };
}

const DISTRICT_NORMALIZATION_MAP: Record<string, string> = {
  마레지구: "마레 지구",
  "코벤트 가든": "코벤트가든",
  "노팅 힐": "노팅힐",
  "생제르맹 데프레": "생제르맹",
  "생제르맹데프레": "생제르맹",
  "샹젤리제 거리": "샹젤리제",
  "몽마르트 언덕": "몽마르트르",
  몽마르트: "몽마르트르",
  "캠든 타운": "캠든",
  "쇼디치 하이스트리트": "쇼디치",
  "킹스 크로스": "킹스크로스",
  "사우스 뱅크": "사우스뱅크",
  "피카딜리 서커스": "피카딜리",
};

/** Normalize minor district spacing/alias variations so clusters & filters stay unified. */
export function normalizeDistrictName(raw?: string): string {
  if (!raw) return "";
  const first = raw.split("·")[0].trim().replace(/\s+/g, " ");
  if (!first) return "";
  return DISTRICT_NORMALIZATION_MAP[first] ?? first;
}

/** Realistic estimated stay duration (in minutes) per spot type for daily schedule pacing. */
export function estimateSpotStayMinutes(spot: Spot): number {
  const t = `${spot.title} ${spot.subtitle} ${spot.tags.join(" ")}`.toLowerCase();
  if (spot.category === "travel") {
    if (/박물관|미술관|궁전|테마파크|디즈니|유니버설|museum|gallery|palace|park/.test(t)) return 90;
    if (/공원|정원|동물원|식물원|마켓|시장|garden|zoo|market/.test(t)) return 60;
    return 45;
  }
  if (spot.category === "food") {
    if (/애프터눈\s*티|파인다이닝|미슐랭|코스|오마카세|afternoon\s*tea|michelin/.test(t)) return 90;
    if (/카페|커피|베이커리|디저트|아이스크림|젤라또|cafe|coffee|bakery|dessert/.test(t)) return 40;
    return 60;
  }
  if (/스파|마사지|사우나|백화점|spa|massage|department/.test(t)) return 75;
  return 40;
}

export interface TimelineSlotEstimate {
  spotId: string;
  startLabel: string;
  endLabel: string;
  stayMinutes: number;
  startTotalMinutes: number;
  endTotalMinutes: number;
}

function formatClock(totalMins: number): string {
  const wrapped = ((totalMins % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Compute sequential arrival/departure clock schedule starting from startHour (default 10:00). */
export function computeDayTimeline(
  spots: Spot[],
  startHour = 10
): TimelineSlotEstimate[] {
  const result: TimelineSlotEstimate[] = [];
  let cursor = startHour * 60;
  for (let i = 0; i < spots.length; i++) {
    const sp = spots[i];
    if (i > 0) {
      const meters = haversineMeters(spots[i - 1], sp);
      const travelMins =
        meters <= 1800
          ? estimateWalkMinutes(meters)
          : Math.max(12, Math.round((meters / 1000 / 24) * 60 + 8));
      cursor += Math.ceil(travelMins / 5) * 5;
    }
    const stay = estimateSpotStayMinutes(sp);
    const startTotal = cursor;
    const endTotal = cursor + stay;
    result.push({
      spotId: sp.id,
      startLabel: formatClock(startTotal),
      endLabel: formatClock(endTotal),
      stayMinutes: stay,
      startTotalMinutes: startTotal,
      endTotalMinutes: endTotal,
    });
    cursor = endTotal;
  }
  return result;
}

/** Extract ordered deduplicated neighborhood (district) chain for a day's spots. */
export function extractDistrictChain(
  spots: Spot[]
): { district: string; firstSpotId: string; count: number }[] {
  const chain: { district: string; firstSpotId: string; count: number }[] = [];
  for (const sp of spots) {
    const raw = normalizeDistrictName(sp.district) || sp.city || "";
    if (!raw) continue;
    const prev = chain[chain.length - 1];
    if (prev && prev.district === raw) {
      prev.count += 1;
    } else {
      chain.push({ district: raw, firstSpotId: sp.id, count: 1 });
    }
  }
  return chain;
}

/** Estimate straight-line km and approximate travel time between two cities. */
export function estimateInterCityTravel(
  a: LatLngPoint,
  b: LatLngPoint,
  speedKmh: number,
  isFlight: boolean
): { km: number; totalMins: number; timeLabel: string; label: string } {
  const km = Math.max(1, Math.round(haversineMeters(a, b) / 1000));
  const rawHours = km / Math.max(speedKmh, 20) + (isFlight ? 1.2 : 0.3);
  // Round to nearest 30 mins for trips >= 2h, or nearest 10 mins for shorter trips
  const step = rawHours >= 2 ? 30 : 10;
  const totalMins = Math.max(10, Math.round((rawHours * 60) / step) * step);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  const timeStr =
    h > 0
      ? m > 0
        ? `약 ${h}시간 ${m}분`
        : `약 ${h}시간`
      : `약 ${totalMins}분`;
  return { km, totalMins, timeLabel: timeStr, label: `${timeStr} (${km.toLocaleString()}km)` };
}

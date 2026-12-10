import type { Category, IngestDraft, SourcePlatform } from "@/types";

export interface CityPreset {
  city: string;
  country: string;
  lat: number;
  lng: number;
  aliases: string[];
}

export const CITY_PRESETS: CityPreset[] = [
  { city: "서울", country: "대한민국", lat: 37.5665, lng: 126.978, aliases: ["seoul", "서울", "首尔", "성수", "한남", "명동", "홍대", "강남"] },
  { city: "부산", country: "대한민국", lat: 35.1796, lng: 129.0756, aliases: ["busan", "부산", "釜山", "해운대", "광안리"] },
  { city: "제주", country: "대한민국", lat: 33.4996, lng: 126.5312, aliases: ["jeju", "제주", "济州"] },
  { city: "도쿄", country: "일본", lat: 35.6762, lng: 139.6503, aliases: ["tokyo", "도쿄", "东京", "시부야", "하라주쿠", "오모테산도", "긴자", "신주쿠", "shibuya", "ginza"] },
  { city: "오사카", country: "일본", lat: 34.6937, lng: 135.5023, aliases: ["osaka", "오사카", "大阪", "도톤보리", "난바", "우메다"] },
  { city: "교토", country: "일본", lat: 35.0116, lng: 135.7681, aliases: ["kyoto", "교토", "京都", "기온", "아라시야마"] },
  { city: "상하이", country: "중국", lat: 31.2304, lng: 121.4737, aliases: ["shanghai", "상하이", "상해", "上海", "안푸루", "우캉루", "신톈디", "와이탄"] },
  { city: "베이징", country: "중국", lat: 39.9042, lng: 116.4074, aliases: ["beijing", "베이징", "북경", "北京"] },
  { city: "홍콩", country: "홍콩", lat: 22.3193, lng: 114.1694, aliases: ["hong kong", "hongkong", "홍콩", "香港", "센트럴", "침사추이"] },
  { city: "타이베이", country: "대만", lat: 25.033, lng: 121.5654, aliases: ["taipei", "타이베이", "대만", "台北", "융캉제"] },
  { city: "방콕", country: "태국", lat: 13.7563, lng: 100.5018, aliases: ["bangkok", "방콕", "曼谷", "시암", "통로", "짜오프라야", "반탓텅"] },
  { city: "싱가포르", country: "싱가포르", lat: 1.3521, lng: 103.8198, aliases: ["singapore", "싱가포르", "新加坡"] },
  { city: "파리", country: "프랑스", lat: 48.8566, lng: 2.3522, aliases: ["paris", "파리", "巴黎", "마레", "생제르맹", "에펠탑", "몽마르트"] },
  { city: "런던", country: "영국", lat: 51.5074, lng: -0.1278, aliases: ["london", "런던", "伦敦", "영국", "uk", "소호", "코벤트가든", "노팅힐", "쇼디치", "버로우마켓", "리버티"] },
  { city: "에든버러", country: "영국", lat: 55.9533, lng: -3.1883, aliases: ["edinburgh", "에든버러", "爱丁堡", "스코틀랜드", "빅토리아스트리트", "칼튼힐"] },
  { city: "밀라노", country: "이탈리아", lat: 45.4642, lng: 9.19, aliases: ["milan", "milano", "밀라노", "米兰"] },
  { city: "로마", country: "이탈리아", lat: 41.9028, lng: 12.4964, aliases: ["rome", "roma", "로마", "罗马"] },
  { city: "바르셀로나", country: "스페인", lat: 41.3874, lng: 2.1686, aliases: ["barcelona", "바르셀로나", "巴塞罗那"] },
  { city: "뉴욕", country: "미국", lat: 40.7128, lng: -74.006, aliases: ["new york", "nyc", "뉴욕", "纽约", "소호", "브루클린", "맨해튼"] },
  { city: "로스앤젤레스", country: "미국", lat: 34.0522, lng: -118.2437, aliases: ["los angeles", "la", "로스앤젤레스", "洛杉矶"] },
  { city: "시드니", country: "호주", lat: -33.8688, lng: 151.2093, aliases: ["sydney", "시드니", "悉尼"] },
];

const BEAUTY_KEYWORDS = [
  "뷰티", "화장품", "코스메틱", "향수", "퍼퓸", "스킨케어", "립밤", "블러셔", "마스크팩", "올리브영", "약국", "면세", "세럼", "쿠션", "네일", "헤어",
  "beauty", "skincare", "cosmetic", "perfume", "makeup", "serum", "pharmacy", "sephora", "glossier", "cosme", "fragrance",
  "美妆", "护肤", "香水", "口红", "药妆", "必买", "好物", "彩妆", "面膜"
];

const FOOD_KEYWORDS = [
  "맛집", "카페", "베이커리", "브런치", "디저트", "커피", "빵", "크루아상", "쿠키", "라멘", "스시", "레스토랑", "미슐랭", "파스타", "피자", "야식", "누들", "탕바오", "샤오롱바오",
  "food", "cafe", "coffee", "bakery", "restaurant", "brunch", "dessert", "michelin", "ramen", "sushi", "cookie", "croissant", "bistro", "eat",
  "美食", "探店", "咖啡", "甜品", "餐厅", "小吃", "必吃", "面包", "火锅", "汤包"
];

const DEFAULT_IMAGES: Record<Category, string> = {
  beauty: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=80",
  food: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80",
  travel: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=900&q=80",
};

export function detectPlatform(url: string, rawText: string): SourcePlatform {
  const combined = `${url} ${rawText}`.toLowerCase();
  if (
    combined.includes("xiaohongshu") ||
    combined.includes("xhslink") ||
    combined.includes("小红书") ||
    combined.includes("샤오홍슈") ||
    combined.includes("레드북")
  ) {
    return "xiaohongshu";
  }
  return "instagram";
}

export function detectCategory(text: string): Category {
  const lower = text.toLowerCase();
  let beautyScore = 0;
  let foodScore = 0;

  for (const kw of BEAUTY_KEYWORDS) {
    if (lower.includes(kw)) beautyScore += 1;
  }
  for (const kw of FOOD_KEYWORDS) {
    if (lower.includes(kw)) foodScore += 1;
  }

  if (beautyScore > foodScore && beautyScore >= 1) return "beauty";
  if (foodScore >= beautyScore && foodScore >= 1) return "food";
  return "travel";
}

export function detectCity(text: string): CityPreset {
  const lower = text.toLowerCase();
  for (const preset of CITY_PRESETS) {
    for (const alias of preset.aliases) {
      if (lower.includes(alias.toLowerCase())) {
        return preset;
      }
    }
  }
  return CITY_PRESETS[0]; // default Seoul
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#([0-9A-Za-z가-힣\u4e00-\u9fff_-]{2,24})/g) ?? [];
  const cleaned = matches
    .map((m) => m.replace(/^#/, "").trim())
    .filter(Boolean);
  return Array.from(new Set(cleaned)).slice(0, 6);
}

export function extractHandle(text: string, source: SourcePlatform): string {
  const match = text.match(/@([0-9A-Za-z._-]{2,30})/);
  if (match) return `@${match[1]}`;
  return source === "xiaohongshu" ? "@rednote_curator" : "@insta_curator";
}

export function extractPriceRange(text: string): string {
  const match = text.match(/([₩¥€$฿]\s?\d[\d,.]*(?:\s?[-~]\s?[₩¥€$฿]?\s?\d[\d,.]*)?)/);
  return match ? match[1] : "";
}

export function parseSocialContent(input: {
  url?: string;
  rawText?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  fetchNotice?: string;
}): IngestDraft {
  const url = (input.url ?? "").trim();
  const rawText = (input.rawText ?? "").trim();
  const combined = [input.ogTitle, input.ogDescription, rawText]
    .filter(Boolean)
    .join("\n");

  const source = detectPlatform(url, combined);
  const category = detectCategory(combined);
  const cityPreset = detectCity(combined);
  const tags = extractHashtags(combined);
  const authorHandle = extractHandle(combined, source);
  const priceRange = extractPriceRange(combined);

  // Clean lines without hashtag-only lines or URLs
  const lines = combined
    .split(/\r?\n/)
    .map((l) => l.replace(/https?:\/\/\S+/g, "").trim())
    .filter((l) => l.length > 2 && !/^(#\S+\s*)+$/.test(l));

  const title =
    (input.ogTitle && input.ogTitle.trim().slice(0, 60)) ||
    (lines[0] ? lines[0].slice(0, 50) : `${cityPreset.city} ${category === "beauty" ? "뷰티" : category === "food" ? "맛집" : "여행"} 추천 스팟`);

  const summaryCandidates = lines
    .slice(lines.length > 1 ? 1 : 0)
    .map((l) => l.replace(/^[•\-*✅✨📍🔥]\s*/, "").trim())
    .filter((l) => l.length >= 6);

  const summary =
    summaryCandidates.length > 0
      ? summaryCandidates.slice(0, 3)
      : [
          `${source === "xiaohongshu" ? "샤오홍슈" : "인스타그램"}에서 큐레이션된 ${cityPreset.city} 스팟입니다.`,
          "방문 전 최신 영업시간과 위치 정보를 확인해 주세요.",
        ];

  const tipLine = lines.find((l) =>
    /팁|tip|예약|웨이팅|오픈|추천 시간|주의|攻略|排队|预约/i.test(l)
  );

  const highlightLines = lines
    .filter((l) => /추천|메뉴|베스트|시그니처|인기|必买|必吃|best|must/i.test(l))
    .slice(0, 3)
    .map((l) => l.slice(0, 48));

  // Slight deterministic jitter if default city center so multiple pins don't overlap identically
  const jitterLat = ((title.length % 7) - 3) * 0.0025;
  const jitterLng = ((combined.length % 7) - 3) * 0.0025;

  return {
    title,
    subtitle: `${source === "xiaohongshu" ? "샤오홍슈" : "인스타그램"} 큐레이션 · ${cityPreset.city}`,
    category,
    source,
    sourceUrl: url || (source === "xiaohongshu" ? "https://www.xiaohongshu.com/explore" : "https://www.instagram.com/"),
    authorHandle,
    country: cityPreset.country,
    city: cityPreset.city,
    district: "",
    address: `${cityPreset.country} ${cityPreset.city}`,
    lat: Number((cityPreset.lat + jitterLat).toFixed(4)),
    lng: Number((cityPreset.lng + jitterLng).toFixed(4)),
    summary,
    highlights:
      highlightLines.length > 0
        ? highlightLines
        : tags.slice(0, 3).map((t) => `#${t} 포인트`),
    tips: tipLine ?? "지도에서 정확한 핀 위치를 확인하고, 인기 시간대를 피해 방문해 보세요.",
    priceRange,
    tags: tags.length > 0 ? tags : [cityPreset.city, category === "beauty" ? "뷰티" : category === "food" ? "맛집" : "여행"],
    imageUrl: input.ogImage || DEFAULT_IMAGES[category],
    fetchNotice: input.fetchNotice,
  };
}

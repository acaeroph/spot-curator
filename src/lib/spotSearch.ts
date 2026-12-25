import type { Category, Spot } from "@/types";
import { getPriceTier } from "@/lib/geo";

/**
 * Bilingual (Korean + English) semantic synonym groups for cuisines, dining vibes,
 * beauty/shopping themes, sightseeing themes, and practical attributes.
 */
const THEME_SYNONYM_GROUPS: string[][] = [
  // Cuisines
  ["인도", "인디언", "커리", "카레", "탄두리", "비리야니", "디숨", "짐카나", "indian", "curry", "tandoori", "biryani", "masala", "dishoom", "gymkhana", "chai"],
  ["이탈리안", "이탈리아", "파스타", "피자", "리조또", "젤라또", "트라토리아", "오스테리아", "티라미수", "italian", "pasta", "pizza", "gelato", "trattoria", "osteria", "risotto", "tiramisu"],
  ["프렌치", "프랑스", "비스트로", "브라세리", "크루아상", "에스카르고", "크레페", "french", "bistro", "brasserie", "patisserie", "croissant", "crepe"],
  ["일식", "일본", "스시", "초밥", "라멘", "우동", "말차", "오마카세", "이자카야", "카츠", "돈카츠", "야키토리", "japanese", "sushi", "ramen", "udon", "matcha", "omakase", "izakaya", "katsu", "yakitori"],
  ["한식", "한국", "김치", "삼겹살", "비빔밥", "치킨", "korean", "kbbq", "bibimbap", "kimchi"],
  ["중식", "중국", "딤섬", "마라", "훠궈", "만두", "북경오리", "짜장", "누들", "chinese", "dim sum", "dimsum", "dumpling", "noodle", "hotpot", "sichuan", "cantonese"],
  ["태국", "타이", "팟타이", "똠얌", "thai", "pad thai"],
  ["베트남", "쌀국수", "반미", "vietnamese", "pho", "banh mi"],
  ["영국", "브리티시", "펍", "피쉬앤칩스", "피시앤칩스", "선데이로스트", "로스트비프", "british", "pub", "gastropub", "fish and chips", "sunday roast", "pie", "ale"],
  ["스테이크", "고기", "버거", "수제버거", "바베큐", "그릴", "steak", "steakhouse", "burger", "bbq", "beef", "grill"],
  ["해산물", "씨푸드", "오이스터", "랍스터", "대게", "킹크랩", "생선", "seafood", "oyster", "lobster", "crab", "fish"],
  ["스페인", "타파스", "빠에야", "하몽", "spanish", "tapas", "paella"],
  ["중동", "지중해", "케밥", "팔라펠", "후무스", "레바논", "터키", "그리스", "middle eastern", "mediterranean", "lebanese", "turkish", "greek", "falafel", "hummus", "kebab"],
  ["멕시칸", "멕시코", "타코", "부리또", "mexican", "taco", "burrito"],
  ["비건", "채식", "샐러드", "건강식", "글루텐프리", "vegan", "vegetarian", "plant based", "salad", "healthy"],

  // Dining / Drink Vibes
  ["카페", "커피", "브런치", "에스프레소", "라떼", "로스터리", "플랫화이트", "cafe", "coffee", "brunch", "espresso", "latte", "roastery", "flat white"],
  ["베이커리", "빵집", "디저트", "케이크", "도넛", "쿠키", "아이스크림", "페이스트리", "스콘", "마카롱", "bakery", "dessert", "cake", "pastry", "donut", "doughnut", "cookie", "ice cream", "scone", "sweet"],
  ["애프터눈티", "애프터눈 티", "하이티", "홍차", "티룸", "티하우스", "티살롱", "afternoon tea", "high tea", "tea", "tearoom"],
  ["칵테일", "와인", "와인바", "칵테일바", "스피크이지", "맥주", "위스키", "진토닉", "bar", "cocktail", "wine", "wine bar", "speakeasy", "beer", "whisky", "whiskey", "gin", "drinks"],
  ["루프톱", "루프탑", "야경", "전망", "전망대", "스카이라인", "파노라마", "rooftop", "viewpoint", "skyline", "night view", "panorama"],
  ["미슐랭", "미쉐린", "파인다이닝", "고급", "럭셔리", "코스요리", "michelin", "fine dining", "tasting menu", "luxury"],

  // Shopping & Beauty
  ["향수", "퍼퓸", "니치향수", "조향", "캔들", "디퓨저", "프래그런스", "perfume", "fragrance", "scent", "cologne", "candle", "apothecary"],
  ["화장품", "뷰티", "스킨케어", "코스메틱", "드럭스토어", "약국", "메이크업", "립스틱", "핸드크림", "beauty", "cosmetics", "skincare", "makeup", "pharmacy", "drugstore"],
  ["스파", "마사지", "웰니스", "사우나", "힐링", "에스테틱", "spa", "massage", "wellness", "sauna", "facial"],
  ["쇼핑", "백화점", "쇼핑몰", "편집샵", "부티크", "플래그십", "컨셉스토어", "기념품", "소품샵", "패션", "디자이너", "스트리트웨어", "가방", "스니커즈", "리빙", "아울렛", "면세", "shopping", "department store", "mall", "boutique", "souvenir", "gift", "fashion", "flagship", "concept store", "select shop", "streetwear", "designer", "handbag", "sneakers", "homeware", "outlet"],
  ["빈티지", "앤틱", "벼룩시장", "중고", "마켓", "시장", "vintage", "antique", "flea", "market", "thrift"],
  ["서점", "책방", "북샵", "문구", "bookstore", "bookshop", "books", "stationery"],

  // Sightseeing & Culture
  ["박물관", "미술관", "갤러리", "전시", "아트", "역사", "museum", "gallery", "art", "exhibition", "history"],
  ["공원", "정원", "가든", "산책", "자연", "강변", "운하", "호수", "park", "garden", "nature", "walk", "river", "canal"],
  ["랜드마크", "명소", "궁전", "성당", "교회", "다리", "타워", "포토스팟", "사진", "인생샷", "landmark", "palace", "cathedral", "church", "bridge", "tower", "photo", "photography"],
  ["뮤지컬", "극장", "공연", "오페라", "재즈", "라이브", "musical", "theatre", "theater", "opera", "jazz", "live music"],

  // Practical
  ["워크인", "예약없이", "현장대기", "walk-in", "walk in", "no reservation"],
  ["숨은명소", "로컬", "현지인", "히든젬", "hidden gem", "local"],
];

const CATEGORY_INTENT_TOKENS: Record<string, Category> = {
  식당: "food",
  음식점: "food",
  맛집: "food",
  레스토랑: "food",
  밥집: "food",
  요리: "food",
  음식: "food",
  먹거리: "food",
  restaurant: "food",
  restaurants: "food",
  food: "food",
  dining: "food",
  eat: "food",
  eats: "food",
  뷰티: "beauty",
  beauty: "beauty",
  쇼핑: "beauty",
  shopping: "beauty",
  shop: "beauty",
  백화점: "beauty",
  편집샵: "beauty",
  패션: "beauty",
  부티크: "beauty",
  여행: "travel",
  관광: "travel",
  관광지: "travel",
  볼거리: "travel",
  travel: "travel",
  sightseeing: "travel",
  attraction: "travel",
  attractions: "travel",
};

const FREE_TOKENS = new Set(["무료", "공짜", "free"]);
const BUDGET_TOKENS = new Set(["가성비", "저렴", "싼", "budget", "cheap", "affordable"]);
const LUXURY_TOKENS = new Set(["고급", "럭셔리", "파인다이닝", "luxury", "upscale", "expensive"]);

// Build lookup from normalized token -> all synonym terms in matching groups
const TOKEN_TO_SYNONYMS = new Map<string, string[]>();
for (const group of THEME_SYNONYM_GROUPS) {
  for (const term of group) {
    const key = term.toLowerCase();
    const existing = TOKEN_TO_SYNONYMS.get(key);
    if (existing) {
      for (const g of group) {
        if (!existing.includes(g)) existing.push(g);
      }
    } else {
      TOKEN_TO_SYNONYMS.set(key, [...group]);
    }
  }
}

/**
 * Returns true if the query clearly expresses a spot/theme/cuisine search
 * (e.g., "인도 식당", "indian restaurant", "rooftop bar", "애프터눈 티")
 * rather than a pure city/country jump query (e.g., "paris", "인도").
 */
export function hasThemeSearchIntent(rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return false;
  if (TOKEN_TO_SYNONYMS.has(q)) {
    // Single-word country names like "인도", "프랑스", "일본", "영국", "이탈리아", "스페인", "태국", "베트남", "중국", "한국", "멕시코"
    // should still allow city/country jump unless paired with another word.
    const tokens = q.split(/\s+/).filter(Boolean);
    if (tokens.length >= 2) return true;
    const pureCountryWords = new Set([
      "인도", "프랑스", "일본", "영국", "이탈리아", "스페인", "태국", "베트남", "중국", "한국", "멕시코", "터키", "그리스", "레바논",
    ]);
    return !pureCountryWords.has(q);
  }
  const tokens = q.split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    if (
      tok in CATEGORY_INTENT_TOKENS ||
      FREE_TOKENS.has(tok) ||
      BUDGET_TOKENS.has(tok) ||
      LUXURY_TOKENS.has(tok)
    ) {
      return true;
    }
    if (tokens.length >= 2 && TOKEN_TO_SYNONYMS.has(tok)) {
      return true;
    }
  }
  return false;
}

const TERM_REGEX_CACHE = new Map<string, RegExp>();

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Safe term matcher that prevents false substring collisions:
 * - "커리" does NOT match "베이커리"
 * - ASCII/English terms ("bar", "tea", "pub", "spa", "art", "view", "rooftop") require word boundaries
 */
function hayContainsTerm(hay: string, term: string): boolean {
  const t = term.toLowerCase();
  if (!t) return false;
  if (t === "커리") {
    return hay.replace(/베이커리/g, " ").includes("커리");
  }
  if (/^[a-z0-9\s\-]+$/.test(t)) {
    let rx = TERM_REGEX_CACHE.get(t);
    if (!rx) {
      rx = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(t)}(?:$|[^a-z0-9])`);
      TERM_REGEX_CACHE.set(t, rx);
    }
    return rx.test(hay);
  }
  return hay.includes(t);
}

/**
 * Matches a Spot against a bilingual Korean/English theme or keyword query.
 * Supports multi-word queries ("인도 식당", "indian restaurant", "free museum", "rooftop cocktail"),
 * category intent words ("식당", "restaurant"), price intent words ("무료", "free", "가성비"),
 * and bilingual synonym expansion.
 */
export function matchesSpotQuery(
  spot: Spot,
  rawQuery: string,
  personalNote = ""
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const hay = [
    spot.title,
    spot.subtitle,
    spot.city,
    spot.country,
    spot.district ?? "",
    spot.address,
    spot.tips ?? "",
    spot.priceRange ?? "",
    personalNote,
    ...spot.summary,
    ...spot.tags,
    ...spot.highlights,
  ]
    .join(" ")
    .toLowerCase();

  // Fast path: direct full-phrase match
  if (hayContainsTerm(hay, q)) return true;

  // Check if the full multi-word query itself is a known theme phrase (e.g., "afternoon tea", "dim sum", "fish and chips")
  const fullSynonyms = TOKEN_TO_SYNONYMS.get(q);
  if (fullSynonyms && fullSynonyms.some((syn) => hayContainsTerm(hay, syn))) {
    return true;
  }

  // Tokenize query and verify every meaningful token matches via category, price, literal, or synonym
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  for (const tok of tokens) {
    // 1. Category intent token ("식당", "restaurant", "맛집", "뷰티", "여행"...)
    const catIntent = CATEGORY_INTENT_TOKENS[tok];
    if (catIntent) {
      if (spot.category !== catIntent && !hayContainsTerm(hay, tok)) {
        return false;
      }
      continue;
    }

    // 2. Price tier intent tokens ("무료"/"free", "가성비"/"cheap", "고급"/"luxury")
    if (FREE_TOKENS.has(tok)) {
      if (getPriceTier(spot) !== "free" && !hay.includes("무료") && !hayContainsTerm(hay, "free")) {
        return false;
      }
      continue;
    }
    if (BUDGET_TOKENS.has(tok)) {
      const tier = getPriceTier(spot);
      if (tier !== "free" && tier !== "low" && !hay.includes("가성비")) {
        return false;
      }
      continue;
    }
    if (LUXURY_TOKENS.has(tok)) {
      const tier = getPriceTier(spot);
      if (
        tier !== "high" &&
        !hay.includes("미슐랭") &&
        !hay.includes("파인다이닝") &&
        !hay.includes("고급") &&
        !hay.includes("럭셔리")
      ) {
        return false;
      }
      continue;
    }

    // 3. Literal match
    if (hayContainsTerm(hay, tok)) continue;

    // 4. Synonym group expansion (Korean <-> English)
    const syns = TOKEN_TO_SYNONYMS.get(tok);
    if (syns && syns.some((syn) => hayContainsTerm(hay, syn))) {
      continue;
    }

    // 5. Partial prefix match against known theme keywords (e.g. "인디", "파스", "perf", "restaur")
    let prefixMatched = false;
    const minPrefixLen = /^[a-z]+$/.test(tok) ? 3 : 2;
    if (tok.length >= minPrefixLen) {
      for (const [key, group] of TOKEN_TO_SYNONYMS.entries()) {
        if (key.startsWith(tok) && group.some((syn) => hayContainsTerm(hay, syn))) {
          prefixMatched = true;
          break;
        }
      }
    }
    if (!prefixMatched) return false;
  }

  return true;
}

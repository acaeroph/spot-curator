import type { Category, Spot } from "@/types";

export type AnimeIllustrationKey =
  | "beauty-perfume"
  | "beauty-cosmetics"
  | "beauty-department"
  | "beauty-spa"
  | "food-cafe"
  | "food-bakery"
  | "food-restaurant"
  | "food-pub"
  | "food-market"
  | "food-asian"
  | "travel-castle"
  | "travel-museum"
  | "travel-temple"
  | "travel-cathedral"
  | "travel-park"
  | "travel-beach"
  | "travel-viewpoint"
  | "travel-street";

export const ANIME_ILLUSTRATION_PATHS: Record<AnimeIllustrationKey, string> = {
  "beauty-perfume": "/images/anime/beauty-perfume.webp",
  "beauty-cosmetics": "/images/anime/beauty-cosmetics.webp",
  "beauty-department": "/images/anime/beauty-department.webp",
  "beauty-spa": "/images/anime/beauty-spa.webp",
  "food-cafe": "/images/anime/food-cafe.webp",
  "food-bakery": "/images/anime/food-cafe.webp",
  "food-restaurant": "/images/anime/food-restaurant.webp",
  "food-pub": "/images/anime/food-pub.webp",
  "food-market": "/images/anime/food-market.webp",
  "food-asian": "/images/anime/food-asian.webp",
  "travel-castle": "/images/anime/travel-castle.webp",
  "travel-museum": "/images/anime/travel-museum.webp",
  "travel-temple": "/images/anime/travel-temple.webp",
  "travel-cathedral": "/images/anime/travel-cathedral.webp",
  "travel-park": "/images/anime/travel-park.webp",
  "travel-beach": "/images/anime/travel-park.webp",
  "travel-viewpoint": "/images/anime/travel-castle.webp",
  "travel-street": "/images/anime/travel-cathedral.webp",
};

const PERFUME_RE =
  /향수|캔들|아로마|디퓨저|프래그런스|공방|향기|perfume|fragrance|candle|scent|apothecary|smn|jo malone|le labo|diptyque|byredo|aesop|tamburins|penhaligon|earl of east|kinfill|florist|karmakamet/i;
const SPA_RE =
  /온천|스파|목욕|사우나|배스|웰니스|마사지|테르메|spa|onsen|bath|thermal|hot spring|hammam|sauna|wellness/i;
const DEPT_RE =
  /백화점|쇼핑몰|아케이드|편집숍|편집샵|서점|북숍|면세|쇼핑 거리|department|mall|arcade|gallery|harrods|selfridges|liberty|fortnum|galeries|isetan|k11|merci|dover street|concept store|bookshop|bookstore/i;

const BAKERY_RE =
  /베이커리|빵|크루아상|디저트|케이크|스콘|마카롱|타르트|쿠키|도넛|젤라토|아이스크림|초콜릿|파티세리|애프터눈|티룸|와플|팬케이크|bakery|patisserie|pâtisserie|pastry|cake|dessert|scone|macaron|gelato|ice cream|cookie|donut|doughnut|croissant|chocolate|afternoon tea|tea room|boulangerie/i;
const CAFE_RE =
  /카페|커피|로스터|에스프레소|라떼|브런치|티하우스|말차|찻집|cafe|café|coffee|roaster|espresso|brunch|tea house|matcha/i;
const PUB_RE =
  /펍|바\b|라운지|와인|맥주|브루어리|위스키|칵테일|이탈리안 바|호프|pub|bar\b|lounge|tavern|inn\b|brewery|winery|cocktail|tapas|bistro bar|izakaya/i;
const MARKET_RE =
  /시장|마켓|야시장|바자|푸드홀|스트리트푸드|market|bazaar|souk|food hall|hawker|night market/i;
const ASIAN_FOOD_RE =
  /라멘|스시|오마카세|우동|소바|야키니쿠|돈카츠|딤섬|우육면|쌀국수|분짜|팟타이|카오소이|바쿠테|한식|국밥|빈대떡|삼겹살|갈비|중식|마라|훠궈|베이징덕|카레|커리|인도|ramen|sushi|udon|soba|dim sum|pho|bun cha|pad thai|khao soi|bak kut teh|curry|biryani|korean|japanese|chinese|thai|vietnamese|noodle/i;

const CASTLE_RE =
  /성\b|고성|궁전|왕궁|궁궐|요새|성채|저택|castle|palace|château|chateau|fort|fortress|citadel|manor|mansion|abbey|palazzo/i;
const MUSEUM_RE =
  /박물관|미술관|갤러리|전시관|도서관|오페라|극장|콘서트|museum|gallery|art |library|opera|theatre|theater|concert/i;
const TEMPLE_RE =
  /사찰|신사|사원|신전|절\b|모스크|회당|탑\b|temple|shrine|pagoda|mosque|synagogue|wat |jinja|taisha|ji\b/i;
const CATHEDRAL_RE =
  /대성당|성당|바실리카|교회|수도원|cathedral|basilica|church|chapel|minster|duomo|monastery/i;
const BEACH_RE =
  /해변|비치|바다|해안|절벽|등대|부두|피어|항구|마리나|섬\b|호수|폭포|동굴|beach|coast|cliff|lighthouse|pier|harbour|harbor|marina|island|bay|lagoon|waterfall|cave/i;
const PARK_RE =
  /공원|정원|식물원|동물원|아쿠아리움|국립공원|자연|숲|산\b|테마파크|park|garden|botanical|zoo|aquarium|nature|reserve|forest|hill|mountain|theme park|amusement/i;
const VIEWPOINT_RE =
  /전망|타워|다리|브리지|브릿지|천문대|관람차|스카이라인|야경|스타디움|경기장|개선문|tower|bridge|viewpoint|observatory|ferris|skyline|stadium|arch|eye\b/i;

/**
 * Classifies any Spot into one of 18 cohesive kawaii pastel anime-style hero illustrations
 * so spots without a licensed photo always display rich, thematic artwork.
 */
export function getSpotAnimeIllustration(
  spot?: Pick<Spot, "category" | "title" | "subtitle" | "highlights" | "tags" | "country"> | null,
  fallbackCategory: Category = "travel"
): string {
  const category = spot?.category ?? fallbackCategory;
  const hay = spot
    ? [
        spot.title,
        spot.subtitle,
        ...(spot.highlights ?? []),
        ...(spot.tags ?? []),
      ]
        .join(" ")
        .toLowerCase()
    : "";

  if (category === "beauty") {
    if (PERFUME_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["beauty-perfume"];
    if (SPA_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["beauty-spa"];
    if (DEPT_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["beauty-department"];
    return ANIME_ILLUSTRATION_PATHS["beauty-cosmetics"];
  }

  if (category === "food") {
    if (MARKET_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["food-market"];
    if (BAKERY_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["food-bakery"];
    if (CAFE_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["food-cafe"];
    if (PUB_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["food-pub"];
    if (ASIAN_FOOD_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["food-asian"];
    return ANIME_ILLUSTRATION_PATHS["food-restaurant"];
  }

  // travel
  if (TEMPLE_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["travel-temple"];
  if (CASTLE_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["travel-castle"];
  if (CATHEDRAL_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["travel-cathedral"];
  if (MUSEUM_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["travel-museum"];
  if (BEACH_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["travel-beach"];
  if (PARK_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["travel-park"];
  if (VIEWPOINT_RE.test(hay)) return ANIME_ILLUSTRATION_PATHS["travel-viewpoint"];
  return ANIME_ILLUSTRATION_PATHS["travel-street"];
}

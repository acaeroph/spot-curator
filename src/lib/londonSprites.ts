import type { Spot } from "@/types";

export type LondonSpriteKey =
  | "pub"
  | "bakery"
  | "cafe"
  | "perfumery"
  | "department"
  | "conservatory"
  | "bigben"
  | "museum"
  | "market"
  | "townhouse"
  | "towerbridge"
  | "gallery";

export const LONDON_SPRITE_META: Record<
  LondonSpriteKey,
  { src: string; label: string; widthScale: number }
> = {
  pub: { src: "/sprites/london/pub.png", label: "런던 펍", widthScale: 1.0 },
  bakery: { src: "/sprites/london/bakery.png", label: "베이커리", widthScale: 1.0 },
  cafe: { src: "/sprites/london/cafe.png", label: "코너 카페", widthScale: 1.0 },
  perfumery: { src: "/sprites/london/perfumery.png", label: "뷰티·향수 부티크", widthScale: 1.0 },
  department: { src: "/sprites/london/department.png", label: "런던 백화점", widthScale: 1.06 },
  conservatory: { src: "/sprites/london/conservatory.png", label: "온실·스파·정원", widthScale: 1.04 },
  bigben: { src: "/sprites/london/bigben.png", label: "시계탑·랜드마크", widthScale: 0.92 },
  museum: { src: "/sprites/london/museum.png", label: "클래식 박물관", widthScale: 1.1 },
  market: { src: "/sprites/london/market.png", label: "마켓 홀", widthScale: 1.1 },
  townhouse: { src: "/sprites/london/townhouse.png", label: "타운하우스·거리", widthScale: 1.02 },
  towerbridge: { src: "/sprites/london/towerbridge.png", label: "다리·강변", widthScale: 1.06 },
  gallery: { src: "/sprites/london/gallery.png", label: "갤러리·포토스팟", widthScale: 1.08 },
};

/**
 * Matches any London (or global) spot to the most architecturally authentic
 * hand-drawn isometric London building illustration.
 */
export function getLondonSpriteKey(spot: Spot): LondonSpriteKey {
  const text = `${spot.title} ${spot.subtitle} ${spot.district} ${spot.tags.join(" ")}`.toLowerCase();

  // 1. Iconic landmark exact architectural matches
  if (/big ben|빅벤|westminster|웨스트민스터|parliament|의사당|clock/.test(text)) {
    return "bigben";
  }
  if (/tower bridge|타워 브리지|tower of london|런던 타워|millennium bridge|밀레니엄|bridge|다리|thames|템스/.test(text)) {
    return "towerbridge";
  }
  if (/liberty|리버티|harrods|해롯|selfridges|셀프리지|fortnum|포트넘|harvey nichols|peter jones|john lewis|백화점|department/.test(text)) {
    return "department";
  }
  if (/notting hill|노팅힐|portobello|포토벨로|neal'?s yard|닐스 야드|mews|뮤즈|chelsea|첼시|kensington.*street|pastel/.test(text)) {
    return "townhouse";
  }
  if (/market|마켓|borough|버로우|spitalfields|스피탈필즈|covent garden|코벤트가든|camden|캠든|food hall|푸드홀|mercato|메르카토/.test(text)) {
    return "market";
  }

  // 2. Category-specific architectural matches
  if (spot.category === "beauty") {
    if (/spa|스파|bath|배스|sauna|사우나|wellness|웰니스|massage|마사지|hammam|float/.test(text)) {
      return "conservatory";
    }
    if (/boots|superdrug|sephora|space nk|약국|드럭스토어/.test(text)) {
      return "department";
    }
    return "perfumery";
  }

  if (spot.category === "food") {
    if (/pub|펍|bar|바|tavern|inn|brewery|브루어리|wine|와인|cocktail|칵테일|ale|guinness/.test(text)) {
      return "pub";
    }
    if (/bakery|베이커리|bakehouse|베이크하우스|bread|빵|pastry|페이스트리|croissant|크루아상|donut|도넛|bun|번|bagel|베이글|cake|케이크|patisserie|파티세리|chocolate|초콜릿|gelato|젤라또|ice cream|아이스크림/.test(text)) {
      return "bakery";
    }
    return "cafe";
  }

  // 3. Travel category architectural matches
  if (/museum|박물관|national gallery|내셔널 갤러리|tate|테이트|v&a|wallace|courtauld|palace|궁전|cathedral|대성당|abbey|사원|church|교회/.test(text)) {
    return "museum";
  }
  if (/park|공원|garden|가든|정원|kew|큐 가든|heath|히스|conservatory|온실|greenhouse|botanical|수목원|hill|힐|wetland/.test(text)) {
    return "conservatory";
  }
  if (/street|스트리트|road|로드|alley|골목|arcade|아케이드|soho|소호|carnaby|카나비|marylebone|메릴본|shoreditch|쇼디치|brick lane|브릭 레인/.test(text)) {
    return "townhouse";
  }

  return "gallery";
}

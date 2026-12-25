import type { Spot } from "@/types";

export type LondonSpriteKey =
  | "perfume"
  | "croissant"
  | "latte"
  | "pudding"
  | "star"
  | "clocktower";

export const LONDON_SPRITE_META: Record<
  LondonSpriteKey,
  { src: string; label: string; widthScale: number }
> = {
  perfume: { src: "/sprites/kawaii/perfume.png", label: "쇼핑 · 뷰티 · 향수", widthScale: 0.92 },
  croissant: { src: "/sprites/kawaii/croissant.png", label: "베이커리 · 빵", widthScale: 1.06 },
  latte: { src: "/sprites/kawaii/latte.png", label: "카페 · 티", widthScale: 1.0 },
  pudding: { src: "/sprites/kawaii/pudding.png", label: "맛집 · 디저트", widthScale: 1.0 },
  star: { src: "/sprites/kawaii/star.png", label: "포토 · 공원 · 힐링", widthScale: 1.02 },
  clocktower: { src: "/sprites/kawaii/clocktower.png", label: "랜드마크 · 박물관", widthScale: 0.78 },
};

/**
 * Maps every spot cleanly to one of the 6 soft hand-drawn kawaii pastel stickers.
 */
export function getLondonSpriteKey(spot: Spot): LondonSpriteKey {
  const text = `${spot.title} ${spot.subtitle} ${spot.district} ${spot.tags.join(" ")}`.toLowerCase();

  if (spot.category === "beauty") {
    return "perfume";
  }

  if (spot.category === "food") {
    if (
      /bakery|베이커리|bakehouse|베이크하우스|bread|빵|pastry|페이스트리|croissant|크루아상|donut|도넛|bun|번|bagel|베이글|patisserie|파티세리/.test(
        text
      )
    ) {
      return "croissant";
    }
    if (
      /coffee|커피|cafe|카페|café|tea|티|애프터눈|afternoon|matcha|말차|roaster|로스터|espresso|에스프레소|latte|라떼|brunch|브런치/.test(
        text
      )
    ) {
      return "latte";
    }
    return "pudding";
  }

  // Travel spots: landmark / museum / bridge / palace -> clocktower, parks / streets / photo -> star
  if (
    /big ben|빅벤|tower|타워|museum|박물관|gallery|갤러리|palace|궁전|cathedral|대성당|abbey|사원|bridge|브리지|다리|market|마켓|parliament|의사당/.test(
      text
    )
  ) {
    return "clocktower";
  }

  return "star";
}

import type { Spot } from "@/types";

export type LondonSpriteKey =
  | "beauty_shop"
  | "bakery_house"
  | "cafe_house"
  | "bistro_house"
  | "garden_house"
  | "clock_tower";

export const LONDON_SPRITE_META: Record<
  LondonSpriteKey,
  { src: string; label: string; widthScale: number }
> = {
  beauty_shop: { src: "/sprites/kawaii/beauty_shop.png", label: "핑크 뷰티숍", widthScale: 1.0 },
  bakery_house: { src: "/sprites/kawaii/bakery_house.png", label: "베이커리 하우스", widthScale: 1.02 },
  cafe_house: { src: "/sprites/kawaii/cafe_house.png", label: "레몬 카페", widthScale: 1.02 },
  bistro_house: { src: "/sprites/kawaii/bistro_house.png", label: "민트 비스트로", widthScale: 1.0 },
  garden_house: { src: "/sprites/kawaii/garden_house.png", label: "유리온실 · 정원", widthScale: 1.06 },
  clock_tower: { src: "/sprites/kawaii/clock_tower.png", label: "동글 시계탑 · 랜드마크", widthScale: 0.78 },
};

/**
 * Maps every spot cleanly to one of the 6 chubby kawaii pastel miniature buildings.
 */
export function getLondonSpriteKey(spot: Spot): LondonSpriteKey {
  const text = `${spot.title} ${spot.subtitle} ${spot.district} ${spot.tags.join(" ")}`.toLowerCase();

  if (spot.category === "beauty") {
    if (/spa|스파|bath|배스|sauna|사우나|wellness|웰니스|massage|마사지|float/.test(text)) {
      return "garden_house";
    }
    return "beauty_shop";
  }

  if (spot.category === "food") {
    if (
      /bakery|베이커리|bakehouse|베이크하우스|bread|빵|pastry|페이스트리|croissant|크루아상|donut|도넛|bun|번|bagel|베이글|patisserie|파티세리|cake|케이크/.test(
        text
      )
    ) {
      return "bakery_house";
    }
    if (
      /coffee|커피|cafe|카페|café|tea|티|애프터눈|afternoon|matcha|말차|roaster|로스터|espresso|에스프레소|latte|라떼|brunch|브런치/.test(
        text
      )
    ) {
      return "cafe_house";
    }
    return "bistro_house";
  }

  // Travel spots: parks / gardens / greenhouses -> garden_house, landmarks / museums / bridges -> clock_tower
  if (
    /park|공원|garden|가든|정원|kew|큐 가든|heath|히스|conservatory|온실|greenhouse|botanical|수목원|hill|힐|wetland/.test(
      text
    )
  ) {
    return "garden_house";
  }

  return "clock_tower";
}

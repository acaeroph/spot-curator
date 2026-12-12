import type * as maplibregl from "maplibre-gl";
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

function loadWashedSpriteImageData(
  src: string,
  washColor: string
): Promise<ImageData | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const size = 96;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(null);
        return;
      }
      // Fit centered at bottom of 96x96 canvas
      const scale = Math.min((size - 8) / img.width, (size - 8) / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      const dx = (size - dw) / 2;
      const dy = size - dh - 4;

      ctx.drawImage(img, dx, dy, dw, dh);

      // Soft milky-pastel wash so background cottages recede gently behind clickable spot pins
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = washColor;
      ctx.fillRect(0, 0, size, size);
      ctx.globalCompositeOperation = "source-over";

      resolve(ctx.getImageData(0, 0, size, size));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function createKawaiiTreeImageData(): ImageData | null {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Soft ground shadow
  ctx.fillStyle = "rgba(90, 66, 54, 0.14)";
  ctx.beginPath();
  ctx.ellipse(32, 56, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute trunk
  ctx.fillStyle = "#b88a68";
  ctx.strokeStyle = "#6b4e3d";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(27, 38, 10, 17, 3);
  ctx.fill();
  ctx.stroke();

  // Fluffy hand-drawn 3-puff pastel foliage
  ctx.fillStyle = "#b5e69c";
  ctx.beginPath();
  ctx.arc(22, 31, 12, 0, Math.PI * 2);
  ctx.arc(42, 31, 12, 0, Math.PI * 2);
  ctx.arc(32, 21, 14, 0, Math.PI * 2);
  ctx.fill();

  // Soft highlight puff
  ctx.fillStyle = "#d3f3be";
  ctx.beginPath();
  ctx.arc(28, 18, 7, 0, Math.PI * 2);
  ctx.fill();

  // Soft cocoa-brown outline around silhouette
  ctx.strokeStyle = "#7a5e4d";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(22, 31, 12, Math.PI * 0.45, Math.PI * 1.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(32, 21, 14, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(42, 31, 12, -Math.PI * 0.45, Math.PI * 0.55);
  ctx.stroke();

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Registers vivid 2.5D kawaii miniature buildings and fluffy trees in MapLibre GL
 * and replaces ALL 3D OSM building polygons densely with 2.5D kawaii cottages
 * (icon-allow-overlap: true, starting from z12.5) so the entire city is filled
 * with 2.5D buildings rather than thinned out.
 */
export async function addKawaiiBgLayers(map: maplibregl.Map): Promise<void> {
  if (typeof document === "undefined") return;
  if (!map.getSource("openmaptiles")) return;

  const bgSpecs: { id: string; src: string; wash: string }[] = [
    { id: "bg-cottage-0", src: "/sprites/kawaii/cafe_house.png", wash: "rgba(255, 250, 242, 0.14)" },
    { id: "bg-cottage-1", src: "/sprites/kawaii/bistro_house.png", wash: "rgba(255, 250, 242, 0.14)" },
    { id: "bg-cottage-2", src: "/sprites/kawaii/bakery_house.png", wash: "rgba(255, 250, 242, 0.14)" },
    { id: "bg-cottage-3", src: "/sprites/kawaii/beauty_shop.png", wash: "rgba(255, 250, 242, 0.16)" },
    { id: "bg-cottage-4", src: "/sprites/kawaii/garden_house.png", wash: "rgba(255, 250, 242, 0.16)" },
  ];

  await Promise.all(
    bgSpecs.map(async (spec) => {
      if (map.hasImage(spec.id)) return;
      const data = await loadWashedSpriteImageData(spec.src, spec.wash);
      if (data && !map.hasImage(spec.id)) {
        map.addImage(spec.id, data, { pixelRatio: 2 });
      }
    })
  );

  if (!map.hasImage("bg-kawaii-tree")) {
    const treeData = createKawaiiTreeImageData();
    if (treeData) {
      map.addImage("bg-kawaii-tree", treeData, { pixelRatio: 2 });
    }
  }

  // Insert right below the first symbol/label layer so street & district names remain readable
  const firstLabelLayer = map
    .getStyle()
    .layers?.find((l) => l.type === "symbol")?.id;

  if (!map.getLayer("kawaii-bg-trees") && map.hasImage("bg-kawaii-tree")) {
    map.addLayer(
      {
        id: "kawaii-bg-trees",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "park",
        minzoom: 12.5,
        layout: {
          "symbol-placement": "point",
          "icon-image": "bg-kawaii-tree",
          "icon-size": ["interpolate", ["linear"], ["zoom"], 12.5, 0.38, 15, 0.68, 18, 1.05],
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "icon-pitch-alignment": "viewport",
          "icon-rotation-alignment": "viewport",
        },
        paint: {
          "icon-opacity": ["interpolate", ["linear"], ["zoom"], 12.5, 0.65, 13.5, 0.92],
        },
      },
      firstLabelLayer
    );
  }

  if (
    !map.getLayer("kawaii-bg-buildings") &&
    map.hasImage("bg-cottage-0") &&
    map.hasImage("bg-cottage-1") &&
    map.hasImage("bg-cottage-2") &&
    map.hasImage("bg-cottage-3") &&
    map.hasImage("bg-cottage-4")
  ) {
    map.addLayer(
      {
        id: "kawaii-bg-buildings",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 12.5,
        layout: {
          "symbol-placement": "point",
          "icon-image": [
            "match",
            ["%", ["to-number", ["round", ["coalesce", ["get", "render_height"], 8]]], 5],
            0,
            "bg-cottage-0",
            1,
            "bg-cottage-1",
            2,
            "bg-cottage-2",
            3,
            "bg-cottage-3",
            "bg-cottage-4",
          ],
          "icon-size": [
            "interpolate",
            ["linear"],
            ["zoom"],
            12.5,
            0.22,
            14,
            0.34,
            15.5,
            0.52,
            17,
            0.78,
            18.5,
            1.05,
          ],
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
          "icon-pitch-alignment": "viewport",
          "icon-rotation-alignment": "viewport",
        },
        paint: {
          "icon-opacity": ["interpolate", ["linear"], ["zoom"], 12.5, 0.72, 13.5, 0.96],
        },
      },
      firstLabelLayer
    );
  }
}

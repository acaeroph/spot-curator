import type { StyleSpecification } from "maplibre-gl";

export type MapStyle = "nook" | "esri" | "osm" | "satellite";

export const MAP_STYLE_LABELS: Record<MapStyle, string> = {
  nook: "일러스트",
  esri: "다국어",
  osm: "기본",
  satellite: "위성",
};

let cachedAtlasStyle: StyleSpecification | null = null;

/**
 * Transforms OpenFreeMap's keyless Liberty vector style into a calm, warm
 * European watercolor-and-ink illustrated atlas palette (#e8ede2 sage land,
 * #c4d8b2 botanical parks, #9ec7d1 Thames slate-aqua, #faf6eb ivory streets)
 * designed specifically to showcase isometric watercolor building sprites.
 */
export async function getNookMapStyle(): Promise<StyleSpecification> {
  if (cachedAtlasStyle) return cachedAtlasStyle;

  const res = await fetch("https://tiles.openfreemap.org/styles/liberty");
  if (!res.ok) {
    throw new Error(`Failed to load vector style: ${res.status}`);
  }
  const raw = (await res.json()) as StyleSpecification;

  const hiddenLayerIds = new Set([
    "poi_r1",
    "poi_r7",
    "poi_r20",
    "building",
    "building-3d",
  ]);

  const layers: StyleSpecification["layers"] = [];

  for (const layer of raw.layers) {
    if (hiddenLayerIds.has(layer.id)) continue;

    const id = layer.id;
    const paint = { ...(layer.paint as Record<string, unknown> | undefined) };

    if (layer.type === "background") {
      paint["background-color"] = "#e8ede2";
    } else if (layer.type === "fill") {
      if (id === "water") {
        paint["fill-color"] = "#9ec7d1";
      } else if (
        id === "park" ||
        id === "landcover_grass" ||
        id === "landuse_pitch" ||
        id === "landuse_track"
      ) {
        paint["fill-color"] = "#c4d8b2";
        if ("fill-outline-color" in paint) {
          paint["fill-outline-color"] = "#9cb887";
        }
      } else if (id === "landcover_wood") {
        paint["fill-color"] = "#aec998";
      } else if (id === "landuse_cemetery") {
        paint["fill-color"] = "#cddcbc";
      } else if (id === "landcover_sand") {
        paint["fill-color"] = "#e8dcb8";
      } else if (id === "landuse_residential") {
        paint["fill-color"] = "#edf0e5";
      } else if (id === "landuse_school" || id === "landuse_hospital") {
        paint["fill-color"] = "#efe7d8";
      } else if (id === "aeroway_fill") {
        paint["fill-color"] = "#e5e3d6";
      }
    } else if (layer.type === "line") {
      if (id.startsWith("waterway")) {
        paint["line-color"] = "#9ec7d1";
      } else if (id === "park_outline") {
        paint["line-color"] = "#9cb887";
      } else if (id.includes("rail")) {
        paint["line-color"] = "#bfb4a0";
      } else if (id.includes("casing")) {
        if (
          id.includes("motorway") ||
          id.includes("trunk") ||
          id.includes("primary") ||
          id.includes("secondary") ||
          id.includes("link")
        ) {
          paint["line-color"] = "#cbb898";
        } else {
          paint["line-color"] = "#d4cbb8";
        }
      } else if (id.includes("motorway")) {
        paint["line-color"] = "#e6ca99";
      } else if (
        id.includes("trunk") ||
        id.includes("primary") ||
        id.includes("secondary") ||
        id.includes("link")
      ) {
        paint["line-color"] = "#efe0be";
      } else if (
        id.includes("minor") ||
        id.includes("street") ||
        id.includes("service") ||
        id.includes("pedestrian")
      ) {
        paint["line-color"] = "#faf6eb";
      } else if (id.startsWith("boundary")) {
        paint["line-color"] = "rgba(92, 74, 56, 0.25)";
      }
    } else if (layer.type === "symbol") {
      if (id.includes("water")) {
        paint["text-color"] = "#456e78";
        paint["text-halo-color"] = "#eef6f8";
        paint["text-halo-width"] = 1.6;
      } else if (id === "poi_transit") {
        paint["text-color"] = "#4e6d7d";
        paint["text-halo-color"] = "#f7f3e8";
        paint["text-halo-width"] = 1.5;
      } else {
        paint["text-color"] = "#4a3b2c";
        paint["text-halo-color"] = "#f7f3e8";
        paint["text-halo-width"] = 1.8;
      }
    }

    // Subtle warm limestone embankment along river & coastlines
    if (id === "water" && layer.type === "fill" && "source" in layer) {
      const waterSource = layer.source;
      const waterSourceLayer =
        "source-layer" in layer ? (layer["source-layer"] as string) : "water";
      layers.push({
        id: "atlas-water-bank",
        type: "line",
        source: waterSource,
        "source-layer": waterSourceLayer,
        paint: {
          "line-color": "#dfd3bc",
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 2.5, 10, 4.5, 15, 6],
          "line-opacity": 0.9,
        },
      } as StyleSpecification["layers"][number]);
    }

    layers.push({
      ...layer,
      paint,
    } as StyleSpecification["layers"][number]);
  }

  cachedAtlasStyle = {
    ...raw,
    layers,
  };
  return cachedAtlasStyle;
}

export function getRasterMapStyle(
  style: Exclude<MapStyle, "nook">
): StyleSpecification {
  const configs: Record<
    Exclude<MapStyle, "nook">,
    { tiles: string[]; attribution: string; maxzoom: number }
  > = {
    esri: {
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      ],
      attribution: "Tiles &copy; Esri",
      maxzoom: 19,
    },
    osm: {
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      attribution: "&copy; OpenStreetMap contributors",
      maxzoom: 19,
    },
    satellite: {
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      attribution: "Tiles &copy; Esri",
      maxzoom: 18,
    },
  };

  const cfg = configs[style];
  return {
    version: 8,
    sources: {
      raster: {
        type: "raster",
        tiles: cfg.tiles,
        tileSize: 256,
        attribution: cfg.attribution,
        maxzoom: cfg.maxzoom,
      },
    },
    layers: [
      {
        id: "raster-base",
        type: "raster",
        source: "raster",
      },
    ],
  };
}

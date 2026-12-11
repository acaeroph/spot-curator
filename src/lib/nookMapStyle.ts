import type { StyleSpecification } from "maplibre-gl";

export type MapStyle = "island" | "nook" | "esri" | "osm" | "satellite";

export const MAP_STYLE_LABELS: Record<MapStyle, string> = {
  island: "🏝️ 섬 뷰",
  nook: "동숲 맵",
  esri: "다국어",
  osm: "기본",
  satellite: "위성",
};

let cachedNookStyle: StyleSpecification | null = null;

/**
 * Fetches OpenFreeMap's keyless Liberty vector style and recolors every layer
 * into an Animal Crossing: New Horizons (NookPhone) pastel island palette,
 * strictly respecting each layer's MapLibre type so style validation passes 100%.
 */
export async function getNookMapStyle(): Promise<StyleSpecification> {
  if (cachedNookStyle) return cachedNookStyle;

  const res = await fetch("https://tiles.openfreemap.org/styles/liberty");
  if (!res.ok) {
    throw new Error(`Failed to load vector style: ${res.status}`);
  }
  const raw = (await res.json()) as StyleSpecification;

  const hiddenLayerIds = new Set(["poi_r1", "poi_r7", "poi_r20", "building-3d"]);

  const layers = raw.layers
    .filter((layer) => !hiddenLayerIds.has(layer.id))
    .map((layer) => {
      const id = layer.id;
      const paint = { ...(layer.paint as Record<string, unknown> | undefined) };

      if (layer.type === "background") {
        paint["background-color"] = "#f5efd6";
      } else if (layer.type === "fill") {
        if (id === "water") {
          paint["fill-color"] = "#75dfd1";
        } else if (
          id === "park" ||
          id === "landcover_grass" ||
          id === "landuse_pitch" ||
          id === "landuse_track"
        ) {
          paint["fill-color"] = "#9be070";
          if ("fill-outline-color" in paint) {
            paint["fill-outline-color"] = "#7cc957";
          }
        } else if (id === "landcover_wood") {
          paint["fill-color"] = "#74c660";
        } else if (id === "landuse_cemetery") {
          paint["fill-color"] = "#b4e391";
        } else if (id === "landcover_sand") {
          paint["fill-color"] = "#f9e7a8";
        } else if (id === "landuse_residential") {
          paint["fill-color"] = "#efe7ca";
        } else if (id === "landuse_school" || id === "landuse_hospital") {
          paint["fill-color"] = "#f8e4d4";
        } else if (id === "building") {
          paint["fill-color"] = "#ead8bc";
          paint["fill-outline-color"] = "#d4bc98";
        }
      } else if (layer.type === "line") {
        if (id.startsWith("waterway")) {
          paint["line-color"] = "#75dfd1";
        } else if (id === "park_outline") {
          paint["line-color"] = "#7cc957";
        } else if (id.includes("rail")) {
          paint["line-color"] = "#c9bca2";
        } else if (id.includes("casing")) {
          if (
            id.includes("motorway") ||
            id.includes("trunk") ||
            id.includes("primary") ||
            id.includes("secondary") ||
            id.includes("link")
          ) {
            paint["line-color"] = "#dfb478";
          } else {
            paint["line-color"] = "#ded1b5";
          }
        } else if (id.includes("motorway")) {
          paint["line-color"] = "#fbc98c";
        } else if (
          id.includes("trunk") ||
          id.includes("primary") ||
          id.includes("secondary") ||
          id.includes("link")
        ) {
          paint["line-color"] = "#fde4a8";
        } else if (
          id.includes("minor") ||
          id.includes("street") ||
          id.includes("service") ||
          id.includes("pedestrian")
        ) {
          paint["line-color"] = "#fffaf0";
        }
      } else if (layer.type === "symbol") {
        if (id.includes("water")) {
          paint["text-color"] = "#2c827d";
          paint["text-halo-color"] = "#f4fffe";
          paint["text-halo-width"] = 1.6;
        } else if (id === "poi_transit") {
          paint["text-color"] = "#3d7899";
          paint["text-halo-color"] = "#fffdf4";
          paint["text-halo-width"] = 1.6;
        } else {
          paint["text-color"] = "#664c36";
          paint["text-halo-color"] = "#fffdf4";
          paint["text-halo-width"] = 1.8;
        }
      }

      return {
        ...layer,
        paint,
      } as StyleSpecification["layers"][number];
    });

  cachedNookStyle = {
    ...raw,
    layers,
  };
  return cachedNookStyle;
}

export function getRasterMapStyle(
  style: Exclude<MapStyle, "island" | "nook">
): StyleSpecification {
  const configs: Record<
    Exclude<MapStyle, "island" | "nook">,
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

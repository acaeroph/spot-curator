import type { StyleSpecification } from "maplibre-gl";

export type MapStyle = "nook" | "esri" | "osm" | "satellite";

export const MAP_STYLE_LABELS: Record<MapStyle, string> = {
  nook: "동숲 맵",
  esri: "다국어",
  osm: "기본",
  satellite: "위성",
};

let cachedNookStyle: StyleSpecification | null = null;

/**
 * Transforms OpenFreeMap's keyless Liberty vector style into a seamless
 * global Animal Crossing illustrated world map:
 * - Lush green continents & islands (#8fdc65)
 * - Turquoise-mint ocean & rivers (#6ad3d8) with warm sandy beach coastlines (#f7e3a8)
 * - Soft cream island paths (#fff8e6)
 * - Rigid gray building polygons & generic OSM shop clutter hidden
 */
export async function getNookMapStyle(): Promise<StyleSpecification> {
  if (cachedNookStyle) return cachedNookStyle;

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
      paint["background-color"] = "#8fdc65";
    } else if (layer.type === "fill") {
      if (id === "water") {
        paint["fill-color"] = "#6ad3d8";
      } else if (
        id === "park" ||
        id === "landcover_grass" ||
        id === "landuse_pitch" ||
        id === "landuse_track"
      ) {
        paint["fill-color"] = "#73cc58";
        if ("fill-outline-color" in paint) {
          paint["fill-outline-color"] = "#5eb846";
        }
      } else if (id === "landcover_wood") {
        paint["fill-color"] = "#5cb84c";
      } else if (id === "landuse_cemetery") {
        paint["fill-color"] = "#7fd164";
      } else if (id === "landcover_sand") {
        paint["fill-color"] = "#f7e3a8";
      } else if (id === "landuse_residential") {
        paint["fill-color"] = "#a3e278";
      } else if (id === "landuse_school" || id === "landuse_hospital") {
        paint["fill-color"] = "#cdeba0";
      } else if (id === "aeroway_fill") {
        paint["fill-color"] = "#dff0b8";
      }
    } else if (layer.type === "line") {
      if (id.startsWith("waterway")) {
        paint["line-color"] = "#6ad3d8";
      } else if (id === "park_outline") {
        paint["line-color"] = "#5eb846";
      } else if (id.includes("rail")) {
        paint["line-color"] = "#c2b086";
      } else if (id.includes("casing")) {
        if (
          id.includes("motorway") ||
          id.includes("trunk") ||
          id.includes("primary") ||
          id.includes("secondary") ||
          id.includes("link")
        ) {
          paint["line-color"] = "#d4b378";
        } else {
          paint["line-color"] = "#d8c494";
        }
      } else if (id.includes("motorway")) {
        paint["line-color"] = "#fce3a0";
      } else if (
        id.includes("trunk") ||
        id.includes("primary") ||
        id.includes("secondary") ||
        id.includes("link")
      ) {
        paint["line-color"] = "#fef0bd";
      } else if (
        id.includes("minor") ||
        id.includes("street") ||
        id.includes("service") ||
        id.includes("pedestrian")
      ) {
        paint["line-color"] = "#fff8e6";
      } else if (id.startsWith("boundary")) {
        paint["line-color"] = "rgba(92, 69, 50, 0.25)";
      }
    } else if (layer.type === "symbol") {
      if (id.includes("water")) {
        paint["text-color"] = "#247d82";
        paint["text-halo-color"] = "#e8fbfc";
        paint["text-halo-width"] = 1.8;
      } else if (id === "poi_transit") {
        paint["text-color"] = "#3b768f";
        paint["text-halo-color"] = "#fffdf4";
        paint["text-halo-width"] = 1.6;
      } else {
        paint["text-color"] = "#5c4532";
        paint["text-halo-color"] = "#fffdf4";
        paint["text-halo-width"] = 2;
      }
    }

    // Add warm Animal Crossing sandy beach border right behind water fill!
    if (id === "water" && layer.type === "fill" && "source" in layer) {
      const waterSource = layer.source;
      const waterSourceLayer =
        "source-layer" in layer ? (layer["source-layer"] as string) : "water";
      layers.push({
        id: "nook-coast-sand",
        type: "line",
        source: waterSource,
        "source-layer": waterSourceLayer,
        paint: {
          "line-color": "#f7e3a8",
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 4, 8, 8, 14, 10],
          "line-opacity": 0.95,
        },
      } as StyleSpecification["layers"][number]);
    }

    layers.push({
      ...layer,
      paint,
    } as StyleSpecification["layers"][number]);

    // Add soft sparkling aqua foam edge right on top of water fill
    if (id === "water" && layer.type === "fill" && "source" in layer) {
      const waterSource = layer.source;
      const waterSourceLayer =
        "source-layer" in layer ? (layer["source-layer"] as string) : "water";
      layers.push({
        id: "nook-coast-foam",
        type: "line",
        source: waterSource,
        "source-layer": waterSourceLayer,
        paint: {
          "line-color": "#c7f5f7",
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 1.2, 10, 2.2, 15, 2.6],
          "line-opacity": 0.8,
        },
      } as StyleSpecification["layers"][number]);
    }
  }

  cachedNookStyle = {
    ...raw,
    layers,
  };
  return cachedNookStyle;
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

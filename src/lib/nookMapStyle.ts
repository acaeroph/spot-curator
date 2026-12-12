import type { StyleSpecification } from "maplibre-gl";

export type MapStyle = "nook" | "esri" | "osm" | "satellite";

export const MAP_STYLE_LABELS: Record<MapStyle, string> = {
  nook: "파스텔",
  esri: "다국어",
  osm: "기본",
  satellite: "위성",
};

let cachedPastelStyle: StyleSpecification | null = null;

/**
 * Transforms OpenFreeMap's keyless Liberty vector style into a soft, milky
 * Japanese kawaii picture-book pastel map (#fffaf2 milk-cream land,
 * #cdeeb8 baby-mint parks, #b7e5f8 baby-blue Thames, #fff0b3 lemon-butter roads,
 * #5a4236 soft cocoa-brown labels) to pair cleanly with hand-drawn kawaii stickers.
 */
export async function getNookMapStyle(): Promise<StyleSpecification> {
  if (cachedPastelStyle) return cachedPastelStyle;

  const res = await fetch("https://tiles.openfreemap.org/styles/liberty");
  if (!res.ok) {
    throw new Error(`Failed to load vector style: ${res.status}`);
  }
  const raw = (await res.json()) as StyleSpecification;

  const hiddenLayerIds = new Set([
    "poi_r1",
    "poi_r7",
    "poi_r20",
  ]);

  const layers: StyleSpecification["layers"] = [];

  for (const layer of raw.layers) {
    if (hiddenLayerIds.has(layer.id)) continue;

    const id = layer.id;
    const paint = { ...(layer.paint as Record<string, unknown> | undefined) };

    if (layer.type === "background") {
      paint["background-color"] = "#fffaf2";
    } else if (layer.type === "fill") {
      if (id === "water") {
        paint["fill-color"] = "#b7e5f8";
      } else if (
        id === "park" ||
        id === "landcover_grass" ||
        id === "landuse_pitch" ||
        id === "landuse_track"
      ) {
        paint["fill-color"] = "#cdeeb8";
        if ("fill-outline-color" in paint) {
          paint["fill-outline-color"] = "#a9db8c";
        }
      } else if (id === "landcover_wood") {
        paint["fill-color"] = "#bde6a5";
      } else if (id === "landuse_cemetery") {
        paint["fill-color"] = "#daf2c8";
      } else if (id === "landcover_sand") {
        paint["fill-color"] = "#fff2c6";
      } else if (id === "landuse_residential") {
        paint["fill-color"] = "#fff5e6";
      } else if (id === "landuse_school" || id === "landuse_hospital") {
        paint["fill-color"] = "#ffeef2";
      } else if (id === "aeroway_fill") {
        paint["fill-color"] = "#f7f0e6";
      } else if (id === "building") {
        paint["fill-color"] = "#f6ead9";
        paint["fill-outline-color"] = "#d8c2a8";
      }
    } else if (layer.type === "fill-extrusion" && id === "building-3d") {
      // Gentle low-profile pastel diorama blocks so kawaii cottages blend naturally on top
      paint["fill-extrusion-height"] = [
        "min",
        ["*", ["coalesce", ["get", "render_height"], 8], 0.35],
        11,
      ];
      paint["fill-extrusion-base"] = 0;
      paint["fill-extrusion-color"] = [
        "match",
        ["%", ["to-number", ["round", ["coalesce", ["get", "render_height"], 10]]], 5],
        0,
        "#f9ebd8",
        1,
        "#fae3e8",
        2,
        "#f9f0d2",
        3,
        "#e4f2e0",
        "#e3eff7",
      ];
      paint["fill-extrusion-opacity"] = 0.62;
      paint["fill-extrusion-vertical-gradient"] = true;
    } else if (layer.type === "line") {
      if (id.startsWith("waterway")) {
        paint["line-color"] = "#b7e5f8";
      } else if (id === "park_outline") {
        paint["line-color"] = "#a9db8c";
      } else if (id.includes("rail")) {
        paint["line-color"] = "#dbcab8";
      } else if (id.includes("casing")) {
        if (
          id.includes("motorway") ||
          id.includes("trunk") ||
          id.includes("primary") ||
          id.includes("secondary") ||
          id.includes("link")
        ) {
          paint["line-color"] = "#ebd3a7";
        } else {
          paint["line-color"] = "#ede0cf";
        }
      } else if (id.includes("motorway")) {
        paint["line-color"] = "#ffe3a8";
      } else if (
        id.includes("trunk") ||
        id.includes("primary") ||
        id.includes("secondary") ||
        id.includes("link")
      ) {
        paint["line-color"] = "#fff0b8";
      } else if (
        id.includes("minor") ||
        id.includes("street") ||
        id.includes("service") ||
        id.includes("pedestrian")
      ) {
        paint["line-color"] = "#ffffff";
      } else if (id.startsWith("boundary")) {
        paint["line-color"] = "rgba(107, 78, 61, 0.2)";
      }
    } else if (layer.type === "symbol") {
      if (id.includes("water")) {
        paint["text-color"] = "#4a8fb0";
        paint["text-halo-color"] = "#f2fbff";
        paint["text-halo-width"] = 1.8;
      } else if (id === "poi_transit") {
        paint["text-color"] = "#628ca3";
        paint["text-halo-color"] = "#fffdf8";
        paint["text-halo-width"] = 1.6;
      } else {
        paint["text-color"] = "#5a4236";
        paint["text-halo-color"] = "#fffdf8";
        paint["text-halo-width"] = 2;
      }
    }

    if (id === "water" && layer.type === "fill" && "source" in layer) {
      const waterSource = layer.source;
      const waterSourceLayer =
        "source-layer" in layer ? (layer["source-layer"] as string) : "water";
      layers.push({
        id: "pastel-water-bank",
        type: "line",
        source: waterSource,
        "source-layer": waterSourceLayer,
        paint: {
          "line-color": "#dcf3fc",
          "line-width": ["interpolate", ["linear"], ["zoom"], 2, 2.5, 10, 4, 15, 5],
          "line-opacity": 0.95,
        },
      } as StyleSpecification["layers"][number]);
    }

    layers.push({
      ...layer,
      paint,
    } as StyleSpecification["layers"][number]);
  }

  cachedPastelStyle = {
    ...raw,
    light: {
      anchor: "viewport",
      color: "#fff8eb",
      intensity: 0.38,
      position: [1.2, 135, 40],
    },
    layers,
  };
  return cachedPastelStyle;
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

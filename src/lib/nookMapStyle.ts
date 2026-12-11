import type { StyleSpecification } from "maplibre-gl";

export type MapStyle = "nook" | "hd25d" | "esri" | "osm" | "satellite";

export const MAP_STYLE_LABELS: Record<MapStyle, string> = {
  nook: "동숲 맵",
  hd25d: "HD-2.5D",
  esri: "다국어",
  osm: "기본",
  satellite: "위성",
};

let cachedNookStyle: StyleSpecification | null = null;
let cachedHd25dStyle: StyleSpecification | null = null;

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

/**
 * HD-2.5D RPG style (Octopath Traveler / Beyond the Path inspired):
 * Tilted 3D warm-lit extruded London buildings, lush RPG greens, tranquil teal Thames,
 * warm golden-hour directional light, and zero generic OSM POI clutter.
 */
export async function getHd25dMapStyle(): Promise<StyleSpecification> {
  if (cachedHd25dStyle) return cachedHd25dStyle;

  const res = await fetch("https://tiles.openfreemap.org/styles/liberty");
  if (!res.ok) {
    throw new Error(`Failed to load vector style: ${res.status}`);
  }
  const raw = (await res.json()) as StyleSpecification;

  const hiddenLayerIds = new Set(["poi_r1", "poi_r7", "poi_r20"]);

  const layers = raw.layers
    .filter((layer) => !hiddenLayerIds.has(layer.id))
    .map((layer) => {
      const id = layer.id;
      const paint = { ...(layer.paint as Record<string, unknown> | undefined) };

      if (layer.type === "background") {
        paint["background-color"] = "#f5efd6";
      } else if (layer.type === "fill") {
        if (id === "water") {
          paint["fill-color"] = "#66d4dd";
        } else if (
          id === "park" ||
          id === "landcover_grass" ||
          id === "landuse_pitch" ||
          id === "landuse_track"
        ) {
          paint["fill-color"] = "#92db72";
          if ("fill-outline-color" in paint) {
            paint["fill-outline-color"] = "#6ec254";
          }
        } else if (id === "landcover_wood") {
          paint["fill-color"] = "#6ec45e";
        } else if (id === "landuse_cemetery") {
          paint["fill-color"] = "#a7df8e";
        } else if (id === "landcover_sand") {
          paint["fill-color"] = "#fae4a2";
        } else if (id === "landuse_residential") {
          paint["fill-color"] = "#efe7ca";
        } else if (id === "landuse_school" || id === "landuse_hospital") {
          paint["fill-color"] = "#f7dfd2";
        } else if (id === "building") {
          paint["fill-color"] = "#f0dfc4";
          paint["fill-outline-color"] = "#d6bc98";
        }
      } else if (layer.type === "fill-extrusion" && id === "building-3d") {
        paint["fill-extrusion-color"] = [
          "match",
          ["%", ["to-number", ["round", ["coalesce", ["get", "render_height"], 10]]], 6],
          0,
          "#f8ecd5",
          1,
          "#f8cfb4",
          2,
          "#f5c6d0",
          3,
          "#c5e4cd",
          4,
          "#bedaf0",
          "#f8e6a8",
        ];
        paint["fill-extrusion-opacity"] = 0.96;
        paint["fill-extrusion-vertical-gradient"] = true;
      } else if (layer.type === "line") {
        if (id.startsWith("waterway")) {
          paint["line-color"] = "#66d4dd";
        } else if (id === "park_outline") {
          paint["line-color"] = "#6ec254";
        } else if (id.includes("rail")) {
          paint["line-color"] = "#c2b39b";
        } else if (id.includes("casing")) {
          if (
            id.includes("motorway") ||
            id.includes("trunk") ||
            id.includes("primary") ||
            id.includes("secondary") ||
            id.includes("link")
          ) {
            paint["line-color"] = "#ddb075";
          } else {
            paint["line-color"] = "#ddd0b4";
          }
        } else if (id.includes("motorway")) {
          paint["line-color"] = "#fbc88c";
        } else if (
          id.includes("trunk") ||
          id.includes("primary") ||
          id.includes("secondary") ||
          id.includes("link")
        ) {
          paint["line-color"] = "#fde3a3";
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
          paint["text-color"] = "#1f6a73";
          paint["text-halo-color"] = "#edfbfc";
          paint["text-halo-width"] = 1.6;
        } else if (id === "poi_transit") {
          paint["text-color"] = "#2f5f7d";
          paint["text-halo-color"] = "#fdf8ea";
          paint["text-halo-width"] = 1.6;
        } else {
          paint["text-color"] = "#4a3728";
          paint["text-halo-color"] = "#fdf8ea";
          paint["text-halo-width"] = 1.8;
        }
      }

      return {
        ...layer,
        paint,
      } as StyleSpecification["layers"][number];
    });

  cachedHd25dStyle = {
    ...raw,
    light: {
      anchor: "viewport",
      color: "#fff2d6",
      intensity: 0.45,
      position: [1.3, 140, 35],
    },
    layers,
  };
  return cachedHd25dStyle;
}

export function getRasterMapStyle(style: Exclude<MapStyle, "nook" | "hd25d">): StyleSpecification {
  const configs: Record<
    Exclude<MapStyle, "nook" | "hd25d">,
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

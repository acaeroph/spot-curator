import type { StyleSpecification } from "maplibre-gl";
import { CITY_OUTLINES } from "@/lib/cityOutlines";

let cachedPastelStyle: StyleSpecification | null = null;

/**
 * Single unified Chiikawa-inspired milky pastel 2D game map style
 * (#fffaf2 milk-cream land, #cdeeb8 baby-mint parks, #b7e5f8 baby-blue water,
 * #fff0b8 lemon-butter avenues, #5a4236 soft cocoa-brown labels).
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
    "building-3d",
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
        paint["fill-color"] = "#f8efe2";
        paint["fill-outline-color"] = "#eee0ce";
      }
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
        paint["line-color"] = "rgba(107, 78, 61, 0.16)";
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
    layers,
  };
  return cachedPastelStyle;
}

/**
 * Builds the inverted pastel sea mask, warm sandy beach rim, and dashed water ripple
 * using the REAL simplified OpenStreetMap administrative boundary for each city
 * (falling back to a smooth organic silhouette for any newly added city).
 */
export function buildCityIslandGeoJson(
  bounds: [[number, number], [number, number]],
  cityName: string
): {
  mask: GeoJSON.Feature<GeoJSON.Polygon>;
  border: GeoJSON.Feature<GeoJSON.LineString>;
  ripple: GeoJSON.Feature<GeoJSON.LineString>;
} {
  const realRing = CITY_OUTLINES[cityName];
  let islandRing: [number, number][];
  let rippleRing: [number, number][];

  if (realRing && realRing.length >= 4) {
    islandRing = realRing;
    // Compute centroid to gently offset the outer white water-ripple halo
    const n = realRing.length - 1;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < n; i++) {
      cx += realRing[i][0];
      cy += realRing[i][1];
    }
    cx /= n;
    cy /= n;
    rippleRing = realRing.map(([lng, lat]) => [
      cx + (lng - cx) * 1.03,
      cy + (lat - cy) * 1.03,
    ]);
  } else {
    const [[swLng, swLat], [neLng, neLat]] = bounds;
    const cx = (swLng + neLng) / 2;
    const cy = (swLat + neLat) / 2;
    const rx = (neLng - swLng) * 0.44;
    const ry = (neLat - swLat) * 0.43;
    const steps = 40;
    islandRing = [];
    rippleRing = [];
    for (let i = 0; i <= steps; i++) {
      const theta = (2 * Math.PI * i) / steps;
      const lng = cx + Math.cos(theta) * rx;
      const lat = cy + Math.sin(theta) * ry;
      islandRing.push([lng, lat]);
      rippleRing.push([cx + Math.cos(theta) * rx * 1.04, cy + Math.sin(theta) * ry * 1.04]);
    }
  }

  // World outer polygon with real city outline punched out as a hole (clockwise)
  const worldRing: [number, number][] = [
    [-179.9, -85],
    [179.9, -85],
    [179.9, 85],
    [-179.9, 85],
    [-179.9, -85],
  ];
  const holeRing = [...islandRing].reverse();

  return {
    mask: {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [worldRing, holeRing],
      },
    },
    border: {
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: islandRing,
      },
    },
    ripple: {
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: rippleRing,
      },
    },
  };
}

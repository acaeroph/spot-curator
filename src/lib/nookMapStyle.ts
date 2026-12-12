import type { StyleSpecification } from "maplibre-gl";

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
 * Generates a simplified organic game-island border & inverted pastel sea mask
 * around a city's bounding box so each city feels like a standalone game island
 * rather than a rectangular map crop.
 */
export function buildCityIslandGeoJson(
  bounds: [[number, number], [number, number]],
  seedStr: string
): {
  mask: GeoJSON.Feature<GeoJSON.Polygon>;
  border: GeoJSON.Feature<GeoJSON.LineString>;
  ripple: GeoJSON.Feature<GeoJSON.LineString>;
} {
  const [[swLng, swLat], [neLng, neLat]] = bounds;
  const cx = (swLng + neLng) / 2;
  const cy = (swLat + neLat) / 2;
  // Slightly inset from maxBounds so the dreamy sea & sandy rim are visible when zoomed out
  const rx = (neLng - swLng) * 0.44;
  const ry = (neLat - swLat) * 0.43;

  // Deterministic subtle organic wave per city so every city island has a gentle unique silhouette
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) % 997;
  }
  const phase1 = (hash % 100) / 15;
  const phase2 = ((hash * 7) % 100) / 15;

  const steps = 40;
  const islandRing: [number, number][] = [];
  const rippleRing: [number, number][] = [];

  for (let i = 0; i <= steps; i++) {
    const theta = (2 * Math.PI * i) / steps;
    const wobble =
      1 +
      0.045 * Math.sin(theta * 3 + phase1) +
      0.03 * Math.cos(theta * 5 + phase2);
    const lng = cx + Math.cos(theta) * rx * wobble;
    const lat = cy + Math.sin(theta) * ry * wobble;
    islandRing.push([lng, lat]);

    const rLng = cx + Math.cos(theta) * rx * wobble * 1.045;
    const rLat = cy + Math.sin(theta) * ry * wobble * 1.045;
    rippleRing.push([rLng, rLat]);
  }

  // World outer polygon with city island punched out as a hole (reverse winding)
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

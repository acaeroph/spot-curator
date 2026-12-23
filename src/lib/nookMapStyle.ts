import type { StyleSpecification } from "maplibre-gl";
import { CITY_OUTLINES } from "@/lib/cityOutlines";

let cachedPastelStyle: StyleSpecification | null = null;
const STYLE_CACHE_KEY = "pinnote:nook-map-style:v2";
const STYLE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function readPersistedStyle(): StyleSpecification | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STYLE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; style?: StyleSpecification };
    if (
      !parsed?.style ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > STYLE_CACHE_TTL_MS
    ) {
      return null;
    }
    return parsed.style;
  } catch {
    return null;
  }
}

function writePersistedStyle(style: StyleSpecification): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STYLE_CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), style })
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Single unified Chiikawa-inspired milky pastel 2D game map style
 * (#fffaf2 milk-cream land, #cdeeb8 baby-mint parks, #b7e5f8 baby-blue water,
 * #fff0b8 lemon-butter avenues, #5a4236 soft cocoa-brown labels).
 */
function cloneStyle(style: StyleSpecification): StyleSpecification {
  if (typeof structuredClone === "function") {
    return structuredClone(style);
  }
  return JSON.parse(JSON.stringify(style)) as StyleSpecification;
}

export async function getNookMapStyle(): Promise<StyleSpecification> {
  if (cachedPastelStyle) return cloneStyle(cachedPastelStyle);

  const persisted = readPersistedStyle();
  if (persisted) {
    cachedPastelStyle = persisted;
    return cloneStyle(persisted);
  }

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
    "highway-shield-non-us",
    "highway-shield-us-interstate",
    "road_shield_us",
    "road_shield_other",
    "aeroway_runway",
    "aeroway_taxiway",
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
  writePersistedStyle(cachedPastelStyle);
  return cloneStyle(cachedPastelStyle);
}

function isPointInRing(pt: [number, number], ring: [number, number][]): boolean {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function convexHull(points: [number, number][]): [number, number][] {
  if (points.length <= 3) return points;
  const sorted = [...points].sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]));
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

  const lower: [number, number][] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  const hull = [...lower, ...upper];
  if (hull.length > 0) hull.push(hull[0]);
  return hull;
}

function chaikinSmoothClosed(ring: [number, number][], iterations = 2): [number, number][] {
  if (ring.length < 4) return ring;
  let pts = ring.slice(0, -1);
  for (let iter = 0; iter < iterations; iter++) {
    const next: [number, number][] = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = next;
  }
  return [...pts, pts[0]];
}

/**
 * Ensures every spot of a city sits comfortably INSIDE the city's island coastline.
 * If any spot lies outside the municipal border, smoothly expands the island coastline
 * with a cozy shoreline buffer so zero pins ever float in the surrounding sea.
 */
export function expandIslandRingToEncloseSpots(
  baseRing: [number, number][],
  spotPoints: [number, number][]
): [number, number][] {
  if (!spotPoints || spotPoints.length === 0 || baseRing.length < 4) {
    return baseRing;
  }

  // Compute ring bounds & centroid
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  const openCount = baseRing.length - 1;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < openCount; i++) {
    const [lng, lat] = baseRing[i];
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    cx += lng;
    cy += lat;
  }
  cx /= openCount;
  cy /= openCount;

  const cosLat = Math.max(0.25, Math.cos((cy * Math.PI) / 180));
  const spanLat = Math.max(maxLat - minLat, 0.04);
  const padLat = Math.max(0.012, Math.min(0.045, spanLat * 0.1));
  const padLng = padLat / cosLat;

  // Check whether any spot (or its small shoreline buffer) falls outside the base ring
  const outsideSpots: [number, number][] = [];
  for (const pt of spotPoints) {
    // Reject obvious far-away outlier (> 1.5 deg from city center)
    if (Math.abs(pt[0] - cx) > 1.5 || Math.abs(pt[1] - cy) > 1.5) continue;
    const probeOffsets: [number, number][] = [
      [0, 0],
      [padLng * 0.55, 0],
      [-padLng * 0.55, 0],
      [0, padLat * 0.55],
      [0, -padLat * 0.55],
    ];
    const allInside = probeOffsets.every(([dx, dy]) =>
      isPointInRing([pt[0] + dx, pt[1] + dy], baseRing)
    );
    if (!allInside) {
      outsideSpots.push(pt);
    }
  }

  if (outsideSpots.length === 0) {
    return baseRing;
  }

  // Build padded cloud: original city coastline vertices + padded circles around every outside spot
  const cloud: [number, number][] = [...baseRing.slice(0, openCount)];
  const circleSteps = 10;
  for (const [slng, slat] of outsideSpots) {
    for (let k = 0; k < circleSteps; k++) {
      const a = (2 * Math.PI * k) / circleSteps;
      cloud.push([slng + Math.cos(a) * padLng, slat + Math.sin(a) * padLat]);
    }
  }

  const hull = convexHull(cloud);
  return chaikinSmoothClosed(hull, 2);
}

/**
 * Builds the inverted pastel sea mask, warm sandy beach rim, and dashed water ripple
 * using the REAL simplified OpenStreetMap administrative boundary for each city
 * (automatically expanded if any city spots sit outside the municipal boundary).
 */
export function buildCityIslandGeoJson(
  bounds: [[number, number], [number, number]],
  cityName: string,
  spotPoints: [number, number][] = []
): {
  mask: GeoJSON.Feature<GeoJSON.Polygon>;
  border: GeoJSON.Feature<GeoJSON.LineString>;
  ripple: GeoJSON.Feature<GeoJSON.LineString>;
  islandRing: [number, number][];
} {
  const realRing = CITY_OUTLINES[cityName];
  let baseRing: [number, number][];

  if (realRing && realRing.length >= 4) {
    baseRing = realRing;
  } else {
    const [[swLng, swLat], [neLng, neLat]] = bounds;
    const cx = (swLng + neLng) / 2;
    const cy = (swLat + neLat) / 2;
    const rx = (neLng - swLng) * 0.48;
    const ry = (neLat - swLat) * 0.47;
    const steps = 40;
    baseRing = [];
    for (let i = 0; i <= steps; i++) {
      const theta = (2 * Math.PI * i) / steps;
      baseRing.push([cx + Math.cos(theta) * rx, cy + Math.sin(theta) * ry]);
    }
  }

  const islandRing = expandIslandRingToEncloseSpots(baseRing, spotPoints);

  // Compute centroid of final island ring to gently offset the outer white water-ripple halo
  const n = islandRing.length - 1;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    cx += islandRing[i][0];
    cy += islandRing[i][1];
  }
  cx /= n;
  cy /= n;
  const rippleRing: [number, number][] = islandRing.map(([lng, lat]) => [
    cx + (lng - cx) * 1.03,
    cy + (lat - cy) * 1.03,
  ]);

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
    islandRing,
  };
}

/**
 * Builds a single pastel sea mask with MULTIPLE city island cutouts simultaneously
 * so connected cities (e.g., London + Edinburgh) appear together on the map.
 */
export function buildMultiCityIslandsGeoJson(cityNames: string[]): {
  mask: GeoJSON.Feature<GeoJSON.Polygon>;
  border: GeoJSON.Feature<GeoJSON.MultiLineString>;
  ripple: GeoJSON.Feature<GeoJSON.MultiLineString>;
} {
  const worldRing: [number, number][] = [
    [-179.9, -85],
    [179.9, -85],
    [179.9, 85],
    [-179.9, 85],
    [-179.9, -85],
  ];

  const holes: [number, number][][] = [];
  const borders: [number, number][][] = [];
  const ripples: [number, number][][] = [];

  for (const cityName of cityNames) {
    const realRing = CITY_OUTLINES[cityName];
    if (!realRing || realRing.length < 4) continue;
    borders.push(realRing);
    holes.push([...realRing].reverse());

    const n = realRing.length - 1;
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < n; i++) {
      cx += realRing[i][0];
      cy += realRing[i][1];
    }
    cx /= n;
    cy /= n;
    ripples.push(
      realRing.map(([lng, lat]) => [
        cx + (lng - cx) * 1.04,
        cy + (lat - cy) * 1.04,
      ])
    );
  }

  return {
    mask: {
      type: "Feature",
      properties: {},
      geometry: {
        type: "Polygon",
        coordinates: [worldRing, ...holes],
      },
    },
    border: {
      type: "Feature",
      properties: {},
      geometry: {
        type: "MultiLineString",
        coordinates: borders,
      },
    },
    ripple: {
      type: "Feature",
      properties: {},
      geometry: {
        type: "MultiLineString",
        coordinates: ripples,
      },
    },
  };
}

/** Builds a gentle storybook curved arc between two [lng, lat] points. */
export function buildCurvedArc(
  start: [number, number],
  end: [number, number],
  steps = 36
): { coords: [number, number][]; midpoint: [number, number] } {
  const [x1, y1] = start;
  const [x2, y2] = end;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  // Gentle perpendicular bow
  const bow = Math.min(dist * 0.18, 4.5);
  const cx = mx - (dy / dist) * bow;
  const cy = my + (dx / dist) * bow;

  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const x = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const y = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    coords.push([x, y]);
  }
  const midpoint = coords[Math.floor(steps / 2)];
  return { coords, midpoint };
}

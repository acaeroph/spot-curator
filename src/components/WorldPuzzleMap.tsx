"use client";

import { useMemo, useRef, useState } from "react";
import { Map as MapIcon, Minus, Plus, Puzzle, Route } from "lucide-react";
import type { Spot } from "@/types";
import { CITY_OUTLINES } from "@/lib/cityOutlines";
import { CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import {
  projectWorldLngLat,
  WORLD_COUNTRIES,
  WORLD_SVG_H,
  WORLD_SVG_W,
} from "@/lib/worldMapPaths";
import type { ConnectedCityNode } from "@/components/MapView";

export interface WorldCityOption {
  city: string;
  country: string;
  lat: number;
  lng: number;
}

interface LabelDir {
  dx: number;
  dy: number;
  anchor: "start" | "middle" | "end";
}

const GLOBAL_ANCHOR_CITIES = new Set([
  "런던",
  "파리",
  "로마",
  "바르셀로나",
  "베를린",
  "이스탄불",
  "뉴욕",
  "로스앤젤레스",
  "토론토",
  "멕시코시티",
  "리우데자네이루",
  "부에노스아이레스",
  "서울",
  "도쿄",
  "상하이",
  "방콕",
  "싱가포르",
  "뉴델리",
  "두바이",
  "카이로",
  "케이프타운",
  "시드니",
  "오클랜드",
]);

/** Tuned outward label directions for closely clustered cities so labels never collide at 1x. */
const CITY_LABEL_DIRS: Record<string, LabelDir> = {
  뉴욕: { dx: 0, dy: 12, anchor: "middle" },
  에든버러: { dx: -8, dy: -6, anchor: "end" },
  런던: { dx: -9, dy: 4, anchor: "end" },
  파리: { dx: 9, dy: 8, anchor: "start" },
  방콕: { dx: 0, dy: 13, anchor: "middle" },
  상하이: { dx: -9, dy: 9, anchor: "end" },
  서울: { dx: 0, dy: -9, anchor: "middle" },
  도쿄: { dx: 10, dy: 4, anchor: "start" },
};

const CITY_FILL_TINTS = [
  "#fff3f6",
  "#fffbeb",
  "#f2fbf4",
  "#f5f3ff",
  "#fff6ed",
  "#fefce8",
  "#fdf2f8",
  "#f0f9ff",
];

interface ViewBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const REGION_PRESETS: { id: string; label: string; vb: ViewBoxRect }[] = [
  { id: "world", label: "전체", vb: { x: 0, y: 0, w: WORLD_SVG_W, h: WORLD_SVG_H } },
  { id: "asia", label: "아시아", vb: { x: 760, y: 115, w: 410, h: 310 } },
  { id: "eu", label: "유럽", vb: { x: 455, y: 40, w: 280, h: 210 } },
  { id: "na", label: "북미", vb: { x: 10, y: 55, w: 345, h: 300 } },
  { id: "sa", label: "남미", vb: { x: 175, y: 315, w: 265, h: 325 } },
  { id: "af", label: "아프리카", vb: { x: 455, y: 235, w: 325, h: 355 } },
  { id: "oc", label: "오세아니아", vb: { x: 920, y: 380, w: 280, h: 260 } },
];

interface NormalizedCitySvg {
  pathD: string;
  project: (lng: number, lat: number) => { x: number; y: number };
}

function buildCenteredCitySvg(
  city: string,
  width = 11,
  height = 8.5
): NormalizedCitySvg {
  const ring = CITY_OUTLINES[city];
  if (!ring || ring.length < 3) {
    // Fallback organic rounded island shape for any newly added city without an OSM outline yet
    const rx = width / 2;
    const ry = height / 2;
    const pathD = `M ${-rx},0 C ${-rx},${-ry} ${rx},${-ry} ${rx},0 C ${rx},${ry} ${-rx},${ry} ${-rx},0 Z`;
    return {
      pathD,
      project: () => ({ x: 0, y: 0 }),
    };
  }

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  const midLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
  const cosLat = Math.max(0.25, Math.cos(midLatRad));
  const geoW = Math.max((maxLng - minLng) * cosLat, 0.001);
  const geoH = Math.max(maxLat - minLat, 0.001);

  const scale = Math.min(width / geoW, height / geoH);
  const drawW = geoW * scale;
  const drawH = geoH * scale;
  const offsetX = -drawW / 2;
  const offsetY = -drawH / 2;

  const project = (lng: number, lat: number) => ({
    x: offsetX + (lng - minLng) * cosLat * scale,
    y: offsetY + (maxLat - lat) * scale,
  });

  const parts = ring.map(([lng, lat], i) => {
    const { x, y } = project(lng, lat);
    return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
  });
  return {
    pathD: `${parts.join(" ")} Z`,
    project,
  };
}

interface WorldPuzzleMapProps {
  availableCities: WorldCityOption[];
  connectedCities: ConnectedCityNode[];
  allPlannedSpots: Spot[];
  activeCity: string;
  onSelectCity: (city: string) => void;
  onSelectSpot: (spot: Spot) => void;
  onOpenRouteBoard?: () => void;
  onClosePuzzle: () => void;
}

export default function WorldPuzzleMap({
  availableCities,
  connectedCities,
  allPlannedSpots,
  activeCity,
  onSelectCity,
  onSelectSpot,
  onOpenRouteBoard,
  onClosePuzzle,
}: WorldPuzzleMapProps) {
  const [vb, setVb] = useState<ViewBoxRect>(REGION_PRESETS[0].vb);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origVb: ViewBoxRect;
  } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const clampVb = (next: ViewBoxRect): ViewBoxRect => {
    const w = Math.max(90, Math.min(WORLD_SVG_W, next.w));
    const h = (w / WORLD_SVG_W) * WORLD_SVG_H;
    const x = Math.max(0, Math.min(WORLD_SVG_W - w, next.x));
    const y = Math.max(0, Math.min(WORLD_SVG_H - h, next.y));
    return { x, y, w, h };
  };

  const zoomBy = (factor: number, focusX?: number, focusY?: number) => {
    setVb((prev) => {
      const nextW = Math.max(90, Math.min(WORLD_SVG_W, prev.w * factor));
      const nextH = (nextW / WORLD_SVG_W) * WORLD_SVG_H;
      const fx = focusX ?? prev.x + prev.w / 2;
      const fy = focusY ?? prev.y + prev.h / 2;
      const ratioX = (fx - prev.x) / prev.w;
      const ratioY = (fy - prev.y) / prev.h;
      return clampVb({
        x: fx - ratioX * nextW,
        y: fy - ratioY * nextH,
        w: nextW,
        h: nextH,
      });
    });
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const fx = vb.x + ((e.clientX - rect.left) / rect.width) * vb.w;
    const fy = vb.y + ((e.clientY - rect.top) / rect.height) * vb.h;
    zoomBy(e.deltaY > 0 ? 1.18 : 0.84, fx, fy);
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest("[data-clickable='true']")) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, origVb: vb };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dx = ((e.clientX - dragRef.current.startX) / rect.width) * dragRef.current.origVb.w;
    const dy = ((e.clientY - dragRef.current.startY) / rect.height) * dragRef.current.origVb.h;
    setVb(
      clampVb({
        ...dragRef.current.origVb,
        x: dragRef.current.origVb.x - dx,
        y: dragRef.current.origVb.y - dy,
      })
    );
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const connectedMap = useMemo(() => {
    const m = new Map<string, { node: ConnectedCityNode; orderIndex: number }>();
    connectedCities.forEach((node, idx) => {
      m.set(node.city, { node, orderIndex: idx + 1 });
    });
    return m;
  }, [connectedCities]);

  // Set of unlocked country names (Korean or English) for 175-country scratch-map coloring
  const unlockedCountries = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const node of connectedCities) {
      const key = node.country.trim();
      if (!key) continue;
      const arr = map.get(key) ?? [];
      arr.push(node.city);
      map.set(key, arr);
    }
    return map;
  }, [connectedCities]);

  const spotsByCity = useMemo(() => {
    const m: Record<string, Spot[]> = {};
    for (const sp of allPlannedSpots) {
      if (!m[sp.city]) m[sp.city] = [];
      m[sp.city].push(sp);
    }
    return m;
  }, [allPlannedSpots]);

  // Dynamic real-world Mercator anchor for every available city
  const cityAnchors = useMemo(() => {
    const m = new Map<string, { x: number; y: number; lat: number; lng: number }>();
    for (const opt of availableCities) {
      const preset = CITY_COORDS[opt.city];
      const lng = preset?.lng ?? opt.lng;
      const lat = preset?.lat ?? opt.lat;
      const pt = projectWorldLngLat(lng, lat);
      m.set(opt.city, { ...pt, lat, lng });
    }
    return m;
  }, [availableCities]);

  const silhouettes = useMemo(() => {
    const m: Record<string, NormalizedCitySvg> = {};
    for (const opt of availableCities) {
      m[opt.city] = buildCenteredCitySvg(opt.city, 11, 8.5);
    }
    return m;
  }, [availableCities]);

  const invScale = vb.w / WORLD_SVG_W;

  // Spatial collision-culled list of unvisited city markers so the world map stays crisp and readable
  // instead of rendering 2,700 overlapping flags at once ("label soup").
  const visibleUnvisitedCities = useMemo(() => {
    const isGlobalOverview = vb.w > 620;
    const isContinentView = vb.w > 220 && vb.w <= 620;

    // Reserve screen space around planned (snapped-in) puzzle pieces first so unvisited labels never obscure them
    const occupied: { x: number; y: number }[] = [];
    for (const node of connectedCities) {
      const a = cityAnchors.get(node.city);
      if (a) occupied.push({ x: a.x, y: a.y });
    }

    const pad = vb.w * 0.05;
    const minDistSvg = (isGlobalOverview ? 62 : isContinentView ? 48 : 34) * invScale;
    const minDistSq = minDistSvg * minDistSvg;

    // Prioritize anchor hubs & capitals first, then remaining cities inside the current viewport
    const candidates = availableCities.filter((opt) => {
      if (connectedMap.has(opt.city)) return false;
      const a = cityAnchors.get(opt.city);
      if (!a) return false;
      if (
        a.x < vb.x - pad ||
        a.x > vb.x + vb.w + pad ||
        a.y < vb.y - pad ||
        a.y > vb.y + vb.h + pad
      ) {
        return false;
      }
      if (isGlobalOverview && !GLOBAL_ANCHOR_CITIES.has(opt.city)) {
        return false;
      }
      return true;
    });

    // Put anchor cities & cities with real OSM outlines first
    candidates.sort((a, b) => {
      const scoreA =
        (GLOBAL_ANCHOR_CITIES.has(a.city) ? 2 : 0) + (CITY_OUTLINES[a.city] ? 1 : 0);
      const scoreB =
        (GLOBAL_ANCHOR_CITIES.has(b.city) ? 2 : 0) + (CITY_OUTLINES[b.city] ? 1 : 0);
      return scoreB - scoreA;
    });

    const chosen: WorldCityOption[] = [];
    const maxLabels = isGlobalOverview ? 24 : isContinentView ? 32 : 48;
    for (const opt of candidates) {
      if (chosen.length >= maxLabels) break;
      const a = cityAnchors.get(opt.city);
      if (!a) continue;
      let collides = false;
      for (const prev of occupied) {
        const dx = a.x - prev.x;
        const dy = a.y - prev.y;
        // Horizontal labels are wider than tall, so check an elliptical spacing box
        if ((dx * dx) / 2.2 + dy * dy < minDistSq) {
          collides = true;
          break;
        }
      }
      if (!collides) {
        occupied.push({ x: a.x, y: a.y });
        chosen.push(opt);
      }
    }
    return chosen;
  }, [availableCities, connectedCities, connectedMap, cityAnchors, vb, invScale]);

  const unlockedCountryCount = unlockedCountries.size;
  const unlockedCityCount = connectedCities.length;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#b7e5f8]">
      {/* Clean Slim Header Bar */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-[#fffcf5]/95 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#6b4e3d]/40 bg-[#fde7a8] text-[#5a4236]">
            <Puzzle className="h-3.5 w-3.5" />
          </div>
          <h2 className="text-sm font-black text-[#5a4236]">세계지도</h2>
          <span className="rounded-full bg-[#fff2f6] px-2 py-0.5 text-[11px] font-extrabold text-[#f43f5e]">
            {unlockedCountryCount}/{WORLD_COUNTRIES.length}개국 · {unlockedCityCount}도시
          </span>
        </div>

        {/* Segmented Region Quick-Zoom */}
        <div className="inline-flex items-center rounded-full border border-[#6b4e3d]/20 bg-white/90 p-0.5">
          {REGION_PRESETS.map((preset) => {
            const active =
              Math.abs(vb.w - preset.vb.w) < 25 && Math.abs(vb.x - preset.vb.x) < 25;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setVb(preset.vb)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                  active
                    ? "bg-[#5a4236] text-white"
                    : "text-[#6b4e3d] hover:bg-[#fde7a8]/40"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenRouteBoard && (
            <button
              type="button"
              onClick={onOpenRouteBoard}
              className="inline-flex items-center gap-1 rounded-full bg-[#f43f5e] px-3 py-1 text-xs font-bold text-white shadow-xs transition hover:bg-rose-600"
            >
              <Route className="h-3.5 w-3.5" />
              연결 루트
            </button>
          )}
          <button
            type="button"
            onClick={onClosePuzzle}
            className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/30 bg-white px-3 py-1 text-xs font-bold text-[#5a4236] transition hover:bg-[#fff2f6]"
          >
            <MapIcon className="h-3.5 w-3.5 text-[#f43f5e]" />
            {activeCity} 지도
          </button>
        </div>
      </div>

      {/* Real 175-Country Scratch Map + Dynamic City Silhouette Pieces */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-2 sm:p-3">
        <svg
          ref={svgRef}
          viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-full w-full cursor-grab select-none rounded-3xl border-2 border-[#6b4e3d]/25 bg-[#b7e5f8] shadow-[0_10px_28px_rgba(65,112,140,0.18)] active:cursor-grabbing"
          role="img"
          aria-label="실제 세계 여행 퍼즐 지도"
        >
          <defs>
            <linearGradient id="realWorldOcean" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c9eefb" />
              <stop offset="55%" stopColor="#b7e5f8" />
              <stop offset="100%" stopColor="#a4dbf4" />
            </linearGradient>
            <filter id="realCityPop" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="2" stdDeviation="1.8" floodColor="#5a4236" floodOpacity="0.3" />
            </filter>
          </defs>

          {/* Pastel Ocean */}
          <rect x="0" y="0" width={WORLD_SVG_W} height={WORLD_SVG_H} fill="url(#realWorldOcean)" />

          {/* Subtle Atlas Grid */}
          <g
            stroke="#ffffff"
            strokeOpacity="0.42"
            strokeWidth={1 * invScale}
            strokeDasharray={`${5 * invScale} ${7 * invScale}`}
          >
            <line x1="0" y1="160" x2={WORLD_SVG_W} y2="160" />
            <line x1="0" y1="320" x2={WORLD_SVG_W} y2="320" />
            <line x1="0" y1="480" x2={WORLD_SVG_W} y2="480" />
            <line x1="300" y1="0" x2="300" y2={WORLD_SVG_H} />
            <line x1="600" y1="0" x2="600" y2={WORLD_SVG_H} />
            <line x1="900" y1="0" x2="900" y2={WORLD_SVG_H} />
          </g>

          {/* 175 Countries: Blank Cream for Unvisited, Vivid Chiikawa Pastel for Planned Countries */}
          <g strokeLinejoin="round">
            {WORLD_COUNTRIES.map((country) => {
              const plannedCitiesInCountry =
                unlockedCountries.get(country.nameKo) ?? unlockedCountries.get(country.name);
              const isColored = Boolean(plannedCitiesInCountry && plannedCitiesInCountry.length > 0);
              return (
                <path
                  key={country.iso}
                  d={country.d}
                  fill={isColored ? country.color : "#f5efe3"}
                  stroke={isColored ? "#6b4e3d" : "#c7b7a3"}
                  strokeWidth={(isColored ? 1.25 : 0.85) * invScale}
                  className={isColored ? "cursor-pointer transition-colors" : undefined}
                  onClick={() => {
                    if (plannedCitiesInCountry && plannedCitiesInCountry[0]) {
                      onSelectCity(plannedCitiesInCountry[0]);
                    }
                  }}
                >
                  <title>
                    {isColored
                      ? `${country.nameKo} · 계획된 도시: ${plannedCitiesInCountry!.join(", ")}`
                      : `${country.nameKo} (미방문)`}
                  </title>
                </path>
              );
            })}
          </g>

          {/* 1. EMPTY City-Shaped Recessed Holes (collision-culled for crisp overview; zoom in for more cities) */}
          {visibleUnvisitedCities.map((opt) => {
            const anchor = cityAnchors.get(opt.city);
            const sil = silhouettes[opt.city];
            if (!anchor || !sil) return null;
            const flag = COUNTRY_FLAGS[opt.country] ?? "📍";
            const labelDir = CITY_LABEL_DIRS[opt.city] ?? { dx: 0, dy: 12, anchor: "middle" };
            const pieceScale = Math.max(0.32, Math.min(0.85, Math.pow(invScale, 0.72)));

            return (
              <g
                key={`hole-${opt.city}`}
                data-clickable="true"
                transform={`translate(${anchor.x.toFixed(2)}, ${anchor.y.toFixed(2)})`}
                onClick={() => onSelectCity(opt.city)}
                className="cursor-pointer opacity-80 transition-opacity hover:opacity-100"
              >
                <g transform={`scale(${pieceScale.toFixed(3)})`}>
                  <path
                    d={sil.pathD}
                    fill="#cbe7f6"
                    fillOpacity="0.9"
                    stroke="#5c8fae"
                    strokeWidth={1.1}
                    strokeDasharray="2 1.6"
                    strokeLinejoin="round"
                  />
                </g>
                <text
                  x={labelDir.dx * invScale}
                  y={labelDir.dy * invScale}
                  textAnchor={labelDir.anchor}
                  fontSize={8 * invScale}
                  fontWeight="700"
                  fill="#4d748d"
                  stroke="#fffcf5"
                  strokeWidth={2.2 * invScale}
                  paintOrder="stroke"
                >
                  {flag} {opt.city}
                </text>
              </g>
            );
          })}

          {/* 2. SNAPPED-IN Real City Outline Pieces on Top of Colored Countries (clean fill only, no route arcs) */}
          {availableCities.map((opt, idx) => {
            const entry = connectedMap.get(opt.city);
            if (!entry) return null;
            const anchor = cityAnchors.get(opt.city);
            const sil = silhouettes[opt.city];
            if (!anchor || !sil) return null;

            const { node, orderIndex } = entry;
            const citySpots = spotsByCity[opt.city] ?? [];
            const flag = COUNTRY_FLAGS[opt.country] ?? "📍";
            const dayBadge =
              node.dayLabels.length > 0 ? node.dayLabels.join("·") : `Step ${orderIndex}`;
            const labelDir = CITY_LABEL_DIRS[opt.city] ?? { dx: 0, dy: 12, anchor: "middle" };
            const fillTint = CITY_FILL_TINTS[idx % CITY_FILL_TINTS.length];
            const pieceScale = Math.max(0.36, Math.min(0.95, Math.pow(invScale, 0.7)));
            const lx = labelDir.dx * invScale;
            const ly = labelDir.dy * invScale;

            return (
              <g
                key={`piece-${opt.city}`}
                data-clickable="true"
                transform={`translate(${anchor.x.toFixed(2)}, ${anchor.y.toFixed(2)})`}
                onClick={() => onSelectCity(opt.city)}
                className="cursor-pointer"
              >
                {/* Raised Real City Outline Piece */}
                <g transform={`scale(${pieceScale.toFixed(3)})`} filter="url(#realCityPop)">
                  <path
                    d={sil.pathD}
                    fill={fillTint}
                    stroke="#fde7a8"
                    strokeWidth={3.2}
                    strokeLinejoin="round"
                  />
                  <path
                    d={sil.pathD}
                    fill={fillTint}
                    stroke="#6b4e3d"
                    strokeWidth={1.3}
                    strokeLinejoin="round"
                  />

                  {/* Intra-City Dashed Route Connecting Planned Spots */}
                  {citySpots.length >= 2 && (
                    <polyline
                      fill="none"
                      stroke="#f43f5e"
                      strokeWidth={1.1}
                      strokeDasharray="1.8 1.5"
                      strokeLinecap="round"
                      points={citySpots
                        .map((sp) => {
                          const pt = sil.project(sp.lng, sp.lat);
                          return `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`;
                        })
                        .join(" ")}
                    />
                  )}

                  {/* Real Spot Pins Plotted Inside the City Silhouette */}
                  {citySpots.map((sp, sIdx) => {
                    const pt = sil.project(sp.lng, sp.lat);
                    return (
                      <g
                        key={sp.id}
                        data-clickable="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSpot(sp);
                        }}
                      >
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={2.1}
                          fill="#f43f5e"
                          stroke="#fffcf5"
                          strokeWidth={0.75}
                        />
                        <title>{`${sIdx + 1}. ${sp.title}`}</title>
                      </g>
                    );
                  })}
                </g>

                {/* Crisp Non-Overlapping City + Day Label */}
                <g transform={`translate(${lx.toFixed(2)}, ${ly.toFixed(2)})`}>
                  <text
                    x="0"
                    y="0"
                    textAnchor={labelDir.anchor}
                    fontSize={9.5 * invScale}
                    fontWeight="900"
                    fill="#5a4236"
                    stroke="#fffcf5"
                    strokeWidth={3.2 * invScale}
                    paintOrder="stroke"
                  >
                    {dayBadge} · {flag} {opt.city}
                    {citySpots.length > 0 ? ` (${citySpots.length})` : ""}
                  </text>
                </g>
              </g>
            );
          })}

        </svg>

        {/* Bottom-Right Zoom Controls */}
        <div className="absolute bottom-5 right-5 z-20 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => zoomBy(0.72)}
            aria-label="확대"
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.16)] transition hover:bg-[#fff2f6]"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.38)}
            aria-label="축소"
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.16)] transition hover:bg-[#fff2f6]"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

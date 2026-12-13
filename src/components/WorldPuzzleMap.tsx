"use client";

import { useMemo, useRef, useState } from "react";
import { Map as MapIcon, Minus, Plus, Puzzle } from "lucide-react";
import type { Spot } from "@/types";
import { CITY_OUTLINES } from "@/lib/cityOutlines";
import { CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import { estimateInterCityTravel, haversineMeters } from "@/lib/geo";
import { TRANSPORT_META, type TransportMode } from "@/lib/userState";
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
  { id: "world", label: "🌍 전체", vb: { x: 0, y: 0, w: WORLD_SVG_W, h: WORLD_SVG_H } },
  { id: "na", label: "🇺🇸 북미", vb: { x: 70, y: 110, w: 360, h: 240 } },
  { id: "eu", label: "🇪🇺 유럽", vb: { x: 420, y: 68, w: 260, h: 175 } },
  { id: "asia", label: "🌏 아시아", vb: { x: 840, y: 165, w: 335, h: 245 } },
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
  onCycleTransport: (city: string) => void;
  onClosePuzzle: () => void;
}

export default function WorldPuzzleMap({
  availableCities,
  connectedCities,
  allPlannedSpots,
  activeCity,
  onSelectCity,
  onSelectSpot,
  onCycleTransport,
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

  const routeArcs = useMemo(() => {
    const arcs: {
      key: string;
      d: string;
      midX: number;
      midY: number;
      screenDist: number;
      emoji: string;
      label: string;
      fromCity: string;
    }[] = [];

    for (let i = 0; i < connectedCities.length - 1; i++) {
      const a = connectedCities[i];
      const b = connectedCities[i + 1];
      const pA = cityAnchors.get(a.city);
      const pB = cityAnchors.get(b.city);
      if (!pA || !pB) continue;

      const x1 = pA.x;
      const y1 = pA.y;
      const x2 = pB.x;
      const y2 = pB.y;
      const mx = (x1 + x2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const bow = Math.min(dist * 0.24, 64);
      const cx = mx - (dy / dist) * bow * 0.35;
      const cy = Math.min(y1, y2) - Math.max(14, bow * 0.65);

      const rawKm = haversineMeters(pA, pB) / 1000;
      const mode: TransportMode = a.transportToNext ?? (rawKm > 900 ? "flight" : "train");
      const meta = TRANSPORT_META[mode];
      const travel = estimateInterCityTravel(pA, pB, meta.speedKmh, mode === "flight");

      const midX = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
      const midY = 0.25 * y1 + 0.5 * cy + 0.25 * y2;

      arcs.push({
        key: `${a.city}-${b.city}`,
        d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        midX,
        midY,
        screenDist: dist,
        emoji: meta.emoji,
        label: travel.km > 0 ? `${travel.km.toLocaleString()}km` : meta.label,
        fromCity: a.city,
      });
    }
    return arcs;
  }, [connectedCities, cityAnchors]);

  const unlockedCountryCount = unlockedCountries.size;
  const unlockedCityCount = connectedCities.length;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#b7e5f8]">
      {/* Top Storybook Puzzle Header + Region Quick Zoom */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-[#fffcf5]/95 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[#6b4e3d] bg-[#fde7a8] text-[#5a4236] shadow-[0_2px_0_rgba(107,78,61,0.18)]">
            <Puzzle className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black text-[#5a4236]">
                나의 세계 여행 퍼즐 지도
              </h2>
              <span className="rounded-full border border-[#6b4e3d]/25 bg-[#fff2f6] px-2 py-0.5 text-[11px] font-extrabold text-[#f43f5e]">
                {unlockedCountryCount} / {WORLD_COUNTRIES.length}개국 · {unlockedCityCount}개 도시
              </span>
            </div>
            <p className="hidden text-[11px] font-medium text-[#7b6152] sm:block">
              일정에 담긴 나라는 파스텔로 색칠되고, 그 위 정확한 위치에 도시 윤곽과 이동 경로가 채워집니다.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {REGION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setVb(preset.vb)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold transition ${
                Math.abs(vb.w - preset.vb.w) < 25 && Math.abs(vb.x - preset.vb.x) < 25
                  ? "border-[#6b4e3d] bg-[#fde7a8] text-[#5a4236]"
                  : "border-[#6b4e3d]/25 bg-white text-[#6b4e3d] hover:bg-[#fff2f6]"
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onClosePuzzle}
            className="ml-1 inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] px-3 py-1 text-xs font-extrabold text-[#5a4236] shadow-[0_2px_0_rgba(107,78,61,0.18)] transition hover:bg-[#fff2f6]"
          >
            <MapIcon className="h-3.5 w-3.5 text-[#f43f5e]" />
            {activeCity} 상세 지도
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

          {/* 1. EMPTY City-Shaped Recessed Holes at EXACT Real World Locations */}
          {availableCities.map((opt) => {
            if (connectedMap.has(opt.city)) return null;
            const anchor = cityAnchors.get(opt.city);
            const sil = silhouettes[opt.city];
            if (!anchor || !sil) return null;
            const flag = COUNTRY_FLAGS[opt.country] ?? "📍";
            const labelDir = CITY_LABEL_DIRS[opt.city] ?? { dx: 0, dy: 12, anchor: "middle" };
            const pieceScale = Math.max(0.32, Math.min(0.9, Math.pow(invScale, 0.72)));

            return (
              <g
                key={`hole-${opt.city}`}
                data-clickable="true"
                transform={`translate(${anchor.x.toFixed(2)}, ${anchor.y.toFixed(2)})`}
                onClick={() => onSelectCity(opt.city)}
                className="cursor-pointer"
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
                  fontSize={8.5 * invScale}
                  fontWeight="800"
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

          {/* 2. Curved Travel Route Arcs Connecting Planned Cities */}
          {routeArcs.map((arc) => (
            <g key={arc.key}>
              <path
                d={arc.d}
                fill="none"
                stroke="#fffcf5"
                strokeWidth={4 * invScale}
                strokeLinecap="round"
                opacity="0.92"
              />
              <path
                d={arc.d}
                fill="none"
                stroke="#f43f5e"
                strokeWidth={2 * invScale}
                strokeLinecap="round"
                strokeDasharray={`${5 * invScale} ${4 * invScale}`}
              />
            </g>
          ))}

          {/* 3. SNAPPED-IN Real City Outline Pieces on Top of Colored Countries */}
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

          {/* 4. Clickable Transport Badges on Route Arcs */}
          {routeArcs.map((arc) => {
            if (arc.screenDist < 55 * invScale) return null;
            return (
              <g
                key={`badge-${arc.key}`}
                data-clickable="true"
                transform={`translate(${arc.midX.toFixed(2)}, ${arc.midY.toFixed(2)})`}
                onClick={() => onCycleTransport(arc.fromCity)}
                className="cursor-pointer"
              >
                <rect
                  x={-31 * invScale}
                  y={-9.5 * invScale}
                  width={62 * invScale}
                  height={19 * invScale}
                  rx={9.5 * invScale}
                  fill="#fffcf5"
                  stroke="#f43f5e"
                  strokeWidth={1.5 * invScale}
                />
                <text
                  x="0"
                  y={3.2 * invScale}
                  textAnchor="middle"
                  fontSize={8.8 * invScale}
                  fontWeight="900"
                  fill="#5a4236"
                >
                  {arc.emoji} {arc.label}
                </text>
                <title>클릭해 이동 수단 변경</title>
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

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
  WORLD_COUNTRY_PATHS,
  WORLD_SVG_H,
  WORLD_SVG_W,
} from "@/lib/worldMapPaths";
import type { ConnectedCityNode } from "@/components/MapView";

interface RealWorldCityDef {
  city: string;
  country: string;
  fillTint: string;
  /** Visual width/height of the real city silhouette in 1200x640 world SVG units */
  w: number;
  h: number;
  /** Outward label offset (in world SVG units at 1x) so nearby European/Asian cities never overlap */
  labelDir: { dx: number; dy: number; anchor: "start" | "middle" | "end" };
}

const REAL_WORLD_CITIES: RealWorldCityDef[] = [
  {
    city: "뉴욕",
    country: "미국",
    fillTint: "#fff3f6",
    w: 12,
    h: 10,
    labelDir: { dx: 0, dy: 12, anchor: "middle" },
  },
  {
    city: "에든버러",
    country: "영국",
    fillTint: "#f2fbf4",
    w: 10,
    h: 8,
    labelDir: { dx: -8, dy: -6, anchor: "end" },
  },
  {
    city: "런던",
    country: "영국",
    fillTint: "#fffbeb",
    w: 11,
    h: 8,
    labelDir: { dx: -9, dy: 4, anchor: "end" },
  },
  {
    city: "파리",
    country: "프랑스",
    fillTint: "#f5f3ff",
    w: 10,
    h: 7,
    labelDir: { dx: 9, dy: 8, anchor: "start" },
  },
  {
    city: "방콕",
    country: "태국",
    fillTint: "#fff6ed",
    w: 11,
    h: 11,
    labelDir: { dx: 0, dy: 13, anchor: "middle" },
  },
  {
    city: "상하이",
    country: "중국",
    fillTint: "#fefce8",
    w: 12,
    h: 9,
    labelDir: { dx: -9, dy: 9, anchor: "end" },
  },
  {
    city: "서울",
    country: "대한민국",
    fillTint: "#fdf2f8",
    w: 10,
    h: 8,
    labelDir: { dx: 0, dy: -9, anchor: "middle" },
  },
  {
    city: "도쿄",
    country: "일본",
    fillTint: "#f0f9ff",
    w: 12,
    h: 8,
    labelDir: { dx: 10, dy: 4, anchor: "start" },
  },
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

function buildCenteredCitySvg(city: string, width: number, height: number): NormalizedCitySvg | null {
  const ring = CITY_OUTLINES[city];
  if (!ring || ring.length < 3) return null;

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
  connectedCities: ConnectedCityNode[];
  allPlannedSpots: Spot[];
  activeCity: string;
  onSelectCity: (city: string) => void;
  onSelectSpot: (spot: Spot) => void;
  onCycleTransport: (city: string) => void;
  onClosePuzzle: () => void;
}

export default function WorldPuzzleMap({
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

  const spotsByCity = useMemo(() => {
    const m: Record<string, Spot[]> = {};
    for (const sp of allPlannedSpots) {
      if (!m[sp.city]) m[sp.city] = [];
      m[sp.city].push(sp);
    }
    return m;
  }, [allPlannedSpots]);

  // Exact real world Mercator anchor for each city
  const cityAnchors = useMemo(() => {
    const m = new Map<string, { x: number; y: number }>();
    for (const def of REAL_WORLD_CITIES) {
      const c = CITY_COORDS[def.city];
      if (c) {
        m.set(def.city, projectWorldLngLat(c.lng, c.lat));
      }
    }
    return m;
  }, []);

  const silhouettes = useMemo(() => {
    const m: Record<string, NormalizedCitySvg | null> = {};
    for (const def of REAL_WORLD_CITIES) {
      m[def.city] = buildCenteredCitySvg(def.city, def.w, def.h);
    }
    return m;
  }, []);

  // Scale factor so strokes/labels remain crisp whether viewing whole world or zoomed into Europe/Asia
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

      const coordA = CITY_COORDS[a.city];
      const coordB = CITY_COORDS[b.city];
      const rawKm = coordA && coordB ? haversineMeters(coordA, coordB) / 1000 : 0;
      const mode: TransportMode = a.transportToNext ?? (rawKm > 900 ? "flight" : "train");
      const meta = TRANSPORT_META[mode];
      const travel =
        coordA && coordB
          ? estimateInterCityTravel(coordA, coordB, meta.speedKmh, mode === "flight")
          : { km: 0, label: "" };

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

  const unlockedCount = connectedCities.length;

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
                {unlockedCount} / {REAL_WORLD_CITIES.length} 도시 완성
              </span>
            </div>
            <p className="hidden text-[11px] font-medium text-[#7b6152] sm:block">
              실제 세계지도 위치에 도시 윤곽이 딱 맞게 채워집니다 · 휠로 확대/드래그 가능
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

      {/* Real Natural Earth Blank World Map Canvas */}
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
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#5a4236" floodOpacity="0.3" />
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

          {/* Real Natural Earth 110m Blank Pastel World Map Countries */}
          <g
            fill="#f5efe3"
            stroke="#c4b29e"
            strokeWidth={0.9 * invScale}
            strokeLinejoin="round"
          >
            {WORLD_COUNTRY_PATHS.map((d, idx) => (
              <path key={idx} d={d} />
            ))}
          </g>

          {/* 1. EMPTY City-Shaped Recessed Holes at EXACT Real World Locations */}
          {REAL_WORLD_CITIES.map((def) => {
            if (connectedMap.has(def.city)) return null;
            const anchor = cityAnchors.get(def.city);
            const sil = silhouettes[def.city];
            if (!anchor || !sil) return null;
            const flag = COUNTRY_FLAGS[def.country] ?? "📍";
            const pieceScale = Math.max(0.32, Math.min(0.9, Math.pow(invScale, 0.72)));

            return (
              <g
                key={`hole-${def.city}`}
                data-clickable="true"
                transform={`translate(${anchor.x.toFixed(2)}, ${anchor.y.toFixed(2)})`}
                onClick={() => onSelectCity(def.city)}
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
                  x={def.labelDir.dx * invScale}
                  y={def.labelDir.dy * invScale}
                  textAnchor={def.labelDir.anchor}
                  fontSize={8.5 * invScale}
                  fontWeight="800"
                  fill="#4d748d"
                  stroke="#fffcf5"
                  strokeWidth={2.2 * invScale}
                  paintOrder="stroke"
                >
                  {flag} {def.city}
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

          {/* 3. SNAPPED-IN Real City Outline Pieces at EXACT Real World Locations */}
          {REAL_WORLD_CITIES.map((def) => {
            const entry = connectedMap.get(def.city);
            if (!entry) return null;
            const anchor = cityAnchors.get(def.city);
            const sil = silhouettes[def.city];
            if (!anchor || !sil) return null;

            const { node, orderIndex } = entry;
            const citySpots = spotsByCity[def.city] ?? [];
            const flag = COUNTRY_FLAGS[def.country] ?? "📍";
            const dayBadge =
              node.dayLabels.length > 0 ? node.dayLabels.join("·") : `Step ${orderIndex}`;
            const pieceScale = Math.max(0.36, Math.min(0.95, Math.pow(invScale, 0.7)));
            const lx = def.labelDir.dx * invScale;
            const ly = def.labelDir.dy * invScale;

            return (
              <g
                key={`piece-${def.city}`}
                data-clickable="true"
                transform={`translate(${anchor.x.toFixed(2)}, ${anchor.y.toFixed(2)})`}
                onClick={() => onSelectCity(def.city)}
                className="cursor-pointer"
              >
                {/* Raised Real City Outline Piece */}
                <g transform={`scale(${pieceScale.toFixed(3)})`} filter="url(#realCityPop)">
                  <path
                    d={sil.pathD}
                    fill={def.fillTint}
                    stroke="#fde7a8"
                    strokeWidth={3.2}
                    strokeLinejoin="round"
                  />
                  <path
                    d={sil.pathD}
                    fill={def.fillTint}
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

                {/* Crisp Non-Overlapping City + Day Label Pill */}
                <g transform={`translate(${lx.toFixed(2)}, ${ly.toFixed(2)})`}>
                  <text
                    x="0"
                    y="0"
                    textAnchor={def.labelDir.anchor}
                    fontSize={9.5 * invScale}
                    fontWeight="900"
                    fill="#5a4236"
                    stroke="#fffcf5"
                    strokeWidth={3.2 * invScale}
                    paintOrder="stroke"
                  >
                    {dayBadge} · {flag} {def.city}
                    {citySpots.length > 0 ? ` (${citySpots.length})` : ""}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 4. Clickable Transport Badges on Route Arcs (shown when arc has room) */}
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

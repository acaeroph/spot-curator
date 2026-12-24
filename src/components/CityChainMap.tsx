"use client";

import { useMemo, useRef, useState } from "react";
import { Compass, Image as ImageIcon, Map as MapIcon, Minus, Plus, Puzzle, Route } from "lucide-react";
import type { Spot } from "@/types";
import { CITY_OUTLINES } from "@/lib/cityOutlines";
import { CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import { estimateInterCityTravel, haversineMeters } from "@/lib/geo";
import { TRANSPORT_META, type TransportMode } from "@/lib/userState";
import type { ConnectedCityNode } from "@/components/MapView";

const CITY_ISLAND_W = 132;
const CITY_ISLAND_H = 88;
const MIN_CITY_GAP = 205;

function toMercatorDeg(lng: number, lat: number): { x: number; y: number } {
  const clamped = Math.max(-80, Math.min(80, lat));
  const r = (clamped * Math.PI) / 180;
  return {
    x: lng,
    y: -(Math.log(Math.tan(Math.PI / 4 + r / 2)) * 180) / Math.PI,
  };
}

const ISLAND_TINTS = [
  "#fffaf2",
  "#fff5f7",
  "#f3fcf5",
  "#f6f3ff",
  "#fff8ed",
  "#fefce8",
  "#fdf2f8",
  "#f0f9ff",
];

interface NormalizedIslandSvg {
  pathD: string;
  project: (lng: number, lat: number) => { x: number; y: number };
}

function buildCityIslandSvg(city: string, width = CITY_ISLAND_W, height = CITY_ISLAND_H): NormalizedIslandSvg {
  const ring = CITY_OUTLINES[city];
  if (!ring || ring.length < 3) {
    const rx = width * 0.42;
    const ry = height * 0.42;
    return {
      pathD: `M ${-rx},0 C ${-rx},${-ry} ${rx},${-ry} ${rx},0 C ${rx},${ry} ${-rx},${ry} ${-rx},0 Z`,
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
    return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return {
    pathD: `${parts.join(" ")} Z`,
    project,
  };
}

function formatCompactDayBadge(dayLabels: string[], orderIndex: number): string {
  if (dayLabels.length === 0) return `D${orderIndex}`;
  const nums = dayLabels
    .map((lbl) => {
      const m = lbl.match(/(\d+)/);
      return m ? Number(m[1]) : NaN;
    })
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  if (nums.length === 0) return `D${orderIndex}`;
  const uniq = Array.from(new Set(nums));
  if (uniq.length === 1) return `D${uniq[0]}`;
  const isContiguous = uniq.every((n, i) => i === 0 || n === uniq[i - 1] + 1);
  if (isContiguous) return `D${uniq[0]}-${uniq[uniq.length - 1]}`;
  return uniq.length <= 2 ? `D${uniq.join("·")}` : `D${uniq[0]}+${uniq.length - 1}`;
}

function deoverlapMiniPins(pts: { x: number; y: number }[], minDist = 13): { x: number; y: number }[] {
  const out = pts.map((p) => ({ x: p.x, y: p.y }));
  for (let iter = 0; iter < 14; iter++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const dx = out[j].x - out[i].x;
        const dy = out[j].y - out[i].y;
        const d = Math.hypot(dx, dy);
        if (d < minDist) {
          const angle = d > 0.01 ? Math.atan2(dy, dx) : (j * Math.PI * 2) / Math.max(out.length, 3);
          const push = (minDist - d) * 0.55;
          out[i].x -= Math.cos(angle) * push;
          out[i].y -= Math.sin(angle) * push;
          out[j].x += Math.cos(angle) * push;
          out[j].y += Math.sin(angle) * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return out;
}

interface PositionedCity {
  node: ConnectedCityNode;
  orderIndex: number;
  x: number;
  y: number;
  lat: number;
  lng: number;
}

/**
 * Places planned cities close together while strictly preserving their real
 * compass directions (North=up, South=down, West=left, East=right) and avoiding overlap,
 * regardless of whether cities are 300km or 10,000km apart in real life.
 */
function computeRelativeDirectionLayout(
  cities: ConnectedCityNode[],
  spotsByCity: Record<string, Spot[]>
): { items: PositionedCity[]; bounds: { minX: number; minY: number; width: number; height: number } } {
  const n = cities.length;
  if (n === 0) {
    return { items: [], bounds: { minX: -400, minY: -260, width: 800, height: 520 } };
  }

  const geo = cities.map((c) => {
    const preset = CITY_COORDS[c.city];
    if (preset) return { lat: preset.lat, lng: preset.lng };
    const list = spotsByCity[c.city] ?? [];
    if (list.length > 0) {
      return {
        lat: list.reduce((s, p) => s + p.lat, 0) / list.length,
        lng: list.reduce((s, p) => s + p.lng, 0) / list.length,
      };
    }
    return { lat: 0, lng: 0 };
  });

  if (n === 1) {
    return {
      items: [{ node: cities[0], orderIndex: 1, x: 0, y: 0, lat: geo[0].lat, lng: geo[0].lng }],
      bounds: { minX: -280, minY: -200, width: 560, height: 400 },
    };
  }

  // Exact-bearing log-compressed Mercator placement:
  // Preserves true compass direction & relative position between every city pair
  // while compressing huge ocean distances (e.g. 5,800km) to cozy neighboring spacing.
  const merc = geo.map((g) => toMercatorDeg(g.lng, g.lat));
  const pos = Array.from({ length: n }, () => ({ x: 0, y: 0 }));

  for (let i = 0; i < n; i++) {
    let sx = 0;
    let sy = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const rx = merc[i].x - merc[j].x;
      const ry = merc[i].y - merc[j].y;
      const r = Math.hypot(rx, ry) || 1e-6;
      const ux = rx / r;
      const uy = ry / r;
      const targetDist = 195 + 38 * Math.log(1 + r / 6);
      sx += ux * targetDist;
      sy += uy * targetDist;
    }
    pos[i] = { x: sx / n, y: sy / n };
  }

  // Resolve any close pairs along their exact real Mercator bearing so bearings stay true & zero overlap
  for (let iter = 0; iter < 60; iter++) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pos[j].x - pos[i].x;
        const dy = pos[j].y - pos[i].y;
        const d = Math.hypot(dx, dy);
        if (d < MIN_CITY_GAP) {
          const rx = merc[j].x - merc[i].x;
          const ry = merc[j].y - merc[i].y;
          const r = Math.hypot(rx, ry) || 1;
          const ux = rx / r;
          const uy = ry / r;
          const push = (MIN_CITY_GAP - d) * 0.5;
          pos[i].x -= ux * push;
          pos[i].y -= uy * push;
          pos[j].x += ux * push;
          pos[j].y += uy * push;
        }
      }
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pos) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const padX = 115;
  const padY = 95;
  const width = Math.max(540, maxX - minX + padX * 2);
  const height = Math.max(380, maxY - minY + padY * 2);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  return {
    items: cities.map((node, i) => ({
      node,
      orderIndex: i + 1,
      x: pos[i].x,
      y: pos[i].y,
      lat: geo[i].lat,
      lng: geo[i].lng,
    })),
    bounds: {
      minX: cx - width / 2,
      minY: cy - height / 2,
      width,
      height,
    },
  };
}

interface CityChainMapProps {
  connectedCities: ConnectedCityNode[];
  allPlannedSpots: Spot[];
  activeCity: string;
  onSelectCity: (city: string) => void;
  onSelectSpot: (spot: Spot) => void;
  onCycleTransport: (city: string) => void;
  onOpenDayRoute?: () => void;
  onOpenWorldMap?: () => void;
  onOpenDetailMap?: () => void;
  onOpenPostcard?: () => void;
}

export default function CityChainMap({
  connectedCities,
  allPlannedSpots,
  activeCity,
  onSelectCity,
  onSelectSpot,
  onCycleTransport,
  onOpenDayRoute,
  onOpenWorldMap,
  onOpenDetailMap,
  onOpenPostcard,
}: CityChainMapProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origPan: { x: number; y: number } } | null>(
    null
  );
  const svgRef = useRef<SVGSVGElement | null>(null);

  const spotsByCity = useMemo(() => {
    const m: Record<string, Spot[]> = {};
    for (const sp of allPlannedSpots) {
      if (!m[sp.city]) m[sp.city] = [];
      m[sp.city].push(sp);
    }
    return m;
  }, [allPlannedSpots]);

  const layout = useMemo(
    () => computeRelativeDirectionLayout(connectedCities, spotsByCity),
    [connectedCities, spotsByCity]
  );

  const islands = useMemo(() => {
    const m: Record<string, NormalizedIslandSvg> = {};
    for (const item of layout.items) {
      m[item.node.city] = buildCityIslandSvg(item.node.city);
    }
    return m;
  }, [layout.items]);

  const legs = useMemo(() => {
    const list: {
      key: string;
      d: string;
      midX: number;
      midY: number;
      emoji: string;
      shortLabel: string;
      fullLabel: string;
      totalMins: number;
      fromCity: string;
    }[] = [];

    for (let i = 0; i < layout.items.length - 1; i++) {
      const a = layout.items[i];
      const b = layout.items[i + 1];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bow = Math.min(dist * 0.14, 28);
      const cx = mx - (dy / dist) * bow;
      const cy = my + (dx / dist) * bow;

      const rawKm = haversineMeters(a, b) / 1000;
      const mode: TransportMode = a.node.transportToNext ?? (rawKm > 900 ? "flight" : "train");
      const meta = TRANSPORT_META[mode];
      const travel = estimateInterCityTravel(a, b, meta.speedKmh, mode === "flight");

      const midX = 0.25 * a.x + 0.5 * cx + 0.25 * b.x;
      const midY = 0.25 * a.y + 0.5 * cy + 0.25 * b.y;

      list.push({
        key: `${a.node.city}-${b.node.city}`,
        d: `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
        midX,
        midY,
        emoji: meta.emoji,
        shortLabel: travel.timeLabel,
        fullLabel: `${meta.label} · ${travel.label}`,
        totalMins: travel.totalMins,
        fromCity: a.node.city,
      });
    }
    return list;
  }, [layout.items]);

  const totalTripTimeLabel = useMemo(() => {
    const mins = legs.reduce((sum, l) => sum + l.totalMins, 0);
    if (mins <= 0) return "";
    const rounded = mins >= 120 ? Math.round(mins / 30) * 30 : Math.round(mins / 10) * 10;
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    if (h > 0) return m > 0 ? `총 약 ${h}시간 ${m}분` : `총 약 ${h}시간`;
    return `총 약 ${Math.max(10, m)}분`;
  }, [legs]);

  const vbW = layout.bounds.width / zoom;
  const vbH = layout.bounds.height / zoom;
  const vbX = layout.bounds.minX + (layout.bounds.width - vbW) / 2 - pan.x;
  const vbY = layout.bounds.minY + (layout.bounds.height - vbH) / 2 - pan.y;

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.65, Math.min(2.6, z * (e.deltaY > 0 ? 0.9 : 1.12))));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest("[data-clickable='true']")) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, origPan: pan };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dx = ((e.clientX - dragRef.current.startX) / rect.width) * vbW;
    const dy = ((e.clientY - dragRef.current.startY) / rect.height) * vbH;
    setPan({
      x: dragRef.current.origPan.x + dx,
      y: dragRef.current.origPan.y + dy,
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#b7e5f8]">
      {/* Clean Slim Header Bar */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-[#fffcf5]/95 px-4 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#6b4e3d]/40 bg-[#fff2f6] text-[#f43f5e]">
            <Route className="h-3.5 w-3.5" />
          </div>
          <h2 className="text-sm font-black text-[#5a4236]">도시 연결 루트</h2>
          <span className="rounded-full bg-[#fde7a8]/70 px-2 py-0.5 text-[11px] font-extrabold text-[#5a4236]">
            {connectedCities.length}개 도시
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenPostcard && connectedCities.length > 0 && (
            <button
              type="button"
              onClick={onOpenPostcard}
              className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/30 bg-[#f0fdf4] px-3 py-1 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              엽서 저장
            </button>
          )}
          {onOpenDayRoute && (
            <button
              type="button"
              onClick={onOpenDayRoute}
              className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/30 bg-[#fff2f6] px-3 py-1 text-xs font-bold text-[#be123c] transition hover:bg-rose-100"
            >
              <Route className="h-3.5 w-3.5" />
              하루 동선
            </button>
          )}
          {onOpenWorldMap && (
            <button
              type="button"
              onClick={onOpenWorldMap}
              className="inline-flex items-center gap-1 rounded-full bg-[#fde7a8] px-3 py-1 text-xs font-bold text-[#5a4236] transition hover:bg-amber-200"
            >
              <Puzzle className="h-3.5 w-3.5" />
              세계지도
            </button>
          )}
          {onOpenDetailMap && (
            <button
              type="button"
              onClick={onOpenDetailMap}
              className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/30 bg-white px-3 py-1 text-xs font-bold text-[#5a4236] transition hover:bg-[#fff2f6]"
            >
              <MapIcon className="h-3.5 w-3.5 text-[#f43f5e]" />
              {activeCity} 지도
            </button>
          )}
        </div>
      </div>

      {/* Main Relative-Direction Connected Cities Canvas */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-2 sm:p-3">
        {connectedCities.length === 0 ? (
          <div className="flex max-w-sm flex-col items-center rounded-3xl border-2 border-dashed border-[#6b4e3d]/35 bg-[#fffcf5]/90 p-8 text-center shadow-sm">
            <Compass className="h-10 w-10 text-[#f43f5e]" />
            <p className="mt-3 text-sm font-black text-[#5a4236]">
              아직 연결된 여행 도시가 없습니다
            </p>
            <p className="mt-1 text-xs font-medium text-[#7b6152]">
              일정에 런던·에든버러·파리·뉴욕 등 도시 스팟을 담으면, 동서남북 방향에 맞춰 도시 섬들이 가까이 이어집니다.
            </p>
            {onOpenDetailMap && (
              <button
                type="button"
                onClick={onOpenDetailMap}
                className="mt-4 rounded-full border-2 border-[#6b4e3d] bg-[#f43f5e] px-4 py-1.5 text-xs font-extrabold text-white shadow-[0_2px_0_rgba(107,78,61,0.2)] transition hover:bg-rose-600"
              >
                스팟 보러 가기
              </button>
            )}
          </div>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`${vbX.toFixed(1)} ${vbY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`}
            onWheel={handleWheel}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="h-full w-full cursor-grab select-none rounded-3xl border-2 border-[#6b4e3d]/25 bg-gradient-to-br from-[#c9eefb] via-[#b7e5f8] to-[#a7dcf5] shadow-[0_10px_28px_rgba(65,112,140,0.18)] active:cursor-grabbing"
            role="img"
            aria-label="도시 연결 루트 보드"
          >
            <defs>
              <filter id="chainIslandShadow" x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow dx="0" dy="6" stdDeviation="4.5" floodColor="#5a4236" floodOpacity="0.24" />
              </filter>
              <marker
                id="chainArrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#f43f5e" />
              </marker>
            </defs>

            {/* 1. Curved Route Connectors Between Consecutive Trip Cities */}
            {legs.map((leg) => (
              <g key={leg.key}>
                <path
                  d={leg.d}
                  fill="none"
                  stroke="#fffcf5"
                  strokeWidth="6"
                  strokeLinecap="round"
                  opacity="0.92"
                />
                <path
                  d={leg.d}
                  fill="none"
                  stroke="#f43f5e"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeDasharray="6 5"
                  markerEnd="url(#chainArrow)"
                />
              </g>
            ))}

            {/* 2. Compact Real City Island Pieces Placed by Exact Relative Compass Direction */}
            {layout.items.map((item, idx) => {
              const { node, orderIndex, x, y } = item;
              const island = islands[node.city];
              const citySpots = spotsByCity[node.city] ?? [];
              const flag = COUNTRY_FLAGS[node.country] ?? "📍";
              const dayBadge = formatCompactDayBadge(node.dayLabels, orderIndex);
              const fillTint = ISLAND_TINTS[idx % ISLAND_TINTS.length];
              const projectedPins = deoverlapMiniPins(
                citySpots.map((sp) => island.project(sp.lng, sp.lat))
              );
              const cityLabelText = `${flag} ${node.city}${citySpots.length > 0 ? ` (${citySpots.length})` : ""}`;
              const badgeW = Math.max(28, dayBadge.length * 6.5 + 12);
              const pillW = Math.max(122, badgeW + cityLabelText.length * 8.2 + 22);
              const pillLeft = -pillW / 2;

              return (
                <g
                  key={node.city}
                  data-clickable="true"
                  transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
                  onClick={() => onSelectCity(node.city)}
                  className="cursor-pointer"
                >
                  {/* Soft White Water Ripple Ring Around Island */}
                  <g transform="scale(1.06)">
                    <path
                      d={island.pathD}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2"
                      strokeOpacity="0.72"
                      strokeDasharray="4 5"
                      strokeLinejoin="round"
                    />
                  </g>

                  {/* Raised Real City Island (Sand Coast + Cocoa Border + Pastel Land) */}
                  <g filter="url(#chainIslandShadow)">
                    <path
                      d={island.pathD}
                      fill={fillTint}
                      stroke="#fde7a8"
                      strokeWidth="8"
                      strokeLinejoin="round"
                    />
                    <path
                      d={island.pathD}
                      fill={fillTint}
                      stroke="#6b4e3d"
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                    />
                  </g>

                  {/* Intra-City Dashed Route Connecting Spots Inside the Island */}
                  {projectedPins.length >= 2 && (
                    <polyline
                      fill="none"
                      stroke="#f43f5e"
                      strokeWidth="2"
                      strokeDasharray="3.5 2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={projectedPins
                        .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
                        .join(" ")}
                    />
                  )}

                  {/* Planned Spot Numbered Pins Inside the City Island */}
                  {citySpots.map((sp, sIdx) => {
                    const pt = projectedPins[sIdx];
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
                          r="6.5"
                          fill="#f43f5e"
                          stroke="#fffcf5"
                          strokeWidth="1.6"
                        />
                        <text
                          x={pt.x}
                          y={pt.y + 2.6}
                          textAnchor="middle"
                          fontSize="7.8"
                          fontWeight="900"
                          fill="#ffffff"
                        >
                          {sIdx + 1}
                        </text>
                        <title>{`${sIdx + 1}. ${sp.title}${sp.district ? ` (${sp.district})` : ""}`}</title>
                      </g>
                    );
                  })}

                  {/* Clean Single Compact Pill Below Island: Consistent Day Range + City */}
                  <g transform={`translate(0, ${Math.round(CITY_ISLAND_H / 2) + 16})`}>
                    <rect
                      x={pillLeft.toFixed(1)}
                      y="-11.5"
                      width={pillW.toFixed(1)}
                      height="23"
                      rx="11.5"
                      fill="#fffcf5"
                      stroke="#6b4e3d"
                      strokeWidth="2"
                    />
                    <rect
                      x={(pillLeft + 4).toFixed(1)}
                      y="-8.5"
                      width={badgeW.toFixed(1)}
                      height="17"
                      rx="8.5"
                      fill="#f43f5e"
                    />
                    <text
                      x={(pillLeft + 4 + badgeW / 2).toFixed(1)}
                      y="2.8"
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="900"
                      fill="#ffffff"
                    >
                      {dayBadge}
                    </text>
                    <text
                      x={(pillLeft + 4 + badgeW + 6).toFixed(1)}
                      y="3.5"
                      textAnchor="start"
                      fontSize="10.8"
                      fontWeight="900"
                      fill="#5a4236"
                    >
                      {cityLabelText}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* 3. Compact Clickable Approximate-Time & Transport Badges on Connecting Curves */}
            {legs.map((leg) => {
              const pillW = Math.max(76, leg.shortLabel.length * 8.5 + 32);
              return (
                <g
                  key={`pill-${leg.key}`}
                  data-clickable="true"
                  transform={`translate(${leg.midX.toFixed(1)}, ${leg.midY.toFixed(1)})`}
                  onClick={() => onCycleTransport(leg.fromCity)}
                  className="cursor-pointer"
                  filter="url(#chainIslandShadow)"
                >
                  <rect
                    x={(-pillW / 2).toFixed(1)}
                    y="-11"
                    width={pillW.toFixed(1)}
                    height="22"
                    rx="11"
                    fill="#fffcf5"
                    stroke="#f43f5e"
                    strokeWidth="1.8"
                  />
                  <text
                    x="0"
                    y="3.6"
                    textAnchor="middle"
                    fontSize="9.6"
                    fontWeight="900"
                    fill="#5a4236"
                  >
                    {leg.emoji} {leg.shortLabel}
                  </text>
                  <title>{`${leg.fullLabel} (클릭해 이동 수단 변경)`}</title>
                </g>
              );
            })}
          </svg>
        )}

        {/* Compact Top Sequence Strip Inside Canvas */}
        {connectedCities.length >= 2 && (
          <div className="absolute left-1/2 top-4 z-20 flex max-w-[92%] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-full border-2 border-[#6b4e3d]/70 bg-[#fffcf5]/95 px-3 py-1 text-[11px] font-extrabold text-[#5a4236] shadow-sm backdrop-blur">
            {connectedCities.map((c, idx) => (
              <span key={c.city} className="inline-flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelectCity(c.city)}
                  className="hover:text-[#f43f5e]"
                >
                  {COUNTRY_FLAGS[c.country] ?? "📍"} {c.city}
                </button>
                {idx < connectedCities.length - 1 && (
                  <span className="text-[#f43f5e]">→</span>
                )}
              </span>
            ))}
            {totalTripTimeLabel && (
              <span className="ml-1.5 shrink-0 rounded-full bg-[#fff2f6] px-2 py-0.5 text-[10px] font-black text-[#f43f5e]">
                {totalTripTimeLabel}
              </span>
            )}
          </div>
        )}

        {/* Compass Direction Badge (Bottom-Left) */}
        <div className="pointer-events-none absolute bottom-5 left-5 z-20 flex items-center gap-2 rounded-full border-2 border-[#6b4e3d]/70 bg-[#fffcf5]/95 px-3 py-1.5 text-[11px] font-extrabold text-[#5a4236] shadow-sm">
          <Compass className="h-4 w-4 text-[#f43f5e]" />
          <span>북 ↑ · 실제 방향 기준 근접 배치</span>
        </div>

        {/* Zoom Controls (Bottom-Right) */}
        {connectedCities.length > 0 && (
          <div className="absolute bottom-5 right-5 z-20 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.6, z * 1.25))}
              aria-label="확대"
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.16)] transition hover:bg-[#fff2f6]"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, z * 0.8))}
              aria-label="축소"
              className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.16)] transition hover:bg-[#fff2f6]"
            >
              <Minus className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

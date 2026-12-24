"use client";

import { useMemo, useRef, useState } from "react";
import { Compass, Image as ImageIcon, Map as MapIcon, Minus, Plus, Puzzle, Route } from "lucide-react";
import type { Spot } from "@/types";
import { CATEGORY_META } from "@/lib/constants";
import { estimateWalkMinutes, haversineMeters } from "@/lib/geo";
import { getLondonSpriteKey, LONDON_SPRITE_META } from "@/lib/londonSprites";
import { TIME_SLOT_META, type DayPlan } from "@/lib/userState";

interface DayRouteBoardProps {
  tripName: string;
  days: DayPlan[];
  activeDayId: string;
  allSpotsById: Record<string, Spot>;
  activeCity: string;
  onSelectDay: (dayId: string) => void;
  onSelectSpot: (spot: Spot) => void;
  onOpenCityRoute?: () => void;
  onOpenWorldMap?: () => void;
  onOpenDetailMap?: () => void;
  onOpenPostcard?: () => void;
}

interface PlacedSpot {
  spot: Spot;
  orderIndex: number;
  x: number;
  y: number;
}

const MIN_SPOT_GAP = 220;

function toMercatorMeters(lat: number, lng: number): { mx: number; my: number } {
  const clamped = Math.max(-80, Math.min(80, lat));
  const rad = (clamped * Math.PI) / 180;
  const R = 6378137;
  return {
    mx: R * ((lng * Math.PI) / 180),
    my: -R * Math.log(Math.tan(Math.PI / 4 + rad / 2)),
  };
}

/**
 * Exact-bearing log-compressed Mercator placement for spots within a single Day.
 * Preserves true compass direction (North up) between stops while keeping them compact & overlap-free.
 */
function computeSpotChainLayout(spots: Spot[]): {
  items: PlacedSpot[];
  bounds: { minX: number; minY: number; width: number; height: number };
} {
  if (spots.length === 0) {
    return { items: [], bounds: { minX: -260, minY: -180, width: 520, height: 360 } };
  }
  if (spots.length === 1) {
    return {
      items: [{ spot: spots[0], orderIndex: 1, x: 0, y: 0 }],
      bounds: { minX: -220, minY: -150, width: 440, height: 300 },
    };
  }

  const raw = spots.map((s) => toMercatorMeters(s.lat, s.lng));
  const placed: { x: number; y: number }[] = [{ x: 0, y: 0 }];

  for (let i = 1; i < spots.length; i++) {
    const dx = raw[i].mx - raw[i - 1].mx;
    const dy = raw[i].my - raw[i - 1].my;
    const distM = Math.hypot(dx, dy);
    const angle = distM > 1 ? Math.atan2(dy, dx) : (i * Math.PI) / 3;
    const stepDist = 205 + 26 * Math.log(1 + distM / 500);
    placed.push({
      x: placed[i - 1].x + Math.cos(angle) * stepDist,
      y: placed[i - 1].y + Math.sin(angle) * stepDist,
    });
  }

  // Gentle de-overlap while preserving relative bearings
  for (let iter = 0; iter < 50; iter++) {
    let moved = false;
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const dx = placed[j].x - placed[i].x;
        const dy = placed[j].y - placed[i].y;
        const d = Math.hypot(dx, dy);
        if (d < MIN_SPOT_GAP) {
          const push = (MIN_SPOT_GAP - d) * 0.52;
          const nx = d > 0.01 ? dx / d : Math.cos(j);
          const ny = d > 0.01 ? dy / d : Math.sin(j);
          placed[i].x -= nx * push;
          placed[i].y -= ny * push;
          placed[j].x += nx * push;
          placed[j].y += ny * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  const items: PlacedSpot[] = spots.map((spot, idx) => ({
    spot,
    orderIndex: idx + 1,
    x: placed[idx].x,
    y: placed[idx].y,
  }));

  const xs = items.map((it) => it.x);
  const ys = items.map((it) => it.y);
  const minX = Math.min(...xs) - 135;
  const maxX = Math.max(...xs) + 135;
  const minY = Math.min(...ys) - 125;
  const maxY = Math.max(...ys) + 125;

  return {
    items,
    bounds: {
      minX,
      minY,
      width: Math.max(460, maxX - minX),
      height: Math.max(320, maxY - minY),
    },
  };
}

function formatLegTravel(meters: number): { emoji: string; shortLabel: string; fullLabel: string; mins: number } {
  const walkMins = estimateWalkMinutes(meters);
  if (meters <= 1800) {
    const rounded = walkMins >= 30 ? Math.round(walkMins / 5) * 5 : Math.max(3, walkMins);
    return {
      emoji: "🚶",
      shortLabel: `약 ${rounded}분`,
      fullLabel: `도보 약 ${rounded}분 (${Math.round(meters)}m)`,
      mins: rounded,
    };
  }
  const transitMins = Math.max(10, Math.round((meters / 1000 / 24) * 60 + 8));
  const rounded = Math.round(transitMins / 5) * 5;
  return {
    emoji: "🚇",
    shortLabel: `약 ${rounded}분`,
    fullLabel: `대중교통 약 ${rounded}분 (${(meters / 1000).toFixed(1)}km)`,
    mins: rounded,
  };
}

export default function DayRouteBoard({
  tripName,
  days,
  activeDayId,
  allSpotsById,
  activeCity,
  onSelectDay,
  onSelectSpot,
  onOpenCityRoute,
  onOpenWorldMap,
  onOpenDetailMap,
  onOpenPostcard,
}: DayRouteBoardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origPan: { x: number; y: number };
  } | null>(null);

  const activeDay = useMemo(
    () => days.find((d) => d.id === activeDayId) ?? days[0],
    [days, activeDayId]
  );

  const daySpots = useMemo(() => {
    if (!activeDay) return [];
    return activeDay.spotIds
      .map((id) => allSpotsById[id])
      .filter((s): s is Spot => Boolean(s));
  }, [activeDay, allSpotsById]);

  const layout = useMemo(() => computeSpotChainLayout(daySpots), [daySpots]);

  const legs = useMemo(() => {
    const list: {
      key: string;
      d: string;
      midX: number;
      midY: number;
      emoji: string;
      shortLabel: string;
      fullLabel: string;
      mins: number;
    }[] = [];

    for (let i = 0; i < layout.items.length - 1; i++) {
      const a = layout.items[i];
      const b = layout.items[i + 1];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bow = Math.min(dist * 0.14, 24);
      const cx = mx - (dy / dist) * bow;
      const cy = my + (dx / dist) * bow;

      const meters = haversineMeters(a.spot, b.spot);
      const travel = formatLegTravel(meters);

      list.push({
        key: `${a.spot.id}-${b.spot.id}`,
        d: `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
        midX: 0.25 * a.x + 0.5 * cx + 0.25 * b.x,
        midY: 0.25 * a.y + 0.5 * cy + 0.25 * b.y,
        emoji: travel.emoji,
        shortLabel: travel.shortLabel,
        fullLabel: travel.fullLabel,
        mins: travel.mins,
      });
    }
    return list;
  }, [layout.items]);

  const totalMins = useMemo(() => legs.reduce((sum, l) => sum + l.mins, 0), [legs]);

  const vbW = layout.bounds.width / zoom;
  const vbH = layout.bounds.height / zoom;
  const vbX = layout.bounds.minX + (layout.bounds.width - vbW) / 2 - pan.x;
  const vbY = layout.bounds.minY + (layout.bounds.height - vbH) / 2 - pan.y;

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.88 : 1.14;
    setZoom((z) => Math.max(0.65, Math.min(2.6, z * factor)));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest("[data-clickable='true']")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, origPan: pan };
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
          <h2 className="text-sm font-black text-[#5a4236]">
            {tripName} · 하루 동선
          </h2>

          {/* Day Switcher Pills */}
          <div className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/20 bg-white/90 p-0.5">
            {days.map((d) => {
              const active = d.id === activeDay?.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    onSelectDay(d.id);
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                    active
                      ? "bg-[#f43f5e] text-white"
                      : "text-[#6b4e3d] hover:bg-[#fff2f6]"
                  }`}
                >
                  {d.label}
                  {d.spotIds.length > 0 && ` (${d.spotIds.length})`}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenPostcard && daySpots.length > 0 && (
            <button
              type="button"
              onClick={onOpenPostcard}
              className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/30 bg-[#f0fdf4] px-3 py-1 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              엽서 저장
            </button>
          )}
          {onOpenCityRoute && (
            <button
              type="button"
              onClick={onOpenCityRoute}
              className="inline-flex items-center gap-1 rounded-full bg-[#fff2f6] px-3 py-1 text-xs font-bold text-[#f43f5e] transition hover:bg-rose-100"
            >
              <Route className="h-3.5 w-3.5" />
              도시 연결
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

      {/* Main Relative-Direction 1-Day Spot Chain Canvas */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-2 sm:p-3">
        {daySpots.length === 0 ? (
          <div className="flex max-w-sm flex-col items-center rounded-3xl border-2 border-dashed border-[#6b4e3d]/35 bg-[#fffcf5]/90 p-8 text-center shadow-sm">
            <Compass className="h-10 w-10 text-[#f43f5e]" />
            <p className="mt-3 text-sm font-black text-[#5a4236]">
              {activeDay?.label ?? "Day 1"}에 담긴 장소가 아직 없습니다
            </p>
            <p className="mt-1 text-xs font-medium text-[#7b6152]">
              왼쪽 스팟 목록에서 &ldquo;+ {activeDay?.label ?? "Day 1"}&rdquo; 버튼을 눌러 장소를 담으면, 동서남북 방향과 이동 시간대로 하루 동선이 한눈에 이어집니다.
            </p>
            {onOpenDetailMap && (
              <button
                type="button"
                onClick={onOpenDetailMap}
                className="mt-4 rounded-full border-2 border-[#6b4e3d] bg-[#f43f5e] px-4 py-1.5 text-xs font-extrabold text-white shadow-[0_2px_0_rgba(107,78,61,0.2)] transition hover:bg-rose-600"
              >
                스팟 담으러 가기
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
            className="h-full w-full cursor-grab select-none rounded-3xl border-2 border-[#6b4e3d]/25 bg-gradient-to-br from-[#e7f7e4] via-[#f4faec] to-[#fffaf0] shadow-[0_10px_28px_rgba(65,112,140,0.14)] active:cursor-grabbing"
            role="img"
            aria-label="하루 여행 동선 보드"
          >
            <defs>
              <filter id="dayNodeShadow" x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#5a4236" floodOpacity="0.2" />
              </filter>
              <marker
                id="dayChainArrow"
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

            {/* 1. Curved Route Connectors Between Consecutive Stops */}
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
                  markerEnd="url(#dayChainArrow)"
                />
              </g>
            ))}

            {/* 2. Kawaii Spot Nodes Placed by Real Compass Direction */}
            {layout.items.map(({ spot, orderIndex, x, y }) => {
              const spriteKey = getLondonSpriteKey(spot);
              const spriteMeta = LONDON_SPRITE_META[spriteKey];
              const cat = CATEGORY_META[spot.category];
              const slot = activeDay?.timeSlots?.[spot.id];
              const slotMeta = slot ? TIME_SLOT_META[slot] : null;
              const shortTitle =
                spot.title.replace(/\s*\([^)]*\)/g, "").trim().slice(0, 12) +
                (spot.title.replace(/\s*\([^)]*\)/g, "").trim().length > 12 ? "…" : "");

              return (
                <g
                  key={spot.id}
                  data-clickable="true"
                  transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
                  onClick={() => onSelectSpot(spot)}
                  className="cursor-pointer"
                  filter="url(#dayNodeShadow)"
                >
                  {/* Soft Pastel Circle Card */}
                  <circle
                    cx="0"
                    cy="0"
                    r="34"
                    fill="#fffcf5"
                    stroke="#6b4e3d"
                    strokeWidth="2.4"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="29"
                    fill={
                      spot.category === "beauty"
                        ? "#fff1f5"
                        : spot.category === "food"
                          ? "#fff8e8"
                          : "#eef2ff"
                    }
                  />

                  {/* Kawaii Sticker Image */}
                  <image
                    href={spriteMeta.src}
                    x="-22"
                    y="-22"
                    width="44"
                    height="44"
                    preserveAspectRatio="xMidYMid meet"
                  />

                  {/* Numbered Coral Order Badge */}
                  <circle
                    cx="-24"
                    cy="-24"
                    r="11.5"
                    fill="#f43f5e"
                    stroke="#fffcf5"
                    strokeWidth="2"
                  />
                  <text
                    x="-24"
                    y="-20"
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="900"
                    fill="#ffffff"
                  >
                    {orderIndex}
                  </text>

                  {/* Optional Time Slot Pill at Top-Right */}
                  {slotMeta && (
                    <g transform="translate(26, -26)">
                      <rect
                        x="-18"
                        y="-9"
                        width="36"
                        height="18"
                        rx="9"
                        fill="#fde7a8"
                        stroke="#6b4e3d"
                        strokeWidth="1.4"
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="900"
                        fill="#5a4236"
                      >
                        {slotMeta.label}
                      </text>
                    </g>
                  )}

                  {/* Clean Name & District Pill Below Node */}
                  <g transform="translate(0, 48)">
                    <rect
                      x="-68"
                      y="-13"
                      width="136"
                      height="32"
                      rx="12"
                      fill="#fffcf5"
                      stroke="#6b4e3d"
                      strokeWidth="1.8"
                    />
                    <text
                      x="0"
                      y="0"
                      textAnchor="middle"
                      fontSize="10.2"
                      fontWeight="900"
                      fill="#5a4236"
                    >
                      {shortTitle}
                    </text>
                    <text
                      x="0"
                      y="12.5"
                      textAnchor="middle"
                      fontSize="8.6"
                      fontWeight="700"
                      fill="#8c7263"
                    >
                      {cat.emoji} {spot.district || spot.city}
                    </text>
                  </g>
                  <title>{`${orderIndex}. ${spot.title} (${spot.district || spot.city})`}</title>
                </g>
              );
            })}

            {/* 3. Approximate Travel Time Pills on Connecting Curves */}
            {legs.map((leg) => {
              const pillW = Math.max(66, leg.shortLabel.length * 8.5 + 28);
              return (
                <g
                  key={`day-pill-${leg.key}`}
                  transform={`translate(${leg.midX.toFixed(1)}, ${leg.midY.toFixed(1)})`}
                  filter="url(#dayNodeShadow)"
                >
                  <rect
                    x={(-pillW / 2).toFixed(1)}
                    y="-10.5"
                    width={pillW.toFixed(1)}
                    height="21"
                    rx="10.5"
                    fill="#fffcf5"
                    stroke="#f43f5e"
                    strokeWidth="1.7"
                  />
                  <text
                    x="0"
                    y="3.4"
                    textAnchor="middle"
                    fontSize="9.4"
                    fontWeight="900"
                    fill="#5a4236"
                  >
                    {leg.emoji} {leg.shortLabel}
                  </text>
                  <title>{leg.fullLabel}</title>
                </g>
              );
            })}
          </svg>
        )}

        {/* Top Sequence Strip (wraps cleanly without clipping total travel time) */}
        {daySpots.length >= 2 && (
          <div className="absolute left-1/2 top-3 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-2xl border-2 border-[#6b4e3d]/70 bg-[#fffcf5]/95 px-3 py-1.5 text-[11px] font-extrabold text-[#5a4236] shadow-sm backdrop-blur">
            {daySpots.map((sp, idx) => {
              const cleanName = sp.title.replace(/\s*\([^)]*\)/g, "").trim();
              const shortName = cleanName.length > 12 ? `${cleanName.slice(0, 12)}…` : cleanName;
              return (
                <span key={sp.id} className="inline-flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectSpot(sp)}
                    title={sp.title}
                    className="hover:text-[#f43f5e]"
                  >
                    {idx + 1}. {shortName}
                  </button>
                  {idx < daySpots.length - 1 && (
                    <span className="text-[#f43f5e]">→</span>
                  )}
                </span>
              );
            })}
            {totalMins > 0 && (
              <span className="ml-1 shrink-0 rounded-full bg-[#fff2f6] px-2 py-0.5 text-[10px] font-black text-[#f43f5e]">
                이동 총 약 {totalMins >= 60 ? `${Math.floor(totalMins / 60)}시간${totalMins % 60 ? ` ${totalMins % 60}분` : ""}` : `${totalMins}분`}
              </span>
            )}
          </div>
        )}

        {/* Compass Direction Badge (Bottom-Left) */}
        <div className="pointer-events-none absolute bottom-5 left-5 z-20 flex items-center gap-2 rounded-full border-2 border-[#6b4e3d]/70 bg-[#fffcf5]/95 px-3 py-1.5 text-[11px] font-extrabold text-[#5a4236] shadow-sm">
          <Compass className="h-4 w-4 text-[#f43f5e]" />
          <span>북 ↑ · 실제 방향 기준 하루 동선</span>
        </div>

        {/* Zoom Controls (Bottom-Right) */}
        {daySpots.length > 0 && (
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

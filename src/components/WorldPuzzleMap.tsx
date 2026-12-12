"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Map as MapIcon, Plus, Puzzle } from "lucide-react";
import type { Spot } from "@/types";
import { CITY_OUTLINES } from "@/lib/cityOutlines";
import { CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import { estimateInterCityTravel, haversineMeters } from "@/lib/geo";
import { TRANSPORT_META, type TransportMode } from "@/lib/userState";
import type { ConnectedCityNode } from "@/components/MapView";

interface PuzzleSlotDef {
  city: string;
  country: string;
  accentBg: string;
  /** Jigsaw tab directions: 1 = tab out, -1 = slot in, 0 = flat edge */
  tabs: { top: number; right: number; bottom: number; left: number };
}

const WORLD_PUZZLE_SLOTS: PuzzleSlotDef[] = [
  {
    city: "뉴욕",
    country: "미국",
    accentBg: "#fff5f7",
    tabs: { top: 0, right: 1, bottom: 1, left: 0 },
  },
  {
    city: "런던",
    country: "영국",
    accentBg: "#fffbeb",
    tabs: { top: 0, right: -1, bottom: -1, left: -1 },
  },
  {
    city: "에든버러",
    country: "영국",
    accentBg: "#f2fbf4",
    tabs: { top: 0, right: 1, bottom: 1, left: 1 },
  },
  {
    city: "파리",
    country: "프랑스",
    accentBg: "#f6f3ff",
    tabs: { top: 0, right: 0, bottom: -1, left: -1 },
  },
  {
    city: "방콕",
    country: "태국",
    accentBg: "#fff6ed",
    tabs: { top: -1, right: 1, bottom: 0, left: 0 },
  },
  {
    city: "상하이",
    country: "중국",
    accentBg: "#fefce8",
    tabs: { top: 1, right: -1, bottom: 0, left: -1 },
  },
  {
    city: "서울",
    country: "대한민국",
    accentBg: "#fdf2f8",
    tabs: { top: -1, right: 1, bottom: 0, left: 1 },
  },
  {
    city: "도쿄",
    country: "일본",
    accentBg: "#f0f9ff",
    tabs: { top: 1, right: 0, bottom: 0, left: -1 },
  },
];

interface NormalizedCitySvg {
  pathD: string;
  project: (lng: number, lat: number) => { x: number; y: number };
}

function buildCitySilhouetteSvg(city: string, width = 220, height = 112): NormalizedCitySvg | null {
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

  const pad = 12;
  const availW = width - pad * 2;
  const availH = height - pad * 2;
  const scale = Math.min(availW / geoW, availH / geoH);
  const drawW = geoW * scale;
  const drawH = geoH * scale;
  const offsetX = (width - drawW) / 2;
  const offsetY = (height - drawH) / 2;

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

interface WorldPuzzleMapProps {
  connectedCities: ConnectedCityNode[];
  allPlannedSpots: Spot[];
  activeCity: string;
  onSelectCity: (city: string) => void;
  onSelectSpot: (spot: Spot) => void;
  onCycleTransport: (city: string) => void;
  onClosePuzzle: () => void;
}

interface ConnectorLine {
  key: string;
  d: string;
  midX: number;
  midY: number;
  emoji: string;
  label: string;
  fromCity: string;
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
  const boardRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [connectors, setConnectors] = useState<ConnectorLine[]>([]);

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

  const silhouettes = useMemo(() => {
    const m: Record<string, NormalizedCitySvg | null> = {};
    for (const slot of WORLD_PUZZLE_SLOTS) {
      m[slot.city] = buildCitySilhouetteSvg(slot.city);
    }
    return m;
  }, []);

  // Measure unlocked puzzle card centers and draw curved route connectors between consecutive trip cities
  useEffect(() => {
    const computeLines = () => {
      const board = boardRef.current;
      if (!board || connectedCities.length < 2) {
        setConnectors([]);
        return;
      }
      const boardRect = board.getBoundingClientRect();
      const nextLines: ConnectorLine[] = [];

      for (let i = 0; i < connectedCities.length - 1; i++) {
        const a = connectedCities[i];
        const b = connectedCities[i + 1];
        const elA = cardRefs.current[a.city];
        const elB = cardRefs.current[b.city];
        if (!elA || !elB) continue;

        const rA = elA.getBoundingClientRect();
        const rB = elB.getBoundingClientRect();
        const x1 = rA.left - boardRect.left + rA.width / 2;
        const y1 = rA.top - boardRect.top + rA.height / 2;
        const x2 = rB.left - boardRect.left + rB.width / 2;
        const y2 = rB.top - boardRect.top + rB.height / 2;

        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        // Gentle upward bow
        const bow = Math.min(len * 0.16, 38);
        const cx = mx - (dy / len) * bow;
        const cy = my + (dx / len) * bow - 10;

        const coordA = CITY_COORDS[a.city];
        const coordB = CITY_COORDS[b.city];
        const rawKm = coordA && coordB ? haversineMeters(coordA, coordB) / 1000 : 0;
        const mode: TransportMode = a.transportToNext ?? (rawKm > 900 ? "flight" : "train");
        const meta = TRANSPORT_META[mode];
        const travel =
          coordA && coordB
            ? estimateInterCityTravel(coordA, coordB, meta.speedKmh, mode === "flight")
            : { km: 0, label: "" };

        // Quadratic Bezier midpoint at t=0.5
        const midX = 0.25 * x1 + 0.5 * cx + 0.25 * x2;
        const midY = 0.25 * y1 + 0.5 * cy + 0.25 * y2;

        nextLines.push({
          key: `${a.city}-${b.city}`,
          d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
          midX,
          midY,
          emoji: meta.emoji,
          label: travel.km > 0 ? `${travel.km.toLocaleString()}km` : meta.label,
          fromCity: a.city,
        });
      }
      setConnectors(nextLines);
    };

    computeLines();
    const ro = new ResizeObserver(computeLines);
    if (boardRef.current) ro.observe(boardRef.current);
    window.addEventListener("resize", computeLines);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", computeLines);
    };
  }, [connectedCities]);

  const unlockedCount = connectedCities.length;
  const totalSlots = WORLD_PUZZLE_SLOTS.length;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-to-br from-[#c9eefb] via-[#b7e5f8] to-[#a8dcf4]">
      {/* Subtle pastel wave texture */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "radial-gradient(circle at 18% 22%, rgba(255,255,255,0.75) 0, transparent 22%), radial-gradient(circle at 84% 76%, rgba(255,255,255,0.65) 0, transparent 26%)",
        }}
      />

      {/* Top Storybook Puzzle Header */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-[#fffcf5]/90 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[#6b4e3d] bg-[#fde7a8] text-[#5a4236] shadow-[0_2px_0_rgba(107,78,61,0.18)]">
            <Puzzle className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black text-[#5a4236]">
                나의 세계 여행 퍼즐 지도
              </h2>
              <span className="rounded-full border border-[#6b4e3d]/30 bg-[#fff2f6] px-2 py-0.5 text-[11px] font-extrabold text-[#f43f5e]">
                {unlockedCount} / {totalSlots} 조각 완성
              </span>
            </div>
            <p className="text-[11px] font-medium text-[#7b6152]">
              여행 일정에 도시를 담을 때마다 빈 퍼즐 홈에 도시 섬 조각이 맞춰지고 경로가 이어집니다.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClosePuzzle}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] px-3.5 py-1.5 text-xs font-extrabold text-[#5a4236] shadow-[0_2px_0_rgba(107,78,61,0.18)] transition hover:bg-[#fff2f6]"
        >
          <MapIcon className="h-3.5 w-3.5 text-[#f43f5e]" />
          {activeCity} 상세 지도 보기
        </button>
      </div>

      {/* Main Scrollable Jigsaw Puzzle Board */}
      <div className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6">
        <div
          ref={boardRef}
          className="relative mx-auto max-w-6xl"
        >
          {/* SVG Travel Route Curves Connecting Unlocked Puzzle Pieces */}
          {connectors.length > 0 && (
            <svg
              className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
              aria-hidden="true"
            >
              {connectors.map((c) => (
                <g key={c.key}>
                  <path
                    d={c.d}
                    fill="none"
                    stroke="#fffcf5"
                    strokeWidth={7}
                    strokeLinecap="round"
                    opacity={0.92}
                  />
                  <path
                    d={c.d}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeDasharray="7 6"
                  />
                </g>
              ))}
            </svg>
          )}

          {/* Clickable Transport Pills on Top of Curves */}
          {connectors.map((c) => (
            <button
              key={`pill-${c.key}`}
              type="button"
              onClick={() => onCycleTransport(c.fromCity)}
              title="클릭해서 이동 수단 변경"
              style={{
                left: `${c.midX}px`,
                top: `${c.midY}px`,
                transform: "translate(-50%, -50%)",
              }}
              className="absolute z-30 inline-flex items-center gap-1 rounded-full border-2 border-[#f43f5e] bg-[#fffcf5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#5a4236] shadow-[0_3px_8px_rgba(90,66,54,0.22)] transition hover:scale-105 hover:bg-[#fff2f6]"
            >
              <span>{c.emoji}</span>
              <span>{c.label}</span>
            </button>
          ))}

          {/* 4x2 World Puzzle Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORLD_PUZZLE_SLOTS.map((slot) => {
              const entry = connectedMap.get(slot.city);
              const isUnlocked = Boolean(entry);
              const citySpots = spotsByCity[slot.city] ?? [];
              const sil = silhouettes[slot.city];
              const flag = COUNTRY_FLAGS[slot.country] ?? "📍";

              if (!isUnlocked) {
                return (
                  <div
                    key={slot.city}
                    ref={(el) => {
                      cardRefs.current[slot.city] = el;
                    }}
                    onClick={() => onSelectCity(slot.city)}
                    className="group relative flex min-h-[218px] cursor-pointer flex-col items-center justify-between rounded-3xl border-2 border-dashed border-[#5c94b5]/65 bg-white/25 p-3.5 text-center shadow-inner transition hover:border-[#6b4e3d]/70 hover:bg-white/45"
                  >
                    {/* Subtle jigsaw notch visual cues */}
                    {slot.tabs.right === 1 && (
                      <span className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-5 w-5 -translate-y-1/2 rounded-full border-2 border-dashed border-[#5c94b5]/50 bg-[#b7e5f8] lg:block" />
                    )}
                    {slot.tabs.bottom === 1 && (
                      <span className="pointer-events-none absolute -bottom-2.5 left-1/2 hidden h-5 w-5 -translate-x-1/2 rounded-full border-2 border-dashed border-[#5c94b5]/50 bg-[#b7e5f8] lg:block" />
                    )}

                    <div className="flex w-full items-center justify-between text-[11px] font-bold text-[#4a748f]">
                      <span>
                        {flag} {slot.city}
                      </span>
                      <span className="rounded-full bg-white/50 px-2 py-0.5 text-[10px]">
                        빈 퍼즐
                      </span>
                    </div>

                    {/* Ghost City Silhouette */}
                    <div className="my-1 flex h-[112px] w-full items-center justify-center opacity-35 transition group-hover:opacity-60">
                      {sil ? (
                        <svg viewBox="0 0 220 112" className="h-full w-full">
                          <path
                            d={sil.pathD}
                            fill="#ffffff"
                            stroke="#4a748f"
                            strokeWidth={2}
                            strokeDasharray="4 4"
                          />
                        </svg>
                      ) : (
                        <Puzzle className="h-10 w-10 text-[#5c94b5]" />
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-full bg-white/65 px-2.5 py-1 text-[11px] font-bold text-[#4a6b82] transition group-hover:bg-[#fffcf5] group-hover:text-[#5a4236]">
                      <Plus className="h-3 w-3" /> 스팟 담아 조각 맞추기
                    </span>
                  </div>
                );
              }

              const { node, orderIndex } = entry!;
              const dayBadge =
                node.dayLabels.length > 0 ? node.dayLabels.join("·") : `Step ${orderIndex}`;

              return (
                <div
                  key={slot.city}
                  ref={(el) => {
                    cardRefs.current[slot.city] = el;
                  }}
                  style={{ backgroundColor: slot.accentBg }}
                  className="group relative z-10 flex min-h-[218px] flex-col justify-between rounded-3xl border-[2.5px] border-[#6b4e3d] p-3.5 shadow-[0_6px_0_rgba(107,78,61,0.18)] transition hover:-translate-y-0.5 hover:shadow-[0_8px_0_rgba(107,78,61,0.22)]"
                >
                  {/* Interlocking Jigsaw Tab Accent */}
                  {slot.tabs.right === 1 && (
                    <span
                      style={{ backgroundColor: slot.accentBg }}
                      className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-5 w-5 -translate-y-1/2 rounded-full border-r-[2.5px] border-t-[2.5px] border-b-[2.5px] border-[#6b4e3d] lg:block"
                    />
                  )}
                  {slot.tabs.bottom === 1 && (
                    <span
                      style={{ backgroundColor: slot.accentBg }}
                      className="pointer-events-none absolute -bottom-2.5 left-1/2 hidden h-5 w-5 -translate-x-1/2 rounded-full border-b-[2.5px] border-l-[2.5px] border-r-[2.5px] border-[#6b4e3d] lg:block"
                    />
                  )}

                  {/* Piece Header: Order + Day + City */}
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectCity(slot.city)}
                      className="inline-flex min-w-0 items-center gap-1.5 text-left"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f43f5e] text-[10px] font-black text-white">
                        {orderIndex}
                      </span>
                      <span className="truncate text-sm font-black text-[#5a4236] group-hover:text-[#f43f5e]">
                        {flag} {slot.city}
                      </span>
                    </button>
                    <span className="shrink-0 rounded-full border border-[#f43f5e]/30 bg-[#fff2f6] px-2 py-0.5 text-[10px] font-extrabold text-[#f43f5e]">
                      {dayBadge}
                    </span>
                  </div>

                  {/* Real City Island Silhouette + Plotted Travel Spots */}
                  <div
                    onClick={() => onSelectCity(slot.city)}
                    className="relative my-1.5 flex h-[112px] w-full cursor-pointer items-center justify-center rounded-2xl bg-[#b7e5f8]/45"
                  >
                    {sil && (
                      <svg viewBox="0 0 220 112" className="h-full w-full overflow-visible">
                        {/* Sand coast rim */}
                        <path
                          d={sil.pathD}
                          fill="#fffaf2"
                          stroke="#fde7a8"
                          strokeWidth={7}
                          strokeLinejoin="round"
                        />
                        {/* Cocoa storybook outline */}
                        <path
                          d={sil.pathD}
                          fill="#fffaf2"
                          stroke="#6b4e3d"
                          strokeWidth={2.2}
                          strokeLinejoin="round"
                        />

                        {/* Intra-city dashed route connecting planned spots */}
                        {citySpots.length >= 2 && (
                          <polyline
                            fill="none"
                            stroke="#f43f5e"
                            strokeWidth={2.2}
                            strokeDasharray="3.5 3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={citySpots
                              .map((sp) => {
                                const pt = sil.project(sp.lng, sp.lat);
                                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                              })
                              .join(" ")}
                          />
                        )}

                        {/* Plotted Spot Pins inside the real city outline */}
                        {citySpots.map((sp, sIdx) => {
                          const pt = sil.project(sp.lng, sp.lat);
                          return (
                            <g
                              key={sp.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectSpot(sp);
                              }}
                              className="cursor-pointer"
                            >
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={8}
                                fill="#f43f5e"
                                stroke="#fffcf5"
                                strokeWidth={2}
                              />
                              <text
                                x={pt.x}
                                y={pt.y + 3.2}
                                textAnchor="middle"
                                fontSize={9}
                                fontWeight={900}
                                fill="#ffffff"
                              >
                                {sIdx + 1}
                              </text>
                              <title>{`${sIdx + 1}. ${sp.title}${sp.district ? ` (${sp.district})` : ""}`}</title>
                            </g>
                          );
                        })}
                      </svg>
                    )}
                  </div>

                  {/* Planned Spot Chips inside the Piece */}
                  <div className="flex flex-wrap items-center gap-1">
                    {citySpots.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => onSelectCity(slot.city)}
                        className="text-[10px] font-bold text-[#8c6f5e] hover:text-[#5a4236]"
                      >
                        클릭해서 {slot.city} 스팟 추가하기 →
                      </button>
                    ) : (
                      <>
                        {citySpots.slice(0, 2).map((sp, sIdx) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => onSelectSpot(sp)}
                            className="max-w-full truncate rounded-full border border-[#6b4e3d]/20 bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#5a4236] transition hover:border-[#f43f5e] hover:text-[#f43f5e]"
                          >
                            {sIdx + 1}. {sp.title}
                          </button>
                        ))}
                        {citySpots.length > 2 && (
                          <button
                            type="button"
                            onClick={() => onSelectCity(slot.city)}
                            className="rounded-full bg-[#fde7a8] px-1.5 py-0.5 text-[10px] font-extrabold text-[#5a4236]"
                          >
                            +{citySpots.length - 2}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

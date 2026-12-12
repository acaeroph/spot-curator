"use client";

import { useMemo } from "react";
import { Map as MapIcon, Puzzle } from "lucide-react";
import type { Spot } from "@/types";
import { CITY_OUTLINES } from "@/lib/cityOutlines";
import { CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import { estimateInterCityTravel, haversineMeters } from "@/lib/geo";
import { TRANSPORT_META, type TransportMode } from "@/lib/userState";
import type { ConnectedCityNode } from "@/components/MapView";

interface WorldPuzzleSlot {
  city: string;
  country: string;
  /** Center position on the 1200x680 storybook world map SVG */
  cx: number;
  cy: number;
  accentBg: string;
  /** Tab shape variant so pieces look like varied jigsaw cutouts */
  tabDir: "top-right" | "bottom-left" | "top-left" | "bottom-right";
}

const PIECE_W = 132;
const PIECE_H = 104;

const WORLD_SLOTS: WorldPuzzleSlot[] = [
  { city: "뉴욕", country: "미국", cx: 225, cy: 255, accentBg: "#fff3f6", tabDir: "top-right" },
  { city: "에든버러", country: "영국", cx: 515, cy: 125, accentBg: "#f2fbf4", tabDir: "bottom-right" },
  { city: "런던", country: "영국", cx: 495, cy: 260, accentBg: "#fffbeb", tabDir: "top-left" },
  { city: "파리", country: "프랑스", cx: 640, cy: 275, accentBg: "#f5f3ff", tabDir: "bottom-left" },
  { city: "방콕", country: "태국", cx: 840, cy: 460, accentBg: "#fff6ed", tabDir: "top-right" },
  { city: "상하이", country: "중국", cx: 865, cy: 315, accentBg: "#fefce8", tabDir: "bottom-left" },
  { city: "서울", country: "대한민국", cx: 975, cy: 195, accentBg: "#fdf2f8", tabDir: "top-left" },
  { city: "도쿄", country: "일본", cx: 1095, cy: 305, accentBg: "#f0f9ff", tabDir: "bottom-right" },
];

/** Builds a clean rounded jigsaw-puzzle piece SVG path centered at (0, 0). */
function buildJigsawPath(w: number, h: number, tabDir: WorldPuzzleSlot["tabDir"]): string {
  const hw = w / 2;
  const hh = h / 2;
  const r = 14;
  const knob = 11;
  const neck = 9;

  const topOut = tabDir === "top-right" || tabDir === "top-left" ? -1 : 1;
  const rightOut = tabDir === "top-right" || tabDir === "bottom-right" ? 1 : -1;
  const bottomOut = -topOut;
  const leftOut = -rightOut;

  return [
    // Top-left corner
    `M ${-hw + r} ${-hh}`,
    // Top edge with jigsaw knob/indent
    `L ${-neck} ${-hh}`,
    `C ${-neck} ${-hh + topOut * knob}, ${neck} ${-hh + topOut * knob}, ${neck} ${-hh}`,
    `L ${hw - r} ${-hh}`,
    `Q ${hw} ${-hh} ${hw} ${-hh + r}`,
    // Right edge with jigsaw knob/indent
    `L ${hw} ${-neck}`,
    `C ${hw + rightOut * knob} ${-neck}, ${hw + rightOut * knob} ${neck}, ${hw} ${neck}`,
    `L ${hw} ${hh - r}`,
    `Q ${hw} ${hh} ${hw - r} ${hh}`,
    // Bottom edge with jigsaw knob/indent
    `L ${neck} ${hh}`,
    `C ${neck} ${hh + bottomOut * knob}, ${-neck} ${hh + bottomOut * knob}, ${-neck} ${hh}`,
    `L ${-hw + r} ${hh}`,
    `Q ${-hw} ${hh} ${-hw} ${hh - r}`,
    // Left edge with jigsaw knob/indent
    `L ${-hw} ${neck}`,
    `C ${-hw + leftOut * knob} ${neck}, ${-hw + leftOut * knob} ${-neck}, ${-hw} ${-neck}`,
    `L ${-hw} ${-hh + r}`,
    `Q ${-hw} ${-hh} ${-hw + r} ${-hh}`,
    "Z",
  ].join(" ");
}

interface NormalizedCitySvg {
  pathD: string;
  project: (lng: number, lat: number) => { x: number; y: number };
}

function buildCitySilhouetteSvg(city: string, width = 96, height = 52): NormalizedCitySvg | null {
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

  const pad = 6;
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

export default function WorldPuzzleMap({
  connectedCities,
  allPlannedSpots,
  activeCity,
  onSelectCity,
  onSelectSpot,
  onCycleTransport,
  onClosePuzzle,
}: WorldPuzzleMapProps) {
  const connectedMap = useMemo(() => {
    const m = new Map<string, { node: ConnectedCityNode; orderIndex: number }>();
    connectedCities.forEach((node, idx) => {
      m.set(node.city, { node, orderIndex: idx + 1 });
    });
    return m;
  }, [connectedCities]);

  const slotByCity = useMemo(() => {
    const m = new Map<string, WorldPuzzleSlot>();
    WORLD_SLOTS.forEach((s) => m.set(s.city, s));
    return m;
  }, []);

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
    for (const slot of WORLD_SLOTS) {
      m[slot.city] = buildCitySilhouetteSvg(slot.city, 96, 52);
    }
    return m;
  }, []);

  const routeArcs = useMemo(() => {
    const arcs: {
      key: string;
      d: string;
      midX: number;
      midY: number;
      emoji: string;
      label: string;
      fromCity: string;
    }[] = [];

    for (let i = 0; i < connectedCities.length - 1; i++) {
      const a = connectedCities[i];
      const b = connectedCities[i + 1];
      const slotA = slotByCity.get(a.city);
      const slotB = slotByCity.get(b.city);
      if (!slotA || !slotB) continue;

      const x1 = slotA.cx;
      const y1 = slotA.cy;
      const x2 = slotB.cx;
      const y2 = slotB.cy;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const bow = Math.min(dist * 0.22, 72);
      // Arch gently upward so it clears pieces nicely
      const cx = mx - (dy / dist) * bow * 0.45;
      const cy = Math.min(y1, y2) - Math.max(26, bow * 0.65);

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
        d: `M ${x1} ${y1} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}`,
        midX,
        midY,
        emoji: meta.emoji,
        label: travel.km > 0 ? `${travel.km.toLocaleString()}km` : meta.label,
        fromCity: a.city,
      });
    }
    return arcs;
  }, [connectedCities, slotByCity]);

  const unlockedCount = connectedCities.length;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#b7e5f8]">
      {/* Top Storybook Puzzle Header */}
      <div className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-[#fffcf5]/95 px-4 py-2.5 backdrop-blur">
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
                {unlockedCount} / {WORLD_SLOTS.length} 조각 완성
              </span>
            </div>
            <p className="text-[11px] font-medium text-[#7b6152]">
              빈 세계지도 위의 도시 홈에 여행 일정을 담으면 퍼즐 조각이 맞춰지고 경로가 이어집니다.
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

      {/* Interactive Blank World Map + Snap-In City Jigsaw Pieces */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-2 sm:p-4">
        <svg
          viewBox="0 0 1200 680"
          className="h-full max-h-[680px] w-full max-w-[1220px] select-none drop-shadow-[0_10px_24px_rgba(65,112,140,0.18)]"
          role="img"
          aria-label="세계 여행 퍼즐 지도"
        >
          <defs>
            <linearGradient id="puzzleOceanGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c9eefb" />
              <stop offset="55%" stopColor="#b7e5f8" />
              <stop offset="100%" stopColor="#a4dbf4" />
            </linearGradient>
            <filter id="pieceShadow" x="-15%" y="-15%" width="130%" height="140%">
              <feDropShadow dx="0" dy="5" stdDeviation="3.5" floodColor="#5a4236" floodOpacity="0.22" />
            </filter>
            <filter id="slotInner" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#4b7b99" floodOpacity="0.22" />
            </filter>
          </defs>

          {/* Rounded Storybook Map Frame */}
          <rect
            x="10"
            y="10"
            width="1180"
            height="660"
            rx="32"
            fill="url(#puzzleOceanGrad)"
            stroke="#6b4e3d"
            strokeWidth="3"
            strokeOpacity="0.32"
          />

          {/* Subtle Latitude / Longitude Dotted Atlas Lines */}
          <g stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="5 8">
            <line x1="28" y1="170" x2="1172" y2="170" />
            <line x1="28" y1="340" x2="1172" y2="340" />
            <line x1="28" y1="510" x2="1172" y2="510" />
            <line x1="300" y1="28" x2="300" y2="652" />
            <line x1="600" y1="28" x2="600" y2="652" />
            <line x1="900" y1="28" x2="900" y2="652" />
          </g>

          {/* Blank Storybook World Continents (Uncolored Wooden/Paper Puzzle Board) */}
          <g
            fill="#f5efe3"
            fillOpacity="0.88"
            stroke="#bfa995"
            strokeWidth="2.4"
            strokeLinejoin="round"
          >
            {/* North America */}
            <path d="M 62,125 C 95,78 195,62 278,86 C 328,100 345,148 314,195 C 292,228 282,272 250,312 C 222,346 196,368 182,395 C 165,375 150,350 132,332 C 92,295 54,242 52,186 C 50,162 52,140 62,125 Z" />
            {/* Greenland */}
            <path d="M 332,68 C 362,52 408,58 418,86 C 425,108 402,135 374,132 C 345,128 320,96 332,68 Z" />
            {/* South America */}
            <path d="M 225,418 C 258,405 304,424 324,462 C 342,496 322,555 292,602 C 272,632 246,635 236,608 C 224,572 212,518 205,472 C 202,444 208,425 225,418 Z" />
            {/* UK & Ireland (slightly enlarged for puzzle readability) */}
            <path d="M 465,115 C 488,92 536,96 544,132 C 550,168 548,225 538,266 C 526,294 480,295 466,265 C 454,238 462,190 456,154 C 453,136 456,124 465,115 Z" />
            {/* Continental Europe */}
            <path d="M 556,120 C 598,84 686,78 738,112 C 765,132 762,195 742,248 C 722,296 675,326 622,324 C 578,322 552,292 558,248 C 562,212 544,162 556,120 Z" />
            {/* Africa */}
            <path d="M 518,358 C 568,334 654,342 695,382 C 726,412 722,478 694,538 C 668,592 634,625 604,618 C 576,610 554,552 532,494 C 508,432 492,374 518,358 Z" />
            {/* Asia (Mainland + Korean Peninsula + SE Asia) */}
            <path d="M 738,112 C 815,72 955,68 1058,108 C 1102,126 1114,178 1072,218 C 1038,250 1022,272 996,315 C 974,352 945,388 912,422 C 892,442 882,482 852,502 C 824,520 796,482 786,438 C 774,386 742,356 728,308 C 716,262 712,152 738,112 Z" />
            {/* Japan Archipelago */}
            <path d="M 1072,226 C 1106,216 1138,242 1142,286 C 1146,326 1122,362 1086,358 C 1062,355 1054,322 1060,282 C 1064,254 1058,232 1072,226 Z" />
            {/* Australia / Oceania */}
            <path d="M 962,506 C 1018,484 1096,496 1122,538 C 1142,570 1124,622 1078,632 C 1030,642 976,620 956,582 C 942,554 942,516 962,506 Z" />
          </g>

          {/* Subtle Continent Watermark Labels */}
          <g fill="#a39382" fillOpacity="0.55" fontSize="11" fontWeight="800" letterSpacing="2">
            <text x="112" y="165">NORTH AMERICA</text>
            <text x="232" y="518">SOUTH AMERICA</text>
            <text x="585" y="142">EUROPE</text>
            <text x="580" y="485">AFRICA</text>
            <text x="795" y="152">ASIA</text>
            <text x="992" y="575">OCEANIA</text>
          </g>

          {/* Cute Storybook Compass Rose (Bottom Left) */}
          <g transform="translate(86, 594)" opacity="0.72">
            <circle cx="0" cy="0" r="24" fill="#fffcf5" stroke="#6b4e3d" strokeWidth="2" />
            <path d="M 0,-18 L 5,-4 L 0,-7 L -5,-4 Z" fill="#f43f5e" />
            <path d="M 0,18 L 5,4 L 0,7 L -5,4 Z" fill="#6b4e3d" />
            <text x="0" y="-27" textAnchor="middle" fontSize="10" fontWeight="900" fill="#5a4236">
              N
            </text>
          </g>

          {/* 1. Render EMPTY Recessed Jigsaw Slots for Unplanned Cities */}
          {WORLD_SLOTS.map((slot) => {
            if (connectedMap.has(slot.city)) return null;
            const jigsawD = buildJigsawPath(PIECE_W, PIECE_H, slot.tabDir);
            const sil = silhouettes[slot.city];
            const flag = COUNTRY_FLAGS[slot.country] ?? "📍";

            return (
              <g
                key={`empty-${slot.city}`}
                transform={`translate(${slot.cx}, ${slot.cy})`}
                onClick={() => onSelectCity(slot.city)}
                className="cursor-pointer group"
              >
                {/* Recessed Empty Puzzle Cavity */}
                <path
                  d={jigsawD}
                  fill="#d8ecf7"
                  fillOpacity="0.62"
                  stroke="#6495b3"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                  filter="url(#slotInner)"
                />
                {/* Ghost city silhouette */}
                {sil && (
                  <g transform="translate(-48, -22)" opacity="0.32">
                    <path
                      d={sil.pathD}
                      fill="#ffffff"
                      stroke="#5b88a6"
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                  </g>
                )}
                {/* Empty Slot Label */}
                <text
                  x="0"
                  y="-28"
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="800"
                  fill="#49748f"
                >
                  {flag} {slot.city}
                </text>
                <g transform="translate(0, 32)">
                  <rect
                    x="-42"
                    y="-10"
                    width="84"
                    height="19"
                    rx="9.5"
                    fill="#ffffff"
                    fillOpacity="0.72"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="800"
                    fill="#4e738a"
                  >
                    + 조각 맞추기
                  </text>
                </g>
              </g>
            );
          })}

          {/* 2. Render Curved Travel Route Arcs Between Snapped-In Pieces */}
          {routeArcs.map((arc) => (
            <g key={arc.key}>
              <path
                d={arc.d}
                fill="none"
                stroke="#fffcf5"
                strokeWidth="7.5"
                strokeLinecap="round"
                opacity="0.92"
              />
              <path
                d={arc.d}
                fill="none"
                stroke="#f43f5e"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray="7 6"
              />
            </g>
          ))}

          {/* 3. Render SNAPPED-IN Completed Jigsaw Puzzle Pieces for Planned Cities */}
          {WORLD_SLOTS.map((slot) => {
            const entry = connectedMap.get(slot.city);
            if (!entry) return null;
            const { node, orderIndex } = entry;
            const jigsawD = buildJigsawPath(PIECE_W, PIECE_H, slot.tabDir);
            const sil = silhouettes[slot.city];
            const citySpots = spotsByCity[slot.city] ?? [];
            const flag = COUNTRY_FLAGS[slot.country] ?? "📍";
            const dayBadge =
              node.dayLabels.length > 0 ? node.dayLabels.join("·") : `Step ${orderIndex}`;
            const firstSpotTitle =
              citySpots[0]?.title
                ? citySpots[0].title.length > 10
                  ? `${citySpots[0].title.slice(0, 10)}…`
                  : citySpots[0].title
                : "스팟 추가";

            return (
              <g
                key={`filled-${slot.city}`}
                transform={`translate(${slot.cx}, ${slot.cy})`}
                onClick={() => onSelectCity(slot.city)}
                className="cursor-pointer"
                filter="url(#pieceShadow)"
              >
                {/* Raised Tactile Jigsaw Puzzle Piece */}
                <path
                  d={jigsawD}
                  fill={slot.accentBg}
                  stroke="#6b4e3d"
                  strokeWidth="2.6"
                />

                {/* Top Header Row inside Piece: Day Pill + City Name */}
                <g transform="translate(0, -34)">
                  <rect
                    x="-56"
                    y="-9"
                    width="40"
                    height="17"
                    rx="8.5"
                    fill="#f43f5e"
                  />
                  <text
                    x="-36"
                    y="3"
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="900"
                    fill="#ffffff"
                  >
                    {dayBadge.length > 6 ? `D${orderIndex}` : dayBadge}
                  </text>
                  <text
                    x="-11"
                    y="3.5"
                    textAnchor="start"
                    fontSize="11.5"
                    fontWeight="900"
                    fill="#5a4236"
                  >
                    {flag} {slot.city}
                  </text>
                </g>

                {/* Inner Mini Sea Window with REAL City Island Silhouette & Spot Pins */}
                <rect
                  x="-54"
                  y="-19"
                  width="108"
                  height="52"
                  rx="11"
                  fill="#b7e5f8"
                  fillOpacity="0.58"
                />
                {sil && (
                  <g transform="translate(-48, -19)">
                    <path
                      d={sil.pathD}
                      fill="#fffaf2"
                      stroke="#fde7a8"
                      strokeWidth="5"
                      strokeLinejoin="round"
                    />
                    <path
                      d={sil.pathD}
                      fill="#fffaf2"
                      stroke="#6b4e3d"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    {citySpots.length >= 2 && (
                      <polyline
                        fill="none"
                        stroke="#f43f5e"
                        strokeWidth="1.8"
                        strokeDasharray="3 2.5"
                        points={citySpots
                          .map((sp) => {
                            const pt = sil.project(sp.lng, sp.lat);
                            return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                          })
                          .join(" ")}
                      />
                    )}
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
                            r="6.5"
                            fill="#f43f5e"
                            stroke="#fffcf5"
                            strokeWidth="1.6"
                          />
                          <text
                            x={pt.x}
                            y={pt.y + 2.6}
                            textAnchor="middle"
                            fontSize="7.5"
                            fontWeight="900"
                            fill="#ffffff"
                          >
                            {sIdx + 1}
                          </text>
                          <title>{`${sIdx + 1}. ${sp.title}`}</title>
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* Bottom Spot Summary Chip */}
                <g transform="translate(0, 42)">
                  <rect
                    x="-54"
                    y="-9"
                    width="108"
                    height="17"
                    rx="8.5"
                    fill="#ffffff"
                    stroke="#6b4e3d"
                    strokeOpacity="0.2"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="2.8"
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="800"
                    fill="#5a4236"
                  >
                    {citySpots.length > 1
                      ? `${firstSpotTitle} 외 ${citySpots.length - 1}`
                      : firstSpotTitle}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 4. Clickable Transport Badges Floating on Top of Route Arcs */}
          {routeArcs.map((arc) => (
            <g
              key={`badge-${arc.key}`}
              transform={`translate(${arc.midX}, ${arc.midY})`}
              onClick={() => onCycleTransport(arc.fromCity)}
              className="cursor-pointer"
              filter="url(#pieceShadow)"
            >
              <rect
                x="-38"
                y="-12"
                width="76"
                height="24"
                rx="12"
                fill="#fffcf5"
                stroke="#f43f5e"
                strokeWidth="2"
              />
              <text
                x="0"
                y="4"
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="900"
                fill="#5a4236"
              >
                {arc.emoji} {arc.label}
              </text>
              <title>클릭해 이동 수단 변경</title>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

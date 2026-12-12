"use client";

import { useMemo } from "react";
import { Map as MapIcon, Puzzle } from "lucide-react";
import type { Spot } from "@/types";
import { CITY_OUTLINES } from "@/lib/cityOutlines";
import { CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import { estimateInterCityTravel, haversineMeters } from "@/lib/geo";
import { TRANSPORT_META, type TransportMode } from "@/lib/userState";
import type { ConnectedCityNode } from "@/components/MapView";

interface WorldCitySlot {
  city: string;
  country: string;
  /** Center position on the 1200x680 storybook world map SVG */
  cx: number;
  cy: number;
  /** Box size for rendering the real city silhouette cleanly on the world map */
  w: number;
  h: number;
  fillTint: string;
}

const WORLD_SLOTS: WorldCitySlot[] = [
  { city: "뉴욕", country: "미국", cx: 220, cy: 252, w: 126, h: 98, fillTint: "#fff4f6" },
  { city: "에든버러", country: "영국", cx: 505, cy: 130, w: 118, h: 86, fillTint: "#f3fcf5" },
  { city: "런던", country: "영국", cx: 495, cy: 256, w: 130, h: 94, fillTint: "#fffbeb" },
  { city: "파리", country: "프랑스", cx: 642, cy: 274, w: 120, h: 84, fillTint: "#f6f3ff" },
  { city: "방콕", country: "태국", cx: 838, cy: 458, w: 112, h: 102, fillTint: "#fff7ed" },
  { city: "상하이", country: "중국", cx: 868, cy: 320, w: 124, h: 92, fillTint: "#fefce8" },
  { city: "서울", country: "대한민국", cx: 978, cy: 196, w: 114, h: 86, fillTint: "#fdf2f8" },
  { city: "도쿄", country: "일본", cx: 1094, cy: 304, w: 132, h: 88, fillTint: "#f0f9ff" },
];

interface NormalizedCitySvg {
  pathD: string;
  project: (lng: number, lat: number) => { x: number; y: number };
}

/** Projects real OSM city outline centered around (0, 0) within [-w/2..w/2, -h/2..h/2]. */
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
    const m = new Map<string, WorldCitySlot>();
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
      m[slot.city] = buildCenteredCitySvg(slot.city, slot.w, slot.h);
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
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy) || 1;
      const bow = Math.min(dist * 0.22, 74);
      const cx = mx - (dy / dist) * bow * 0.4;
      const cy = Math.min(y1, y2) - Math.max(24, bow * 0.65);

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
                {unlockedCount} / {WORLD_SLOTS.length} 도시 완성
              </span>
            </div>
            <p className="text-[11px] font-medium text-[#7b6152]">
              빈 세계지도 속 도시 윤곽 홈에 일정을 담으면 실제 도시 모양 조각이 딱 맞게 채워지고 경로가 연결됩니다.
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

      {/* Interactive Blank World Map with Real City Silhouette Cutouts & Snap-In Pieces */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-2 sm:p-4">
        <svg
          viewBox="0 0 1200 680"
          className="h-full max-h-[680px] w-full max-w-[1220px] select-none drop-shadow-[0_10px_24px_rgba(65,112,140,0.18)]"
          role="img"
          aria-label="세계 여행 퍼즐 지도"
        >
          <defs>
            <linearGradient id="worldOceanGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#c9eefb" />
              <stop offset="55%" stopColor="#b7e5f8" />
              <stop offset="100%" stopColor="#a4dbf4" />
            </linearGradient>
            <filter id="cityPiecePop" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#5a4236" floodOpacity="0.28" />
            </filter>
            <filter id="citySlotRecess" x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor="#4b7b99" floodOpacity="0.25" />
            </filter>
          </defs>

          {/* Rounded Storybook Ocean Frame */}
          <rect
            x="10"
            y="10"
            width="1180"
            height="660"
            rx="32"
            fill="url(#worldOceanGrad)"
            stroke="#6b4e3d"
            strokeWidth="3"
            strokeOpacity="0.32"
          />

          {/* Subtle Atlas Grid */}
          <g stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="5 8">
            <line x1="28" y1="170" x2="1172" y2="170" />
            <line x1="28" y1="340" x2="1172" y2="340" />
            <line x1="28" y1="510" x2="1172" y2="510" />
            <line x1="300" y1="28" x2="300" y2="652" />
            <line x1="600" y1="28" x2="600" y2="652" />
            <line x1="900" y1="28" x2="900" y2="652" />
          </g>

          {/* Blank Storybook World Continents */}
          <g
            fill="#f5efe3"
            fillOpacity="0.9"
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
            {/* UK & Ireland */}
            <path d="M 455,105 C 482,80 540,86 552,126 C 562,166 558,232 544,274 C 530,306 474,306 458,274 C 444,244 452,188 446,150 C 443,130 446,116 455,105 Z" />
            {/* Continental Europe */}
            <path d="M 562,122 C 604,84 692,78 742,112 C 768,132 764,198 744,250 C 724,298 678,328 624,326 C 580,324 556,294 562,250 C 566,214 548,164 562,122 Z" />
            {/* Africa */}
            <path d="M 518,358 C 568,334 654,342 695,382 C 726,412 722,478 694,538 C 668,592 634,625 604,618 C 576,610 554,552 532,494 C 508,432 492,374 518,358 Z" />
            {/* Asia */}
            <path d="M 742,112 C 818,72 958,68 1060,108 C 1104,126 1114,178 1072,218 C 1038,250 1022,272 996,315 C 974,352 945,388 912,422 C 892,442 884,484 852,506 C 824,524 794,484 784,438 C 772,386 742,356 728,308 C 716,262 714,152 742,112 Z" />
            {/* Japan */}
            <path d="M 1066,226 C 1104,214 1144,242 1148,288 C 1152,330 1124,366 1084,362 C 1058,359 1048,324 1054,282 C 1058,254 1052,232 1066,226 Z" />
            {/* Oceania */}
            <path d="M 962,506 C 1018,484 1096,496 1122,538 C 1142,570 1124,622 1078,632 C 1030,642 976,620 956,582 C 942,554 942,516 962,506 Z" />
          </g>

          {/* Subtle Continent Watermark Labels */}
          <g fill="#a39382" fillOpacity="0.5" fontSize="11" fontWeight="800" letterSpacing="2">
            <text x="108" y="158">NORTH AMERICA</text>
            <text x="230" y="520">SOUTH AMERICA</text>
            <text x="588" y="142">EUROPE</text>
            <text x="580" y="485">AFRICA</text>
            <text x="795" y="148">ASIA</text>
            <text x="992" y="575">OCEANIA</text>
          </g>

          {/* Storybook Compass Rose */}
          <g transform="translate(86, 594)" opacity="0.72">
            <circle cx="0" cy="0" r="24" fill="#fffcf5" stroke="#6b4e3d" strokeWidth="2" />
            <path d="M 0,-18 L 5,-4 L 0,-7 L -5,-4 Z" fill="#f43f5e" />
            <path d="M 0,18 L 5,4 L 0,7 L -5,4 Z" fill="#6b4e3d" />
            <text x="0" y="-27" textAnchor="middle" fontSize="10" fontWeight="900" fill="#5a4236">
              N
            </text>
          </g>

          {/* 1. EMPTY City-Shaped Recessed Cutout Holes for Unplanned Cities */}
          {WORLD_SLOTS.map((slot) => {
            if (connectedMap.has(slot.city)) return null;
            const sil = silhouettes[slot.city];
            if (!sil) return null;
            const flag = COUNTRY_FLAGS[slot.country] ?? "📍";

            return (
              <g
                key={`hole-${slot.city}`}
                transform={`translate(${slot.cx}, ${slot.cy})`}
                onClick={() => onSelectCity(slot.city)}
                className="cursor-pointer"
              >
                {/* Exact Real City Outline Recessed Cutout */}
                <path
                  d={sil.pathD}
                  fill="#cbe7f6"
                  fillOpacity="0.78"
                  stroke="#6697b5"
                  strokeWidth="2.2"
                  strokeDasharray="5 4"
                  strokeLinejoin="round"
                  filter="url(#citySlotRecess)"
                />
                {/* Subtle label pill inside/below the empty city hole */}
                <g transform={`translate(0, ${Math.round(slot.h / 2) + 8})`}>
                  <rect
                    x="-36"
                    y="-10"
                    width="72"
                    height="19"
                    rx="9.5"
                    fill="#ffffff"
                    fillOpacity="0.78"
                    stroke="#7ca6c0"
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                  <text
                    x="0"
                    y="3"
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    fill="#4b728a"
                  >
                    {flag} {slot.city}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 2. Curved Travel Route Arcs Between Completed City Silhouettes */}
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

          {/* 3. SNAPPED-IN Real City Outline Pieces for Planned Cities */}
          {WORLD_SLOTS.map((slot) => {
            const entry = connectedMap.get(slot.city);
            if (!entry) return null;
            const sil = silhouettes[slot.city];
            if (!sil) return null;

            const { node, orderIndex } = entry;
            const citySpots = spotsByCity[slot.city] ?? [];
            const flag = COUNTRY_FLAGS[slot.country] ?? "📍";
            const dayBadge =
              node.dayLabels.length > 0 ? node.dayLabels.join("·") : `Step ${orderIndex}`;
            const labelText = `${flag} ${slot.city}`;

            return (
              <g
                key={`piece-${slot.city}`}
                transform={`translate(${slot.cx}, ${slot.cy})`}
                onClick={() => onSelectCity(slot.city)}
                className="cursor-pointer"
              >
                {/* Raised Real City Outline Piece (Sandy Coast + Cocoa Ink Border + Drop Shadow) */}
                <g filter="url(#cityPiecePop)">
                  <path
                    d={sil.pathD}
                    fill={slot.fillTint}
                    stroke="#fde7a8"
                    strokeWidth="8.5"
                    strokeLinejoin="round"
                  />
                  <path
                    d={sil.pathD}
                    fill={slot.fillTint}
                    stroke="#6b4e3d"
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Intra-City Dashed Route Connecting Planned Spots */}
                {citySpots.length >= 2 && (
                  <polyline
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="2.2"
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

                {/* Real Planned Spot Pins Inside the City Silhouette */}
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
                        r="8"
                        fill="#f43f5e"
                        stroke="#fffcf5"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={pt.y + 3}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="900"
                        fill="#ffffff"
                      >
                        {sIdx + 1}
                      </text>
                      <title>{`${sIdx + 1}. ${sp.title}${sp.district ? ` (${sp.district})` : ""}`}</title>
                    </g>
                  );
                })}

                {/* Compact Floating City + Day Pill Underneath the Snapped-In City Outline */}
                <g transform={`translate(0, ${Math.round(slot.h / 2) + 12})`}>
                  <rect
                    x="-58"
                    y="-12"
                    width="116"
                    height="23"
                    rx="11.5"
                    fill="#fffcf5"
                    stroke="#6b4e3d"
                    strokeWidth="2"
                  />
                  <rect
                    x="-53"
                    y="-8.5"
                    width="36"
                    height="16"
                    rx="8"
                    fill="#f43f5e"
                  />
                  <text
                    x="-35"
                    y="2.5"
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="900"
                    fill="#ffffff"
                  >
                    {dayBadge.length > 6 ? `D${orderIndex}` : dayBadge}
                  </text>
                  <text
                    x="-11"
                    y="3.5"
                    textAnchor="start"
                    fontSize="10.5"
                    fontWeight="900"
                    fill="#5a4236"
                  >
                    {labelText}
                    {citySpots.length > 0 ? ` (${citySpots.length})` : ""}
                  </text>
                </g>
              </g>
            );
          })}

          {/* 4. Clickable Transport Badges Floating on Route Arcs */}
          {routeArcs.map((arc) => (
            <g
              key={`badge-${arc.key}`}
              transform={`translate(${arc.midX}, ${arc.midY})`}
              onClick={() => onCycleTransport(arc.fromCity)}
              className="cursor-pointer"
              filter="url(#cityPiecePop)"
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

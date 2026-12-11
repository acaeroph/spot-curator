"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Spot } from "@/types";
import { CATEGORY_META } from "@/lib/constants";

type TimeMode = "day" | "sunset" | "night";

interface IslandNode {
  id: string;
  label: string;
  sublabel: string;
  spots: Spot[];
  x: number;
  z: number;
  roof: string;
  wall: string;
  kind: "house" | "tower" | "cottage";
  centerLat: number;
  centerLng: number;
}

interface CityTheme {
  grassDay: string;
  grassSunset: string;
  grassNight: string;
  blossom: boolean;
  palm: boolean;
  landmarkName: string;
  landmarkRoof: string;
  landmarkWall: string;
}

const CITY_THEMES: Record<string, CityTheme> = {
  런던: {
    grassDay: "#8fdc65",
    grassSunset: "#84c75c",
    grassNight: "#3c7a4e",
    blossom: false,
    palm: false,
    landmarkName: "빅벤",
    landmarkRoof: "#475569",
    landmarkWall: "#f2cf7e",
  },
  파리: {
    grassDay: "#98df74",
    grassSunset: "#8ac768",
    grassNight: "#3e7852",
    blossom: true,
    palm: false,
    landmarkName: "에펠탑",
    landmarkRoof: "#92400e",
    landmarkWall: "#d6b287",
  },
  도쿄: {
    grassDay: "#96de72",
    grassSunset: "#87c466",
    grassNight: "#3b7550",
    blossom: true,
    palm: false,
    landmarkName: "도쿄타워",
    landmarkRoof: "#ef4444",
    landmarkWall: "#fff7ed",
  },
  서울: {
    grassDay: "#8ed868",
    grassSunset: "#86c25e",
    grassNight: "#3a734c",
    blossom: true,
    palm: false,
    landmarkName: "남산타워",
    landmarkRoof: "#3b82f6",
    landmarkWall: "#f8fafc",
  },
  방콕: {
    grassDay: "#7fd463",
    grassSunset: "#7bc25a",
    grassNight: "#346e48",
    blossom: false,
    palm: true,
    landmarkName: "왓 아룬",
    landmarkRoof: "#f59e0b",
    landmarkWall: "#fef3c7",
  },
  상하이: {
    grassDay: "#90da6e",
    grassSunset: "#84c262",
    grassNight: "#3a734e",
    blossom: true,
    palm: false,
    landmarkName: "동방명주",
    landmarkRoof: "#ec4899",
    landmarkWall: "#fbcfe8",
  },
  뉴욕: {
    grassDay: "#88d466",
    grassSunset: "#7ec05c",
    grassNight: "#386f4c",
    blossom: false,
    palm: false,
    landmarkName: "자유의 여신",
    landmarkRoof: "#2dd4bf",
    landmarkWall: "#99f6e4",
  },
};

const DEFAULT_THEME: CityTheme = {
  grassDay: "#92de6c",
  grassSunset: "#86c660",
  grassNight: "#3b764e",
  blossom: false,
  palm: false,
  landmarkName: "타운 시계탑",
  landmarkRoof: "#f59e0b",
  landmarkWall: "#fef3c7",
};

const ROOF_COLORS = ["#f472b6", "#fb923c", "#60a5fa", "#a78bfa", "#34d399", "#f59e0b"];
const WALL_COLORS = ["#fff8eb", "#fce7f3", "#fef9e7", "#eef2ff", "#ecfdf5", "#fff7ed"];

// Clean layout slots for up to 6 villages + 1 landmark on the miniature island
const LARGE_SLOTS: [number, number][] = [
  [-54, -34],
  [26, -42],
  [-92, 16],
  [-12, 24],
  [78, -8],
  [-48, 56],
];

const SMALL_SLOTS: [number, number][] = [
  [-42, -16],
  [36, -18],
  [-16, 30],
  [46, 26],
];

interface NookIslandViewProps {
  spots: Spot[];
  focusCity: string;
  onSelectSpot: (spot: Spot) => void;
  onExploreOn2DMap: (centerLat: number, centerLng: number, zoom?: number) => void;
}

export default function NookIslandView({
  spots,
  focusCity,
  onSelectSpot,
  onExploreOn2DMap,
}: NookIslandViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [timeMode, setTimeMode] = useState<TimeMode>("day");
  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  const angleRef = useRef<number>(0.48);
  const animRef = useRef<number>(0);
  const dragRef = useRef<{ active: boolean; lastX: number; moved: boolean }>({
    active: false,
    lastX: 0,
    moved: false,
  });
  const hitZonesRef = useRef<{ idx: number; sx: number; sy: number }[]>([]);

  const cityName = focusCity === "전체" ? "세계 군도" : focusCity;
  const theme = CITY_THEMES[focusCity] ?? DEFAULT_THEME;
  const isLargeCity = spots.length >= 30;
  const isCountryside = spots.length > 0 && spots.length <= 4;

  // Automatically group spots into island villages (by city when "전체", or by district inside a city)
  const nodes: IslandNode[] = useMemo(() => {
    if (spots.length === 0) return [];

    const groups = new Map<string, Spot[]>();
    const groupByCity = focusCity === "전체";

    for (const s of spots) {
      const key = groupByCity
        ? s.city || "기타"
        : (s.district || s.city || "중심가").split("·")[0].trim();
      const arr = groups.get(key) ?? [];
      arr.push(s);
      groups.set(key, arr);
    }

    const sorted = Array.from(groups.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, isLargeCity ? 6 : 4);

    const slots = isLargeCity ? LARGE_SLOTS : SMALL_SLOTS;

    const result: IslandNode[] = sorted.map(([name, list], i) => {
      const avgLat = list.reduce((acc, s) => acc + s.lat, 0) / list.length;
      const avgLng = list.reduce((acc, s) => acc + s.lng, 0) / list.length;
      const [sx, sz] = slots[i % slots.length];
      return {
        id: `node-${name}`,
        label: name,
        sublabel: `${list.length}곳`,
        spots: list,
        x: sx,
        z: sz,
        roof: ROOF_COLORS[i % ROOF_COLORS.length],
        wall: WALL_COLORS[i % WALL_COLORS.length],
        kind: isCountryside ? "cottage" : "house",
        centerLat: avgLat,
        centerLng: avgLng,
      };
    });

    // Add a signature city landmark tower on large city islands (e.g. Big Ben on London Island)
    if (isLargeCity && focusCity !== "전체") {
      const topTravel =
        spots.filter((s) => s.category === "travel").slice(0, 12) || spots.slice(0, 8);
      const avgLat =
        topTravel.reduce((acc, s) => acc + s.lat, 0) / Math.max(1, topTravel.length);
      const avgLng =
        topTravel.reduce((acc, s) => acc + s.lng, 0) / Math.max(1, topTravel.length);
      result.push({
        id: "node-landmark",
        label: theme.landmarkName,
        sublabel: "랜드마크",
        spots: topTravel,
        x: 68,
        z: 42,
        roof: theme.landmarkRoof,
        wall: theme.landmarkWall,
        kind: "tower",
        centerLat: avgLat,
        centerLng: avgLng,
      });
    }

    return result;
  }, [spots, focusCity, isLargeCity, isCountryside, theme]);

  // Keep selectedIdx valid when city or filters change
  useEffect(() => {
    setSelectedIdx(0);
  }, [focusCity, nodes.length]);

  const selectedNode = nodes[selectedIdx] ?? nodes[0] ?? null;

  // Decorative trees scaled to island size
  const trees = useMemo(() => {
    const base = isLargeCity
      ? [
          { x: -124, z: -42, r: 15, blossom: theme.blossom },
          { x: -82, z: -72, r: 17, blossom: false },
          { x: -12, z: -76, r: 15, blossom: theme.blossom },
          { x: 90, z: -56, r: 16, blossom: false },
          { x: -122, z: 54, r: 15, blossom: false },
          { x: -24, z: 74, r: 15, blossom: theme.blossom },
          { x: 112, z: 16, r: 16, blossom: false },
          { x: 26, z: 74, r: 14, blossom: false },
        ]
      : [
          { x: -88, z: -34, r: 15, blossom: theme.blossom },
          { x: -16, z: -60, r: 16, blossom: false },
          { x: 76, z: -36, r: 15, blossom: theme.blossom },
          { x: -72, z: 42, r: 14, blossom: false },
          { x: 70, z: 44, r: 15, blossom: false },
        ];
    return base;
  }, [isLargeCity, theme.blossom]);

  // Lightweight 60fps 2.5D Canvas animation loop
  useEffect(() => {
    let rafId = 0;

    const project = (x: number, y: number, z: number, cx: number, cy: number, scale: number) => {
      const a = angleRef.current;
      const rx = x * Math.cos(a) - z * Math.sin(a);
      const rz = x * Math.sin(a) + z * Math.cos(a);
      return {
        sx: cx + rx * 1.42 * scale,
        sy: cy + rz * 0.72 * scale - y * 1.32 * scale,
        depth: rz,
      };
    };

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const cw = Math.round(rect.width * dpr);
          const ch = Math.round(rect.height * dpr);
          if (canvas.width !== cw || canvas.height !== ch) {
            canvas.width = cw;
            canvas.height = ch;
          }

          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const w = rect.width;
            const h = rect.height;
            const cx = w / 2;
            const cy = h * 0.49;
            const scale = Math.min(1.12, Math.max(0.68, Math.min(w / 620, h / 480)));
            const islandRx = (isLargeCity ? 220 : isCountryside ? 155 : 185) * scale;
            const islandRy = (isLargeCity ? 116 : isCountryside ? 86 : 100) * scale;

            // 1. Sparkling Sea Background
            const sea = ctx.createLinearGradient(0, 0, 0, h);
            if (timeMode === "day") {
              sea.addColorStop(0, "#5ad0d8");
              sea.addColorStop(1, "#7ee5de");
            } else if (timeMode === "sunset") {
              sea.addColorStop(0, "#f59e8b");
              sea.addColorStop(0.5, "#f7c499");
              sea.addColorStop(1, "#7cc8c8");
            } else {
              sea.addColorStop(0, "#13294b");
              sea.addColorStop(1, "#1e4b6e");
            }
            ctx.fillStyle = sea;
            ctx.fillRect(0, 0, w, h);

            // Water ripples
            ctx.strokeStyle =
              timeMode === "night"
                ? "rgba(186, 230, 253, 0.3)"
                : "rgba(255, 255, 255, 0.45)";
            ctx.lineWidth = 2.5;
            ctx.lineCap = "round";
            for (let i = 0; i < 16; i++) {
              const wx = ((i * 97 + Math.sin(animRef.current + i) * 14 + w) % w);
              const wy = ((i * 61 + 42) % (h - 60));
              ctx.beginPath();
              ctx.moveTo(wx, wy);
              ctx.lineTo(wx + 16, wy);
              ctx.stroke();
            }

            // 2. Island Foam, Beach Sand, Cliff Side, Grass Top
            const center = project(0, 0, 0, cx, cy, scale);

            ctx.fillStyle =
              timeMode === "night"
                ? "rgba(147, 197, 253, 0.22)"
                : "rgba(255, 255, 255, 0.46)";
            ctx.beginPath();
            ctx.ellipse(center.sx, center.sy + 14 * scale, islandRx + 24 * scale, islandRy + 16 * scale, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = timeMode === "night" ? "#9c8b6d" : "#f7e3a8";
            ctx.beginPath();
            ctx.ellipse(center.sx, center.sy + 10 * scale, islandRx + 14 * scale, islandRy + 9 * scale, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = timeMode === "night" ? "#6b543e" : "#c79a63";
            ctx.beginPath();
            ctx.ellipse(center.sx, center.sy + 6 * scale, islandRx, islandRy + 2 * scale, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle =
              timeMode === "night"
                ? theme.grassNight
                : timeMode === "sunset"
                  ? theme.grassSunset
                  : theme.grassDay;
            ctx.beginPath();
            ctx.ellipse(center.sx, center.sy - 6 * scale, islandRx, islandRy, 0, 0, Math.PI * 2);
            ctx.fill();

            // Winding river & wooden bridge on larger islands
            if (!isCountryside) {
              ctx.strokeStyle = timeMode === "night" ? "#266c8c" : "#67dfd2";
              ctx.lineWidth = 22 * scale;
              ctx.lineCap = "round";
              const r1 = project(-125, 4, 46, cx, cy, scale);
              const r2 = project(-6, 4, 12, cx, cy, scale);
              const r3 = project(125, 4, 34, cx, cy, scale);
              ctx.beginPath();
              ctx.moveTo(r1.sx, r1.sy);
              ctx.quadraticCurveTo(r2.sx, r2.sy, r3.sx, r3.sy);
              ctx.stroke();

              const br = project(6, 6, 18, cx, cy, scale);
              ctx.fillStyle = timeMode === "night" ? "#785134" : "#b97a45";
              ctx.beginPath();
              ctx.roundRect(br.sx - 16 * scale, br.sy - 9 * scale, 32 * scale, 18 * scale, 5);
              ctx.fill();
              ctx.strokeStyle = "#fde68a";
              ctx.lineWidth = 1.8;
              ctx.stroke();
            }

            // Little stepping stones
            ctx.fillStyle = timeMode === "night" ? "#b8a88a" : "#fff7df";
            [
              [-55, -6],
              [-28, 4],
              [22, -8],
              [42, 12],
            ].forEach(([px, pz]) => {
              const p = project(px, 5, pz, cx, cy, scale);
              ctx.beginPath();
              ctx.ellipse(p.sx, p.sy, 7 * scale, 4 * scale, 0, 0, Math.PI * 2);
              ctx.fill();
            });

            // 3. Depth-sorted Trees + Village Houses/Landmarks
            type DrawItem =
              | { kind: "tree"; x: number; z: number; r: number; blossom: boolean; depth: number }
              | { kind: "node"; idx: number; node: IslandNode; depth: number };

            const drawables: DrawItem[] = [
              ...trees.map((t) => ({
                kind: "tree" as const,
                ...t,
                depth: project(t.x, 0, t.z, cx, cy, scale).depth,
              })),
              ...nodes.map((node, idx) => ({
                kind: "node" as const,
                idx,
                node,
                depth: project(node.x, 0, node.z, cx, cy, scale).depth,
              })),
            ].sort((a, b) => a.depth - b.depth);

            const hits: { idx: number; sx: number; sy: number }[] = [];

            for (const item of drawables) {
              if (item.kind === "tree") {
                const base = project(item.x, 6, item.z, cx, cy, scale);
                const tr = item.r * scale;
                ctx.fillStyle = "rgba(45, 70, 40, 0.22)";
                ctx.beginPath();
                ctx.ellipse(base.sx, base.sy + 2, tr * 0.78, tr * 0.38, 0, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = timeMode === "night" ? "#5c3d28" : "#8d5b38";
                ctx.fillRect(base.sx - 3.5 * scale, base.sy - 13 * scale, 7 * scale, 14 * scale);

                const sway = Math.sin(animRef.current * 1.4 + item.x) * 1.4;
                const leafCol = item.blossom
                  ? timeMode === "night"
                    ? "#c07898"
                    : "#f9a8d4"
                  : timeMode === "night"
                    ? "#2f6b44"
                    : "#5bc250";
                const leafHi = item.blossom
                  ? timeMode === "night"
                    ? "#e09bb8"
                    : "#fbcfe8"
                  : timeMode === "night"
                    ? "#458a5c"
                    : "#84df6d";

                ctx.fillStyle = leafCol;
                ctx.beginPath();
                ctx.arc(base.sx - 6 * scale + sway, base.sy - 19 * scale, tr * 0.7, 0, Math.PI * 2);
                ctx.arc(base.sx + 6 * scale + sway, base.sy - 19 * scale, tr * 0.7, 0, Math.PI * 2);
                ctx.arc(base.sx + sway, base.sy - 27 * scale, tr * 0.78, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = leafHi;
                ctx.beginPath();
                ctx.arc(base.sx - 2.5 * scale + sway, base.sy - 30 * scale, tr * 0.4, 0, Math.PI * 2);
                ctx.fill();
              } else {
                const { node, idx } = item;
                const base = project(node.x, 6, node.z, cx, cy, scale);
                const isSel = idx === selectedIdx;
                const bob = isSel ? Math.sin(animRef.current * 3) * 2.5 : 0;

                // Shadow
                ctx.fillStyle = "rgba(50, 40, 30, 0.24)";
                ctx.beginPath();
                ctx.ellipse(base.sx, base.sy + 3, 24 * scale, 12 * scale, 0, 0, Math.PI * 2);
                ctx.fill();

                if (node.kind === "tower") {
                  const tx = base.sx;
                  const ty = base.sy - bob;
                  ctx.fillStyle = timeMode === "night" ? "#a88749" : node.wall;
                  ctx.beginPath();
                  ctx.roundRect(tx - 12 * scale, ty - 52 * scale, 24 * scale, 52 * scale, 4);
                  ctx.fill();
                  ctx.strokeStyle = "#5c4532";
                  ctx.lineWidth = 2;
                  ctx.stroke();

                  ctx.fillStyle = node.roof;
                  ctx.beginPath();
                  ctx.moveTo(tx - 14 * scale, ty - 52 * scale);
                  ctx.lineTo(tx, ty - 72 * scale);
                  ctx.lineTo(tx + 14 * scale, ty - 52 * scale);
                  ctx.closePath();
                  ctx.fill();
                  ctx.stroke();

                  ctx.fillStyle = timeMode === "night" ? "#fef08a" : "#fffdf4";
                  ctx.beginPath();
                  ctx.arc(tx, ty - 38 * scale, 6.8 * scale, 0, Math.PI * 2);
                  ctx.fill();
                  ctx.strokeStyle = "#b45309";
                  ctx.lineWidth = 1.5;
                  ctx.stroke();
                } else {
                  const hx = base.sx;
                  const hy = base.sy - bob;
                  const hw = (node.kind === "cottage" ? 18 : 20) * scale;
                  const hh = (node.kind === "cottage" ? 23 : 25) * scale;

                  ctx.fillStyle = timeMode === "night" ? "#cfc0a8" : node.wall;
                  ctx.beginPath();
                  ctx.roundRect(hx - hw, hy - hh, hw * 2, hh, 6);
                  ctx.fill();
                  ctx.strokeStyle = "#5c4532";
                  ctx.lineWidth = 2;
                  ctx.stroke();

                  // Rounded ACNH roof
                  ctx.fillStyle = node.roof;
                  ctx.beginPath();
                  ctx.moveTo(hx - hw - 5 * scale, hy - hh + 2 * scale);
                  ctx.quadraticCurveTo(hx, hy - hh - 22 * scale, hx + hw + 5 * scale, hy - hh + 2 * scale);
                  ctx.closePath();
                  ctx.fill();
                  ctx.stroke();

                  // Door
                  ctx.fillStyle = "#8d5b38";
                  ctx.beginPath();
                  ctx.roundRect(hx - 4.5 * scale, hy - 13 * scale, 9 * scale, 13 * scale, [5, 5, 0, 0]);
                  ctx.fill();

                  // Windows
                  ctx.fillStyle = timeMode === "night" ? "#fde047" : "#93c5fd";
                  ctx.beginPath();
                  ctx.roundRect(hx - 14 * scale, hy - 17 * scale, 6.5 * scale, 6.5 * scale, 2);
                  ctx.roundRect(hx + 7.5 * scale, hy - 17 * scale, 6.5 * scale, 6.5 * scale, 2);
                  ctx.fill();
                  ctx.strokeStyle = "#fffdf4";
                  ctx.lineWidth = 1.4;
                  ctx.stroke();
                }

                // Floating village name pill
                ctx.font = "800 11px -apple-system, BlinkMacSystemFont, sans-serif";
                const text = `${node.label} · ${node.sublabel}`;
                const tw = ctx.measureText(text).width;
                const ly =
                  node.kind === "tower"
                    ? base.sy - 82 * scale - bob
                    : base.sy - 50 * scale - bob;
                ctx.fillStyle = isSel ? "#72c757" : "rgba(255, 253, 244, 0.96)";
                ctx.beginPath();
                ctx.roundRect(base.sx - tw / 2 - 9, ly - 11, tw + 18, 20, 10);
                ctx.fill();
                ctx.strokeStyle = isSel ? "#ffffff" : "#e6d8b8";
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.fillStyle = isSel ? "#ffffff" : "#5c4532";
                ctx.fillText(text, base.sx - tw / 2, ly + 3);

                hits.push({ idx, sx: base.sx, sy: base.sy - 22 * scale });
              }
            }

            hitZonesRef.current = hits;
          }
        }
      }

      animRef.current += 0.025;
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [nodes, trees, timeMode, selectedIdx, isLargeCity, isCountryside, theme]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { active: true, lastX: e.clientX, moved: false };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    if (Math.abs(dx) > 3) dragRef.current.moved = true;
    angleRef.current += dx * 0.008;
    dragRef.current.lastX = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    for (const h of hitZonesRef.current) {
      if (Math.hypot(mx - h.sx, my - h.sy) < 36) {
        setSelectedIdx(h.idx);
        break;
      }
    }
  };

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-[#5ad0d8]">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
        }}
        className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />

      {/* Top-Left Island Title & Time Switcher */}
      <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] px-3 py-1 text-xs font-extrabold text-[#5c4532] shadow-[0_3px_0_rgba(102,76,54,0.14)]">
          <span>🏝️</span>
          <span>{cityName} 섬</span>
          <span className="opacity-40">·</span>
          <span className="text-[#2ea399]">
            {isLargeCity ? "대도시 섬" : isCountryside ? "힐링 시골 섬" : "소도시 섬"}
          </span>
        </div>

        <div className="pointer-events-auto inline-flex items-center gap-0.5 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] p-0.5 text-xs font-extrabold shadow-[0_3px_0_rgba(102,76,54,0.14)]">
          {(
            [
              ["day", "☀️ 낮"],
              ["sunset", "🌅 노을"],
              ["night", "🌙 밤"],
            ] as [TimeMode, string][]
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTimeMode(mode)}
              className={`rounded-full px-2 py-0.5 transition ${
                timeMode === mode
                  ? "bg-[#72c757] text-white"
                  : "text-[#664c36] hover:bg-[#f6efd8]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Selected Village NookPhone Card */}
      {selectedNode && (
        <div className="absolute bottom-20 left-3 right-3 z-[400] mx-auto max-w-xl rounded-2xl border-2 border-[#e6d8b8] bg-[#fffdf4]/95 p-3 shadow-[0_4px_0_rgba(102,76,54,0.18),0_10px_24px_rgba(102,76,54,0.18)] backdrop-blur md:bottom-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-[#4a3728] truncate">
                  🏡 {selectedNode.label}
                </span>
                <span className="rounded-full bg-[#e8f8e2] px-2 py-0.5 text-[11px] font-extrabold text-[#3c8c2a]">
                  스팟 {selectedNode.spots.length}곳
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#8c6f52]">
                섬을 드래그해 회전하거나 마을을 클릭해 둘러보세요
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onExploreOn2DMap(
                  selectedNode.centerLat,
                  selectedNode.centerLng,
                  isLargeCity ? 15 : 13
                )
              }
              className="shrink-0 rounded-full bg-[#72c757] px-3 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#5eb344]"
            >
              2D 지도에서 보기 →
            </button>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {selectedNode.spots.slice(0, 4).map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => onSelectSpot(sp)}
                className="inline-flex max-w-[180px] items-center gap-1 rounded-full border border-[#e6d8b8] bg-[#faf3dc] px-2.5 py-1 text-[11px] font-bold text-[#5c4532] transition hover:bg-[#f3e6be]"
              >
                <span>{CATEGORY_META[sp.category].emoji}</span>
                <span className="truncate">{sp.title.split(" (")[0]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

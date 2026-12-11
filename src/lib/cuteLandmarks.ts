import type * as maplibregl from "maplibre-gl";

interface FacadePalette {
  id: string;
  wall: string;
  wallShade: string;
  trim: string;
  windowGlass: string;
  windowGlow: string;
  windowFrame: string;
}

const CUTE_FACADES: FacadePalette[] = [
  {
    id: "cute-bldg-cream",
    wall: "#f8ecd5",
    wallShade: "#ecdcbf",
    trim: "#dfcaa6",
    windowGlass: "#8ecae6",
    windowGlow: "#ffe699",
    windowFrame: "#fffaf0",
  },
  {
    id: "cute-bldg-peach",
    wall: "#f8cfb4",
    wallShade: "#ebbd9e",
    trim: "#dda482",
    windowGlass: "#90d5e8",
    windowGlow: "#fff0a8",
    windowFrame: "#fff9f0",
  },
  {
    id: "cute-bldg-rose",
    wall: "#f5c6d0",
    wallShade: "#e8b2be",
    trim: "#d89aa8",
    windowGlass: "#9bd3ec",
    windowGlow: "#ffebb3",
    windowFrame: "#fff8fa",
  },
  {
    id: "cute-bldg-mint",
    wall: "#c5e4cd",
    wallShade: "#b0d6ba",
    trim: "#95c2a2",
    windowGlass: "#93cfe8",
    windowGlow: "#fff0a8",
    windowFrame: "#f7fff9",
  },
  {
    id: "cute-bldg-sky",
    wall: "#bedaf0",
    wallShade: "#a9cae6",
    trim: "#8db4d6",
    windowGlass: "#7bb5d9",
    windowGlow: "#ffe799",
    windowFrame: "#f5fbff",
  },
  {
    id: "cute-bldg-butter",
    wall: "#f8e6a8",
    wallShade: "#ebd48d",
    trim: "#d9be6e",
    windowGlass: "#8ecae6",
    windowGlow: "#fff5cc",
    windowFrame: "#fffdf2",
  },
];

/**
 * Generates 6 crisp 32x32 pixel-art building facade textures with cozy windows
 * and registers them with MapLibre GL for fill-extrusion-pattern.
 */
export function registerCuteBuildingPatterns(map: maplibregl.Map): void {
  if (typeof document === "undefined") return;

  for (const f of CUTE_FACADES) {
    if (map.hasImage(f.id)) continue;

    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    // Base plaster wall
    ctx.fillStyle = f.wall;
    ctx.fillRect(0, 0, size, size);

    // Subtle pixel brick/stone texture dots
    ctx.fillStyle = f.wallShade;
    for (let y = 0; y < size; y += 8) {
      ctx.fillRect(0, y + 6, size, 2);
    }
    ctx.fillRect(0, 0, 2, size);

    // Cozy horizontal floor trim cornice
    ctx.fillStyle = f.trim;
    ctx.fillRect(0, 0, size, 2);
    ctx.fillRect(0, 16, size, 2);

    // 2x2 grid of cute pixel windows per 32x32 tile
    const winPositions: [number, number, boolean][] = [
      [5, 4, false],
      [19, 4, true],
      [5, 20, true],
      [19, 20, false],
    ];

    for (const [wx, wy, isLit] of winPositions) {
      // Window frame
      ctx.fillStyle = f.windowFrame;
      ctx.fillRect(wx - 1, wy - 1, 10, 11);

      // Window glass (warm sunlit glow or cozy sky reflection)
      ctx.fillStyle = isLit ? f.windowGlow : f.windowGlass;
      ctx.fillRect(wx, wy, 8, 9);

      // Cute pixel highlight in top-left of glass
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(wx + 1, wy + 1, 2, 2);

      // Mullion cross-bar
      ctx.fillStyle = f.windowFrame;
      ctx.fillRect(wx + 3, wy, 2, 9);
      ctx.fillRect(wx, wy + 4, 8, 1);

      // Little sill underneath
      ctx.fillStyle = f.trim;
      ctx.fillRect(wx - 1, wy + 9, 10, 2);
    }

    const imageData = ctx.getImageData(0, 0, size, size);
    map.addImage(f.id, imageData, { pixelRatio: 2 });
  }
}

export const CUTE_BUILDING_PATTERN_EXPRESSION = [
  "match",
  ["%", ["to-number", ["round", ["coalesce", ["get", "render_height"], 10]]], 6],
  0,
  "cute-bldg-cream",
  1,
  "cute-bldg-peach",
  2,
  "cute-bldg-rose",
  3,
  "cute-bldg-mint",
  4,
  "cute-bldg-sky",
  "cute-bldg-butter",
] as const;

export interface CuteLandmark {
  id: string;
  name: string;
  lat: number;
  lng: number;
  width: number;
  height: number;
  svg: string;
}

export const LONDON_CUTE_LANDMARKS: CuteLandmark[] = [
  {
    id: "lm-bigben",
    name: "빅벤",
    lat: 51.5007,
    lng: -0.1246,
    width: 34,
    height: 52,
    svg: `<svg viewBox="0 0 18 28" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="0" width="2" height="3" fill="#f59e0b"/>
      <rect x="7" y="3" width="4" height="3" fill="#475569"/>
      <rect x="6" y="6" width="6" height="3" fill="#334155"/>
      <rect x="5" y="9" width="8" height="2" fill="#d97706"/>
      <rect x="4" y="11" width="10" height="7" fill="#eab308"/>
      <rect x="6" y="12" width="6" height="5" fill="#fffbeb"/>
      <rect x="8" y="13" width="1" height="2" fill="#1e293b"/>
      <rect x="9" y="14" width="2" height="1" fill="#1e293b"/>
      <rect x="5" y="18" width="8" height="10" fill="#d97706"/>
      <rect x="6" y="19" width="2" height="8" fill="#f59e0b"/>
      <rect x="10" y="19" width="2" height="8" fill="#f59e0b"/>
    </svg>`,
  },
  {
    id: "lm-tower-bridge",
    name: "타워 브리지",
    lat: 51.5055,
    lng: -0.0754,
    width: 54,
    height: 38,
    svg: `<svg viewBox="0 0 28 20" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="1" width="2" height="3" fill="#38bdf8"/>
      <rect x="20" y="1" width="2" height="3" fill="#38bdf8"/>
      <rect x="5" y="4" width="4" height="15" fill="#e7d3b1"/>
      <rect x="19" y="4" width="4" height="15" fill="#e7d3b1"/>
      <rect x="6" y="6" width="2" height="3" fill="#64748b"/>
      <rect x="20" y="6" width="2" height="3" fill="#64748b"/>
      <rect x="9" y="6" width="10" height="2" fill="#38bdf8"/>
      <rect x="0" y="13" width="28" height="2" fill="#0ea5e9"/>
      <rect x="1" y="11" width="4" height="2" fill="#7dd3fc"/>
      <rect x="23" y="11" width="4" height="2" fill="#7dd3fc"/>
      <rect x="5" y="15" width="4" height="4" fill="#c7ab82"/>
      <rect x="19" y="15" width="4" height="4" fill="#c7ab82"/>
    </svg>`,
  },
  {
    id: "lm-london-eye",
    name: "런던 아이",
    lat: 51.5033,
    lng: -0.1195,
    width: 44,
    height: 44,
    svg: `<svg viewBox="0 0 22 22" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="7" y="1" width="8" height="2" fill="#fff"/>
      <rect x="4" y="3" width="3" height="2" fill="#fff"/>
      <rect x="15" y="3" width="3" height="2" fill="#fff"/>
      <rect x="2" y="5" width="2" height="8" fill="#fff"/>
      <rect x="18" y="5" width="2" height="8" fill="#fff"/>
      <rect x="4" y="13" width="3" height="2" fill="#fff"/>
      <rect x="15" y="13" width="3" height="2" fill="#fff"/>
      <rect x="7" y="15" width="8" height="2" fill="#fff"/>
      <rect x="10" y="3" width="2" height="12" fill="#cbd5e1"/>
      <rect x="4" y="8" width="14" height="2" fill="#cbd5e1"/>
      <rect x="9" y="7" width="4" height="4" fill="#f472b6"/>
      <rect x="7" y="17" width="2" height="5" fill="#64748b"/>
      <rect x="13" y="17" width="2" height="5" fill="#64748b"/>
      <rect x="5" y="20" width="12" height="2" fill="#475569"/>
    </svg>`,
  },
  {
    id: "lm-shard",
    name: "더 샤드",
    lat: 51.5045,
    lng: -0.0865,
    width: 30,
    height: 54,
    svg: `<svg viewBox="0 0 16 28" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="7" y="0" width="2" height="4" fill="#bae6fd"/>
      <rect x="6" y="4" width="4" height="5" fill="#7dd3fc"/>
      <rect x="5" y="9" width="6" height="6" fill="#38bdf8"/>
      <rect x="4" y="15" width="8" height="6" fill="#0ea5e9"/>
      <rect x="3" y="21" width="10" height="7" fill="#0284c7"/>
      <rect x="7" y="5" width="2" height="21" fill="#e0f2fe"/>
    </svg>`,
  },
  {
    id: "lm-st-pauls",
    name: "세인트 폴 대성당",
    lat: 51.5138,
    lng: -0.0984,
    width: 44,
    height: 40,
    svg: `<svg viewBox="0 0 22 20" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="10" y="0" width="2" height="3" fill="#f59e0b"/>
      <rect x="9" y="1" width="4" height="1" fill="#f59e0b"/>
      <rect x="7" y="3" width="8" height="3" fill="#94a3b8"/>
      <rect x="5" y="6" width="12" height="4" fill="#cbd5e1"/>
      <rect x="4" y="10" width="14" height="3" fill="#f5ebd6"/>
      <rect x="2" y="13" width="18" height="7" fill="#efe2c6"/>
      <rect x="5" y="15" width="2" height="5" fill="#b09978"/>
      <rect x="10" y="15" width="2" height="5" fill="#7c6348"/>
      <rect x="15" y="15" width="2" height="5" fill="#b09978"/>
    </svg>`,
  },
  {
    id: "lm-buckingham",
    name: "버킹엄 궁전",
    lat: 51.5014,
    lng: -0.1419,
    width: 48,
    height: 34,
    svg: `<svg viewBox="0 0 24 18" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="11" y="0" width="1" height="4" fill="#475569"/>
      <rect x="12" y="0" width="4" height="2" fill="#ef4444"/>
      <rect x="3" y="4" width="18" height="3" fill="#e2d2b5"/>
      <rect x="2" y="7" width="20" height="11" fill="#f8ecd5"/>
      <rect x="4" y="9" width="2" height="3" fill="#60a5fa"/>
      <rect x="8" y="9" width="2" height="3" fill="#60a5fa"/>
      <rect x="14" y="9" width="2" height="3" fill="#60a5fa"/>
      <rect x="18" y="9" width="2" height="3" fill="#60a5fa"/>
      <rect x="10" y="12" width="4" height="6" fill="#92400e"/>
      <rect x="11" y="13" width="2" height="5" fill="#ef4444"/>
    </svg>`,
  },
  {
    id: "lm-british-museum",
    name: "대영박물관",
    lat: 51.5194,
    lng: -0.127,
    width: 46,
    height: 32,
    svg: `<svg viewBox="0 0 24 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="1" width="8" height="2" fill="#e2d6c3"/>
      <rect x="4" y="3" width="16" height="2" fill="#f1e7d5"/>
      <rect x="2" y="5" width="20" height="2" fill="#d6c6ad"/>
      <rect x="3" y="7" width="18" height="7" fill="#64748b"/>
      <rect x="4" y="7" width="2" height="7" fill="#f8f2e4"/>
      <rect x="8" y="7" width="2" height="7" fill="#f8f2e4"/>
      <rect x="14" y="7" width="2" height="7" fill="#f8f2e4"/>
      <rect x="18" y="7" width="2" height="7" fill="#f8f2e4"/>
      <rect x="1" y="14" width="22" height="2" fill="#cbd5e1"/>
    </svg>`,
  },
  {
    id: "lm-liberty",
    name: "리버티 런던",
    lat: 51.5128,
    lng: -0.1401,
    width: 40,
    height: 34,
    svg: `<svg viewBox="0 0 20 18" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="1" width="12" height="3" fill="#7c2d12"/>
      <rect x="2" y="4" width="16" height="14" fill="#fffaf0"/>
      <rect x="2" y="4" width="16" height="2" fill="#292524"/>
      <rect x="2" y="10" width="16" height="2" fill="#292524"/>
      <rect x="6" y="4" width="2" height="14" fill="#292524"/>
      <rect x="12" y="4" width="2" height="14" fill="#292524"/>
      <rect x="8" y="13" width="4" height="5" fill="#ec4899"/>
      <rect x="3" y="7" width="3" height="2" fill="#fde047"/>
      <rect x="14" y="7" width="3" height="2" fill="#fde047"/>
    </svg>`,
  },
  {
    id: "lm-nhm",
    name: "자연사 박물관",
    lat: 51.4967,
    lng: -0.1764,
    width: 46,
    height: 34,
    svg: `<svg viewBox="0 0 24 18" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="7" y="1" width="2" height="4" fill="#60a5fa"/>
      <rect x="15" y="1" width="2" height="4" fill="#60a5fa"/>
      <rect x="6" y="5" width="4" height="13" fill="#d99b66"/>
      <rect x="14" y="5" width="4" height="13" fill="#d99b66"/>
      <rect x="2" y="9" width="20" height="9" fill="#e5b27f"/>
      <rect x="10" y="11" width="4" height="7" fill="#7c2d12"/>
      <rect x="3" y="11" width="2" height="3" fill="#93c5fd"/>
      <rect x="19" y="11" width="2" height="3" fill="#93c5fd"/>
    </svg>`,
  },
  {
    id: "lm-covent",
    name: "코벤트가든",
    lat: 51.5117,
    lng: -0.1229,
    width: 42,
    height: 32,
    svg: `<svg viewBox="0 0 22 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="5" y="1" width="12" height="3" fill="#bae6fd"/>
      <rect x="2" y="4" width="18" height="2" fill="#ef4444"/>
      <rect x="5" y="4" width="3" height="2" fill="#fff"/>
      <rect x="11" y="4" width="3" height="2" fill="#fff"/>
      <rect x="17" y="4" width="3" height="2" fill="#fff"/>
      <rect x="3" y="6" width="16" height="10" fill="#fef3c7"/>
      <rect x="5" y="9" width="4" height="7" fill="#f59e0b"/>
      <rect x="13" y="9" width="4" height="7" fill="#f59e0b"/>
    </svg>`,
  },
  {
    id: "lm-harrods",
    name: "해롯 백화점",
    lat: 51.4994,
    lng: -0.1632,
    width: 44,
    height: 34,
    svg: `<svg viewBox="0 0 22 18" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="9" y="1" width="4" height="3" fill="#c2410c"/>
      <rect x="7" y="4" width="8" height="3" fill="#ea580c"/>
      <rect x="2" y="7" width="18" height="11" fill="#d97746"/>
      <rect x="2" y="13" width="18" height="2" fill="#15803d"/>
      <rect x="4" y="9" width="2" height="3" fill="#fef08a"/>
      <rect x="10" y="9" width="2" height="3" fill="#fef08a"/>
      <rect x="16" y="9" width="2" height="3" fill="#fef08a"/>
      <rect x="9" y="15" width="4" height="3" fill="#facc15"/>
    </svg>`,
  },
  {
    id: "lm-notting-hill",
    name: "노팅힐 파스텔하우스",
    lat: 51.5147,
    lng: -0.2055,
    width: 46,
    height: 32,
    svg: `<svg viewBox="0 0 24 16" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="4" width="7" height="12" fill="#f472b6"/>
      <rect x="8" y="2" width="8" height="14" fill="#60a5fa"/>
      <rect x="16" y="4" width="7" height="12" fill="#facc15"/>
      <rect x="3" y="6" width="3" height="3" fill="#fff"/>
      <rect x="10" y="5" width="4" height="3" fill="#fff"/>
      <rect x="18" y="6" width="3" height="3" fill="#fff"/>
      <rect x="3" y="12" width="3" height="4" fill="#9d174d"/>
      <rect x="11" y="11" width="2" height="5" fill="#1e3a8a"/>
      <rect x="18" y="12" width="3" height="4" fill="#a16207"/>
    </svg>`,
  },
];

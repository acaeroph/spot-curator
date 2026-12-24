import type { Category, Spot } from "@/types";
import { createSpotRng, detectSpotSceneKind, type SpotSceneKind } from "@/lib/spotIllustration";

interface Palette {
  skyTop: string;
  skyBottom: string;
  sun: string;
  hillBack: string;
  hillFront: string;
  accent1: string;
  accent2: string;
  accent3: string;
  ink: string;
}

const CATEGORY_PALETTES: Record<Category, Palette[]> = {
  beauty: [
    { skyTop: "#fde2e8", skyBottom: "#fff6ec", sun: "#fff1c1", hillBack: "#f7c7d9", hillFront: "#e9a6c3", accent1: "#f48fb1", accent2: "#ffccb3", accent3: "#c9b3f5", ink: "#6b4453" },
    { skyTop: "#ede4ff", skyBottom: "#fff2f8", sun: "#fff5cc", hillBack: "#d6c5f7", hillFront: "#bfa3ee", accent1: "#b388eb", accent2: "#f7a8c4", accent3: "#ffd8a8", ink: "#56436b" },
    { skyTop: "#ffe9db", skyBottom: "#fff9f0", sun: "#fff3bd", hillBack: "#f6c9b5", hillFront: "#e7a98f", accent1: "#f28c8c", accent2: "#f9c68d", accent3: "#b8dfc9", ink: "#6d4c41" },
    { skyTop: "#e3f5f0", skyBottom: "#fff5f7", sun: "#fff7c8", hillBack: "#bde4da", hillFront: "#98cfc2", accent1: "#f497b6", accent2: "#81c9ba", accent3: "#ffd49e", ink: "#415e58" },
  ],
  food: [
    { skyTop: "#ffefc7", skyBottom: "#fffaf0", sun: "#ffe08a", hillBack: "#f6d59d", hillFront: "#eab977", accent1: "#f28b66", accent2: "#f8c166", accent3: "#a7d7b8", ink: "#694836" },
    { skyTop: "#ffe3cf", skyBottom: "#fff8f1", sun: "#fff0b3", hillBack: "#f4be9c", hillFront: "#e59c76", accent1: "#e8705e", accent2: "#f4b961", accent3: "#9ec9e8", ink: "#694235" },
    { skyTop: "#e8f6df", skyBottom: "#fff9eb", sun: "#ffea9f", hillBack: "#c6e3b5", hillFront: "#9fcb8d", accent1: "#ef8d73", accent2: "#f4c96b", accent3: "#89bfd4", ink: "#4a5c3d" },
    { skyTop: "#fbe2ea", skyBottom: "#fff6e5", sun: "#ffeba8", hillBack: "#f2bdd0", hillFront: "#e49cb5", accent1: "#e67b96", accent2: "#f6be70", accent3: "#a8d5cb", ink: "#694150" },
  ],
  travel: [
    { skyTop: "#ccecff", skyBottom: "#f5fbff", sun: "#fff1ad", hillBack: "#a7d9b8", hillFront: "#7fc29b", accent1: "#f28d8d", accent2: "#f9c97a", accent3: "#8eb8f0", ink: "#47535c" },
    { skyTop: "#ffd9c9", skyBottom: "#fff4d9", sun: "#ffe382", hillBack: "#d9b5d6", hillFront: "#b290bd", accent1: "#ef7e7e", accent2: "#f7be6d", accent3: "#82b7d9", ink: "#564359" },
    { skyTop: "#d7e8ff", skyBottom: "#f4fff8", sun: "#fff4b8", hillBack: "#b5d6e6", hillFront: "#8cb9d4", accent1: "#f29479", accent2: "#f5cc78", accent3: "#8ac9a5", ink: "#405261" },
    { skyTop: "#e5e3ff", skyBottom: "#fff2eb", sun: "#ffebb0", hillBack: "#c5c3ed", hillFront: "#9e9cd6", accent1: "#ee8aa8", accent2: "#f7c47a", accent3: "#88c9c0", ink: "#484766" },
  ],
};

function renderSceneMotif(
  kind: SpotSceneKind,
  p: Palette,
  rng: () => number,
  uid: string
) {
  const shiftX = Math.round((rng() - 0.5) * 44);
  const count = 3 + Math.floor(rng() * 3); // 3..5 varied elements

  // 1. Perfume / Cosmetics / Spa / Department
  if (kind === "perfume" || kind === "cosmetics") {
    const bottles = Array.from({ length: count + 1 }, (_, i) => {
      const bx = 95 + i * Math.round(230 / (count + 1)) + shiftX * 0.4;
      const bw = 24 + Math.round(rng() * 18);
      const bh = 36 + Math.round(rng() * 34);
      const round = rng() > 0.45;
      const fill = i % 3 === 0 ? p.accent1 : i % 3 === 1 ? p.accent2 : p.accent3;
      return { bx, bw, bh, round, fill };
    });
    return (
      <g>
        {/* Sunlit apothecary / boutique wooden shelf */}
        <rect x="46" y="152" width="348" height="12" rx="6" fill={p.ink} fillOpacity="0.22" />
        <rect x="44" y="148" width="352" height="10" rx="5" fill="#fffaf2" stroke={p.ink} strokeWidth="2.2" />
        {/* Delicate dried floral stem */}
        <path
          d={`M ${74 + shiftX * 0.3} 148 Q ${62 + shiftX * 0.3} 108 ${80 + shiftX * 0.3} 82`}
          fill="none"
          stroke={p.ink}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx={80 + shiftX * 0.3} cy={80} r="7" fill={p.accent1} stroke={p.ink} strokeWidth="1.6" />
        <circle cx={68 + shiftX * 0.3} cy={96} r="5.5" fill={p.accent2} stroke={p.ink} strokeWidth="1.5" />
        <circle cx={86 + shiftX * 0.3} cy={104} r="5" fill={p.accent3} stroke={p.ink} strokeWidth="1.5" />
        {bottles.map((b, i) => (
          <g key={`${uid}-b-${i}`}>
            {/* Bottle cap */}
            <rect
              x={b.bx + b.bw * 0.3}
              y={148 - b.bh - 12}
              width={b.bw * 0.4}
              height="12"
              rx="3"
              fill="#fffcf7"
              stroke={p.ink}
              strokeWidth="1.8"
            />
            {/* Bottle body */}
            <rect
              x={b.bx}
              y={148 - b.bh}
              width={b.bw}
              height={b.bh}
              rx={b.round ? b.bw * 0.42 : 6}
              fill={b.fill}
              fillOpacity="0.88"
              stroke={p.ink}
              strokeWidth="2"
            />
            {/* Label */}
            <rect
              x={b.bx + 4}
              y={148 - b.bh * 0.62}
              width={b.bw - 8}
              height={Math.max(10, b.bh * 0.34)}
              rx="2.5"
              fill="#fffdf8"
              fillOpacity="0.92"
            />
          </g>
        ))}
      </g>
    );
  }

  if (kind === "spa") {
    const ripples = Array.from({ length: 4 }, (_, i) => ({
      x: 90 + i * 70 + Math.round((rng() - 0.5) * 20),
      y: 145 + (i % 2) * 14,
      w: 36 + Math.round(rng() * 24),
    }));
    return (
      <g>
        {/* Steaming mineral pool */}
        <ellipse cx="220" cy="168" rx="195" ry="44" fill="#9de3ea" stroke={p.ink} strokeWidth="2.2" />
        <ellipse cx="220" cy="166" rx="160" ry="30" fill="#c7f4f7" fillOpacity="0.7" />
        {ripples.map((r, i) => (
          <path
            key={`${uid}-sp-${i}`}
            d={`M ${r.x} ${r.y} q ${r.w / 2} -6 ${r.w} 0`}
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.85"
          />
        ))}
        {/* Gentle rising steam curls */}
        {[145, 215, 290].map((sx, i) => (
          <path
            key={`${uid}-st-${i}`}
            d={`M ${sx + shiftX * 0.4} 138 Q ${sx - 10 + shiftX * 0.4} 116 ${sx + 6 + shiftX * 0.4} 96 Q ${sx + 18 + shiftX * 0.4} 78 ${sx + shiftX * 0.4} 62`}
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
            opacity="0.65"
          />
        ))}
        {/* Wooden lantern on stone */}
        <rect x={320 + shiftX * 0.3} y="106" width="26" height="32" rx="4" fill="#fff3c4" stroke={p.ink} strokeWidth="2" />
        <path d={`M ${312 + shiftX * 0.3} 108 L ${333 + shiftX * 0.3} 94 L ${354 + shiftX * 0.3} 108 Z`} fill={p.accent1} stroke={p.ink} strokeWidth="2" />
      </g>
    );
  }

  if (kind === "cafe" || kind === "bakery" || kind === "restaurant" || kind === "pub" || kind === "market" || kind === "asian") {
    const stripeCount = 5 + Math.floor(rng() * 4);
    const awningW = 240;
    const awningX = 100 + Math.round(shiftX * 0.35);
    const sw = awningW / stripeCount;
    return (
      <g>
        {/* Cozy storefront / bistro facade */}
        <rect
          x={awningX + 8}
          y="88"
          width={awningW - 16}
          height="96"
          rx="10"
          fill="#fffaf0"
          stroke={p.ink}
          strokeWidth="2.2"
        />
        {/* Warm glowing window */}
        <rect
          x={awningX + 24}
          y="106"
          width={awningW * 0.48}
          height="52"
          rx="8"
          fill="#ffe9a8"
          stroke={p.ink}
          strokeWidth="2"
        />
        {/* Door */}
        <rect
          x={awningX + awningW * 0.62}
          y="108"
          width={awningW * 0.24}
          height="76"
          rx="18"
          fill={p.accent3}
          stroke={p.ink}
          strokeWidth="2"
        />
        <circle cx={awningX + awningW * 0.67} cy="148" r="2.8" fill="#fffaf0" />
        {/* Striped pastel awning */}
        {Array.from({ length: stripeCount }, (_, i) => (
          <path
            key={`${uid}-aw-${i}`}
            d={`M ${awningX + i * sw} 74 L ${awningX + (i + 1) * sw} 74 L ${awningX + (i + 1) * sw} 94 Q ${awningX + (i + 0.5) * sw} 102 ${awningX + i * sw} 94 Z`}
            fill={i % 2 === 0 ? p.accent1 : "#fffdf7"}
            stroke={p.ink}
            strokeWidth="1.6"
          />
        ))}
        {/* Cute cup / lantern accent */}
        {kind === "asian" || kind === "market" ? (
          <>
            <circle cx={awningX - 16} cy="102" r="13" fill={p.accent2} stroke={p.ink} strokeWidth="2" />
            <circle cx={awningX + awningW + 16} cy="102" r="13" fill={p.accent1} stroke={p.ink} strokeWidth="2" />
          </>
        ) : (
          <g transform={`translate(${awningX + 54}, 128)`}>
            <path d="M 0 0 L 24 0 L 20 18 Q 12 22 4 18 Z" fill="#fffdf8" stroke={p.ink} strokeWidth="1.8" />
            <path d="M 23 4 Q 30 4 29 11 Q 28 16 21 15" fill="none" stroke={p.ink} strokeWidth="1.8" />
            <path d="M 7 -4 Q 5 -10 9 -14 M 15 -4 Q 13 -10 17 -14" fill="none" stroke={p.ink} strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
          </g>
        )}
      </g>
    );
  }

  if (kind === "temple") {
    const cx = 220 + Math.round(shiftX * 0.45);
    return (
      <g>
        {/* Vermilion torii / pagoda silhouette */}
        <path d={`M ${cx - 82} 76 Q ${cx} 62 ${cx + 82} 76 L ${cx + 76} 86 Q ${cx} 76 ${cx - 76} 86 Z`} fill={p.accent1} stroke={p.ink} strokeWidth="2.2" />
        <rect x={cx - 64} y="96" width="128" height="10" rx="3" fill={p.accent1} stroke={p.ink} strokeWidth="2" />
        <rect x={cx - 50} y="84" width="14" height="96" fill={p.accent1} stroke={p.ink} strokeWidth="2" />
        <rect x={cx + 36} y="84" width="14" height="96" fill={p.accent1} stroke={p.ink} strokeWidth="2" />
        {/* Cherry blossom clusters */}
        {Array.from({ length: count + 2 }, (_, i) => (
          <circle
            key={`${uid}-bl-${i}`}
            cx={70 + i * 62 + Math.round((rng() - 0.5) * 20)}
            cy={70 + Math.round(rng() * 48)}
            r={6 + Math.round(rng() * 7)}
            fill="#ffd1e1"
            fillOpacity="0.88"
          />
        ))}
      </g>
    );
  }

  if (kind === "beach") {
    const lx = 305 + Math.round(shiftX * 0.45);
    return (
      <g>
        {/* Shimmering pastel sea */}
        <path d="M 0 132 Q 110 122 220 132 T 440 132 L 440 220 L 0 220 Z" fill="#8fd6f4" />
        <path d="M 0 148 Q 110 140 220 148 T 440 148 L 440 220 L 0 220 Z" fill="#b7e7fb" fillOpacity="0.7" />
        {/* Cute lighthouse */}
        <path d={`M ${lx - 14} 138 L ${lx - 9} 68 L ${lx + 9} 68 L ${lx + 14} 138 Z`} fill="#fffdf8" stroke={p.ink} strokeWidth="2" />
        <rect x={lx - 10} y="86" width="20" height="12" fill={p.accent1} />
        <rect x={lx - 12} y="112" width="24" height="12" fill={p.accent1} />
        <path d={`M ${lx - 12} 68 L ${lx} 52 L ${lx + 12} 68 Z`} fill={p.accent1} stroke={p.ink} strokeWidth="2" />
        {/* Sailboat */}
        <path d={`M ${120 - shiftX * 0.4} 142 L ${156 - shiftX * 0.4} 142 L ${148 - shiftX * 0.4} 152 L ${128 - shiftX * 0.4} 152 Z`} fill="#fffaf0" stroke={p.ink} strokeWidth="1.8" />
        <path d={`M ${138 - shiftX * 0.4} 140 L ${138 - shiftX * 0.4} 108 L ${156 - shiftX * 0.4} 136 Z`} fill={p.accent2} stroke={p.ink} strokeWidth="1.6" />
      </g>
    );
  }

  // Default architectural skyline (castle, museum, cathedral, park, viewpoint, street, department)
  const towers = Array.from({ length: count + 1 }, (_, i) => {
    const w = 38 + Math.round(rng() * 34);
    const h = 52 + Math.round(rng() * 58);
    const x = 68 + i * Math.round(285 / (count + 1)) + Math.round(shiftX * 0.3);
    const roofType = Math.floor(rng() * 3); // 0: spire, 1: dome, 2: gable
    const fill = i % 3 === 0 ? "#fffaf0" : i % 3 === 1 ? p.accent2 : p.accent3;
    return { x, w, h, roofType, fill };
  });

  return (
    <g>
      {towers.map((t, i) => {
        const y = 172 - t.h;
        return (
          <g key={`${uid}-tw-${i}`}>
            <rect x={t.x} y={y} width={t.w} height={t.h} rx="4" fill={t.fill} stroke={p.ink} strokeWidth="2" />
            {t.roofType === 0 && (
              <path
                d={`M ${t.x - 4} ${y + 2} L ${t.x + t.w / 2} ${y - 26} L ${t.x + t.w + 4} ${y + 2} Z`}
                fill={p.accent1}
                stroke={p.ink}
                strokeWidth="2"
              />
            )}
            {t.roofType === 1 && (
              <path
                d={`M ${t.x + 2} ${y + 2} A ${t.w / 2 - 2} ${t.w / 2.2} 0 0 1 ${t.x + t.w - 2} ${y + 2} Z`}
                fill={p.accent1}
                stroke={p.ink}
                strokeWidth="2"
              />
            )}
            {t.roofType === 2 && (
              <rect x={t.x - 3} y={y - 6} width={t.w + 6} height="9" rx="3" fill={p.accent1} stroke={p.ink} strokeWidth="1.8" />
            )}
            {/* Warm lit windows */}
            <rect x={t.x + t.w * 0.22} y={y + 14} width={t.w * 0.22} height="13" rx="4" fill="#fff3bd" stroke={p.ink} strokeWidth="1.3" />
            <rect x={t.x + t.w * 0.56} y={y + 14} width={t.w * 0.22} height="13" rx="4" fill="#fff3bd" stroke={p.ink} strokeWidth="1.3" />
          </g>
        );
      })}
    </g>
  );
}

/**
 * 100% unique per-spot deterministic pastel storybook SVG illustration
 * for spots without a Wikimedia Commons CC/PD photograph (zero shared/duplicate images).
 */
export default function CategoryPlaceholder({
  category,
  spot,
}: {
  category: Category;
  spot?: Pick<Spot, "id" | "category" | "title" | "subtitle" | "highlights" | "tags" | "country" | "city" | "lat" | "lng">;
  variant?: "light" | "dark";
  iconClassName?: string;
}) {
  const seed = spot
    ? `${spot.id}|${spot.title}|${spot.city ?? ""}|${spot.lat ?? 0}|${spot.lng ?? 0}`
    : `${category}-fallback`;
  const rng = createSpotRng(seed);
  const palettes = CATEGORY_PALETTES[spot?.category ?? category];
  const p = palettes[Math.floor(rng() * palettes.length)];
  const sceneKind = detectSpotSceneKind(spot, category);

  const uid = `sp-${Math.floor(rng() * 1e9).toString(36)}`;
  const sunX = 72 + Math.round(rng() * 296);
  const sunY = 34 + Math.round(rng() * 34);
  const sunR = 18 + Math.round(rng() * 12);

  const clouds = Array.from({ length: 3 }, () => ({
    x: 40 + Math.round(rng() * 350),
    y: 26 + Math.round(rng() * 48),
    s: 0.7 + rng() * 0.55,
  }));

  const sparkles = Array.from({ length: 6 }, () => ({
    x: 24 + Math.round(rng() * 392),
    y: 18 + Math.round(rng() * 88),
    r: 1.5 + rng() * 2.2,
  }));

  const hill1PeakY = 128 + Math.round(rng() * 26);
  const hill2PeakY = 142 + Math.round(rng() * 22);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <svg
        viewBox="0 0 440 220"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
        role="img"
        aria-label={spot?.title ?? "스팟 일러스트"}
      >
        <defs>
          <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor={p.skyTop} />
            <stop offset="100%" stopColor={p.skyBottom} />
          </linearGradient>
        </defs>

        {/* Pastel sky */}
        <rect width="440" height="220" fill={`url(#${uid}-sky)`} />

        {/* Soft glowing sun / moon orb */}
        <circle cx={sunX} cy={sunY} r={sunR * 1.55} fill={p.sun} fillOpacity="0.35" />
        <circle cx={sunX} cy={sunY} r={sunR} fill={p.sun} />

        {/* Fluffy clouds at unique seeded positions */}
        {clouds.map((c, i) => (
          <g key={`${uid}-c-${i}`} transform={`translate(${c.x}, ${c.y}) scale(${c.s})`} opacity="0.82">
            <ellipse cx="0" cy="0" rx="26" ry="11" fill="#ffffff" />
            <circle cx="-10" cy="-5" r="10" fill="#ffffff" />
            <circle cx="8" cy="-7" r="12" fill="#ffffff" />
          </g>
        ))}

        {/* Twinkling pastel sparkles */}
        {sparkles.map((sp, i) => (
          <circle key={`${uid}-k-${i}`} cx={sp.x} cy={sp.y} r={sp.r} fill="#ffffff" fillOpacity="0.85" />
        ))}

        {/* Rolling storybook hills */}
        <path
          d={`M 0 ${hill1PeakY + 26} Q 120 ${hill1PeakY - 18} 240 ${hill1PeakY + 14} T 440 ${hill1PeakY} L 440 220 L 0 220 Z`}
          fill={p.hillBack}
        />
        <path
          d={`M 0 ${hill2PeakY + 18} Q 145 ${hill2PeakY + 34} 285 ${hill2PeakY - 6} T 440 ${hill2PeakY + 16} L 440 220 L 0 220 Z`}
          fill={p.hillFront}
        />

        {/* Scene-specific uniquely seeded foreground */}
        {renderSceneMotif(sceneKind, p, rng, uid)}
      </svg>
    </div>
  );
}

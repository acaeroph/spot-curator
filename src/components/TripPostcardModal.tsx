"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Download, Image as ImageIcon, X } from "lucide-react";
import type { Spot } from "@/types";
import { CATEGORY_META, CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import { estimateInterCityTravel, estimateTotalWalkMinutes, estimateWalkMinutes, haversineMeters } from "@/lib/geo";
import { TIME_SLOT_META, TRANSPORT_META, type DayPlan, type TransportMode } from "@/lib/userState";
import type { ConnectedCityNode } from "@/components/MapView";

type CardMode = "day" | "cities";
type AspectPreset = "portrait" | "story";
type ThemeKey = "cream" | "sakura" | "mint";

interface ThemePalette {
  label: string;
  bgTop: string;
  bgBottom: string;
  cardBg: string;
  ink: string;
  muted: string;
  accent: string;
  pillBg: string;
  stripeA: string;
  stripeB: string;
}

const THEMES: Record<ThemeKey, ThemePalette> = {
  cream: {
    label: "밀크 크림",
    bgTop: "#fffaf0",
    bgBottom: "#fdebd0",
    cardBg: "#ffffff",
    ink: "#5a4236",
    muted: "#8c7263",
    accent: "#f43f5e",
    pillBg: "#fff2f6",
    stripeA: "#f43f5e",
    stripeB: "#38bdf8",
  },
  sakura: {
    label: "사쿠라 핑크",
    bgTop: "#fff1f5",
    bgBottom: "#ffe0eb",
    cardBg: "#fffdfd",
    ink: "#5c2b3d",
    muted: "#9b5d73",
    accent: "#e11d48",
    pillBg: "#ffe4ec",
    stripeA: "#fb7185",
    stripeB: "#a78bfa",
  },
  mint: {
    label: "스카이 민트",
    bgTop: "#eef9ff",
    bgBottom: "#ddf5e8",
    cardBg: "#ffffff",
    ink: "#264653",
    muted: "#5c7d89",
    accent: "#0284c7",
    pillBg: "#e0f2fe",
    stripeA: "#38bdf8",
    stripeB: "#34d399",
  },
};

interface TripPostcardModalProps {
  isOpen: boolean;
  initialMode?: CardMode;
  tripName: string;
  activeDay: DayPlan | undefined;
  activeDaySpots: Spot[];
  connectedCities: ConnectedCityNode[];
  allPlannedSpots: Spot[];
  onClose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

export default function TripPostcardModal({
  isOpen,
  initialMode = "day",
  tripName,
  activeDay,
  activeDaySpots,
  connectedCities,
  allPlannedSpots,
  onClose,
}: TripPostcardModalProps) {
  const canDoDay = activeDaySpots.length > 0;
  const canDoCities = connectedCities.length > 0;

  const [mode, setMode] = useState<CardMode>(
    initialMode === "cities" && canDoCities ? "cities" : canDoDay ? "day" : "cities"
  );
  const [aspect, setAspect] = useState<AspectPreset>("portrait");
  const [themeKey, setThemeKey] = useState<ThemeKey>("cream");
  const [downloaded, setDownloaded] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDownloaded(false);
    if (initialMode === "cities" && canDoCities) setMode("cities");
    else if (initialMode === "day" && canDoDay) setMode("day");
    else if (canDoDay) setMode("day");
    else if (canDoCities) setMode("cities");
  }, [isOpen, initialMode, canDoDay, canDoCities]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const width = 1080;
  const height = aspect === "story" ? 1920 : 1350;

  const cityPoints = useMemo(() => {
    return connectedCities.map((node) => {
      const c = CITY_COORDS[node.city];
      if (c) return { node, lat: c.lat, lng: c.lng };
      const list = allPlannedSpots.filter((s) => s.city === node.city);
      if (list.length > 0) {
        return {
          node,
          lat: list.reduce((s, p) => s + p.lat, 0) / list.length,
          lng: list.reduce((s, p) => s + p.lng, 0) / list.length,
        };
      }
      return { node, lat: 0, lng: 0 };
    });
  }, [connectedCities, allPlannedSpots]);

  // Render postcard onto high-DPI HTML5 Canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const palette = THEMES[themeKey];
    canvas.width = width;
    canvas.height = height;

    // 1. Background gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, palette.bgTop);
    grad.addColorStop(1, palette.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle decorative dot grid
    ctx.fillStyle = `${palette.ink}14`;
    for (let gx = 48; gx < width; gx += 48) {
      for (let gy = 48; gy < height; gy += 48) {
        ctx.beginPath();
        ctx.arc(gx, gy, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Postcard inner sheet with shadow
    const margin = 56;
    const sheetW = width - margin * 2;
    const sheetH = height - margin * 2;

    ctx.save();
    ctx.shadowColor = "rgba(90, 66, 54, 0.16)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    drawRoundedRect(ctx, margin, margin, sheetW, sheetH, 44);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.restore();

    drawRoundedRect(ctx, margin, margin, sheetW, sheetH, 44);
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 5;
    ctx.stroke();

    // 3. Airmail top stripe bar
    ctx.save();
    drawRoundedRect(ctx, margin + 16, margin + 16, sheetW - 32, 16, 8);
    ctx.clip();
    for (let sx = margin; sx < width - margin; sx += 52) {
      ctx.fillStyle = palette.stripeA;
      ctx.beginPath();
      ctx.moveTo(sx, margin + 16);
      ctx.lineTo(sx + 22, margin + 16);
      ctx.lineTo(sx + 10, margin + 32);
      ctx.lineTo(sx - 12, margin + 32);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = palette.stripeB;
      ctx.beginPath();
      ctx.moveTo(sx + 26, margin + 16);
      ctx.lineTo(sx + 48, margin + 16);
      ctx.lineTo(sx + 36, margin + 32);
      ctx.lineTo(sx + 14, margin + 32);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 4. Postage Stamp (Top-Right)
    const stampX = width - margin - 166;
    const stampY = margin + 58;
    ctx.save();
    drawRoundedRect(ctx, stampX, stampY, 126, 144, 16);
    ctx.fillStyle = palette.pillBg;
    ctx.fill();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);

    const primaryCountry =
      mode === "day"
        ? activeDaySpots[0]?.country ?? ""
        : connectedCities[0]?.country ?? "";
    const stampFlag = COUNTRY_FLAGS[primaryCountry] ?? "✈️";
    ctx.font = "46px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(stampFlag, stampX + 63, stampY + 66);

    ctx.fillStyle = palette.accent;
    ctx.font = "900 18px system-ui, -apple-system, sans-serif";
    ctx.fillText("PINNOTE", stampX + 63, stampY + 102);
    ctx.font = "700 14px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = palette.muted;
    ctx.fillText("TRAVEL PASS", stampX + 63, stampY + 124);
    ctx.restore();

    // 5. Title Block (Top-Left)
    const contentX = margin + 52;
    ctx.textAlign = "left";
    ctx.fillStyle = palette.accent;
    ctx.font = "800 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      mode === "day"
        ? `📍 ${tripName} · ${activeDay?.label ?? "Day 1"}`
        : `🧭 ${tripName} · 도시 연결 루트`,
      contentX,
      margin + 96
    );

    const headline =
      mode === "day"
        ? `${activeDaySpots[0]?.city ?? "여행"} 하루 동선 엽서`
        : connectedCities.map((c) => c.city).slice(0, 4).join(" → ") || "나만의 세계 루트";

    ctx.fillStyle = palette.ink;
    ctx.font = "900 44px system-ui, -apple-system, sans-serif";
    ctx.fillText(truncateText(ctx, headline, sheetW - 260), contentX, margin + 154);

    // Sub-stats pill
    const totalWalkMins = mode === "day" && activeDaySpots.length >= 2 ? estimateTotalWalkMinutes(activeDaySpots) : 0;
    const subStats =
      mode === "day"
        ? `${activeDaySpots.length}개 스팟${totalWalkMins > 0 ? ` · 이동 총 약 ${totalWalkMins}분` : ""}`
        : `${connectedCities.length}개 도시 · 총 ${allPlannedSpots.length}개 스팟`;
    drawRoundedRect(ctx, contentX, margin + 176, Math.min(480, ctx.measureText(subStats).width * 0.62 + 80), 42, 21);
    ctx.fillStyle = palette.pillBg;
    ctx.fill();
    ctx.fillStyle = palette.ink;
    ctx.font = "800 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(subStats, contentX + 20, margin + 205);

    // 6. Mini Route Map Illustration Box
    const mapBoxY = margin + 246;
    const mapBoxW = sheetW - 104;
    const mapBoxH = aspect === "story" ? 500 : 340;
    drawRoundedRect(ctx, contentX, mapBoxY, mapBoxW, mapBoxH, 30);
    ctx.fillStyle = mode === "day" ? "#f2faed" : "#d4f0fc";
    ctx.fill();
    ctx.strokeStyle = `${palette.ink}35`;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Project route points inside mapBox preserving compass direction
    const rawPts: { lat: number; lng: number; label: string }[] =
      mode === "day"
        ? activeDaySpots.map((s) => ({
            lat: s.lat,
            lng: s.lng,
            label: s.title.replace(/\s*\([^)]*\)/g, "").trim().slice(0, 9),
          }))
        : cityPoints.map((c) => ({
            lat: c.lat,
            lng: c.lng,
            label: c.node.city,
          }));

    if (rawPts.length > 0) {
      const lats = rawPts.map((p) => p.lat);
      const lngs = rawPts.map((p) => p.lng);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const padX = 95;
      const padY = 66;
      const innerW = mapBoxW - padX * 2;
      const innerH = mapBoxH - padY * 2;

      const pts = rawPts.map((p, idx) => {
        if (rawPts.length === 1) {
          return { x: contentX + mapBoxW / 2, y: mapBoxY + mapBoxH / 2, label: p.label };
        }
        const spanLng = Math.max(maxLng - minLng, 0.002);
        const spanLat = Math.max(maxLat - minLat, 0.002);
        const nx = (p.lng - minLng) / spanLng;
        const ny = (maxLat - p.lat) / spanLat;
        // Blend slightly with sequence if coordinates nearly identical
        const jitterX = maxLng - minLng < 0.001 ? (idx / (rawPts.length - 1)) * innerW : nx * innerW;
        const jitterY = maxLat - minLat < 0.001 ? innerH / 2 : ny * innerH;
        return {
          x: contentX + padX + jitterX,
          y: mapBoxY + padY + jitterY,
          label: p.label,
        };
      });

      // Gently separate closely clustered stops so mini-map labels never overlap
      const minPinGap = 110;
      for (let iter = 0; iter < 24; iter++) {
        let moved = false;
        for (let i = 0; i < pts.length; i++) {
          for (let j = i + 1; j < pts.length; j++) {
            const dx = pts[j].x - pts[i].x;
            const dy = pts[j].y - pts[i].y;
            const d = Math.hypot(dx, dy);
            if (d < minPinGap) {
              const ang = d > 0.1 ? Math.atan2(dy, dx) : (j * Math.PI * 2) / Math.max(pts.length, 3);
              const push = (minPinGap - d) * 0.48;
              pts[i].x -= Math.cos(ang) * push;
              pts[i].y -= Math.sin(ang) * push;
              pts[j].x += Math.cos(ang) * push;
              pts[j].y += Math.sin(ang) * push;
              moved = true;
            }
          }
        }
        // Keep inside mapBox margins
        for (const p of pts) {
          p.x = Math.max(contentX + 76, Math.min(contentX + mapBoxW - 76, p.x));
          p.y = Math.max(mapBoxY + 46, Math.min(mapBoxY + mapBoxH - 64, p.y));
        }
        if (!moved) break;
      }

      // Draw dashed curved route
      ctx.save();
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 10]);
      ctx.lineCap = "round";
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const bow = Math.min(d * 0.16, 40);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx - (dy / d) * bow, my + (dx / d) * bow, b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();

      // Draw numbered route nodes
      pts.forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 22, 0, Math.PI * 2);
        ctx.fillStyle = palette.accent;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = "900 20px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(idx + 1), pt.x, pt.y + 7);

        // Label pill below dot
        ctx.font = "800 18px system-ui, -apple-system, sans-serif";
        const tw = ctx.measureText(pt.label).width;
        drawRoundedRect(ctx, pt.x - tw / 2 - 12, pt.y + 28, tw + 24, 30, 15);
        ctx.fillStyle = "rgba(255,252,245,0.95)";
        ctx.fill();
        ctx.strokeStyle = `${palette.ink}66`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = palette.ink;
        ctx.fillText(pt.label, pt.x, pt.y + 49);
      });

      // Compass corner badge
      ctx.textAlign = "left";
      ctx.fillStyle = `${palette.ink}99`;
      ctx.font = "800 18px system-ui, -apple-system, sans-serif";
      ctx.fillText("N ↑", contentX + 24, mapBoxY + 38);
    }

    // 7. Numbered Stop List
    const listStartY = mapBoxY + mapBoxH + 44;
    const footerReserve = 96;
    const availH = height - margin - footerReserve - listStartY;
    const itemsToDraw =
      mode === "day"
        ? activeDaySpots.map((sp, idx) => {
            const next = activeDaySpots[idx + 1];
            const leg = next ? `🚶 도보 약 ${estimateWalkMinutes(haversineMeters(sp, next))}분` : "";
            const slot = activeDay?.timeSlots?.[sp.id];
            const slotTxt = slot ? `${TIME_SLOT_META[slot].emoji} ${TIME_SLOT_META[slot].label} · ` : "";
            return {
              num: idx + 1,
              title: sp.title,
              sub: `${slotTxt}${CATEGORY_META[sp.category].emoji} ${sp.district || sp.city}`,
              right: leg,
            };
          })
        : cityPoints.map((cp, idx) => {
            const next = cityPoints[idx + 1];
            let right = "";
            if (next) {
              const rawKm = haversineMeters(cp, next) / 1000;
              const tMode: TransportMode = cp.node.transportToNext ?? (rawKm > 900 ? "flight" : "train");
              const tMeta = TRANSPORT_META[tMode];
              const tr = estimateInterCityTravel(cp, next, tMeta.speedKmh, tMode === "flight");
              right = `${tMeta.emoji} ${tr.timeLabel}`;
            }
            const flag = COUNTRY_FLAGS[cp.node.country] ?? "📍";
            return {
              num: idx + 1,
              title: `${flag} ${cp.node.city} (${cp.node.country})`,
              sub: `${cp.node.dayLabels.join(" · ") || `Step ${idx + 1}`} · ${cp.node.spotCount}개 스팟`,
              right,
            };
          });

    const maxVisibleRows = Math.max(3, Math.floor(availH / 84));
    const shownRows = itemsToDraw.slice(0, maxVisibleRows);
    const rowH = Math.min(82, Math.floor(availH / Math.max(shownRows.length, 1)));

    shownRows.forEach((row, idx) => {
      const y = listStartY + idx * rowH;
      drawRoundedRect(ctx, contentX, y, mapBoxW, rowH - 12, 22);
      ctx.fillStyle = palette.bgTop;
      ctx.fill();
      ctx.strokeStyle = `${palette.ink}22`;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Number circle
      ctx.beginPath();
      ctx.arc(contentX + 34, y + (rowH - 12) / 2, 18, 0, Math.PI * 2);
      ctx.fillStyle = palette.accent;
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 18px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(row.num), contentX + 34, y + (rowH - 12) / 2 + 6);

      // Text
      ctx.textAlign = "left";
      ctx.fillStyle = palette.ink;
      ctx.font = "800 23px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        truncateText(ctx, row.title, mapBoxW - (row.right ? 290 : 100)),
        contentX + 68,
        y + (rowH - 12) / 2 - 2
      );
      ctx.fillStyle = palette.muted;
      ctx.font = "700 17px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        truncateText(ctx, row.sub, mapBoxW - (row.right ? 290 : 100)),
        contentX + 68,
        y + (rowH - 12) / 2 + 21
      );

      if (row.right) {
        ctx.textAlign = "right";
        ctx.fillStyle = palette.accent;
        ctx.font = "800 18px system-ui, -apple-system, sans-serif";
        ctx.fillText(row.right, contentX + mapBoxW - 22, y + (rowH - 12) / 2 + 6);
      }
    });

    if (itemsToDraw.length > shownRows.length) {
      ctx.textAlign = "center";
      ctx.fillStyle = palette.muted;
      ctx.font = "700 18px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        `+ 외 ${itemsToDraw.length - shownRows.length}곳 더 포함됨`,
        width / 2,
        listStartY + shownRows.length * rowH + 14
      );
    }

    // 8. Footer Brand Line
    const footY = height - margin - 34;
    ctx.textAlign = "left";
    ctx.fillStyle = palette.muted;
    ctx.font = "800 20px system-ui, -apple-system, sans-serif";
    ctx.fillText("PinNote · 나만의 파스텔 여행 지도", contentX, footY);

    ctx.textAlign = "right";
    const today = new Date().toISOString().slice(0, 10);
    ctx.fillText(today, width - margin - 52, footY);
  }, [isOpen, mode, aspect, themeKey, tripName, activeDay, activeDaySpots, connectedCities, allPlannedSpots, cityPoints, width, height]);

  if (!isOpen) return null;

  function handleDownloadPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    const safeName = `${tripName}-${mode === "day" ? activeDay?.label ?? "day" : "cities"}`
      .replace(/[^\w가-힣-]+/g, "_")
      .slice(0, 40);
    link.download = `PinNote_${safeName}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2500);
  }

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-[#6b4e3d] bg-[#fffcf5] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#6b4e3d]/15 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff2f6] text-[#f43f5e]">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#5a4236]">여행 엽서 PNG 저장</h2>
              <p className="text-[11px] font-medium text-[#8c7263]">
                내 하루 동선·도시 루트를 고화질 파스텔 카드로 바로 저장하세요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="엽서 닫기"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#6b4e3d]/10 bg-white/80 px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!canDoDay}
              onClick={() => setMode("day")}
              className={`rounded-full px-3 py-1 text-xs font-bold transition disabled:opacity-40 ${
                mode === "day"
                  ? "bg-[#5a4236] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              📍 하루 동선 ({activeDay?.label ?? "Day 1"})
            </button>
            <button
              type="button"
              disabled={!canDoCities}
              onClick={() => setMode("cities")}
              className={`rounded-full px-3 py-1 text-xs font-bold transition disabled:opacity-40 ${
                mode === "cities"
                  ? "bg-[#5a4236] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              🧭 도시 연결 루트 ({connectedCities.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-full bg-slate-100 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setAspect("portrait")}
                className={`rounded-full px-2.5 py-0.5 transition ${
                  aspect === "portrait" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
              >
                4:5 엽서
              </button>
              <button
                type="button"
                onClick={() => setAspect("story")}
                className={`rounded-full px-2.5 py-0.5 transition ${
                  aspect === "story" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                }`}
              >
                9:16 스토리
              </button>
            </div>

            {(Object.keys(THEMES) as ThemeKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setThemeKey(key)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
                  themeKey === key
                    ? "border-[#5a4236] bg-[#fde7a8] text-[#5a4236]"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {THEMES[key].label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Canvas Preview */}
        <div className="flex flex-1 items-center justify-center overflow-y-auto bg-slate-100/70 p-4">
          {!canDoDay && !canDoCities ? (
            <p className="text-xs font-bold text-slate-500">
              먼저 내 일정에 스팟을 1곳 이상 담아주세요.
            </p>
          ) : (
            <canvas
              ref={canvasRef}
              className="max-h-[58vh] w-auto rounded-2xl shadow-lg"
            />
          )}
        </div>

        {/* Download Bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#6b4e3d]/15 bg-[#fffcf5] px-5 py-3">
          <span className="text-[11px] font-semibold text-[#8c7263]">
            해상도 {width} × {height}px PNG
          </span>
          <button
            type="button"
            disabled={!canDoDay && !canDoCities}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#f43f5e] px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_rgba(107,78,61,0.2)] transition hover:bg-rose-600 disabled:opacity-40"
          >
            {downloaded ? (
              <>
                <Check className="h-4 w-4" /> 저장 완료!
              </>
            ) : (
              <>
                <Download className="h-4 w-4" /> 여행 엽서 PNG 다운로드
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

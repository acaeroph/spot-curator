"use client";

import { useEffect, useMemo } from "react";
import { AlertTriangle, BarChart3, Clock, Printer, Wallet, X } from "lucide-react";
import type { Spot } from "@/types";
import { CATEGORY_META } from "@/lib/constants";
import {
  computeDayTimeline,
  estimateDayBudget,
  estimateTotalWalkMinutes,
} from "@/lib/geo";
import { formatDayCalendarDate, TIME_SLOT_META, type DayPlan } from "@/lib/userState";

export const DAY_ROUTE_PALETTE = [
  "#f43f5e", // Day 1: Coral Rose
  "#4f46e5", // Day 2: Indigo
  "#059669", // Day 3: Emerald
  "#d97706", // Day 4: Amber
  "#7c3aed", // Day 5: Violet
  "#0284c7", // Day 6: Sky
];

interface TripInsightsModalProps {
  isOpen: boolean;
  tripName: string;
  startDate?: string;
  days: DayPlan[];
  allSpotsById: Record<string, Spot>;
  notesById: Record<string, string>;
  onClose: () => void;
}

export default function TripInsightsModal({
  isOpen,
  tripName,
  startDate,
  days,
  allSpotsById,
  notesById,
  onClose,
}: TripInsightsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const stats = useMemo(() => {
    const dayRows = days.map((d, idx) => {
      const spList = d.spotIds.map((id) => allSpotsById[id]).filter(Boolean);
      const walkMins = spList.length >= 2 ? estimateTotalWalkMinutes(spList) : 0;
      const budget = estimateDayBudget(spList);
      const timeline = computeDayTimeline(spList, 10);
      const endLabel = timeline.length > 0 ? timeline[timeline.length - 1].endLabel : "";
      const calDate = formatDayCalendarDate(startDate, idx);
      return {
        day: d,
        idx,
        color: DAY_ROUTE_PALETTE[idx % DAY_ROUTE_PALETTE.length],
        calDate,
        spots: spList,
        walkMins,
        budget,
        timeline,
        endLabel,
      };
    });

    let totalSpots = 0;
    let totalWalk = 0;
    let totalMinGbp = 0;
    let totalMaxGbp = 0;
    const catCounts = { beauty: 0, food: 0, travel: 0 };

    for (const row of dayRows) {
      totalSpots += row.spots.length;
      totalWalk += row.walkMins;
      totalMinGbp += row.budget.minGbp;
      totalMaxGbp += row.budget.maxGbp;
      for (const s of row.spots) {
        catCounts[s.category] = (catCounts[s.category] || 0) + 1;
      }
    }

    const krwMin = Math.round((totalMinGbp * 1750) / 10000) * 10000;
    const krwMax = Math.round((totalMaxGbp * 1750) / 10000) * 10000;
    const maxWalk = Math.max(60, ...dayRows.map((r) => r.walkMins));

    return {
      dayRows,
      totalSpots,
      totalWalk,
      krwMin,
      krwMax,
      catCounts,
      maxWalk,
    };
  }, [days, allSpotsById, startDate]);

  if (!isOpen) return null;

  function handlePrintSchedule() {
    const win = window.open("", "_blank", "width=880,height=960");
    if (!win) return;

    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const dayHtml = stats.dayRows
      .filter((r) => r.spots.length > 0)
      .map((row) => {
        const itemsHtml = row.spots
          .map((sp, i) => {
            const tl = row.timeline[i];
            const slot = row.day.timeSlots?.[sp.id];
            const slotTxt = slot ? TIME_SLOT_META[slot].label : "";
            const note = notesById[sp.id] ? `<div class="note">📝 ${escapeHtml(notesById[sp.id])}</div>` : "";
            return `
              <div class="stop">
                <div class="num" style="background:${row.color}">${i + 1}</div>
                <div class="info">
                  <div class="row1">
                    <span class="time">${tl ? `${tl.startLabel}~${tl.endLabel}` : ""}</span>
                    ${slotTxt ? `<span class="slot">${escapeHtml(slotTxt)}</span>` : ""}
                    <strong>${escapeHtml(sp.title)}</strong>
                  </div>
                  <div class="meta">${escapeHtml(sp.city)}${sp.district ? ` · ${escapeHtml(sp.district)}` : ""}${sp.priceRange ? ` · ${escapeHtml(sp.priceRange)}` : ""}</div>
                  <div class="addr">${escapeHtml(sp.address)}</div>
                  ${note}
                </div>
              </div>
            `;
          })
          .join("");
        return `
          <section class="day">
            <h2 style="border-left:5px solid ${row.color};padding-left:10px;">
              ${escapeHtml(row.day.label)}${row.calDate ? ` (${escapeHtml(row.calDate)})` : ""}
              <span class="sub">${row.spots.length}곳 · 도보 약 ${row.walkMins}분${row.budget.label ? ` · ${escapeHtml(row.budget.label)}` : ""}</span>
            </h2>
            ${itemsHtml}
          </section>
        `;
      })
      .join("");

    win.document.write(`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(tripName)} — PinNote 여행 일정표</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif; color: #1e293b; max-width: 780px; margin: 28px auto; padding: 0 20px; }
  header { border-bottom: 2px solid #5a4236; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
  h1 { margin: 0; font-size: 22px; color: #5a4236; }
  .summary { font-size: 12px; color: #64748b; }
  .day { margin-bottom: 24px; page-break-inside: avoid; }
  h2 { font-size: 16px; margin: 0 0 10px; color: #0f172a; }
  h2 .sub { font-size: 12px; font-weight: 500; color: #64748b; margin-left: 8px; }
  .stop { display: flex; gap: 10px; padding: 8px 10px; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 8px; }
  .num { width: 22px; height: 22px; border-radius: 99px; color: #fff; font-size: 11px; font-weight: 800; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-top: 2px; }
  .info { flex: 1; min-width: 0; }
  .row1 { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; }
  .time { font-size: 11px; background: #f1f5f9; padding: 1px 6px; border-radius: 5px; font-weight: 700; color: #334155; }
  .slot { font-size: 10px; background: #fef3c7; padding: 1px 6px; border-radius: 5px; font-weight: 700; color: #92400e; }
  .meta { font-size: 11px; color: #475569; margin-top: 2px; }
  .addr { font-size: 11px; color: #64748b; margin-top: 1px; }
  .note { font-size: 11px; color: #92400e; background: #fffbeb; padding: 3px 6px; border-radius: 6px; margin-top: 4px; }
  @media print { body { margin: 10mm; } }
</style>
</head>
<body>
  <header>
    <div>
      <h1>✈️ ${escapeHtml(tripName)}</h1>
      <div class="summary">PinNote 여행 일정표 · 총 ${stats.totalSpots}곳 · 총 도보 약 ${stats.totalWalk}분${stats.krwMax > 0 ? ` · 예상 약 ₩${stats.krwMin.toLocaleString()}~₩${stats.krwMax.toLocaleString()}` : ""}</div>
    </div>
    <div class="summary">${new Date().toISOString().slice(0, 10)}</div>
  </header>
  ${dayHtml || "<p>담긴 스팟이 없습니다.</p>"}
  <script>window.onload = () => window.print();</script>
</body>
</html>`);
    win.document.close();
  }

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#6b4e3d] bg-[#fffcf5] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-[#fff7e8] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xs">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#5a4236]">
                {tripName} · 여행 요약 & 예산 리포트
              </h2>
              <p className="text-xs font-medium text-[#8c7263]">
                Day별 체력 부담·카테고리 밸런스·원화 환산 예산을 한눈에 점검하세요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="요약 닫기"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-slate-600 hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl border border-[#6b4e3d]/15 bg-white p-3">
              <p className="text-[11px] font-bold text-[#8c7263]">총 일정</p>
              <p className="mt-0.5 text-lg font-black text-[#5a4236]">
                {days.length}일 · {stats.totalSpots}곳
              </p>
            </div>
            <div className="rounded-2xl border border-[#6b4e3d]/15 bg-white p-3">
              <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8c7263]">
                <Clock className="h-3 w-3" /> 총 도보 이동
              </p>
              <p className="mt-0.5 text-lg font-black text-sky-700">
                약 {stats.totalWalk}분
              </p>
            </div>
            <div className="rounded-2xl border border-[#6b4e3d]/15 bg-white p-3">
              <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8c7263]">
                <Wallet className="h-3 w-3" /> 원화 환산 예산
              </p>
              <p className="mt-0.5 text-sm font-black text-emerald-700 sm:text-base">
                {stats.krwMax > 0
                  ? `₩${(stats.krwMin / 10000).toFixed(0)}~${(stats.krwMax / 10000).toFixed(0)}만`
                  : "무료 / 미정"}
              </p>
            </div>
          </div>

          {/* Category Balance */}
          {stats.totalSpots > 0 && (
            <section className="rounded-2xl border border-[#6b4e3d]/15 bg-white p-4">
              <h3 className="text-xs font-black text-[#5a4236]">카테고리 밸런스</h3>
              <div className="mt-2.5 flex h-3 overflow-hidden rounded-full bg-slate-100">
                {(["beauty", "food", "travel"] as const).map((cat) => {
                  const pct = (stats.catCounts[cat] / stats.totalSpots) * 100;
                  if (pct <= 0) return null;
                  const bg =
                    cat === "beauty"
                      ? "bg-rose-400"
                      : cat === "food"
                        ? "bg-amber-400"
                        : "bg-indigo-500";
                  return <div key={cat} className={bg} style={{ width: `${pct}%` }} />;
                })}
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-xs font-bold text-slate-700">
                {(["beauty", "food", "travel"] as const).map((cat) => (
                  <span key={cat}>
                    {CATEGORY_META[cat].emoji} {CATEGORY_META[cat].label}{" "}
                    <strong className="text-slate-900">{stats.catCounts[cat]}곳</strong>
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Day-by-day Walking Load & Finish Time */}
          <section className="space-y-2 rounded-2xl border border-[#6b4e3d]/15 bg-white p-4">
            <h3 className="text-xs font-black text-[#5a4236]">Day별 도보 부담 & 예상 종료 시각</h3>
            <div className="space-y-2.5">
              {stats.dayRows.map((row) => {
                const barPct = Math.min(100, Math.round((row.walkMins / stats.maxWalk) * 100));
                const isHeavy = row.walkMins >= 150 || row.spots.length >= 8;
                return (
                  <div key={row.day.id} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                      <span className="inline-flex items-center gap-1.5 text-slate-800">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ background: row.color }}
                        />
                        {row.day.label}
                        {row.calDate && (
                          <span className="text-[11px] font-semibold text-slate-400">
                            ({row.calDate})
                          </span>
                        )}
                        <span className="text-[11px] font-semibold text-slate-500">
                          · {row.spots.length}곳
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-2 text-[11px]">
                        {row.endLabel && (
                          <span className="text-slate-500">10:00~{row.endLabel}</span>
                        )}
                        <span className="font-extrabold text-sky-700">🚶 {row.walkMins}분</span>
                        {row.budget.label && (
                          <span className="font-extrabold text-emerald-700">
                            {row.budget.label}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${Math.max(row.spots.length > 0 ? 6 : 0, barPct)}%`, background: row.color }}
                      />
                    </div>
                    {isHeavy && (
                      <p className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                        <AlertTriangle className="h-3 w-3" />
                        도보 이동이 많은 일정이에요 — 동선 정렬이나 다른 Day로 나눠 담기를 추천합니다.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Footer with Printable PDF Schedule */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#6b4e3d]/15 bg-[#fff7e8] px-5 py-3">
          <span className="text-[11px] font-semibold text-[#8c7263]">
            비행기·오프라인에서도 볼 수 있는 A4 인쇄/PDF 일정표 지원
          </span>
          <button
            type="button"
            disabled={stats.totalSpots === 0}
            onClick={handlePrintSchedule}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#5a4236] px-4 py-2 text-xs font-black text-white transition hover:bg-[#473329] disabled:opacity-40"
          >
            <Printer className="h-3.5 w-3.5" />
            일정표 인쇄 / PDF 저장
          </button>
        </div>
      </div>
    </div>
  );
}

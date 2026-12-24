"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarPlus, Check, Compass, RefreshCw, Sparkles, X } from "lucide-react";
import type { Spot } from "@/types";
import { CATEGORY_META } from "@/lib/constants";
import {
  estimateDayBudget,
  estimateTotalWalkMinutes,
  estimateWalkMinutes,
  haversineMeters,
} from "@/lib/geo";
import {
  AUTO_PLAN_PACES,
  AUTO_PLAN_VIBES,
  generateSmartDayPlan,
  type AutoPlanPace,
  type AutoPlanVibe,
} from "@/lib/autoItinerary";
import { TIME_SLOT_META, type TimeSlot } from "@/lib/userState";
import type { CityBasecamp } from "@/lib/tripExtras";

interface AutoItineraryModalProps {
  isOpen: boolean;
  city: string;
  citySpots: Spot[];
  activeDayLabel: string;
  existingTripSpotIds: Set<string>;
  basecamp: CityBasecamp | null;
  onClose: () => void;
  onApplyToCurrentDay: (spotIds: string[], timeSlots: Record<string, TimeSlot>) => void;
  onApplyToNewDay: (spotIds: string[], timeSlots: Record<string, TimeSlot>) => void;
}

export default function AutoItineraryModal({
  isOpen,
  city,
  citySpots,
  activeDayLabel,
  existingTripSpotIds,
  basecamp,
  onClose,
  onApplyToCurrentDay,
  onApplyToNewDay,
}: AutoItineraryModalProps) {
  const [vibe, setVibe] = useState<AutoPlanVibe>("balanced");
  const [pace, setPace] = useState<AutoPlanPace>("standard");
  const [anchorMode, setAnchorMode] = useState<"auto" | "basecamp" | string>("auto");
  const [seed, setSeed] = useState(1);

  useEffect(() => {
    if (!isOpen) return;
    setSeed(1);
    setAnchorMode(basecamp ? "basecamp" : "auto");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, basecamp, onClose]);

  // Top neighborhoods in this city with >= 3 spots for optional area focus
  const topDistricts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of citySpots) {
      const d = (s.district || "").split("·")[0].trim();
      if (d && d !== city) {
        counts.set(d, (counts.get(d) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .filter(([, cnt]) => cnt >= 3)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);
  }, [citySpots, city]);

  const generated = useMemo(() => {
    if (!isOpen) return { spots: [], timeSlots: {}, anchorLabel: "" };
    return generateSmartDayPlan({
      citySpots,
      vibe,
      pace,
      excludeIds: existingTripSpotIds,
      anchorPoint: anchorMode === "basecamp" ? basecamp : null,
      anchorDistrict:
        anchorMode !== "auto" && anchorMode !== "basecamp" ? anchorMode : null,
      seed,
    });
  }, [isOpen, citySpots, vibe, pace, existingTripSpotIds, anchorMode, basecamp, seed]);

  if (!isOpen) return null;

  const totalWalk =
    generated.spots.length >= 2 ? estimateTotalWalkMinutes(generated.spots) : 0;
  const budget = estimateDayBudget(generated.spots);
  const spotIds = generated.spots.map((s) => s.id);

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#6b4e3d] bg-[#fffcf5] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-gradient-to-r from-[#fff3f6] via-[#fffaf0] to-[#eef2ff] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-indigo-600 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#5a4236]">
                {city} · 원클릭 하루 코스 자동 생성
              </h2>
              <p className="text-xs font-medium text-[#7b6152]">
                취향과 강도를 고르면 최단 도보 동선과 시간대까지 한 번에 짜드려요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="자동 코스 닫기"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-slate-600 hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls + Live Route Preview */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 1. Vibe Selector */}
          <div>
            <p className="mb-1.5 text-[11px] font-black text-[#7b6152]">1. 여행 취향</p>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {AUTO_PLAN_VIBES.map((item) => {
                const active = vibe === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setVibe(item.id)}
                    className={`rounded-2xl border p-2.5 text-left transition ${
                      active
                        ? "border-[#5a4236] bg-[#5a4236] text-white shadow-xs"
                        : "border-[#6b4e3d]/15 bg-white text-[#5a4236] hover:border-[#6b4e3d]/40"
                    }`}
                  >
                    <div className="text-xs font-black">
                      {item.emoji} {item.label}
                    </div>
                    <p
                      className={`mt-0.5 line-clamp-1 text-[10px] font-medium ${
                        active ? "text-amber-100" : "text-[#8c7263]"
                      }`}
                    >
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Pace & Starting Area */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="mb-1.5 text-[11px] font-black text-[#7b6152]">2. 일정 강도</p>
              <div className="inline-flex rounded-xl border border-[#6b4e3d]/20 bg-white p-0.5">
                {AUTO_PLAN_PACES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPace(p.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      pace === p.id
                        ? "bg-[#f43f5e] text-white"
                        : "text-[#6b4e3d] hover:bg-[#fff2f6]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {(basecamp || topDistricts.length > 0) && (
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 text-[11px] font-black text-[#7b6152]">3. 출발 구역</p>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setAnchorMode("auto")}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                      anchorMode === "auto"
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    ✨ 추천 중심
                  </button>
                  {basecamp && (
                    <button
                      type="button"
                      onClick={() => setAnchorMode("basecamp")}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        anchorMode === "basecamp"
                          ? "bg-indigo-600 text-white"
                          : "bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                      }`}
                    >
                      🏨 내 숙소 출발
                    </button>
                  )}
                  {topDistricts.slice(0, 5).map((dist) => (
                    <button
                      key={dist}
                      type="button"
                      onClick={() => setAnchorMode(dist)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        anchorMode === dist
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {dist}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Generated Route Preview */}
          <div className="rounded-2xl border border-[#6b4e3d]/20 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-black text-[#5a4236]">
                  <Compass className="h-3.5 w-3.5 text-[#f43f5e]" />
                  추천 코스 미리보기 ({generated.anchorLabel || city})
                </span>
                {totalWalk > 0 && (
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-800">
                    🚶 총 도보 약 {totalWalk}분
                  </span>
                )}
                {budget.label && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                    💳 {budget.label}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSeed((s) => s + 1)}
                className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/25 bg-[#fffaf0] px-2.5 py-1 text-[11px] font-bold text-[#5a4236] transition hover:bg-[#fde7a8]/60"
              >
                <RefreshCw className="h-3 w-3" /> 다른 조합 뽑기
              </button>
            </div>

            {generated.spots.length === 0 ? (
              <p className="py-6 text-center text-xs font-semibold text-slate-400">
                {city}의 스팟 데이터가 부족해 코스를 생성할 수 없습니다.
              </p>
            ) : (
              <ol className="space-y-1.5">
                {generated.spots.map((sp, idx) => {
                  const next = generated.spots[idx + 1];
                  const slot = generated.timeSlots[sp.id];
                  const slotMeta = slot ? TIME_SLOT_META[slot] : null;
                  const walkMin = next ? estimateWalkMinutes(haversineMeters(sp, next)) : null;
                  return (
                    <li key={sp.id}>
                      <div className="flex items-center gap-2.5 rounded-xl bg-slate-50/90 px-3 py-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f43f5e] text-[11px] font-black text-white">
                          {idx + 1}
                        </span>
                        {slotMeta && (
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${slotMeta.badgeClass}`}
                          >
                            {slotMeta.emoji} {slotMeta.label}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-900">
                            {CATEGORY_META[sp.category].emoji} {sp.title}
                          </p>
                          <p className="truncate text-[10px] text-slate-500">
                            {sp.district || sp.city} · {sp.subtitle}
                          </p>
                        </div>
                      </div>
                      {walkMin !== null && (
                        <div className="ml-6 py-0.5 pl-3 text-[10px] font-semibold text-slate-400">
                          ↓ 도보 약 {walkMin}분
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[#6b4e3d]/15 bg-[#fff7e8] px-5 py-3">
          <button
            type="button"
            disabled={spotIds.length === 0}
            onClick={() => {
              onApplyToNewDay(spotIds, generated.timeSlots);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#6b4e3d]/35 bg-white px-4 py-2 text-xs font-extrabold text-[#5a4236] transition hover:bg-slate-50 disabled:opacity-40"
          >
            <CalendarPlus className="h-3.5 w-3.5" /> 새 Day로 추가
          </button>
          <button
            type="button"
            disabled={spotIds.length === 0}
            onClick={() => {
              onApplyToCurrentDay(spotIds, generated.timeSlots);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#f43f5e] px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_rgba(107,78,61,0.2)] transition hover:bg-rose-600 disabled:opacity-40"
          >
            <Check className="h-4 w-4" /> {activeDayLabel}에 바로 적용
          </button>
        </div>
      </div>
    </div>
  );
}

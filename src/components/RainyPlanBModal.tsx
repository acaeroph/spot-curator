"use client";

import { useEffect } from "react";
import { ArrowRightLeft, CheckCircle2, CloudRain, Sparkles, X } from "lucide-react";
import type { Spot } from "@/types";
import { estimateWalkMinutes, formatDistance } from "@/lib/geo";
import type { RainyPlanBSuggestion } from "@/lib/tripExtras";

interface RainyPlanBModalProps {
  isOpen: boolean;
  dayLabel: string;
  suggestions: RainyPlanBSuggestion[];
  onClose: () => void;
  onReplaceSpot: (outdoorSpotId: string, indoorSpot: Spot) => void;
  onReplaceAll: (pairs: { outdoorSpotId: string; indoorSpot: Spot }[]) => void;
}

export default function RainyPlanBModal({
  isOpen,
  dayLabel,
  suggestions,
  onClose,
  onReplaceSpot,
  onReplaceAll,
}: RainyPlanBModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const batchPairs = suggestions
    .filter((s) => s.alternatives.length > 0)
    .map((s) => ({
      outdoorSpotId: s.outdoorSpot.id,
      indoorSpot: s.alternatives[0].spot,
    }));

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-2 border-sky-700/30 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sky-100 bg-gradient-to-r from-sky-50 to-indigo-50 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-600 text-white shadow-xs">
              <CloudRain className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900">
                {dayLabel} · 비 오는 날 플랜 B
              </h2>
              <p className="text-xs font-medium text-slate-600">
                야외 스팟 근처(1.5km 이내)의 실내 대체 명소를 추천해 드려요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="플랜 B 닫기"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-slate-600 hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {suggestions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/50 px-6 py-10 text-center">
              <CheckCircle2 className="h-9 w-9 text-emerald-600" />
              <p className="mt-2.5 text-sm font-bold text-slate-800">
                이미 비 오는 날에도 완벽한 실내 위주 일정이에요!
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {dayLabel}에는 야외 공원·거리 스팟이 감지되지 않았습니다.
              </p>
            </div>
          ) : (
            suggestions.map(({ outdoorSpot, alternatives }) => (
              <div
                key={outdoorSpot.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      야외 스팟 감지
                    </span>
                    <p className="mt-1 truncate text-xs font-black text-slate-900">
                      {outdoorSpot.title}
                    </p>
                  </div>
                </div>

                {alternatives.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    반경 1.5km 이내에 추천할 실내 대체 스팟이 없습니다.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-1.5">
                    {alternatives.map(({ spot, meters, reason }) => (
                      <div
                        key={spot.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                              {reason}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              {formatDistance(meters)} · 도보 {estimateWalkMinutes(meters)}분
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs font-bold text-slate-900">
                            {spot.title}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onReplaceSpot(outdoorSpot.id, spot)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-sky-700"
                        >
                          <ArrowRightLeft className="h-3 w-3" /> 교체
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        {batchPairs.length > 0 && (
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
            <span className="text-[11px] font-semibold text-slate-500">
              야외 {batchPairs.length}곳을 최적의 근처 실내 스팟으로 교체
            </span>
            <button
              type="button"
              onClick={() => {
                onReplaceAll(batchPairs);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              한 번에 모두 실내로 전환
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

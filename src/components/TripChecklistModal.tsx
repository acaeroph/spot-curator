"use client";

import { useEffect, useState } from "react";
import { Check, ClipboardCheck, Luggage, Plus, Ticket, Trash2, X } from "lucide-react";
import type { ChecklistItem } from "@/lib/userState";

interface TripChecklistModalProps {
  isOpen: boolean;
  tripName: string;
  items: ChecklistItem[];
  onClose: () => void;
  onToggleItem: (item: ChecklistItem) => void;
  onAddCustomItem: (text: string) => void;
  onDeleteCustomItem: (id: string) => void;
  onSelectSpot?: (spotId: string) => void;
}

export default function TripChecklistModal({
  isOpen,
  tripName,
  items,
  onClose,
  onToggleItem,
  onAddCustomItem,
  onDeleteCustomItem,
  onSelectSpot,
}: TripChecklistModalProps) {
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const bookings = items.filter((i) => i.group === "booking");
  const packing = items.filter((i) => i.group === "packing");
  const custom = items.filter((i) => i.group === "custom");
  const doneCount = items.filter((i) => i.checked).length;
  const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAddCustomItem(trimmed);
    setDraft("");
  }

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[86vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-[#6b4e3d] bg-[#fffcf5] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-[#fff7e8] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-xs">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#5a4236]">
                {tripName} · 준비물 & 예약 체크
              </h2>
              <p className="text-xs font-semibold text-[#8c7263]">
                {doneCount}/{items.length} 완료 ({pct}%)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="체크리스트 닫기"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-slate-600 hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full shrink-0 bg-slate-200/70">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Sections */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 1. Booking Alerts */}
          {bookings.length > 0 && (
            <section>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-black text-rose-700">
                <Ticket className="h-3.5 w-3.5" /> 사전 예약 · 티켓 확인 ({bookings.length})
              </h3>
              <div className="space-y-1.5">
                {bookings.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                      item.checked
                        ? "border-emerald-200 bg-emerald-50/50"
                        : "border-rose-200/80 bg-white"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleItem(item)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          item.checked
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-rose-300 bg-white"
                        }`}
                      >
                        {item.checked && <Check className="h-3 w-3" />}
                      </span>
                      <span
                        className={`truncate text-xs font-bold ${
                          item.checked ? "text-slate-400 line-through" : "text-slate-800"
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                    {item.spotId && onSelectSpot && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSpot(item.spotId!);
                          onClose();
                        }}
                        className="shrink-0 rounded-lg bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                      >
                        보기
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 2. Destination-Specific & Universal Packing */}
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-black text-[#5a4236]">
              <Luggage className="h-3.5 w-3.5 text-indigo-600" /> 여행지 맞춤 준비물
            </h3>
            <div className="space-y-1.5">
              {packing.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleItem(item)}
                  className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                    item.checked
                      ? "border-emerald-200 bg-emerald-50/50"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      item.checked
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                  >
                    {item.checked && <Check className="h-3 w-3" />}
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      item.checked ? "text-slate-400 line-through" : "text-slate-800"
                    }`}
                  >
                    {item.text}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 3. Custom Items */}
          {custom.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-black text-[#5a4236]">나만의 체크 항목</h3>
              <div className="space-y-1.5">
                {custom.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleItem(item)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          item.checked
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {item.checked && <Check className="h-3 w-3" />}
                      </span>
                      <span
                        className={`truncate text-xs font-bold ${
                          item.checked ? "text-slate-400 line-through" : "text-slate-800"
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomItem(item.id)}
                      aria-label="항목 삭제"
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Add Custom Item Bar */}
        <form
          onSubmit={handleAdd}
          className="flex shrink-0 items-center gap-2 border-t border-[#6b4e3d]/15 bg-[#fff7e8] px-5 py-3"
        >
          <input
            id="trip-checklist-new-item"
            name="trip-checklist-new-item"
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="직접 챙길 준비물 추가 (예: 상비약, 카메라 충전기...)"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-900"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> 추가
          </button>
        </form>
      </div>
    </div>
  );
}

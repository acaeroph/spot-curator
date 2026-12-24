"use client";

import { useEffect, useRef, useState } from "react";
import { Award, Camera, Check, Download, MapPin, Puzzle, Stamp, Upload, X } from "lucide-react";
import type { Spot } from "@/types";
import { COUNTRY_FLAGS } from "@/lib/constants";
import type { PassportStamp, PassportSummary } from "@/lib/tripExtras";

interface PassportBookModalProps {
  isOpen: boolean;
  summary: PassportSummary;
  photoMemories?: Record<string, string>;
  allSpotsById?: Record<string, Spot>;
  onClose: () => void;
  onSelectCity: (city: string) => void;
  onSelectSpot?: (spotId: string) => void;
  onOpenWorldMap: () => void;
  onExportBackup?: () => void;
  onImportBackup?: (rawJson: string) => void;
}

function StampInkBadge({ stamp }: { stamp: PassportStamp }) {
  const flag = COUNTRY_FLAGS[stamp.country] ?? "🌍";
  const isStamped = stamp.status === "stamped";
  const ink = isStamped ? stamp.accentColor : "#94a3b8";

  return (
    <div
      style={{ transform: `rotate(${stamp.rotation.toFixed(1)}deg)` }}
      className="relative mx-auto flex h-28 w-28 items-center justify-center transition-transform duration-200 group-hover:scale-105 group-hover:rotate-0"
    >
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-[0_1px_1px_rgba(90,66,54,0.12)]">
        {stamp.shape === "circle" && (
          <>
            <circle
              cx="60"
              cy="60"
              r="53"
              fill={isStamped ? `${ink}12` : "#f8fafc"}
              stroke={ink}
              strokeWidth="3"
              strokeDasharray={isStamped ? undefined : "5 4"}
            />
            <circle cx="60" cy="60" r="45" fill="none" stroke={ink} strokeWidth="1.2" strokeDasharray="3 2.5" />
          </>
        )}
        {stamp.shape === "oval" && (
          <>
            <ellipse
              cx="60"
              cy="60"
              rx="55"
              ry="44"
              fill={isStamped ? `${ink}12` : "#f8fafc"}
              stroke={ink}
              strokeWidth="3"
              strokeDasharray={isStamped ? undefined : "5 4"}
            />
            <ellipse cx="60" cy="60" rx="47" ry="36" fill="none" stroke={ink} strokeWidth="1.2" />
          </>
        )}
        {stamp.shape === "rect" && (
          <>
            <rect
              x="8"
              y="18"
              width="104"
              height="84"
              rx="14"
              fill={isStamped ? `${ink}12` : "#f8fafc"}
              stroke={ink}
              strokeWidth="3"
              strokeDasharray={isStamped ? undefined : "5 4"}
            />
            <rect x="15" y="25" width="90" height="70" rx="9" fill="none" stroke={ink} strokeWidth="1.2" />
          </>
        )}
        {stamp.shape === "hex" && (
          <>
            <polygon
              points="60,8 106,34 106,86 60,112 14,86 14,34"
              fill={isStamped ? `${ink}12` : "#f8fafc"}
              stroke={ink}
              strokeWidth="3"
              strokeLinejoin="round"
              strokeDasharray={isStamped ? undefined : "5 4"}
            />
            <polygon
              points="60,17 98,39 98,81 60,103 22,81 22,39"
              fill="none"
              stroke={ink}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </>
        )}

        <text
          x="60"
          y="39"
          textAnchor="middle"
          fontSize="16"
        >
          {flag}
        </text>
        <text
          x="60"
          y="63"
          textAnchor="middle"
          fontSize={stamp.city.length > 5 ? "11" : "13.5"}
          fontWeight="900"
          fill={ink}
        >
          {stamp.city.slice(0, 7)}
        </text>
        <text
          x="60"
          y="78"
          textAnchor="middle"
          fontSize="8.5"
          fontWeight="800"
          fill={ink}
          opacity="0.82"
        >
          {isStamped ? `STAMPED · ${stamp.visitedCount}곳` : `PLANNED · ${stamp.plannedCount}곳`}
        </text>
        <text
          x="60"
          y="92"
          textAnchor="middle"
          fontSize="7.5"
          fontWeight="700"
          fill={ink}
          opacity="0.65"
        >
          PINNOTE PASS
        </text>
      </svg>
    </div>
  );
}

export default function PassportBookModal({
  isOpen,
  summary,
  photoMemories = {},
  allSpotsById = {},
  onClose,
  onSelectCity,
  onSelectSpot,
  onOpenWorldMap,
  onExportBackup,
  onImportBackup,
}: PassportBookModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backedUp, setBackedUp] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-[#6b4e3d] bg-[#fffcf5] shadow-2xl">
        {/* Passport Cover-Inspired Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-[#6b4e3d]/20 bg-gradient-to-r from-[#5a4236] via-[#6b4e3d] to-[#7c5c49] px-5 py-4 text-[#fffcf5]">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#fde7a8]/60 bg-[#fde7a8]/15 text-xl">
              {summary.rankEmoji}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight">PinNote 여행 여권</h2>
                <span className="rounded-full bg-[#fde7a8] px-2.5 py-0.5 text-[11px] font-black text-[#5a4236]">
                  {summary.rankTitle}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#fde7a8]/90">{summary.nextMilestoneText}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="여권 닫기"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stats Ribbon */}
        <div className="grid shrink-0 grid-cols-3 gap-2 border-b border-[#6b4e3d]/15 bg-[#fff7e8] px-5 py-3 text-center">
          <div className="rounded-2xl border border-[#6b4e3d]/15 bg-white/80 py-2">
            <p className="text-[11px] font-bold text-[#8c7263]">입국 스탬프</p>
            <p className="mt-0.5 text-lg font-black text-[#e11d48]">
              {summary.visitedCityCount}
              <span className="ml-0.5 text-xs font-bold text-[#8c7263]">도시</span>
            </p>
          </div>
          <div className="rounded-2xl border border-[#6b4e3d]/15 bg-white/80 py-2">
            <p className="text-[11px] font-bold text-[#8c7263]">계획 · 방문 국가</p>
            <p className="mt-0.5 text-lg font-black text-[#5a4236]">
              {summary.countryCount}
              <span className="ml-0.5 text-xs font-bold text-[#8c7263]">개국</span>
            </p>
          </div>
          <div className="rounded-2xl border border-[#6b4e3d]/15 bg-white/80 py-2">
            <p className="text-[11px] font-bold text-[#8c7263]">다녀온 스팟</p>
            <p className="mt-0.5 text-lg font-black text-emerald-600">
              {summary.totalVisitedSpots}
              <span className="ml-0.5 text-xs font-bold text-[#8c7263]">곳</span>
            </p>
          </div>
        </div>

        {/* Stamp Grid & Personal Photo Diary Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {Object.keys(photoMemories).length > 0 && (
            <section className="rounded-2xl border border-[#6b4e3d]/15 bg-white/90 p-3.5">
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-black text-[#5a4236]">
                <Camera className="h-3.5 w-3.5 text-[#f43f5e]" />
                내가 남긴 여행 포토 일기 ({Object.keys(photoMemories).length}장)
              </h3>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {Object.entries(photoMemories).map(([spotId, dataUrl]) => {
                  const sp = allSpotsById[spotId];
                  return (
                    <button
                      key={spotId}
                      type="button"
                      onClick={() => {
                        if (sp) onSelectCity(sp.city);
                        if (onSelectSpot) onSelectSpot(spotId);
                        onClose();
                      }}
                      className="w-28 shrink-0 overflow-hidden rounded-xl border border-[#6b4e3d]/20 bg-[#fffcf5] p-1 text-left shadow-2xs transition hover:border-[#f43f5e]"
                    >
                      <img
                        src={dataUrl}
                        alt={sp?.title || "여행 사진"}
                        className="h-20 w-full rounded-lg object-cover"
                      />
                      <p className="mt-1 truncate px-0.5 text-[10px] font-bold text-[#5a4236]">
                        {sp?.title || "추억 스팟"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {summary.stamps.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#6b4e3d]/25 bg-white/70 px-6 py-12 text-center">
              <Stamp className="h-10 w-10 text-[#f43f5e]" />
              <p className="mt-3 text-sm font-black text-[#5a4236]">
                아직 여권 페이지가 비어 있어요
              </p>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#7b6152]">
                여행 일정에 도시를 담으면 <strong className="text-[#5a4236]">예정 스탬프</strong>가,
                스팟 상세에서 <strong className="text-emerald-700">&ldquo;가본 곳&rdquo;</strong>을 체크하면
                선명한 <strong className="text-[#e11d48]">정식 입국 스탬프</strong>가 찍힙니다.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {summary.stamps.map((stamp) => (
                <button
                  key={`${stamp.country}-${stamp.city}`}
                  type="button"
                  onClick={() => {
                    onSelectCity(stamp.city);
                    onClose();
                  }}
                  className="group flex flex-col items-center rounded-2xl border border-[#6b4e3d]/15 bg-white/90 p-3 text-center transition hover:border-[#6b4e3d]/45 hover:bg-[#fffaf0] hover:shadow-sm"
                >
                  <StampInkBadge stamp={stamp} />
                  <p className="mt-1.5 text-xs font-black text-[#5a4236]">
                    {stamp.city}
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#8c7263]">
                    <MapPin className="h-2.5 w-2.5" />
                    {stamp.country}
                    {stamp.status === "stamped" ? " · 방문 완료" : " · 여행 예정"}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer with World Map + Full Data Backup / Restore */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#6b4e3d]/15 bg-[#fff7e8] px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {onExportBackup && (
              <button
                type="button"
                onClick={() => {
                  onExportBackup();
                  setBackedUp(true);
                  window.setTimeout(() => setBackedUp(false), 2600);
                }}
                title="내 여행·찜·스탬프·메모를 JSON 파일로 백업"
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                  backedUp
                    ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                    : "border-[#6b4e3d]/30 bg-white text-[#5a4236] hover:bg-slate-50"
                }`}
              >
                {backedUp ? (
                  <>
                    <Check className="h-3 w-3" /> 백업 저장됨
                  </>
                ) : (
                  <>
                    <Download className="h-3 w-3" /> 백업 저장
                  </>
                )}
              </button>
            )}
            {onImportBackup && (
              <>
                <input
                  ref={fileInputRef}
                  id="pinnote-backup-file"
                  name="pinnote-backup-file"
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === "string") {
                        onImportBackup(reader.result);
                      }
                    };
                    reader.readAsText(file);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="백업 JSON 파일에서 여행 데이터 복원"
                  className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/30 bg-white px-3 py-1.5 text-[11px] font-bold text-[#5a4236] transition hover:bg-slate-50"
                >
                  <Upload className="h-3 w-3" /> 복원
                </button>
              </>
            )}
            <span className="hidden items-center gap-1 text-[11px] font-bold text-[#7b6152] sm:inline-flex">
              <Award className="h-3.5 w-3.5 text-amber-600" />
              스탬프 클릭 시 도시 이동
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenWorldMap();
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#fde7a8] px-3.5 py-1.5 text-xs font-black text-[#5a4236] transition hover:bg-amber-200"
          >
            <Puzzle className="h-3.5 w-3.5" />
            세계지도 퍼즐 보기
          </button>
        </div>
      </div>
    </div>
  );
}

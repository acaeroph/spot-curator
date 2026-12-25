"use client";

import { useEffect, useRef, useState } from "react";
import {
  Building2,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Copy,
  Heart,
  ImagePlus,
  Lightbulb,
  MapPin,
  Navigation,
  NotebookPen,
  Plus,
  Share2,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { Spot } from "@/types";
import type { DayPlan } from "@/lib/userState";
import { CATEGORY_META } from "@/lib/constants";
import { estimateWalkMinutes, formatDistance } from "@/lib/geo";
import CategoryPlaceholder from "./CategoryPlaceholder";

export interface NearbySpotItem {
  spot: Spot;
  meters: number;
}

interface SpotDetailModalProps {
  spot: Spot | null;
  isFavorite: boolean;
  isVisited: boolean;
  note: string;
  distanceLabel?: string;
  activeDayLabel?: string;
  isInActiveDay?: boolean;
  itineraryDays?: DayPlan[];
  nearbySpots?: NearbySpotItem[];
  similarSpots?: Spot[];
  userPhotoUrl?: string | null;
  onClose: () => void;
  onSelectNearbySpot?: (spot: Spot) => void;
  onToggleActiveDay?: (spotId: string) => void;
  onToggleSpotInDay?: (dayId: string, spotId: string) => void;
  onAddDayWithSpot?: (spotId: string) => void;
  onToggleFavorite: (spotId: string) => void;
  onToggleVisited: (spotId: string) => void;
  onSaveNote: (spotId: string, note: string) => void;
  onSaveUserPhoto?: (spotId: string, file: File) => Promise<void>;
  onDeleteUserPhoto?: (spotId: string) => Promise<void>;
  onShareSpot?: (spotId: string) => void;
  onCopyAddress?: (address: string) => void;
  onSetAsBasecamp?: (spot: Spot) => void;
  onDeleteSpot?: (spotId: string) => void;
  onUpdateSpotImage?: (spotId: string, imageUrl: string) => Promise<void>;
}

const clientPlacesPhotoCache = new Map<string, string | null>();
let placesApiUnavailable = false;

export default function SpotDetailModal({
  spot,
  isFavorite,
  isVisited,
  note,
  distanceLabel,
  activeDayLabel,
  isInActiveDay = false,
  itineraryDays = [],
  nearbySpots = [],
  similarSpots = [],
  userPhotoUrl = null,
  onClose,
  onSelectNearbySpot,
  onToggleActiveDay,
  onToggleSpotInDay,
  onAddDayWithSpot,
  onToggleFavorite,
  onToggleVisited,
  onSaveNote,
  onSaveUserPhoto,
  onDeleteUserPhoto,
  onShareSpot,
  onCopyAddress,
  onSetAsBasecamp,
  onDeleteSpot,
  onUpdateSpotImage,
}: SpotDetailModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [resolvedPhotoUrl, setResolvedPhotoUrl] = useState<string | null>(null);
  const [animeStyle, setAnimeStyle] = useState(true);
  const [editingImage, setEditingImage] = useState(false);
  const [imageDraft, setImageDraft] = useState("");
  const [savingImage, setSavingImage] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [savingUserPhoto, setSavingUserPhoto] = useState(false);
  const dayPickerRef = useRef<HTMLDivElement | null>(null);
  const userPhotoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
    setEditingImage(false);
    setShowDayPicker(false);
    setImageDraft(spot?.imageUrl ?? "");
    setNoteDraft(note);
    setNoteSaved(false);
    setResolvedPhotoUrl(null);
  }, [spot?.id, spot?.imageUrl, note]);

  // Close day dropdown or modal with Escape key
  useEffect(() => {
    if (!spot) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showDayPicker) {
        e.stopPropagation();
        setShowDayPicker(false);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [spot, showDayPicker, onClose]);

  // Close day dropdown on outside click without an invisible backdrop blocking modal X / buttons
  useEffect(() => {
    if (!showDayPicker) return;
    const handleOutside = (e: MouseEvent) => {
      if (dayPickerRef.current && !dayPickerRef.current.contains(e.target as Node)) {
        setShowDayPicker(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showDayPicker]);

  // If spot has no Wikimedia photo yet, attempt official Google Places API photo lookup (when configured)
  useEffect(() => {
    if (!spot || spot.imageUrl || placesApiUnavailable) return;
    const cached = clientPlacesPhotoCache.get(spot.id);
    if (cached !== undefined) {
      setResolvedPhotoUrl(cached);
      return;
    }
    const eng = spot.title.match(/\(([^)]+)\)/)?.[1] || spot.title;
    let cancelled = false;
    fetch(
      `/api/spot-photo?title=${encodeURIComponent(eng)}&city=${encodeURIComponent(
        spot.city
      )}&lat=${spot.lat}&lng=${spot.lng}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { configured?: boolean; photoUrl?: string | null } | null) => {
        if (cancelled || !data) return;
        if (data.configured === false) {
          placesApiUnavailable = true;
          return;
        }
        const url = data.photoUrl ?? null;
        clientPlacesPhotoCache.set(spot.id, url);
        setResolvedPhotoUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [spot]);

  if (!spot) return null;

  const cat = CATEGORY_META[spot.category];
  const displayPhotoUrl = spot.imageUrl || resolvedPhotoUrl || "";
  const hasPhoto = Boolean(displayPhotoUrl) && !imgFailed;

  const engName = spot.title.match(/\(([^)]+)\)/)?.[1] || spot.title;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${engName} ${spot.city}`
  )}`;

  async function handleSaveImage() {
    if (!spot || !onUpdateSpotImage) return;
    setSavingImage(true);
    try {
      await onUpdateSpotImage(spot.id, imageDraft.trim());
      setEditingImage(false);
      setImgFailed(false);
    } finally {
      setSavingImage(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-end bg-slate-950/35 backdrop-blur-[2px] sm:items-stretch">
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-full sm:max-w-[440px] sm:rounded-none sm:rounded-l-3xl">
        {/* Hidden SVG filter for real-time warm pastel anime cel-shading of real place photos */}
        <svg className="pointer-events-none absolute h-0 w-0" aria-hidden="true">
          <defs>
            <filter id="pinnote-anime-filter" colorInterpolationFilters="sRGB">
              {/* Soft painterly smoothing */}
              <feGaussianBlur in="SourceGraphic" stdDeviation="0.55" result="smooth" />
              {/* Gentle cel-shaded pastel tonal steps */}
              <feComponentTransfer in="smooth" result="cel">
                <feFuncR type="discrete" tableValues="0.06 0.16 0.28 0.42 0.56 0.70 0.82 0.92 0.99" />
                <feFuncG type="discrete" tableValues="0.05 0.15 0.27 0.41 0.55 0.69 0.81 0.91 0.98" />
                <feFuncB type="discrete" tableValues="0.07 0.17 0.29 0.43 0.57 0.71 0.83 0.92 0.99" />
              </feComponentTransfer>
              {/* Blend cel-shaded paint with smooth detail so photos stay crisp and charming */}
              <feBlend in="cel" in2="smooth" mode="normal" result="painted" />
              <feColorMatrix
                in="painted"
                type="saturate"
                values="1.28"
                result="vibrant"
              />
              {/* Subtle warm sunlight lift */}
              <feComponentTransfer in="vibrant" result="warm">
                <feFuncR type="linear" slope="1.05" intercept="0.02" />
                <feFuncG type="linear" slope="1.02" intercept="0.015" />
                <feFuncB type="linear" slope="0.98" intercept="0.01" />
              </feComponentTransfer>
              {/* Delicate anime ink edge extraction */}
              <feConvolveMatrix
                in="SourceGraphic"
                order="3"
                kernelMatrix="-1 -1 -1 -1 8 -1 -1 -1 -1"
                preserveAlpha="true"
                result="edgesRaw"
              />
              <feColorMatrix
                in="edgesRaw"
                type="matrix"
                values="-0.35 -0.35 -0.35 0 1
                        -0.38 -0.38 -0.38 0 0.98
                        -0.42 -0.42 -0.42 0 0.96
                         0     0     0    1 0"
                result="inkMask"
              />
              <feBlend in="warm" in2="inkMask" mode="multiply" />
            </filter>
          </defs>
        </svg>

        {/* Hero Image (Real Place Photo with Anime Stylizer or Minimal Fallback) */}
        <div className={`relative w-full shrink-0 overflow-hidden bg-slate-900 ${hasPhoto ? "h-56" : "h-44"}`}>
          {hasPhoto ? (
            <img
              src={displayPhotoUrl}
              alt={spot.title}
              onError={() => setImgFailed(true)}
              style={
                animeStyle
                  ? { filter: "url(#pinnote-anime-filter) contrast(1.04) brightness(1.03)" }
                  : undefined
              }
              className="h-full w-full object-cover transition-[filter] duration-200"
            />
          ) : (
            <CategoryPlaceholder category={spot.category} spot={spot} variant="dark" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />

          <div className="absolute right-4 top-4 flex items-center gap-2">
            {onShareSpot && (
              <button
                type="button"
                onClick={() => onShareSpot(spot.id)}
                aria-label="공유 링크 복사"
                title="공유 링크 복사"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-md backdrop-blur transition hover:bg-white"
              >
                <Share2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleFavorite(spot.id)}
              aria-label={isFavorite ? "찜 해제" : "찜하기"}
              className={`flex h-9 w-9 items-center justify-center rounded-full shadow-md backdrop-blur transition ${
                isFavorite
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "bg-white/90 text-slate-700 hover:bg-white"
              }`}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? "fill-current" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-md backdrop-blur transition hover:bg-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="absolute left-4 top-4 flex flex-wrap items-center gap-1.5 pr-32">
            <span className="rounded-full border bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800">
              {cat.emoji} {cat.label}
            </span>
            {spot.cityRank && spot.cityRank <= 30 && (
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-black shadow-xs backdrop-blur ${
                  spot.cityRank <= 3
                    ? "bg-amber-400/95 text-slate-950"
                    : "bg-slate-900/80 text-amber-200"
                }`}
              >
                {spot.cityRank === 1
                  ? "🥇"
                  : spot.cityRank === 2
                    ? "🥈"
                    : spot.cityRank === 3
                      ? "🥉"
                      : "🏆"}{" "}
                {spot.city} 인기 {spot.cityRank}위
              </span>
            )}
            {hasPhoto && (
              <button
                type="button"
                onClick={() => setAnimeStyle((v) => !v)}
                title="애니메이션 풍 / 원본 사진 전환"
                className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-xs backdrop-blur transition hover:bg-white"
              >
                {animeStyle ? "🎨 애니풍" : "📷 실사"}
              </button>
            )}
            {isVisited && (
              <span className="rounded-full bg-emerald-600/95 px-2.5 py-1 text-xs font-bold text-white shadow">
                ✓ 다녀옴
              </span>
            )}
          </div>

          <div className="absolute bottom-4 left-4 right-4 text-white">
            <div className="flex items-center gap-1.5 text-xs font-medium text-white/90">
              <MapPin className="h-3.5 w-3.5" />
              <span>
                {spot.country} · {spot.city}
                {spot.district ? ` ${spot.district}` : ""}
              </span>
              {distanceLabel && (
                <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold backdrop-blur-xs">
                  {distanceLabel}
                </span>
              )}
            </div>
            <h2 className="mt-1 text-xl font-bold leading-snug">{spot.title}</h2>
            {spot.subtitle && (
              <p className="mt-0.5 line-clamp-2 text-xs text-white/85">{spot.subtitle}</p>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {onToggleSpotInDay && itineraryDays.length > 0 ? (() => {
              const includedDays = itineraryDays.filter((d) => d.spotIds.includes(spot.id));
              const hasAny = includedDays.length > 0;
              const buttonLabel = hasAny
                ? `${includedDays.map((d) => d.label).join(", ")} 담김`
                : "일정에 담기";

              return (
                <div ref={dayPickerRef} className="relative flex-1 min-w-[140px]">
                  <button
                    type="button"
                    onClick={() => setShowDayPicker((v) => !v)}
                    aria-expanded={showDayPicker}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                      hasAny
                        ? "bg-indigo-600 text-white hover:bg-indigo-700"
                        : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                    }`}
                  >
                    {hasAny ? (
                      <Check className="h-4 w-4 shrink-0" />
                    ) : (
                      <CalendarPlus className="h-4 w-4 shrink-0" />
                    )}
                    <span className="truncate">{buttonLabel}</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                        showDayPicker ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {showDayPicker && (
                    <div className="absolute left-0 top-full z-30 mt-1.5 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                      <p className="px-2 py-1 text-[11px] font-bold text-slate-400">
                        어느 Day에 담을까요?
                      </p>
                      <div className="max-h-52 space-y-0.5 overflow-y-auto">
                        {itineraryDays.map((day) => {
                          const included = day.spotIds.includes(spot.id);
                          return (
                            <button
                              key={day.id}
                              type="button"
                              onClick={() => onToggleSpotInDay(day.id, spot.id)}
                              className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-bold transition ${
                                included
                                  ? "bg-indigo-50 text-indigo-800"
                                  : "text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className={`flex h-4 w-4 items-center justify-center rounded-md border ${
                                    included
                                      ? "border-indigo-600 bg-indigo-600 text-white"
                                      : "border-slate-300 bg-white"
                                  }`}
                                >
                                  {included && <Check className="h-3 w-3" />}
                                </span>
                                <span>{day.label}</span>
                              </span>
                              <span className="text-[11px] font-semibold text-slate-400">
                                {day.spotIds.length}곳
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      {onAddDayWithSpot && (
                        <button
                          type="button"
                          onClick={() => {
                            onAddDayWithSpot(spot.id);
                            setShowDayPicker(false);
                          }}
                          className="mt-1 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100/70"
                        >
                          <Plus className="h-3.5 w-3.5" />새 Day 만들어서 담기
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })() : (
              onToggleActiveDay &&
              activeDayLabel && (
                <button
                  type="button"
                  onClick={() => onToggleActiveDay(spot.id)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                    isInActiveDay
                      ? "bg-indigo-600 text-white"
                      : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                  }`}
                >
                  {isInActiveDay ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <CalendarPlus className="h-4 w-4" />
                  )}
                  {isInActiveDay ? `${activeDayLabel} 담김` : `${activeDayLabel} 추가`}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => onToggleVisited(spot.id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                isVisited
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {isVisited ? "다녀옴" : "가본 곳"}
            </button>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:text-sm"
            >
              <Navigation className="h-4 w-4" />
              구글 지도
            </a>
          </div>

          {/* Personal 1-line Note (localStorage) */}
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="spot-personal-note"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700"
              >
                <NotebookPen className="h-3.5 w-3.5 text-slate-500" />
                나만의 한 줄 메모
              </label>
              {noteSaved && (
                <span className="text-[11px] font-semibold text-emerald-600">저장됨 ✓</span>
              )}
            </div>
            <div className="mt-2 flex gap-1.5">
              <input
                id="spot-personal-note"
                name="spot-personal-note"
                type="text"
                value={noteDraft}
                onChange={(e) => {
                  setNoteDraft(e.target.value);
                  setNoteSaved(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    onSaveNote(spot.id, noteDraft);
                    setNoteSaved(true);
                  }
                }}
                onBlur={() => {
                  if (noteDraft.trim() !== note.trim()) {
                    onSaveNote(spot.id, noteDraft);
                    setNoteSaved(true);
                  }
                }}
                placeholder="예: 화요일 14시 예약 완료, 선물용 향수 구매..."
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-slate-900"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveNote(spot.id, noteDraft);
                  setNoteSaved(true);
                }}
                className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800"
              >
                저장
              </button>
            </div>

            {/* Local-First Personal Trip Photo Memory (IndexedDB) */}
            {onSaveUserPhoto && (
              <div className="mt-2.5 border-t border-slate-200/70 pt-2.5">
                <input
                  ref={userPhotoInputRef}
                  id="spot-user-photo"
                  name="spot-user-photo"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setSavingUserPhoto(true);
                    try {
                      await onSaveUserPhoto(spot.id, file);
                    } finally {
                      setSavingUserPhoto(false);
                    }
                  }}
                />
                {userPhotoUrl ? (
                  <div className="space-y-1.5">
                    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <img
                        src={userPhotoUrl}
                        alt={`${spot.title} 내 여행 사진`}
                        className="h-36 w-full object-cover"
                      />
                      <span className="absolute left-2 top-2 rounded-full bg-slate-900/75 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                        📸 내가 남긴 사진
                      </span>
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={savingUserPhoto}
                        onClick={() => userPhotoInputRef.current?.click()}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50"
                      >
                        사진 변경
                      </button>
                      {onDeleteUserPhoto && (
                        <button
                          type="button"
                          onClick={() => onDeleteUserPhoto(spot.id)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100"
                        >
                          삭제
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={savingUserPhoto}
                    onClick={() => userPhotoInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white/80 py-1.5 text-[11px] font-bold text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50/40 hover:text-indigo-700 disabled:opacity-50"
                  >
                    <Camera className="h-3.5 w-3.5 text-indigo-500" />
                    {savingUserPhoto ? "사진 압축 저장 중..." : "내 여행 사진 남기기 (기기 저장)"}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 3-line Summary */}
          <section>
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-rose-500" />
              핵심 정리 요약
            </h3>
            <ul className="mt-2.5 space-y-2">
              {spot.summary.map((line, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Highlights */}
          {spot.highlights.length > 0 && (
            <section>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                추천 포인트 · 인기 아이템
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {spot.highlights.map((item, idx) => (
                  <span
                    key={idx}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Local Tips */}
          {spot.tips && (
            <section className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <Lightbulb className="h-4 w-4 text-amber-600" />
                현지 방문 꿀팁
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-amber-950/90">{spot.tips}</p>
            </section>
          )}

          {/* Meta Info */}
          <section className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-600">
            <div className="flex items-start justify-between gap-3">
              <span className="shrink-0 font-semibold text-slate-500">주소</span>
              <div className="flex min-w-0 items-center gap-1.5 text-right">
                <span className="font-medium text-slate-800">{spot.address}</span>
                {onCopyAddress && spot.address && (
                  <button
                    type="button"
                    onClick={() => onCopyAddress(spot.address)}
                    title="주소 복사"
                    aria-label="주소 복사"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
            {spot.priceRange && (
              <div className="flex justify-between gap-3">
                <span className="font-semibold text-slate-500">예상 가격대</span>
                <span className="font-medium text-slate-800">{spot.priceRange}</span>
              </div>
            )}
            {onSetAsBasecamp && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSetAsBasecamp(spot);
                    onClose();
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/80 py-1.5 text-xs font-bold text-indigo-800 transition hover:bg-indigo-100"
                >
                  <Building2 className="h-3.5 w-3.5" />이 위치를 숙소·기준점으로 설정 (도보 10·20분 반경)
                </button>
              </div>
            )}
          </section>

          {/* Nearby Spots within 500m */}
          {nearbySpots.length > 0 && onSelectNearbySpot && (
            <section>
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Compass className="h-3.5 w-3.5 text-indigo-500" />
                반경 500m 주변 스팟
              </h3>
              <div className="mt-2 space-y-2">
                {nearbySpots.map(({ spot: near, meters }) => {
                  const nearCat = CATEGORY_META[near.category];
                  return (
                    <button
                      key={near.id}
                      type="button"
                      onClick={() => onSelectNearbySpot(near)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-left transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${nearCat.badgeClass}`}
                          >
                            {nearCat.emoji} {nearCat.label}
                          </span>
                          <span className="text-[11px] font-bold text-indigo-600">
                            {formatDistance(meters)} · 도보 {estimateWalkMinutes(meters)}분
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-bold text-slate-900">
                          {near.title}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-slate-400">→</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Similar Vibe Spots in the Same City */}
          {similarSpots.length > 0 && onSelectNearbySpot && (
            <section>
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                비슷한 분위기 스팟 ({spot.city})
              </h3>
              <div className="mt-2 space-y-1.5">
                {similarSpots.map((sim) => {
                  const simCat = CATEGORY_META[sim.category];
                  return (
                    <button
                      key={sim.id}
                      type="button"
                      onClick={() => onSelectNearbySpot(sim)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-left transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${simCat.badgeClass}`}
                          >
                            {simCat.emoji} {simCat.label}
                          </span>
                          {sim.district && (
                            <span className="truncate text-[10px] font-semibold text-slate-400">
                              {sim.district}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs font-bold text-slate-900">
                          {sim.title}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-slate-400">→</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Tags */}
          {spot.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-slate-400" />
              {spot.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Admin tools (only with ?admin) */}
          {(onUpdateSpotImage || onDeleteSpot) && (
            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-4">
                {onUpdateSpotImage && (
                  <button
                    type="button"
                    onClick={() => setEditingImage((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-900"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    사진 등록
                  </button>
                )}
                {onDeleteSpot && (
                  <button
                    type="button"
                    onClick={() => onDeleteSpot(spot.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    이 스팟 삭제하기
                  </button>
                )}
              </div>
              {editingImage && onUpdateSpotImage && (
                <div className="flex gap-1.5">
                  <input
                    id="spot-image-url"
                    name="spot-image-url"
                    type="url"
                    value={imageDraft}
                    onChange={(e) => setImageDraft(e.target.value)}
                    placeholder="직접 촬영/저작권 프리 이미지 URL (비우면 기본 카드)"
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-slate-900"
                  />
                  <button
                    type="button"
                    disabled={savingImage}
                    onClick={handleSaveImage}
                    className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    저장
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import {
  Camera,
  Check,
  ExternalLink,
  ImagePlus,
  Lightbulb,
  MapPin,
  Navigation,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { Category, Spot } from "@/types";
import { CATEGORY_META, SOURCE_META } from "@/lib/constants";

interface SpotDetailModalProps {
  spot: Spot | null;
  isInDraftCourse: boolean;
  onClose: () => void;
  onToggleDraftCourse: (spotId: string) => void;
  onDeleteSpot: (spotId: string) => void;
  onUpdateSpotImage?: (spotId: string, imageUrl: string) => Promise<void>;
}

const EDITORIAL_BG: Record<Category, string> = {
  beauty: "bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600",
  food: "bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500",
  travel: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500",
};

export default function SpotDetailModal({
  spot,
  isInDraftCourse,
  onClose,
  onToggleDraftCourse,
  onDeleteSpot,
  onUpdateSpotImage,
}: SpotDetailModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [editingImage, setEditingImage] = useState(false);
  const [imageDraft, setImageDraft] = useState("");
  const [savingImage, setSavingImage] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setEditingImage(false);
    setImageDraft(spot?.imageUrl ?? "");
  }, [spot?.id, spot?.imageUrl]);

  if (!spot) return null;

  const cat = CATEGORY_META[spot.category];
  const src = SOURCE_META[spot.source];
  const hasPhoto = Boolean(spot.imageUrl) && !imgFailed;

  const engName = spot.title.match(/\(([^)]+)\)/)?.[1] || spot.title;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${engName} ${spot.city}`
  )}`;
  const xhsSearchUrl = `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(
    `${spot.city} ${engName}`
  )}`;
  const igSearchUrl = `https://www.instagram.com/explore/tags/${encodeURIComponent(
    (spot.tags[0] || spot.city).replace(/\s+/g, "")
  )}/`;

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
        {/* Hero Image or Copyright-free Editorial Card */}
        <div className={`relative h-56 w-full shrink-0 ${hasPhoto ? "bg-slate-900" : EDITORIAL_BG[spot.category]}`}>
          {hasPhoto ? (
            <img
              src={spot.imageUrl}
              alt={spot.title}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center px-6 pb-8 text-center text-white/90">
              <span className="text-4xl drop-shadow-sm">{cat.emoji}</span>
              <span className="mt-2 rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-bold backdrop-blur-xs">
                저작권 보호 · 실제 사진은 아래 링크에서 확인
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 shadow-md backdrop-blur transition hover:bg-white"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute left-4 top-4 flex items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-xs font-bold shadow ${src.badgeClass}`}>
              {src.label}
            </span>
            <span className="rounded-full border bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800">
              {cat.emoji} {cat.label}
            </span>
          </div>

          <div className="absolute bottom-4 left-4 right-4 text-white">
            <div className="flex items-center gap-1.5 text-xs font-medium text-white/90">
              <MapPin className="h-3.5 w-3.5" />
              <span>
                {spot.country} · {spot.city}
                {spot.district ? ` ${spot.district}` : ""}
              </span>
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
            <button
              type="button"
              onClick={() => onToggleDraftCourse(spot.id)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                isInDraftCourse
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-800 hover:bg-slate-200"
              }`}
            >
              {isInDraftCourse ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {isInDraftCourse ? "내 코스에 담김" : "내 코스에 담기"}
            </button>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Navigation className="h-4 w-4" />
              길찾기
            </a>
          </div>

          {/* Real Photos Quick Links (Copyright-safe external links) */}
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Camera className="h-3.5 w-3.5 text-rose-500" />
                실제 매장 · 후기 사진 바로 보기
              </span>
              {onUpdateSpotImage && (
                <button
                  type="button"
                  onClick={() => setEditingImage((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  사진 등록
                </button>
              )}
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
              >
                구글 지도 <ExternalLink className="h-3 w-3 opacity-60" />
              </a>
              <a
                href={xhsSearchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#ff2442]/10 py-2 text-xs font-bold text-[#ff2442] transition hover:bg-[#ff2442]/15"
              >
                샤오홍슈 <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
              <a
                href={igSearchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-fuchsia-50 py-2 text-xs font-bold text-fuchsia-700 transition hover:bg-fuchsia-100"
              >
                인스타그램 <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
            </div>

            {editingImage && (
              <div className="mt-2.5 flex gap-1.5">
                <input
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
            <div className="flex justify-between gap-3">
              <span className="font-semibold text-slate-500">주소</span>
              <span className="text-right font-medium text-slate-800">{spot.address}</span>
            </div>
            {spot.priceRange && (
              <div className="flex justify-between gap-3">
                <span className="font-semibold text-slate-500">예상 가격대</span>
                <span className="font-medium text-slate-800">{spot.priceRange}</span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="font-semibold text-slate-500">큐레이터</span>
              <span className="font-medium text-slate-800">{spot.authorHandle}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="font-semibold text-slate-500">좌표</span>
              <span className="font-mono text-slate-700">
                {spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}
              </span>
            </div>
          </section>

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

          {/* Delete */}
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => onDeleteSpot(spot.id)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              이 스팟 삭제하기
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}

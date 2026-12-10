"use client";

import {
  Check,
  ExternalLink,
  Lightbulb,
  MapPin,
  Navigation,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import type { Spot } from "@/types";
import { CATEGORY_META, SOURCE_META } from "@/lib/constants";

interface SpotDetailModalProps {
  spot: Spot | null;
  isInDraftCourse: boolean;
  onClose: () => void;
  onToggleDraftCourse: (spotId: string) => void;
  onDeleteSpot: (spotId: string) => void;
}

export default function SpotDetailModal({
  spot,
  isInDraftCourse,
  onClose,
  onToggleDraftCourse,
  onDeleteSpot,
}: SpotDetailModalProps) {
  if (!spot) return null;

  const cat = CATEGORY_META[spot.category];
  const src = SOURCE_META[spot.source];
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${spot.title} ${spot.address}`
  )}`;

  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-end bg-slate-950/35 backdrop-blur-[2px] sm:items-stretch">
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-full sm:max-w-[440px] sm:rounded-none sm:rounded-l-3xl">
        {/* Hero Image */}
        <div className="relative h-56 w-full shrink-0 bg-slate-100">
          <img
            src={spot.imageUrl}
            alt={spot.title}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent" />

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
            <span className={`rounded-full border px-2.5 py-1 text-xs font-bold bg-white/95 text-slate-800`}>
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
              <p className="mt-0.5 text-xs text-white/85 line-clamp-2">{spot.subtitle}</p>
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
            {spot.sourceUrl && (
              <a
                href={spot.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                title="원문 출처 보기"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>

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

"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  FileJson,
  Loader2,
  MapPin,
  Sparkles,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import type { Category, IngestDraft, SourcePlatform, Spot } from "@/types";
import { CITY_PRESETS } from "@/lib/parser";

const MiniPickMap = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div className="flex h-48 items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-500">
      지도를 불러오는 중...
    </div>
  ),
});

interface IngestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSpotCreated: (spot: Spot) => void;
  onSpotsBatchCreated: (spots: Spot[]) => void;
}

const SAMPLE_XHS_TEXT = `도쿄 긴자 뷰티 쇼핑 필수 코스 💄
긴자 식스 지하 1층 뷰티 플로어 다녀왔어요!
추천: 시세이도 플래그십 한정 세럼, 디올 백스테이지 립 오일
팁: 평일 오전 11시 방문하면 대기 없이 면세 카운터 바로 이용 가능해요.
예산: ¥5,000 ~ ¥20,000
#도쿄뷰티 #긴자식스 #면세쇼핑 #샤오홍슈추천`;

const SAMPLE_BATCH_JSON = JSON.stringify(
  [
    {
      title: "오사카 도톤보리 이치란 본관",
      subtitle: "인스타·샤오홍슈 심야 라멘 성지",
      category: "food",
      source: "instagram",
      sourceUrl: "https://www.instagram.com/",
      authorHandle: "@osaka.eats",
      country: "일본",
      city: "오사카",
      district: "도톤보리",
      address: "7-18 Souemoncho, Chuo Ward, Osaka",
      lat: 34.6691,
      lng: 135.5032,
      summary: [
        "1인 독서실 부스에서 즐기는 진한 돈코츠 라멘",
        "비밀 소스 3배 + 반숙 계란 + 차슈 추가 조합 추천",
      ],
      highlights: ["돈코츠 라멘", "비밀 소스 3배", "말차 행인두부"],
      tips: "밤 11시 이후나 오전 9시 이전 방문 시 대기 줄이 짧습니다.",
      priceRange: "¥1,200 ~ ¥1,800",
      tags: ["오사카맛집", "도톤보리", "라멘"],
      imageUrl:
        "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=80",
    },
  ],
  null,
  2
);

export default function IngestModal({
  isOpen,
  onClose,
  onSpotCreated,
  onSpotsBatchCreated,
}: IngestModalProps) {
  const [mode, setMode] = useState<"single" | "batch">("single");
  const [url, setUrl] = useState("");
  const [rawText, setRawText] = useState("");
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<IngestDraft | null>(null);

  // Batch JSON state
  const [batchJson, setBatchJson] = useState("");

  if (!isOpen) return null;

  async function handleParse() {
    setError(null);
    if (!url.trim() && !rawText.trim()) {
      setError("샤오홍슈/인스타그램 링크 또는 복사한 원문 텍스트를 입력해 주세요.");
      return;
    }
    setIsParsing(true);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, rawText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "자동 정리에 실패했습니다.");
        return;
      }
      setDraft(data.draft);
    } catch {
      setError("서버와 통신하는 중 오류가 발생했습니다.");
    } finally {
      setIsParsing(false);
    }
  }

  function startBlankDraft() {
    setError(null);
    setDraft({
      title: "",
      subtitle: "",
      category: "beauty",
      source: "xiaohongshu",
      sourceUrl: "",
      authorHandle: "@curator",
      country: "대한민국",
      city: "서울",
      district: "",
      address: "서울",
      lat: 37.5445,
      lng: 127.056,
      summary: [""],
      highlights: [],
      tips: "",
      priceRange: "",
      tags: [],
      imageUrl:
        "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=80",
    });
  }

  async function handleSaveSingle() {
    if (!draft) return;
    if (!draft.title.trim()) {
      setError("장소/스팟 제목을 입력해 주세요.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/spots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "업로드에 실패했습니다.");
        return;
      }
      onSpotCreated(data.spot);
      resetAndClose();
    } catch {
      setError("업로드 중 오류가 발생했습니다.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveBatch() {
    setError(null);
    if (!batchJson.trim()) {
      setError("JSON 배열 데이터를 입력해 주세요.");
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(batchJson);
    } catch {
      setError("올바른 JSON 형식이 아닙니다.");
      return;
    }

    const spotsArray = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" && parsed !== null && Array.isArray((parsed as { spots?: unknown }).spots)
        ? (parsed as { spots: unknown[] }).spots
        : null;

    if (!spotsArray || spotsArray.length === 0) {
      setError("최소 1개 이상의 스팟 객체가 포함된 JSON 배열이어야 합니다.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/spots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spots: spotsArray }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "일괄 업로드에 실패했습니다.");
        return;
      }
      onSpotsBatchCreated(data.spots);
      resetAndClose();
    } catch {
      setError("일괄 업로드 중 오류가 발생했습니다.");
    } finally {
      setIsSaving(false);
    }
  }

  function resetAndClose() {
    setUrl("");
    setRawText("");
    setDraft(null);
    setBatchJson("");
    setError(null);
    onClose();
  }

  function handleCitySelect(cityName: string) {
    if (!draft) return;
    const found = CITY_PRESETS.find((c) => c.city === cityName);
    if (found) {
      setDraft({
        ...draft,
        city: found.city,
        country: found.country,
        lat: found.lat,
        lng: found.lng,
      });
    } else {
      setDraft({ ...draft, city: cityName });
    }
  }

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-xs sm:p-6">
      <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              정리된 정보 지도에 업로드
            </h2>
            <p className="text-xs text-slate-500">
              샤오홍슈 · 인스타그램에서 읽은 정보를 구조화해 핀으로 등록합니다 (API 키 불필요)
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="flex gap-2 border-b border-slate-100 bg-slate-50/70 px-6 py-2.5">
          <button
            type="button"
            onClick={() => {
              setMode("single");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              mode === "single"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            원문 / 링크 자동 정리
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("batch");
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
              mode === "batch"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            <FileJson className="h-3.5 w-3.5" />
            사전 정리 JSON 일괄 등록
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          {mode === "single" ? (
            <>
              {/* Step 1: Input */}
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    1. 샤오홍슈 · 인스타그램 게시물 입력
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setUrl("https://www.xiaohongshu.com/explore/sample");
                        setRawText(SAMPLE_XHS_TEXT);
                      }}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      샘플 원문 채우기
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={startBlankDraft}
                      className="text-xs font-semibold text-slate-600 hover:underline"
                    >
                      직접 입력
                    </button>
                  </div>
                </div>

                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="게시물 URL (선택: xiaohongshu.com / instagram.com)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-slate-900"
                />
                <textarea
                  rows={4}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="샤오홍슈나 인스타그램에서 복사한 본문, 해시태그, 추천 메뉴, 방문 팁 등을 붙여넣으세요..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-slate-900"
                />

                <button
                  type="button"
                  onClick={handleParse}
                  disabled={isParsing}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  {isParsing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {isParsing ? "정보 분석 & 정리 중..." : "자동으로 정리해서 카드 만들기"}
                </button>
              </div>

              {/* Step 2: Review & Edit Draft */}
              {draft && (
                <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      2. 정리 결과 검수 및 지도 핀 위치 확인
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      지도를 클릭해 핀 위치를 보정할 수 있습니다
                    </span>
                  </div>

                  {draft.fetchNotice && (
                    <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      {draft.fetchNotice}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        스팟 이름 *
                      </label>
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-900"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        카테고리
                      </label>
                      <select
                        value={draft.category}
                        onChange={(e) =>
                          setDraft({ ...draft, category: e.target.value as Category })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
                      >
                        <option value="beauty">🛍️ 쇼핑</option>
                        <option value="food">🍽️ 맛집</option>
                        <option value="travel">✈️ 세계 여행</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        출처 플랫폼
                      </label>
                      <select
                        value={draft.source}
                        onChange={(e) =>
                          setDraft({ ...draft, source: e.target.value as SourcePlatform })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
                      >
                        <option value="xiaohongshu">샤오홍슈 (RED)</option>
                        <option value="instagram">인스타그램 (IG)</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        도시 선택 (좌표 프리셋)
                      </label>
                      <select
                        value={draft.city}
                        onChange={(e) => handleCitySelect(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900"
                      >
                        {CITY_PRESETS.map((c) => (
                          <option key={c.city} value={c.city}>
                            {c.city} ({c.country})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        상세 지역 / 주소
                      </label>
                      <input
                        type="text"
                        value={draft.address}
                        onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>

                  {/* Interactive Mini Pick Map */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                        <MapPin className="h-3.5 w-3.5 text-rose-500" />
                        지도 핀 위치 (클릭해서 이동)
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {draft.lat.toFixed(4)}, {draft.lng.toFixed(4)}
                      </span>
                    </div>
                    <div className="h-48 overflow-hidden rounded-xl border border-slate-200">
                      <MiniPickMap
                        spots={[]}
                        selectedSpotId={null}
                        activeCourse={null}
                        allSpotsById={{}}
                        focusCity={draft.city}
                        onSelectSpot={() => {}}
                        pickMode
                        pickedCoords={{ lat: draft.lat, lng: draft.lng }}
                        onPickCoords={(lat, lng) => setDraft({ ...draft, lat, lng })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      핵심 요약 (줄바꿈으로 항목 구분)
                    </label>
                    <textarea
                      rows={3}
                      value={draft.summary.join("\n")}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          summary: e.target.value.split("\n"),
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        방문 꿀팁
                      </label>
                      <input
                        type="text"
                        value={draft.tips}
                        onChange={(e) => setDraft({ ...draft, tips: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        태그 (쉼표로 구분)
                      </label>
                      <input
                        type="text"
                        value={draft.tags.join(", ")}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            tags: e.target.value
                              .split(",")
                              .map((t) => t.trim().replace(/^#/, ""))
                              .filter(Boolean),
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Batch JSON Import Mode */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-600">
                  사전에 샤오홍슈·인스타그램에서 수집·정리한 JSON 배열을 붙여넣어 지도에 한 번에 등록하세요.
                </p>
                <button
                  type="button"
                  onClick={() => setBatchJson(SAMPLE_BATCH_JSON)}
                  className="shrink-0 text-xs font-semibold text-rose-600 hover:underline"
                >
                  샘플 JSON 채우기
                </button>
              </div>
              <textarea
                rows={12}
                value={batchJson}
                onChange={(e) => setBatchJson(e.target.value)}
                placeholder='[ { "title": "...", "category": "beauty", "source": "xiaohongshu", "city": "도쿄", "lat": 35.67, "lng": 139.70, ... } ]'
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4">
          <button
            type="button"
            onClick={resetAndClose}
            className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-200/70"
          >
            취소
          </button>
          {mode === "single" ? (
            <button
              type="button"
              onClick={handleSaveSingle}
              disabled={!draft || isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-40"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              지도에 업로드하기
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSaveBatch}
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-40"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              일괄 지도에 채우기
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

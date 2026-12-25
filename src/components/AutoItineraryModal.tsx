"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarPlus,
  Check,
  Compass,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { Spot } from "@/types";
import { CATEGORY_META, COUNTRY_FLAGS } from "@/lib/constants";
import { searchCitiesFuzzy } from "@/lib/citySearch";
import {
  computeDayTimeline,
  estimateDayBudget,
  estimateWalkMinutes,
  getSpotSubType,
  haversineMeters,
} from "@/lib/geo";
import {
  AUTO_PLAN_BUDGETS,
  AUTO_PLAN_COMPANIONS,
  AUTO_PLAN_DISCOVERY,
  AUTO_PLAN_PACES,
  AUTO_PLAN_VIBES,
  generateSmartMultiDayTrip,
  type AutoPlanPace,
  type AutoPlanVibe,
  type BudgetStyle,
  type CompanionType,
  type DiscoveryStyle,
  type GeneratedMultiDayTrip,
} from "@/lib/autoItinerary";
import { DAY_ROUTE_PALETTE } from "@/components/TripInsightsModal";
import { TIME_SLOT_META, type TimeSlot } from "@/lib/userState";
import type { CityBasecamp } from "@/lib/tripExtras";

const POPULAR_CITIES = [
  "런던",
  "파리",
  "도쿄",
  "서울",
  "오사카",
  "뉴욕",
  "로마",
  "바르셀로나",
  "방콕",
  "싱가포르",
  "밀라노",
  "타이베이",
];

const DAY_PRESETS: { days: number; label: string }[] = [
  { days: 1, label: "1일" },
  { days: 2, label: "1박2일" },
  { days: 3, label: "2박3일" },
  { days: 4, label: "3박4일" },
  { days: 5, label: "4박5일" },
  { days: 6, label: "5박6일" },
  { days: 7, label: "6박7일" },
];

interface AutoItineraryModalProps {
  isOpen: boolean;
  city: string;
  allSpots: Spot[];
  allCities: { city: string; country: string }[];
  cityCounts: Record<string, number>;
  activeDayLabel: string;
  basecampsByCity: Record<string, CityBasecamp>;
  onSpotsFetched?: (city: string, spots: Spot[]) => void;
  onClose: () => void;
  onApplyToCurrentDay: (
    city: string,
    spotIds: string[],
    timeSlots: Record<string, TimeSlot>
  ) => void;
  onApplyToNewDay: (
    city: string,
    spotIds: string[],
    timeSlots: Record<string, TimeSlot>
  ) => void;
  onApplyMultiDayTrip: (
    trip: GeneratedMultiDayTrip,
    mode: "new-trip" | "replace-current"
  ) => void;
}

export default function AutoItineraryModal({
  isOpen,
  city,
  allSpots,
  allCities,
  cityCounts,
  activeDayLabel,
  basecampsByCity,
  onSpotsFetched,
  onClose,
  onApplyToCurrentDay,
  onApplyToNewDay,
  onApplyMultiDayTrip,
}: AutoItineraryModalProps) {
  const [selectedCity, setSelectedCity] = useState<string>(city);
  const [cityQuery, setCityQuery] = useState<string>("");
  const [isCitySearchOpen, setIsCitySearchOpen] = useState<boolean>(false);
  const [days, setDays] = useState<number>(3);

  // Traveler persona state
  const [companion, setCompanion] = useState<CompanionType>("couple");
  const [vibes, setVibes] = useState<AutoPlanVibe[]>(["balanced"]);
  const [budget, setBudget] = useState<BudgetStyle>("moderate");
  const [pace, setPace] = useState<AutoPlanPace>("standard");
  const [discovery, setDiscovery] = useState<DiscoveryStyle>("iconic");

  // Preview state
  const [seed, setSeed] = useState<number>(1);
  const [daySeeds, setDaySeeds] = useState<Record<number, number>>({});
  const [previewDay, setPreviewDay] = useState<number | "all">(1);

  // Dynamic city spot cache when user picks a city not yet loaded in memory
  const [fetchedCitySpots, setFetchedCitySpots] = useState<Record<string, Spot[]>>({});
  const [loadingCity, setLoadingCity] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedCity(city);
    setCityQuery("");
    setIsCitySearchOpen(false);
    setSeed(1);
    setDaySeeds({});
    setPreviewDay(1);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, city, onClose]);

  const inMemoryCitySpots = useMemo(
    () => allSpots.filter((s) => s.city === selectedCity),
    [allSpots, selectedCity]
  );

  // Lazy-fetch spots when user picks any of the 2,707 cities inside the modal
  useEffect(() => {
    if (!isOpen || !selectedCity) return;
    if (inMemoryCitySpots.length > 0 || fetchedCitySpots[selectedCity]) return;

    let cancelled = false;
    setLoadingCity(selectedCity);
    fetch(`/api/spots?city=${encodeURIComponent(selectedCity)}`)
      .then((res) => (res.ok ? res.json() : { spots: [] }))
      .then((data: { spots?: Spot[] }) => {
        if (cancelled) return;
        const list = Array.isArray(data.spots) ? data.spots : [];
        setFetchedCitySpots((prev) => ({ ...prev, [selectedCity]: list }));
        if (list.length > 0 && onSpotsFetched) {
          onSpotsFetched(selectedCity, list);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCity(null);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedCity, inMemoryCitySpots.length, fetchedCitySpots, onSpotsFetched]);

  const activeCitySpots =
    inMemoryCitySpots.length > 0
      ? inMemoryCitySpots
      : (fetchedCitySpots[selectedCity] ?? []);

  const citySuggestions = useMemo(() => {
    const q = cityQuery.trim();
    if (!q) return [];
    return searchCitiesFuzzy(q, allCities, 8);
  }, [cityQuery, allCities]);

  const selectedCityCountry = useMemo(() => {
    if (activeCitySpots[0]?.country) return activeCitySpots[0].country;
    return allCities.find((c) => c.city === selectedCity)?.country ?? "";
  }, [activeCitySpots, allCities, selectedCity]);

  const toggleVibe = (id: AutoPlanVibe) => {
    setVibes((prev) => {
      if (id === "balanced") return ["balanced"];
      const withoutBalanced = prev.filter((v) => v !== "balanced");
      if (withoutBalanced.includes(id)) {
        const next = withoutBalanced.filter((v) => v !== id);
        return next.length > 0 ? next : ["balanced"];
      }
      if (withoutBalanced.length >= 3) {
        return [...withoutBalanced.slice(1), id];
      }
      return [...withoutBalanced, id];
    });
  };

  const generated = useMemo(() => {
    if (!isOpen) return null;
    return generateSmartMultiDayTrip({
      city: selectedCity,
      citySpots: activeCitySpots,
      days,
      profile: { companion, vibes, budget, pace, discovery },
      basecamp: basecampsByCity[selectedCity] ?? null,
      seed,
      daySeeds,
    });
  }, [
    isOpen,
    selectedCity,
    activeCitySpots,
    days,
    companion,
    vibes,
    budget,
    pace,
    discovery,
    basecampsByCity,
    seed,
    daySeeds,
  ]);

  useEffect(() => {
    if (previewDay !== "all" && previewDay > days) {
      setPreviewDay(1);
    }
  }, [days, previewDay]);

  if (!isOpen) return null;

  const isLoading = loadingCity === selectedCity && activeCitySpots.length === 0;
  const visibleDays =
    !generated || generated.days.length === 0
      ? []
      : previewDay === "all"
        ? generated.days
        : generated.days.filter((d) => d.dayNumber === previewDay);

  const cityFlag = COUNTRY_FLAGS[selectedCityCountry] ?? "🌍";

  return (
    <div className="fixed inset-0 z-[1050] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-[2px] sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-[#6b4e3d] bg-[#fffcf5] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#6b4e3d]/15 bg-gradient-to-r from-[#fff1f5] via-[#fffaf0] to-[#eef2ff] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 via-pink-500 to-indigo-600 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-black text-[#5a4236] sm:text-base">
                맞춤 여행 자동 추천 플래너
              </h2>
              <p className="text-[11px] font-medium text-[#7b6152] sm:text-xs">
                도시와 여행 일수·성향만 고르면 구역별 최단 동선 N일 일정을 자동으로 짜드려요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="맞춤 여행 추천 닫기"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/85 text-slate-600 transition hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* STEP 1: City & Trip Duration */}
          <div className="rounded-2xl border border-[#6b4e3d]/15 bg-white p-3.5 shadow-2xs">
            <div className="grid gap-3 sm:grid-cols-12">
              {/* City Picker */}
              <div className="sm:col-span-6">
                <p className="mb-1.5 text-[11px] font-black text-[#7b6152]">
                  1. 여행 도시 ({Object.keys(cityCounts).length.toLocaleString()}개 도시 지원)
                </p>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auto-planner-city-search"
                    name="auto-planner-city-search"
                    type="text"
                    value={isCitySearchOpen ? cityQuery : `${cityFlag} ${selectedCity}`}
                    onFocus={() => {
                      setIsCitySearchOpen(true);
                      setCityQuery("");
                    }}
                    onBlur={() => {
                      window.setTimeout(() => setIsCitySearchOpen(false), 160);
                    }}
                    onChange={(e) => setCityQuery(e.target.value)}
                    placeholder="도시 검색 (예: 파리, tokyo, 서울)..."
                    className="w-full rounded-xl border border-[#6b4e3d]/25 bg-[#fffcf5] py-1.5 pl-8 pr-3 text-xs font-extrabold text-[#5a4236] outline-none transition focus:border-[#f43f5e] focus:bg-white"
                  />
                  {isCitySearchOpen && citySuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                      {citySuggestions.map((item) => (
                        <button
                          key={`auto-city-${item.country}-${item.city}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setSelectedCity(item.city);
                            setCityQuery("");
                            setIsCitySearchOpen(false);
                            setDaySeeds({});
                            setPreviewDay(1);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-800 hover:bg-rose-50"
                        >
                          <span className="truncate">
                            {COUNTRY_FLAGS[item.country] ?? "🌍"} {item.city}{" "}
                            <span className="font-medium text-slate-400">{item.country}</span>
                          </span>
                          <span className="ml-2 shrink-0 text-[10px] font-semibold text-slate-400">
                            {cityCounts[item.city] || 0}곳
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Popular quick-select city pills */}
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {POPULAR_CITIES.map((c) => {
                    const active = selectedCity === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setSelectedCity(c);
                          setIsCitySearchOpen(false);
                          setDaySeeds({});
                          setPreviewDay(1);
                        }}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                          active
                            ? "bg-[#5a4236] text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                        }`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Trip Duration */}
              <div className="sm:col-span-6">
                <p className="mb-1.5 text-[11px] font-black text-[#7b6152]">
                  2. 여행 일수 (1일 ~ 7일)
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {DAY_PRESETS.map((p) => {
                    const active = days === p.days;
                    return (
                      <button
                        key={p.days}
                        type="button"
                        onClick={() => {
                          setDays(p.days);
                          setDaySeeds({});
                        }}
                        className={`rounded-xl border px-2 py-1.5 text-center text-xs font-black transition ${
                          active
                            ? "border-[#f43f5e] bg-[#f43f5e] text-white shadow-2xs"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-rose-300 hover:bg-rose-50/50"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[10px] font-medium text-[#8c7263]">
                  💡 {days >= 2 ? `${days}개 권역으로 자동 클러스터링해 동선 낭비와 중복 방문이 0건입니다.` : "선택한 도시에 딱 맞는 하루 최단 도보 코스를 구성합니다."}
                </p>
              </div>
            </div>
          </div>

          {/* STEP 2: Traveler Persona Settings */}
          <div className="space-y-3 rounded-2xl border border-[#6b4e3d]/15 bg-white p-3.5 shadow-2xs">
            {/* Companion */}
            <div>
              <p className="mb-1.5 text-[11px] font-black text-[#7b6152]">
                3. 누구와 떠나는 여행인가요?
              </p>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {AUTO_PLAN_COMPANIONS.map((item) => {
                  const active = companion === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCompanion(item.id)}
                      className={`rounded-xl border p-2 text-left transition ${
                        active
                          ? "border-[#5a4236] bg-[#5a4236] text-white shadow-2xs"
                          : "border-slate-200 bg-slate-50/70 text-[#5a4236] hover:border-[#6b4e3d]/40"
                      }`}
                    >
                      <div className="text-xs font-black">
                        {item.emoji} {item.label}
                      </div>
                      <p
                        className={`mt-0.5 line-clamp-1 text-[10px] font-medium ${
                          active ? "text-amber-100" : "text-slate-500"
                        }`}
                      >
                        {item.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Multi-Select Interests / Vibes */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <p className="text-[11px] font-black text-[#7b6152]">
                  4. 여행 취향 & 관심사 (최대 3개 복수 선택)
                </p>
                <span className="text-[10px] font-bold text-rose-600">
                  {vibes.length}개 선택됨
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {AUTO_PLAN_VIBES.map((item) => {
                  const active = vibes.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleVibe(item.id)}
                      className={`rounded-xl border p-2 text-left transition ${
                        active
                          ? "border-rose-500 bg-rose-50 text-rose-950 ring-1 ring-rose-300"
                          : "border-slate-200 bg-white text-[#5a4236] hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-black">
                        <span>
                          {item.emoji} {item.label}
                        </span>
                        {active && <Check className="h-3.5 w-3.5 text-rose-600" />}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[10px] font-medium text-slate-500">
                        {item.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Budget + Pace + Discovery */}
            <div className="grid gap-2.5 border-t border-slate-100 pt-2.5 sm:grid-cols-3">
              <div>
                <p className="mb-1 text-[10px] font-black text-[#7b6152]">예산 성향</p>
                <div className="flex flex-wrap gap-1">
                  {AUTO_PLAN_BUDGETS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBudget(b.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                        budget === b.id
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {b.emoji} {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1 text-[10px] font-black text-[#7b6152]">하루 템포</p>
                <div className="flex flex-wrap gap-1">
                  {AUTO_PLAN_PACES.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPace(p.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                        pace === p.id
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {p.shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1 text-[10px] font-black text-[#7b6152]">탐색 스타일</p>
                <div className="flex flex-wrap gap-1">
                  {AUTO_PLAN_DISCOVERY.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDiscovery(d.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                        discovery === d.id
                          ? "border-amber-500 bg-amber-500 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {d.emoji} {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* STEP 3: Multi-Day Smart Route Preview */}
          <div className="rounded-2xl border border-[#6b4e3d]/20 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-black text-[#5a4236]">
                    <Compass className="h-3.5 w-3.5 text-[#f43f5e]" />
                    {cityFlag} {generated?.tripTitle ?? `${selectedCity} ${days}일 일정`}
                  </span>
                  {generated && generated.matchScore > 0 && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-800">
                      🎯 성향 매치 {generated.matchScore}%
                    </span>
                  )}
                  {generated && generated.totalSpots > 0 && (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-800">
                      📍 총 {generated.totalSpots}곳 · 🚶 도보 약 {generated.totalWalkMinutes}분
                    </span>
                  )}
                </div>
                {generated && (
                  <p className="text-[11px] font-medium text-[#8c7263]">
                    {generated.personaSummary}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSeed((s) => s + 1);
                  setDaySeeds({});
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#6b4e3d]/25 bg-[#fffaf0] px-2.5 py-1 text-[11px] font-bold text-[#5a4236] transition hover:bg-[#fde7a8]/60"
              >
                <RefreshCw className="h-3 w-3" /> 전체 다시 뽑기
              </button>
            </div>

            {/* Day Tabs when multi-day */}
            {generated && generated.days.length > 1 && (
              <div className="mb-3 flex flex-wrap items-center gap-1">
                {generated.days.map((d, idx) => {
                  const color = DAY_ROUTE_PALETTE[idx % DAY_ROUTE_PALETTE.length];
                  const active = previewDay === d.dayNumber;
                  return (
                    <button
                      key={d.dayNumber}
                      type="button"
                      onClick={() => setPreviewDay(d.dayNumber)}
                      style={active ? { backgroundColor: color, borderColor: color } : undefined}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-black transition ${
                        active
                          ? "text-white shadow-2xs"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {d.dayLabel} ({d.spots.length})
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setPreviewDay("all")}
                  className={`ml-auto rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    previewDay === "all"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  📋 전체 {generated.days.length}일 한눈에
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-rose-200 border-t-rose-600" />
                <p className="mt-2 text-xs font-bold text-slate-500">
                  {selectedCity} 스팟을 불러와 맞춤 동선을 계산하는 중...
                </p>
              </div>
            ) : !generated || generated.days.length === 0 ? (
              <p className="py-8 text-center text-xs font-semibold text-slate-400">
                {selectedCity}의 스팟 데이터가 부족해 일정을 생성할 수 없습니다. 다른 도시를 선택해 보세요.
              </p>
            ) : (
              <div className="space-y-4">
                {visibleDays.map((dayBundle) => {
                  const dayColor =
                    DAY_ROUTE_PALETTE[(dayBundle.dayNumber - 1) % DAY_ROUTE_PALETTE.length];
                  const timeline = computeDayTimeline(dayBundle.spots, 10);
                  const budgetEst = estimateDayBudget(dayBundle.spots);
                  return (
                    <div
                      key={dayBundle.dayNumber}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3"
                    >
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            style={{ backgroundColor: dayColor }}
                            className="rounded-full px-2 py-0.5 text-[10px] font-black text-white"
                          >
                            {dayBundle.dayLabel}
                          </span>
                          <span className="text-xs font-black text-slate-800">
                            {dayBundle.themeTitle}
                          </span>
                          {dayBundle.totalWalkMinutes > 0 && (
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-sky-700 ring-1 ring-sky-200">
                              🚶 {dayBundle.totalWalkMinutes}분
                            </span>
                          )}
                          {budgetEst.label && (
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                              💳 {budgetEst.label}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDaySeeds((prev) => ({
                              ...prev,
                              [dayBundle.dayNumber]:
                                (prev[dayBundle.dayNumber] ?? seed + dayBundle.dayNumber * 17) + 1,
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200 transition hover:bg-amber-50 hover:text-amber-800"
                        >
                          <RefreshCw className="h-2.5 w-2.5" /> 이 날만 다시 뽑기
                        </button>
                      </div>

                      <ol className="space-y-1">
                        {dayBundle.spots.map((sp, idx) => {
                          const next = dayBundle.spots[idx + 1];
                          const slot = dayBundle.timeSlots[sp.id];
                          const slotMeta = slot ? TIME_SLOT_META[slot] : null;
                          const tSlot = timeline[idx];
                          const timeRange = tSlot ? `${tSlot.startLabel}~${tSlot.endLabel}` : "";
                          const walkMin = next
                            ? estimateWalkMinutes(haversineMeters(sp, next))
                            : null;
                          const sub = getSpotSubType(sp);
                          const reason = dayBundle.matchReasons[sp.id];
                          return (
                            <li key={sp.id}>
                              <div className="flex items-center gap-2 rounded-xl bg-white px-2.5 py-2 shadow-2xs ring-1 ring-slate-100">
                                <span
                                  style={{ backgroundColor: dayColor }}
                                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-black text-white"
                                >
                                  {idx + 1}
                                </span>
                                <div className="hidden shrink-0 flex-col items-start sm:flex">
                                  {slotMeta && (
                                    <span
                                      className={`rounded-full border px-1.5 py-0.2 text-[9px] font-bold ${slotMeta.badgeClass}`}
                                    >
                                      {slotMeta.emoji} {slotMeta.label}
                                    </span>
                                  )}
                                  {timeRange && (
                                    <span className="mt-0.5 text-[9px] font-semibold text-slate-400">
                                      {timeRange}
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1">
                                    {sp.cityRank && sp.cityRank <= 10 && (
                                      <span className="rounded bg-amber-100 px-1 py-0.2 text-[9px] font-black text-amber-900">
                                        {sp.cityRank === 1
                                          ? "🥇1위"
                                          : sp.cityRank === 2
                                            ? "🥈2위"
                                            : sp.cityRank === 3
                                              ? "🥉3위"
                                              : `TOP ${sp.cityRank}`}
                                      </span>
                                    )}
                                    <p className="truncate text-xs font-bold text-slate-900">
                                      {CATEGORY_META[sp.category].emoji} {sp.title}
                                    </p>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                                    <span className="inline-flex items-center gap-0.5 font-semibold text-slate-600">
                                      {sub.emoji} {sub.label}
                                    </span>
                                    <span>·</span>
                                    <span className="inline-flex items-center gap-0.5 truncate">
                                      <MapPin className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                                      {sp.district || sp.city}
                                    </span>
                                    {reason && (
                                      <span className="rounded-full bg-rose-50 px-1.5 py-0.2 text-[9px] font-bold text-rose-700">
                                        {reason}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              {walkMin !== null && (
                                <div className="ml-5 py-0.5 pl-3 text-[10px] font-semibold text-slate-400">
                                  ↓ 도보 약 {walkMin}분
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Apply Actions */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#6b4e3d]/15 bg-[#fff7e8] px-5 py-3">
          <span className="hidden text-[11px] font-semibold text-[#7b6152] sm:inline">
            {days >= 2
              ? "적용 시 지도에서 전체 일차 색상별 동선이 한 번에 표시됩니다"
              : `${selectedCity} 하루 코스를 바로 일정에 담습니다`}
          </span>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {days === 1 && generated?.days[0] ? (
              <>
                <button
                  type="button"
                  disabled={generated.days[0].spots.length === 0}
                  onClick={() => {
                    const d = generated.days[0];
                    onApplyToNewDay(
                      selectedCity,
                      d.spots.map((s) => s.id),
                      d.timeSlots
                    );
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#6b4e3d]/35 bg-white px-4 py-2 text-xs font-extrabold text-[#5a4236] transition hover:bg-slate-50 disabled:opacity-40"
                >
                  <CalendarPlus className="h-3.5 w-3.5" /> 새 Day로 추가
                </button>
                <button
                  type="button"
                  disabled={generated.days[0].spots.length === 0}
                  onClick={() => {
                    const d = generated.days[0];
                    onApplyToCurrentDay(
                      selectedCity,
                      d.spots.map((s) => s.id),
                      d.timeSlots
                    );
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#f43f5e] px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_rgba(107,78,61,0.2)] transition hover:bg-rose-600 disabled:opacity-40"
                >
                  <Check className="h-4 w-4" /> {activeDayLabel}에 바로 적용
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={!generated || generated.days.length === 0}
                  onClick={() => {
                    if (!generated) return;
                    onApplyMultiDayTrip(generated, "replace-current");
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#6b4e3d]/35 bg-white px-3.5 py-2 text-xs font-extrabold text-[#5a4236] transition hover:bg-slate-50 disabled:opacity-40"
                >
                  현재 일정에 덮어쓰기
                </button>
                <button
                  type="button"
                  disabled={!generated || generated.days.length === 0}
                  onClick={() => {
                    if (!generated) return;
                    onApplyMultiDayTrip(generated, "new-trip");
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#f43f5e] px-5 py-2 text-xs font-black text-white shadow-[0_3px_0_rgba(107,78,61,0.2)] transition hover:bg-rose-600 disabled:opacity-40"
                >
                  <Sparkles className="h-4 w-4" /> {selectedCity} {days}일 새 여행 만들기
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

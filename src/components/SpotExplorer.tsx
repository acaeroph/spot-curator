"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Check,
  Compass,
  List,
  Map as MapIcon,
  MapPin,
  Plus,
  Route,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { Category, Course, SourcePlatform, Spot } from "@/types";
import { CATEGORY_META, SOURCE_META } from "@/lib/constants";
import SpotDetailModal from "@/components/SpotDetailModal";
import IngestModal from "@/components/IngestModal";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm font-medium text-slate-500">
      세계 지도를 불러오는 중...
    </div>
  ),
});

interface SpotExplorerProps {
  initialSpots: Spot[];
  initialCourses: Course[];
}

export default function SpotExplorer({
  initialSpots,
  initialCourses,
}: SpotExplorerProps) {
  const [spots, setSpots] = useState<Spot[]>(initialSpots);
  const [courses, setCourses] = useState<Course[]>(initialCourses);

  const [sidebarTab, setSidebarTab] = useState<"spots" | "courses">("spots");
  const [mobileView, setMobileView] = useState<"map" | "list">("map");

  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<SourcePlatform | "all">("all");
  const [cityFilter, setCityFilter] = useState<string>("전체");
  const [districtFilter, setDistrictFilter] = useState<string>("전체");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [draftCourseSpotIds, setDraftCourseSpotIds] = useState<string[]>([]);
  const [newCourseTitle, setNewCourseTitle] = useState("");
  const [isSavingCourse, setIsSavingCourse] = useState(false);

  const [isIngestOpen, setIsIngestOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }

  const allSpotsById = useMemo(() => {
    const map: Record<string, Spot> = {};
    for (const s of spots) map[s.id] = s;
    return map;
  }, [spots]);

  const cities = useMemo(() => {
    const set = new Set<string>(["전체"]);
    for (const s of spots) set.add(s.city);
    return Array.from(set);
  }, [spots]);

  const cityCounts = useMemo(() => {
    const counts: Record<string, number> = { 전체: spots.length };
    for (const s of spots) {
      counts[s.city] = (counts[s.city] || 0) + 1;
    }
    return counts;
  }, [spots]);

  const districts = useMemo(() => {
    if (cityFilter === "전체") return [];
    const counts: Record<string, number> = {};
    for (const s of spots) {
      if (s.city !== cityFilter || !s.district) continue;
      const key = s.district.split("·")[0].trim();
      counts[key] = (counts[key] || 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  }, [spots, cityFilter]);

  const filteredSpots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return spots.filter((s) => {
      if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
      if (sourceFilter !== "all" && s.source !== sourceFilter) return false;
      if (cityFilter !== "전체" && s.city !== cityFilter) return false;
      if (districtFilter !== "전체") {
        const d = (s.district || "").split("·")[0].trim();
        if (d !== districtFilter) return false;
      }
      if (q) {
        const hay = [
          s.title,
          s.subtitle,
          s.city,
          s.country,
          s.district ?? "",
          s.address,
          ...s.summary,
          ...s.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [spots, categoryFilter, sourceFilter, cityFilter, districtFilter, searchQuery]);

  const selectedSpot = selectedSpotId ? allSpotsById[selectedSpotId] ?? null : null;
  const activeCourse = activeCourseId
    ? courses.find((c) => c.id === activeCourseId) ?? null
    : null;

  function toggleDraftCourseSpot(spotId: string) {
    setDraftCourseSpotIds((prev) =>
      prev.includes(spotId) ? prev.filter((id) => id !== spotId) : [...prev, spotId]
    );
  }

  async function handleSaveCustomCourse() {
    if (draftCourseSpotIds.length < 2) return;
    const firstSpot = allSpotsById[draftCourseSpotIds[0]];
    const title =
      newCourseTitle.trim() || `${firstSpot?.city || "나만의"} 큐레이션 코스`;
    setIsSavingCourse(true);
    try {
      const res = await fetch("/api/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          city: firstSpot?.city || "글로벌",
          country: firstSpot?.country || "",
          description: `${draftCourseSpotIds.length}개 스팟으로 구성된 나만의 맞춤 코스`,
          duration: `약 ${draftCourseSpotIds.length * 1.5}시간`,
          spotIds: draftCourseSpotIds,
        }),
      });
      const data = await res.json();
      if (res.ok && data.course) {
        setCourses((prev) => [data.course, ...prev]);
        setDraftCourseSpotIds([]);
        setNewCourseTitle("");
        setSidebarTab("courses");
        setActiveCourseId(data.course.id);
        showToast(`"${data.course.title}" 코스가 저장되었습니다!`);
      }
    } finally {
      setIsSavingCourse(false);
    }
  }

  async function handleDeleteSpot(spotId: string) {
    const res = await fetch(`/api/spots?id=${encodeURIComponent(spotId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSpots((prev) => prev.filter((s) => s.id !== spotId));
      setSelectedSpotId(null);
      setDraftCourseSpotIds((prev) => prev.filter((id) => id !== spotId));
      showToast("스팟이 삭제되었습니다.");
    }
  }

  async function handleUpdateSpotImage(spotId: string, imageUrl: string) {
    const res = await fetch("/api/spots", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: spotId, imageUrl }),
    });
    if (res.ok) {
      setSpots((prev) =>
        prev.map((s) => (s.id === spotId ? { ...s, imageUrl } : s))
      );
      showToast(imageUrl ? "사진이 업데이트되었습니다." : "기본 에디토리얼 카드로 변경되었습니다.");
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50">
      {/* Top Header */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff2442] via-rose-500 to-indigo-600 text-white shadow-sm">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                PinNote
              </h1>
              <span className="hidden rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-600 sm:inline-block">
                RED · IG 큐레이션 지도
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-500 md:block">
              샤오홍슈·인스타그램 뷰티 · 맛집 · 세계 여행 스팟 & 코스 아카이브
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="order-3 flex w-full items-center gap-2 sm:order-2 sm:w-auto sm:min-w-[260px] md:min-w-[320px]">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="도시, 장소, #태그, 메뉴 검색..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-sm outline-none transition focus:border-slate-900 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* CTA */}
        <div className="order-2 flex items-center gap-2 sm:order-3">
          <button
            type="button"
            onClick={() => setIsIngestOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 sm:px-4 sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>정보 올리기</span>
          </button>
        </div>
      </header>

      {/* City Quick-Jump Bar */}
      <div className="z-10 flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/70 bg-white/95 px-4 py-2 backdrop-blur sm:px-6">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {cities.map((city) => {
            const isActive = cityFilter === city && !activeCourseId;
            return (
              <button
                key={city}
                type="button"
                onClick={() => {
                  setActiveCourseId(null);
                  setCityFilter(city);
                  setDistrictFilter("전체");
                }}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  isActive
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                {city}
                <span className={`ml-1 text-[10px] ${isActive ? "text-slate-300" : "text-slate-400"}`}>
                  {cityCounts[city] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="hidden shrink-0 items-center gap-2 text-xs font-medium text-slate-500 lg:flex">
          <span>
            표시 스팟 <strong className="text-slate-900">{filteredSpots.length}</strong> / {spots.length}
          </span>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <aside
          className={`${
            mobileView === "list" ? "flex" : "hidden"
          } z-10 h-full w-full shrink-0 flex-col border-r border-slate-200/80 bg-white md:flex md:w-[390px] lg:w-[420px]`}
        >
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 border-b border-slate-100 p-3">
            <button
              type="button"
              onClick={() => {
                setSidebarTab("spots");
                setActiveCourseId(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                sidebarTab === "spots"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              스팟 탐색 ({filteredSpots.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab("courses")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                sidebarTab === "courses"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <Route className="h-3.5 w-3.5" />
              추천 코스 ({courses.length})
            </button>
          </div>

          {sidebarTab === "spots" ? (
            <>
              {/* Category & Source Filter Pills */}
              <div className="space-y-2 border-b border-slate-100 px-3 py-2.5">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      categoryFilter === "all"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    전체 카테고리
                  </button>
                  {(["beauty", "food", "travel"] as Category[]).map((cat) => {
                    const meta = CATEGORY_META[cat];
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                          active
                            ? meta.pillActiveClass
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {meta.emoji} {meta.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { key: "all", label: "전체 출처" },
                      { key: "xiaohongshu", label: "샤오홍슈" },
                      { key: "instagram", label: "인스타그램" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSourceFilter(item.key)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        sourceFilter === item.key
                          ? "bg-slate-800 text-white"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200/70"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {districts.length >= 2 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setDistrictFilter("전체")}
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                        districtFilter === "전체"
                          ? "bg-rose-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                      }`}
                    >
                      전체 동네
                    </button>
                    {districts.map((d) => {
                      const active = districtFilter === d.name;
                      return (
                        <button
                          key={d.name}
                          type="button"
                          onClick={() => setDistrictFilter(active ? "전체" : d.name)}
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                            active
                              ? "bg-rose-600 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                          }`}
                        >
                          {d.name} <span className="opacity-70">{d.count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Spot Cards List */}
              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {filteredSpots.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-12 text-center">
                    <Sparkles className="h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      조건에 맞는 스팟이 없습니다
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      필터를 변경하거나 새 큐레이션 스팟을 업로드해 보세요.
                    </p>
                  </div>
                ) : (
                  filteredSpots.map((spot) => {
                    const cat = CATEGORY_META[spot.category];
                    const src = SOURCE_META[spot.source];
                    const isSelected = selectedSpotId === spot.id;
                    const inDraft = draftCourseSpotIds.includes(spot.id);

                    return (
                      <article
                        key={spot.id}
                        onClick={() => {
                          setSelectedSpotId(spot.id);
                          setMobileView("map");
                        }}
                        className={`group cursor-pointer overflow-hidden rounded-2xl border bg-white transition ${
                          isSelected
                            ? "border-slate-900 ring-2 ring-slate-900/10"
                            : "border-slate-200/90 hover:border-slate-300 hover:shadow-sm"
                        }`}
                      >
                        <div className="flex gap-3 p-3">
                          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                            {spot.imageUrl ? (
                              <img
                                src={spot.imageUrl}
                                alt={spot.title}
                                loading="lazy"
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div
                                className={`flex h-full w-full flex-col items-center justify-center p-2 text-center text-white ${
                                  spot.category === "beauty"
                                    ? "bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600"
                                    : spot.category === "food"
                                      ? "bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500"
                                      : "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500"
                                }`}
                              >
                                <span className="text-2xl">{cat.emoji}</span>
                                <span className="mt-1 line-clamp-1 text-[10px] font-bold text-white/95">
                                  {(spot.district || spot.city).split("·")[0].trim()}
                                </span>
                              </div>
                            )}
                            <span
                              className={`absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold shadow-xs ${src.badgeClass}`}
                            >
                              {src.shortLabel}
                            </span>
                          </div>

                          <div className="flex min-w-0 flex-1 flex-col justify-between">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${cat.badgeClass}`}
                                >
                                  {cat.emoji} {cat.label}
                                </span>
                                <span className="truncate text-[11px] font-medium text-slate-400">
                                  {spot.city}
                                  {spot.district ? ` · ${spot.district}` : ""}
                                </span>
                              </div>
                              <h3 className="mt-1 truncate text-sm font-bold text-slate-900">
                                {spot.title}
                              </h3>
                              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                                {spot.summary[0] || spot.subtitle}
                              </p>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <div className="flex gap-1 overflow-hidden">
                                {spot.tags.slice(0, 2).map((tag) => (
                                  <span
                                    key={tag}
                                    className="truncate rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleDraftCourseSpot(spot.id);
                                }}
                                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                                  inDraft
                                    ? "bg-slate-900 text-white"
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                {inDraft ? (
                                  <>
                                    <Check className="h-3 w-3" /> 담김
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" /> 코스
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>

              {/* Draft Custom Course Builder Bar */}
              {draftCourseSpotIds.length > 0 && (
                <div className="border-t border-slate-200 bg-slate-900 p-3 text-white">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">
                      내 코스 담기 ({draftCourseSpotIds.length}개 선택)
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftCourseSpotIds([])}
                      className="text-slate-400 hover:text-white"
                    >
                      초기화
                    </button>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={newCourseTitle}
                      onChange={(e) => setNewCourseTitle(e.target.value)}
                      placeholder="코스 이름 (예: 도쿄 1일 뷰티 코스)"
                      className="min-w-0 flex-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-400 outline-none focus:bg-white/15"
                    />
                    <button
                      type="button"
                      disabled={draftCourseSpotIds.length < 2 || isSavingCourse}
                      onClick={handleSaveCustomCourse}
                      className="shrink-0 rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-600 disabled:opacity-40"
                    >
                      코스 저장
                    </button>
                  </div>
                  {draftCourseSpotIds.length < 2 && (
                    <p className="mt-1 text-[11px] text-slate-400">
                      2개 이상 스팟을 담으면 지도에 경로선 코스로 저장할 수 있습니다.
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Courses List */
            <div className="flex-1 space-y-3 overflow-y-auto p-3">
              {courses.map((course) => {
                const isActive = activeCourseId === course.id;
                const courseSpots = course.spotIds
                  .map((id) => allSpotsById[id])
                  .filter(Boolean);

                return (
                  <div
                    key={course.id}
                    onClick={() => {
                      setActiveCourseId(isActive ? null : course.id);
                      setMobileView("map");
                    }}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      isActive
                        ? "border-slate-900 bg-slate-900 text-white shadow-md"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isActive
                            ? "bg-white/15 text-white"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {course.city} · {course.duration}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          isActive ? "text-rose-300" : "text-rose-600"
                        }`}
                      >
                        {isActive ? "지도에 경로 표시 중" : "경로 보기 →"}
                      </span>
                    </div>

                    <h3 className="mt-2 text-sm font-bold">{course.title}</h3>
                    <p
                      className={`mt-1 text-xs leading-relaxed ${
                        isActive ? "text-slate-300" : "text-slate-500"
                      }`}
                    >
                      {course.description}
                    </p>

                    <ol className="mt-3 space-y-1.5">
                      {courseSpots.map((sp, idx) => (
                        <li
                          key={sp.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveCourseId(course.id);
                            setSelectedSpotId(sp.id);
                          }}
                          className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium transition ${
                            isActive
                              ? "bg-white/10 text-white hover:bg-white/20"
                              : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                              isActive
                                ? "bg-rose-500 text-white"
                                : "bg-slate-900 text-white"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <span className="truncate">{sp.title}</span>
                          <span className="ml-auto shrink-0 text-[10px] opacity-75">
                            {CATEGORY_META[sp.category].emoji}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Interactive Map */}
        <main
          className={`${
            mobileView === "map" ? "block" : "hidden"
          } relative flex-1 md:block`}
        >
          <MapView
            spots={filteredSpots}
            selectedSpotId={selectedSpotId}
            activeCourse={activeCourse}
            allSpotsById={allSpotsById}
            focusCity={cityFilter}
            onSelectSpot={(spot) => setSelectedSpotId(spot.id)}
          />

          {/* Active Course Banner on Map */}
          {activeCourse && (
            <div className="absolute bottom-5 left-1/2 z-[400] flex w-[92%] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-slate-900/95 px-4 py-3 text-white shadow-xl backdrop-blur">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-rose-300">
                  코스 경로 표시 중 · {activeCourse.spotIds.length}개 스팟
                </p>
                <p className="truncate text-sm font-bold">{activeCourse.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveCourseId(null)}
                className="shrink-0 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold transition hover:bg-white/25"
              >
                해제
              </button>
            </div>
          )}
        </main>

        {/* Mobile Floating Toggle (Map <-> List) */}
        <div className="fixed bottom-5 right-4 z-[450] md:hidden">
          <button
            type="button"
            onClick={() => setMobileView(mobileView === "map" ? "list" : "map")}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-lg"
          >
            {mobileView === "map" ? (
              <>
                <List className="h-4 w-4" /> 목록 보기
              </>
            ) : (
              <>
                <MapIcon className="h-4 w-4" /> 지도 보기
              </>
            )}
          </button>
        </div>
      </div>

      {/* Spot Detail Drawer */}
      <SpotDetailModal
        spot={selectedSpot}
        isInDraftCourse={selectedSpot ? draftCourseSpotIds.includes(selectedSpot.id) : false}
        onClose={() => setSelectedSpotId(null)}
        onToggleDraftCourse={toggleDraftCourseSpot}
        onDeleteSpot={handleDeleteSpot}
        onUpdateSpotImage={handleUpdateSpotImage}
      />

      {/* Curated Info Upload & Batch Import Modal */}
      <IngestModal
        isOpen={isIngestOpen}
        onClose={() => setIsIngestOpen(false)}
        onSpotCreated={(newSpot) => {
          setSpots((prev) => [newSpot, ...prev]);
          setCityFilter(newSpot.city);
          setSelectedSpotId(newSpot.id);
          showToast(`"${newSpot.title}" 스팟이 지도에 추가되었습니다!`);
        }}
        onSpotsBatchCreated={(newSpots) => {
          setSpots((prev) => [...newSpots, ...prev]);
          showToast(`${newSpots.length}개 스팟이 지도에 일괄 등록되었습니다!`);
        }}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed left-1/2 top-5 z-[1200] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

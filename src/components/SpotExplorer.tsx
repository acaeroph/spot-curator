"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import CategoryPlaceholder from "./CategoryPlaceholder";
import {
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Heart,
  MapPin,
  NotebookPen,
  Plus,
  Route,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import type { LatLngBounds } from "leaflet";
import type { Category, Course, Spot } from "@/types";
import { CATEGORY_META, CITY_COORDS } from "@/lib/constants";
import {
  formatDistance,
  haversineMeters,
  THEME_CHIPS,
  type LatLngPoint,
} from "@/lib/geo";
import {
  loadFavorites,
  loadNotes,
  loadVisited,
  saveFavorites,
  saveNotes,
  saveVisited,
} from "@/lib/userState";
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

type SheetSnap = "peek" | "half" | "full";
type PersonalFilter = "all" | "favorites" | "visited";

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
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("half");
  const touchStartYRef = useRef<number | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [personalFilter, setPersonalFilter] = useState<PersonalFilter>("all");
  const [activeThemeId, setActiveThemeId] = useState<string | null>(null);
  const [sortByDistance, setSortByDistance] = useState<boolean>(false);

  const defaultCity = initialSpots.some((s) => s.city === "런던") ? "런던" : "전체";
  const [cityFilter, setCityFilter] = useState<string>(defaultCity);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [mapBounds, setMapBounds] = useState<LatLngBounds | null>(null);
  const [mapCenter, setMapCenter] = useState<LatLngPoint>(() => {
    const preset = CITY_COORDS[defaultCity];
    return preset ? { lat: preset.lat, lng: preset.lng } : { lat: 51.5115, lng: -0.125 };
  });

  // Geolocation state
  const [userLocation, setUserLocation] = useState<LatLngPoint | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locateRequestKey, setLocateRequestKey] = useState(0);

  // Client-persisted personal state (favorites, visited, 1-line notes)
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [visitedIds, setVisitedIds] = useState<string[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    setIsAdmin(new URLSearchParams(window.location.search).has("admin"));
    setFavoriteIds(loadFavorites());
    setVisitedIds(loadVisited());
    setNotesById(loadNotes());
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const visitedSet = useMemo(() => new Set(visitedIds), [visitedIds]);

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

  function handleRequestLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      showToast("이 브라우저에서는 위치 기능을 지원하지 않습니다.");
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(nextLoc);
        setSortByDistance(true);
        setLocateRequestKey((k) => k + 1);
        setIsLocating(false);
        const distToView = haversineMeters(nextLoc, mapCenter);
        if (distToView > 50_000) {
          showToast("내 위치로 이동했습니다. 다른 도시를 볼 때는 지도 중심 기준으로 거리를 계산합니다.");
        } else {
          showToast("내 위치 기준으로 가까운 순 정렬했습니다.");
        }
      },
      () => {
        setIsLocating(false);
        showToast("위치 권한이 거부되었습니다. 지도 중심 기준으로 가까운 순을 사용할 수 있습니다.");
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  }

  function toggleFavorite(spotId: string) {
    setFavoriteIds((prev) => {
      const next = prev.includes(spotId)
        ? prev.filter((id) => id !== spotId)
        : [spotId, ...prev];
      saveFavorites(next);
      return next;
    });
  }

  function toggleVisited(spotId: string) {
    setVisitedIds((prev) => {
      const next = prev.includes(spotId)
        ? prev.filter((id) => id !== spotId)
        : [spotId, ...prev];
      saveVisited(next);
      return next;
    });
  }

  function handleSaveNote(spotId: string, text: string) {
    const trimmed = text.trim();
    setNotesById((prev) => {
      const next = { ...prev };
      if (trimmed) {
        next[spotId] = trimmed;
      } else {
        delete next[spotId];
      }
      saveNotes(next);
      return next;
    });
  }

  const allSpotsById = useMemo(() => {
    const map: Record<string, Spot> = {};
    for (const s of spots) map[s.id] = s;
    return map;
  }, [spots]);

  const cityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of spots) {
      counts[s.city] = (counts[s.city] || 0) + 1;
    }
    return counts;
  }, [spots]);

  const cities = useMemo(
    () => Object.keys(cityCounts).sort((a, b) => cityCounts[b] - cityCounts[a]),
    [cityCounts]
  );

  // Use user's real location when within 50km of current map view; otherwise fall back to map center
  const isUserNearMap = useMemo(() => {
    if (!userLocation) return false;
    return haversineMeters(userLocation, mapCenter) <= 50_000;
  }, [userLocation, mapCenter]);

  const distanceOrigin = isUserNearMap && userLocation ? userLocation : mapCenter;

  const activeTheme = useMemo(
    () => THEME_CHIPS.find((t) => t.id === activeThemeId) ?? null,
    [activeThemeId]
  );

  const filteredSpots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return spots.filter((s) => {
      if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
      if (personalFilter === "favorites" && !favoriteSet.has(s.id)) return false;
      if (personalFilter === "visited" && !visitedSet.has(s.id)) return false;
      if (activeTheme && !activeTheme.match(s)) return false;
      if (q) {
        const hay = [
          s.title,
          s.subtitle,
          s.city,
          s.country,
          s.district ?? "",
          s.address,
          notesById[s.id] ?? "",
          ...s.summary,
          ...s.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    spots,
    categoryFilter,
    personalFilter,
    favoriteSet,
    visitedSet,
    activeTheme,
    searchQuery,
    notesById,
  ]);

  // List follows the map viewport (except when searching or viewing saved/visited list)
  const isSearching = searchQuery.trim().length > 0;
  const ignoreBounds = isSearching || personalFilter !== "all";

  const { listSpots, distanceById } = useMemo(() => {
    const base =
      ignoreBounds || !mapBounds
        ? filteredSpots
        : filteredSpots.filter((s) => mapBounds.contains([s.lat, s.lng]));

    const distMap: Record<string, number> = {};
    for (const s of base) {
      distMap[s.id] = haversineMeters(distanceOrigin, { lat: s.lat, lng: s.lng });
    }

    const sorted =
      sortByDistance || isUserNearMap
        ? [...base].sort((a, b) => distMap[a.id] - distMap[b.id])
        : base;

    return { listSpots: sorted, distanceById: distMap };
  }, [filteredSpots, mapBounds, ignoreBounds, distanceOrigin, sortByDistance, isUserNearMap]);

  const handleSelectSpotOnMap = useCallback((spot: Spot) => {
    setSelectedSpotId(spot.id);
  }, []);

  const selectedSpot = selectedSpotId ? allSpotsById[selectedSpotId] ?? null : null;
  const activeCourse = activeCourseId
    ? courses.find((c) => c.id === activeCourseId) ?? null
    : null;

  const selectedDistanceLabel = useMemo(() => {
    if (!selectedSpot) return "";
    const meters = haversineMeters(distanceOrigin, {
      lat: selectedSpot.lat,
      lng: selectedSpot.lng,
    });
    return formatDistance(meters);
  }, [selectedSpot, distanceOrigin]);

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
        setSheetSnap("peek");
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
      showToast(imageUrl ? "사진이 업데이트되었습니다." : "기본 카드로 변경되었습니다.");
    }
  }

  // Mobile bottom sheet drag & tap handlers
  function handleSheetTouchStart(e: React.TouchEvent) {
    touchStartYRef.current = e.touches[0].clientY;
  }

  function handleSheetTouchEnd(e: React.TouchEvent) {
    if (touchStartYRef.current === null) return;
    const deltaY = e.changedTouches[0].clientY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (Math.abs(deltaY) < 28) return;
    if (deltaY < 0) {
      // Swipe up
      setSheetSnap((prev) => (prev === "peek" ? "half" : "full"));
    } else {
      // Swipe down
      setSheetSnap((prev) => (prev === "full" ? "half" : "peek"));
    }
  }

  function cycleSheetSnap() {
    setSheetSnap((prev) => (prev === "peek" ? "half" : prev === "half" ? "full" : "peek"));
  }

  const mobileSheetHeightClass =
    sheetSnap === "peek"
      ? "h-[74px]"
      : sheetSnap === "half"
        ? "h-[52%]"
        : "h-[88%]";

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50">
      {/* Top Header */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white px-4 py-2.5 sm:px-6 sm:py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff2442] via-rose-500 to-indigo-600 text-white shadow-sm">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                PinNote
              </h1>
            </div>
            <p className="hidden text-[11px] text-slate-500 md:block">
              뷰티 · 맛집 · 여행 스팟 & 코스 지도
            </p>
          </div>
        </div>

        {/* City Dropdown + Search */}
        <div className="order-3 flex w-full items-center gap-2 sm:order-2 sm:w-auto sm:min-w-[320px] md:min-w-[400px]">
          <select
            value={cityFilter}
            onChange={(e) => {
              setActiveCourseId(null);
              setCityFilter(e.target.value);
            }}
            aria-label="도시 이동"
            className="shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-slate-900"
          >
            {cities.map((city) => (
              <option key={city} value={city}>
                {city} ({cityCounts[city]})
              </option>
            ))}
            <option value="전체">전 세계</option>
          </select>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim() && sheetSnap === "peek") {
                  setSheetSnap("half");
                }
              }}
              placeholder="장소, 동네, #태그, 메뉴, 내 메모 검색"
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

        {/* Admin CTA */}
        {isAdmin && (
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
        )}
      </header>

      {/* Main Split Workspace (Desktop) / Full-Screen Map + Draggable Bottom Sheet (Mobile) */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Desktop Sidebar / Mobile Bottom Sheet */}
        <aside
          className={`fixed inset-x-0 bottom-0 z-[450] flex flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-[0_-10px_30px_rgba(15,23,42,0.14)] transition-[height] duration-200 ease-out md:static md:z-10 md:h-full md:w-[395px] md:shrink-0 md:rounded-none md:border-r md:border-t-0 md:shadow-none lg:w-[425px] ${mobileSheetHeightClass}`}
        >
          {/* Mobile Drag Handle Bar */}
          <div
            onTouchStart={handleSheetTouchStart}
            onTouchEnd={handleSheetTouchEnd}
            onClick={cycleSheetSnap}
            className="flex shrink-0 cursor-pointer flex-col items-center border-b border-slate-100 px-4 pb-2.5 pt-2 md:hidden"
          >
            <div className="h-1.5 w-11 rounded-full bg-slate-300" />
            <div className="mt-2 flex w-full items-center justify-between text-xs font-bold text-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-rose-500" />
                {sidebarTab === "spots"
                  ? `스팟 ${listSpots.length}개${
                      sortByDistance || isUserNearMap
                        ? isUserNearMap
                          ? " · 내 위치 가까운 순"
                          : " · 가까운 순"
                        : ""
                    }`
                  : `추천 코스 ${courses.length}개`}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                {sheetSnap === "full" ? (
                  <>
                    지도 보기 <ChevronDown className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    목록 펼치기 <ChevronUp className="h-3.5 w-3.5" />
                  </>
                )}
              </span>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid shrink-0 grid-cols-2 gap-1.5 border-b border-slate-100 p-3">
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
              스팟 ({listSpots.length})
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
              {/* Category, Personal (Heart/Visited), Distance Sort & Theme Chips */}
              <div className="shrink-0 space-y-2 border-b border-slate-100 px-3 py-2.5">
                {/* Row 1: Category Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      categoryFilter === "all"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    전체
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

                {/* Row 2: Favorites, Visited, and Distance Sort */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPersonalFilter((p) => (p === "favorites" ? "all" : "favorites"))
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      personalFilter === "favorites"
                        ? "border-rose-600 bg-rose-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Heart
                      className={`h-3 w-3 ${
                        personalFilter === "favorites" ? "fill-current" : "text-rose-500"
                      }`}
                    />
                    찜한 곳 {favoriteIds.length > 0 && `(${favoriteIds.length})`}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setPersonalFilter((p) => (p === "visited" ? "all" : "visited"))
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      personalFilter === "visited"
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <CheckCircle2
                      className={`h-3 w-3 ${
                        personalFilter === "visited" ? "text-white" : "text-emerald-600"
                      }`}
                    />
                    가본 곳 {visitedIds.length > 0 && `(${visitedIds.length})`}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSortByDistance((v) => !v)}
                    className={`ml-auto inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      sortByDistance || isUserNearMap
                        ? "border-blue-600 bg-blue-50 text-blue-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <ArrowUpDown className="h-3 w-3" />
                    {isUserNearMap ? "내 위치 가까운 순" : "가까운 순"}
                  </button>
                </div>

                {/* Row 3: Theme & Budget Quick Filter Chips */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {THEME_CHIPS.map((chip) => {
                    const active = activeThemeId === chip.id;
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() =>
                          setActiveThemeId((prev) => (prev === chip.id ? null : chip.id))
                        }
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] font-medium text-slate-500">
                  {personalFilter === "favorites"
                    ? `찜한 스팟 ${listSpots.length}개`
                    : personalFilter === "visited"
                      ? `다녀온 스팟 ${listSpots.length}개`
                      : isSearching
                        ? `검색 결과 ${listSpots.length}개`
                        : `지도 영역 스팟 ${listSpots.length}개${
                            sortByDistance || isUserNearMap
                              ? isUserNearMap
                                ? " · 내 위치 기준 거리순"
                                : " · 지도 중심 기준 거리순"
                              : " · 지도를 움직이면 목록이 바뀝니다"
                          }`}
                </p>
              </div>

              {/* Spot Cards List */}
              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {listSpots.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-12 text-center">
                    <Sparkles className="h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      {personalFilter === "favorites"
                        ? "아직 찜한 스팟이 없습니다"
                        : personalFilter === "visited"
                          ? "아직 체크한 방문 스팟이 없습니다"
                          : isSearching || activeTheme
                            ? "조건에 맞는 스팟이 없습니다"
                            : "이 지도 영역에는 스팟이 없습니다"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {personalFilter === "favorites"
                        ? "마음에 드는 스팟의 하트(♡)를 눌러 모아보세요."
                        : personalFilter === "visited"
                          ? "상세 화면에서 '가본 곳'을 체크해 기록해 보세요."
                          : "필터를 해제하거나 지도를 이동·축소해 보세요."}
                    </p>
                  </div>
                ) : (
                  listSpots.map((spot) => {
                    const cat = CATEGORY_META[spot.category];
                    const isSelected = selectedSpotId === spot.id;
                    const inDraft = draftCourseSpotIds.includes(spot.id);
                    const isFav = favoriteSet.has(spot.id);
                    const isVis = visitedSet.has(spot.id);
                    const hasNote = Boolean(notesById[spot.id]);
                    const distText =
                      sortByDistance || isUserNearMap
                        ? formatDistance(distanceById[spot.id] ?? Infinity)
                        : "";

                    return (
                      <article
                        key={spot.id}
                        onClick={() => {
                          setSelectedSpotId(spot.id);
                          setSheetSnap("peek");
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
                                className={`h-full w-full object-cover transition duration-300 group-hover:scale-105 ${
                                  isVis ? "opacity-80" : ""
                                }`}
                              />
                            ) : (
                              <CategoryPlaceholder category={spot.category} />
                            )}

                            {/* Quick Heart Button */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavorite(spot.id);
                              }}
                              aria-label={isFav ? "찜 해제" : "찜하기"}
                              className={`absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full shadow-xs backdrop-blur-xs transition ${
                                isFav
                                  ? "bg-rose-600 text-white"
                                  : "bg-white/85 text-slate-600 hover:bg-white"
                              }`}
                            >
                              <Heart className={`h-3.5 w-3.5 ${isFav ? "fill-current" : ""}`} />
                            </button>

                            {isVis && (
                              <span className="absolute bottom-1.5 left-1.5 rounded-md bg-emerald-600/95 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                                ✓ 다녀옴
                              </span>
                            )}
                          </div>

                          <div className="flex min-w-0 flex-1 flex-col justify-between">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${cat.badgeClass}`}
                                  >
                                    {cat.emoji} {cat.label}
                                  </span>
                                  {distText && (
                                    <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                      {distText}
                                    </span>
                                  )}
                                </div>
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
                              <div className="flex items-center gap-1 overflow-hidden">
                                {hasNote && (
                                  <span
                                    title={notesById[spot.id]}
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                                  >
                                    <NotebookPen className="h-2.5 w-2.5" /> 메모
                                  </span>
                                )}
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
                <div className="shrink-0 border-t border-slate-200 bg-slate-900 p-3 text-white">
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
                      placeholder="코스 이름 (예: 런던 1일 뷰티 코스)"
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
                      setSheetSnap("peek");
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
                            setSheetSnap("peek");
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

        {/* Right Interactive Map (Always full-screen on mobile behind bottom sheet) */}
        <main className="relative flex-1">
          <MapView
            spots={filteredSpots}
            selectedSpotId={selectedSpotId}
            activeCourse={activeCourse}
            allSpotsById={allSpotsById}
            focusCity={cityFilter}
            onSelectSpot={handleSelectSpotOnMap}
            onBoundsChange={setMapBounds}
            onCenterChange={setMapCenter}
            userLocation={userLocation}
            locateRequestKey={locateRequestKey}
            isLocating={isLocating}
            onRequestLocation={handleRequestLocation}
            favoriteIds={favoriteSet}
            visitedIds={visitedSet}
          />

          {/* Active Course Banner on Map */}
          {activeCourse && (
            <div className="absolute bottom-24 left-1/2 z-[400] flex w-[92%] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl bg-slate-900/95 px-4 py-3 text-white shadow-xl backdrop-blur md:bottom-5">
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
      </div>

      {/* Spot Detail Drawer */}
      <SpotDetailModal
        spot={selectedSpot}
        isInDraftCourse={selectedSpot ? draftCourseSpotIds.includes(selectedSpot.id) : false}
        isFavorite={selectedSpot ? favoriteSet.has(selectedSpot.id) : false}
        isVisited={selectedSpot ? visitedSet.has(selectedSpot.id) : false}
        note={selectedSpot ? notesById[selectedSpot.id] ?? "" : ""}
        distanceLabel={selectedDistanceLabel}
        onClose={() => setSelectedSpotId(null)}
        onToggleDraftCourse={toggleDraftCourseSpot}
        onToggleFavorite={toggleFavorite}
        onToggleVisited={toggleVisited}
        onSaveNote={handleSaveNote}
        onDeleteSpot={isAdmin ? handleDeleteSpot : undefined}
        onUpdateSpotImage={isAdmin ? handleUpdateSpotImage : undefined}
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

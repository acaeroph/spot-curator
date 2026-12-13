"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowUpDown,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Heart,
  MapPin,
  Navigation,
  NotebookPen,
  Plus,
  Route,
  Search,
  Share2,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import type { LatLngBounds } from "leaflet";
import type { Category, Course, Spot } from "@/types";
import { CATEGORY_META, CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import {
  buildGoogleMapsRouteUrl,
  estimateDayBudget,
  estimateInterCityTravel,
  estimateTotalWalkMinutes,
  estimateWalkMinutes,
  extractDistrictChain,
  formatDistance,
  formatItineraryText,
  getPriceTier,
  getSpotSubType,
  haversineMeters,
  optimizeSpotOrder,
  PRICE_TIER_META,
  THEME_CHIPS,
  type LatLngPoint,
  type PriceTier,
} from "@/lib/geo";
import {
  DEFAULT_ITINERARY,
  loadFavorites,
  loadNotes,
  loadTripRoute,
  loadUnifiedItinerary,
  loadVisited,
  saveFavorites,
  saveNotes,
  saveTripRoute,
  saveUnifiedItinerary,
  saveVisited,
  TIME_SLOT_META,
  TIME_SLOT_ORDER,
  TRANSPORT_META,
  TRANSPORT_ORDER,
  type DayPlan,
  type TimeSlot,
  type TransportMode,
  type TripLeg,
} from "@/lib/userState";
import type { ConnectedCityNode } from "@/components/MapView";
import SpotDetailModal, { type NearbySpotItem } from "@/components/SpotDetailModal";
import IngestModal from "@/components/IngestModal";
import WorldPuzzleMap from "@/components/WorldPuzzleMap";
import CityChainMap from "@/components/CityChainMap";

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
type SidebarTab = "spots" | "courses" | "itinerary";
type MapViewMode = "city" | "world" | "route";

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

  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("spots");
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("half");
  const touchStartYRef = useRef<number | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [priceFilter, setPriceFilter] = useState<PriceTier | "all">("all");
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

  // Client-persisted personal state (favorites, visited, 1-line notes, multi-day itinerary)
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [visitedIds, setVisitedIds] = useState<string[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [itinerary, setItinerary] = useState<DayPlan[]>(DEFAULT_ITINERARY);
  const [activeDayId, setActiveDayId] = useState<string>("day-1");
  const [showDayOnMap, setShowDayOnMap] = useState<boolean>(false);
  const [autoConnectDay, setAutoConnectDay] = useState<boolean>(true);
  const [mapViewMode, setMapViewMode] = useState<MapViewMode>("city");
  const [tripRoute, setTripRoute] = useState<TripLeg[]>([]);
  const [showAddCityPicker, setShowAddCityPicker] = useState<boolean>(false);

  const [isAdmin, setIsAdmin] = useState(false);
  const [urlReady, setUrlReady] = useState(false);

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

  // Hydrate localStorage + restore URL query state (?spot=, ?course=, ?city=, ?cat=, ?admin)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setIsAdmin(params.has("admin"));
    setFavoriteIds(loadFavorites());
    setVisitedIds(loadVisited());
    setNotesById(loadNotes());
    setTripRoute(loadTripRoute());

    const urlCity = params.get("city");
    const resolvedCity =
      urlCity && urlCity !== "전체" && initialSpots.some((s) => s.city === urlCity)
        ? urlCity
        : defaultCity;
    setCityFilter(resolvedCity);
    const knownCities = Array.from(new Set(initialSpots.map((s) => s.city)));
    const savedDays = loadUnifiedItinerary(knownCities);
    setItinerary(savedDays);
    if (savedDays[0]) setActiveDayId(savedDays[0].id);
    const urlCat = params.get("cat");
    if (urlCat === "beauty" || urlCat === "food" || urlCat === "travel") {
      setCategoryFilter(urlCat);
    }
    const urlPrice = params.get("price");
    if (
      urlPrice === "free" ||
      urlPrice === "low" ||
      urlPrice === "mid" ||
      urlPrice === "high"
    ) {
      setPriceFilter(urlPrice);
    }
    const urlSpot = params.get("spot");
    if (urlSpot && initialSpots.some((s) => s.id === urlSpot)) {
      setSelectedSpotId(urlSpot);
    }
    const urlCourse = params.get("course");
    if (urlCourse && initialCourses.some((c) => c.id === urlCourse)) {
      setActiveCourseId(urlCourse);
      setSidebarTab("courses");
    }
    const urlView = params.get("view");
    if (urlView === "world" || urlView === "route") {
      setMapViewMode(urlView);
    }
    setUrlReady(true);
  }, [initialSpots, initialCourses]);

  // Sync key view state to URL query params without reloading (preserves ?admin)
  useEffect(() => {
    if (!urlReady) return;
    const params = new URLSearchParams(window.location.search);
    if (cityFilter && cityFilter !== defaultCity) {
      params.set("city", cityFilter);
    } else {
      params.delete("city");
    }
    if (categoryFilter !== "all") {
      params.set("cat", categoryFilter);
    } else {
      params.delete("cat");
    }
    if (priceFilter !== "all") {
      params.set("price", priceFilter);
    } else {
      params.delete("price");
    }
    if (selectedSpotId) {
      params.set("spot", selectedSpotId);
    } else {
      params.delete("spot");
    }
    if (activeCourseId) {
      params.set("course", activeCourseId);
    } else {
      params.delete("course");
    }
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    window.history.replaceState(null, "", nextUrl);
  }, [urlReady, cityFilter, defaultCity, categoryFilter, priceFilter, selectedSpotId, activeCourseId]);

  // Reset single-city selection overlays when switching browsing city (unified itinerary stays intact)
  const prevCityRef = useRef<string>(defaultCity);
  useEffect(() => {
    if (!urlReady) return;
    if (prevCityRef.current === cityFilter) return;
    prevCityRef.current = cityFilter;
    setShowDayOnMap(false);
    setActiveCourseId(null);
    setSelectedSpotId(null);
  }, [cityFilter, urlReady]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const visitedSet = useMemo(() => new Set(visitedIds), [visitedIds]);

  const allSpotsById = useMemo(() => {
    const map: Record<string, Spot> = {};
    for (const s of spots) map[s.id] = s;
    return map;
  }, [spots]);

  const activeDay = useMemo(
    () => itinerary.find((d) => d.id === activeDayId) ?? itinerary[0],
    [itinerary, activeDayId]
  );

  const totalItinerarySpots = useMemo(
    () => itinerary.reduce((sum, d) => sum + d.spotIds.length, 0),
    [itinerary]
  );

  function updateItinerary(updater: (prev: DayPlan[]) => DayPlan[]) {
    setItinerary((prev) => {
      const next = updater(prev);
      saveUnifiedItinerary(next);
      return next;
    });
  }

  function updateTripRoute(updater: (prev: TripLeg[]) => TripLeg[]) {
    setTripRoute((prev) => {
      const next = updater(prev);
      saveTripRoute(next);
      return next;
    });
  }

  function addCityToTripRoute(city: string, country: string, silent = false) {
    setTripRoute((prev) => {
      if (prev.some((l) => l.city === city)) return prev;
      const next: TripLeg[] = [...prev, { city, country }];
      saveTripRoute(next);
      if (!silent) {
        showToast(`${city}을(를) 여행 루트에 연결했습니다.`);
      }
      return next;
    });
  }

  function removeCityFromTripRoute(city: string) {
    updateTripRoute((prev) => prev.filter((l) => l.city !== city));
  }

  function cycleCityTransport(city: string) {
    updateTripRoute((prev) =>
      prev.map((leg) => {
        if (leg.city !== city) return leg;
        const curr: TransportMode = leg.transportToNext ?? "train";
        const idx = TRANSPORT_ORDER.indexOf(curr);
        const nextMode = TRANSPORT_ORDER[(idx + 1) % TRANSPORT_ORDER.length];
        return { ...leg, transportToNext: nextMode };
      })
    );
  }

  function toggleSpotInDay(dayId: string, spotId: string) {
    const targetDay = itinerary.find((d) => d.id === dayId);
    if (!targetDay) return;
    const exists = targetDay.spotIds.includes(spotId);
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id !== dayId) return d;
        const nextSlots = { ...(d.timeSlots ?? {}) };
        if (exists) {
          delete nextSlots[spotId];
        }
        return {
          ...d,
          spotIds: exists
            ? d.spotIds.filter((id) => id !== spotId)
            : [...d.spotIds, spotId],
          timeSlots: nextSlots,
        };
      })
    );
    if (!exists) {
      const addedSpot = allSpotsById[spotId];
      const spotCity = addedSpot?.city ?? cityFilter;
      const spotCountry = addedSpot?.country ?? activeCountry;
      addCityToTripRoute(spotCity, spotCountry, true);
    }
    showToast(
      exists
        ? `${targetDay.label}에서 제거했습니다.`
        : `${targetDay.label} 일정에 추가했습니다.`
    );
  }

  function toggleSpotInActiveDay(spotId: string) {
    if (!activeDay) return;
    toggleSpotInDay(activeDay.id, spotId);
  }

  function moveSpotInActiveDay(spotId: string, delta: -1 | 1) {
    if (!activeDay) return;
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id !== activeDay.id) return d;
        const idx = d.spotIds.indexOf(spotId);
        const nextIdx = idx + delta;
        if (idx < 0 || nextIdx < 0 || nextIdx >= d.spotIds.length) return d;
        const copy = [...d.spotIds];
        const [item] = copy.splice(idx, 1);
        copy.splice(nextIdx, 0, item);
        return { ...d, spotIds: copy };
      })
    );
  }

  function moveSpotToDay(spotId: string, targetDayId: string) {
    if (!activeDay || targetDayId === activeDay.id) return;
    const targetDay = itinerary.find((d) => d.id === targetDayId);
    if (!targetDay) return;
    const prevSlot = activeDay.timeSlots?.[spotId];
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id === activeDay.id) {
          const nextSlots = { ...(d.timeSlots ?? {}) };
          delete nextSlots[spotId];
          return {
            ...d,
            spotIds: d.spotIds.filter((id) => id !== spotId),
            timeSlots: nextSlots,
          };
        }
        if (d.id === targetDayId) {
          const nextSlots = { ...(d.timeSlots ?? {}) };
          if (prevSlot) nextSlots[spotId] = prevSlot;
          return {
            ...d,
            spotIds: d.spotIds.includes(spotId) ? d.spotIds : [...d.spotIds, spotId],
            timeSlots: nextSlots,
          };
        }
        return d;
      })
    );
    showToast(`${targetDay.label}로 이동했습니다.`);
  }

  function cycleSpotTimeSlot(spotId: string) {
    if (!activeDay) return;
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id !== activeDay.id) return d;
        const nextSlots: Record<string, TimeSlot> = { ...(d.timeSlots ?? {}) };
        const current = nextSlots[spotId];
        if (!current) {
          nextSlots[spotId] = TIME_SLOT_ORDER[0];
        } else {
          const idx = TIME_SLOT_ORDER.indexOf(current);
          if (idx === TIME_SLOT_ORDER.length - 1) {
            delete nextSlots[spotId];
          } else {
            nextSlots[spotId] = TIME_SLOT_ORDER[idx + 1];
          }
        }
        return { ...d, timeSlots: nextSlots };
      })
    );
  }

  function addNewDay() {
    const nextNum = itinerary.length + 1;
    const newDay: DayPlan = {
      id: `day-${Date.now()}`,
      label: `Day ${nextNum}`,
      spotIds: [],
    };
    updateItinerary((prev) => [...prev, newDay]);
    setActiveDayId(newDay.id);
  }

  function removeDay(dayId: string) {
    if (itinerary.length <= 1) {
      showToast("최소 1개의 Day는 남겨두어야 합니다.");
      return;
    }
    const targetIndex = itinerary.findIndex((d) => d.id === dayId);
    const target = itinerary[targetIndex];
    if (!target) return;

    if (
      target.spotIds.length > 0 &&
      typeof window !== "undefined" &&
      !window.confirm(
        `${target.label}에 담긴 스팟 ${target.spotIds.length}개도 함께 삭제할까요?`
      )
    ) {
      return;
    }

    const remaining = itinerary
      .filter((d) => d.id !== dayId)
      .map((d, idx) => ({ ...d, label: `Day ${idx + 1}` }));

    updateItinerary(() => remaining);
    if (activeDay?.id === dayId) {
      const nextActive = remaining[Math.min(targetIndex, remaining.length - 1)];
      if (nextActive) setActiveDayId(nextActive.id);
      setShowDayOnMap(false);
    }
    showToast(`${target.label}을 삭제했습니다.`);
  }

  function optimizeActiveDay() {
    if (!activeDay) return;
    const daySpots = activeDay.spotIds
      .map((id) => allSpotsById[id])
      .filter(Boolean);
    if (daySpots.length < 3) {
      showToast("3개 이상 스팟이 있을 때 최단 동선 정렬이 동작합니다.");
      return;
    }
    const optimized = optimizeSpotOrder(daySpots).map((s) => s.id);
    updateItinerary((prev) =>
      prev.map((d) => (d.id === activeDay.id ? { ...d, spotIds: optimized } : d))
    );
    showToast(`${activeDay.label}을 최단 도보 동선으로 정렬했습니다!`);
  }

  function importFavoritesToActiveDay() {
    if (!activeDay) return;
    const cityFavs = favoriteIds.filter((id) => allSpotsById[id]?.city === cityFilter);
    if (cityFavs.length === 0) {
      showToast(`${cityFilter}에 찜한 스팟이 없습니다.`);
      return;
    }
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id !== activeDay.id) return d;
        const merged = Array.from(new Set([...d.spotIds, ...cityFavs]));
        return { ...d, spotIds: merged };
      })
    );
    showToast(`${cityFilter} 찜한 스팟 ${cityFavs.length}개를 ${activeDay.label}에 담았습니다!`);
  }

  async function copyTextToClipboard(text: string, successMsg: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      showToast("클립보드 복사에 실패했습니다.");
    }
  }

  function handleShareSpot(spotId: string) {
    const url = `${window.location.origin}${window.location.pathname}?spot=${encodeURIComponent(spotId)}`;
    copyTextToClipboard(url, "스팟 공유 링크가 복사되었습니다!");
  }

  function handleShareCourse(courseId: string) {
    const url = `${window.location.origin}${window.location.pathname}?course=${encodeURIComponent(courseId)}`;
    copyTextToClipboard(url, "코스 공유 링크가 복사되었습니다!");
  }

  function handleCopyAllItinerary() {
    const daysPayload = itinerary.map((d) => ({
      dayLabel: d.label,
      spots: d.spotIds.map((id) => allSpotsById[id]).filter(Boolean),
      timeSlots: d.timeSlots,
    }));
    const text = formatItineraryText(`PinNote ${cityFilter} 여행 일정`, daysPayload, notesById);
    copyTextToClipboard(text, `${cityFilter} 전체 일정 텍스트가 복사되었습니다! (카톡·노션 붙여넣기)`);
  }

  function handleCopyMultiCityTrip() {
    if (connectedCityNodes.length === 0) return;
    const sections: string[] = [
      `🧭 PinNote 다도시 여행 루트 (${connectedCityNodes.map((l) => l.city).join(" → ")})`,
      "",
    ];
    connectedCityNodes.forEach((leg, idx) => {
      const flag = COUNTRY_FLAGS[leg.country] ?? "📍";
      const daysPayload = itinerary
        .map((d) => ({
          dayLabel: d.label,
          spots: d.spotIds
            .map((id) => allSpotsById[id])
            .filter((s): s is Spot => Boolean(s) && s.city === leg.city),
          timeSlots: d.timeSlots,
        }))
        .filter((d) => d.spots.length > 0);
      if (daysPayload.length > 0) {
        sections.push(formatItineraryText(`${flag} ${leg.city}`, daysPayload, notesById));
      } else {
        sections.push(`📍 ${flag} ${leg.city} (일정 미정)`);
      }

      const nextLeg = connectedCityNodes[idx + 1];
      if (nextLeg) {
        const mode: TransportMode = leg.transportToNext ?? "train";
        const meta = TRANSPORT_META[mode];
        const coordA = CITY_COORDS[leg.city];
        const coordB = CITY_COORDS[nextLeg.city];
        const travel =
          coordA && coordB
            ? estimateInterCityTravel(coordA, coordB, meta.speedKmh, mode === "flight").label
            : "";
        sections.push("");
        sections.push(`⬇️ ${meta.emoji} ${meta.label} 이동: ${leg.city} → ${nextLeg.city}${travel ? ` (${travel})` : ""}`);
        sections.push("");
      }
    });
    copyTextToClipboard(
      sections.join("\n").trim(),
      "전체 도시 연결 여행 루트가 복사되었습니다!"
    );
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

  const cityCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of spots) {
      counts[s.city] = (counts[s.city] || 0) + 1;
    }
    return counts;
  }, [spots]);

  const countryToCities = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const s of spots) {
      const country = s.country || "기타";
      if (!map[country]) map[country] = [];
      if (!map[country].includes(s.city)) map[country].push(s.city);
    }
    for (const country of Object.keys(map)) {
      map[country].sort((a, b) => (cityCounts[b] || 0) - (cityCounts[a] || 0));
    }
    return map;
  }, [spots, cityCounts]);

  const countries = useMemo(
    () =>
      Object.keys(countryToCities).sort((a, b) => {
        const sumA = countryToCities[a].reduce((acc, c) => acc + (cityCounts[c] || 0), 0);
        const sumB = countryToCities[b].reduce((acc, c) => acc + (cityCounts[c] || 0), 0);
        return sumB - sumA;
      }),
    [countryToCities, cityCounts]
  );

  const activeCountry = useMemo(() => {
    const found = countries.find((c) => countryToCities[c]?.includes(cityFilter));
    return found ?? countries[0] ?? "영국";
  }, [countries, countryToCities, cityFilter]);

  const citiesInActiveCountry = useMemo(
    () => countryToCities[activeCountry] ?? [],
    [countryToCities, activeCountry]
  );

  const cityCourses = useMemo(
    () => courses.filter((c) => c.city === cityFilter),
    [courses, cityFilter]
  );

  const cityFavoriteCount = useMemo(
    () => favoriteIds.filter((id) => allSpotsById[id]?.city === cityFilter).length,
    [favoriteIds, allSpotsById, cityFilter]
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
      if (s.city !== cityFilter) return false;
      if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
      if (priceFilter !== "all" && getPriceTier(s) !== priceFilter) return false;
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
    cityFilter,
    categoryFilter,
    priceFilter,
    personalFilter,
    favoriteSet,
    visitedSet,
    activeTheme,
    searchQuery,
    notesById,
  ]);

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

  // Build synthetic Course object when user previews an Itinerary Day on the map
  const activeDayCourse: Course | null = useMemo(() => {
    if (!showDayOnMap || !activeDay || activeDay.spotIds.length === 0) return null;
    const first = allSpotsById[activeDay.spotIds[0]];
    return {
      id: `itinerary-${activeDay.id}`,
      title: `내 일정 · ${activeDay.label}`,
      city: first?.city || "",
      country: first?.country || "",
      description: `${activeDay.spotIds.length}개 스팟 일정`,
      duration: "",
      spotIds: activeDay.spotIds,
      createdAt: "",
    };
  }, [showDayOnMap, activeDay, allSpotsById]);

  const activeCourse = useMemo(() => {
    if (activeCourseId) {
      return courses.find((c) => c.id === activeCourseId) ?? null;
    }
    return activeDayCourse;
  }, [activeCourseId, courses, activeDayCourse]);

  const activeCourseSpots = useMemo(
    () =>
      activeCourse
        ? activeCourse.spotIds.map((id) => allSpotsById[id]).filter(Boolean)
        : [],
    [activeCourse, allSpotsById]
  );

  const selectedDistanceLabel = useMemo(() => {
    if (!selectedSpot) return "";
    const meters = haversineMeters(distanceOrigin, {
      lat: selectedSpot.lat,
      lng: selectedSpot.lng,
    });
    return formatDistance(meters);
  }, [selectedSpot, distanceOrigin]);

  // Nearby spots within 500m for SpotDetailModal (up to 3 closest)
  const nearbySpots: NearbySpotItem[] = useMemo(() => {
    if (!selectedSpot) return [];
    const results: NearbySpotItem[] = [];
    for (const s of spots) {
      if (s.id === selectedSpot.id) continue;
      const meters = haversineMeters(selectedSpot, s);
      if (meters <= 500) {
        results.push({ spot: s, meters });
      }
    }
    results.sort((a, b) => a.meters - b.meters);
    return results.slice(0, 3);
  }, [selectedSpot, spots]);

  function toggleDraftCourseSpot(spotId: string) {
    setDraftCourseSpotIds((prev) =>
      prev.includes(spotId) ? prev.filter((id) => id !== spotId) : [...prev, spotId]
    );
  }

  function handleOptimizeDraftCourse() {
    const draftSpots = draftCourseSpotIds
      .map((id) => allSpotsById[id])
      .filter(Boolean);
    if (draftSpots.length < 3) {
      showToast("3개 이상 담아야 최단 동선 정렬이 가능합니다.");
      return;
    }
    setDraftCourseSpotIds(optimizeSpotOrder(draftSpots).map((s) => s.id));
    showToast("담은 스팟을 최단 도보 동선으로 정렬했습니다!");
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
        setShowDayOnMap(false);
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
      setSheetSnap((prev) => (prev === "peek" ? "half" : "full"));
    } else {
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

  const activeDaySpots = useMemo(
    () =>
      activeDay
        ? activeDay.spotIds.map((id) => allSpotsById[id]).filter(Boolean)
        : [],
    [activeDay, allSpotsById]
  );

  const activeDistrictChain = useMemo(
    () => extractDistrictChain(activeDaySpots),
    [activeDaySpots]
  );

  const allItinerarySpots = useMemo(() => {
    const result: Spot[] = [];
    const seen = new Set<string>();
    for (const d of itinerary) {
      for (const id of d.spotIds) {
        if (seen.has(id)) continue;
        const sp = allSpotsById[id];
        if (sp) {
          seen.add(id);
          result.push(sp);
        }
      }
    }
    return result;
  }, [itinerary, allSpotsById]);

  const connectedCityNodes = useMemo<ConnectedCityNode[]>(() => {
    const map = new Map<string, ConnectedCityNode>();
    const order: string[] = [];

    const transportByCity = new Map<string, TransportMode | undefined>();
    for (const leg of tripRoute) {
      transportByCity.set(leg.city, leg.transportToNext);
    }

    const ensureCity = (city: string, country: string) => {
      if (!map.has(city)) {
        map.set(city, {
          city,
          country,
          dayLabels: [],
          spotCount: 0,
          transportToNext: transportByCity.get(city),
        });
        order.push(city);
      }
      return map.get(city)!;
    };

    // 1. Add cities in exact Day 1 -> Day 2 -> ... itinerary order
    for (const d of itinerary) {
      for (const id of d.spotIds) {
        const sp = allSpotsById[id];
        if (!sp) continue;
        const node = ensureCity(sp.city, sp.country || "기타");
        node.spotCount += 1;
        if (!node.dayLabels.includes(d.label)) {
          node.dayLabels.push(d.label);
        }
      }
    }

    // 2. Append any manually connected cities from tripRoute that have 0 spots yet
    for (const leg of tripRoute) {
      ensureCity(leg.city, leg.country);
    }

    return order.map((c) => map.get(c)!);
  }, [itinerary, allSpotsById, tripRoute]);

  const allAvailableCities = useMemo(() => {
    const list: { city: string; country: string; lat: number; lng: number }[] = [];
    for (const country of countries) {
      for (const city of countryToCities[country] ?? []) {
        const preset = CITY_COORDS[city];
        if (preset) {
          list.push({ city, country, lat: preset.lat, lng: preset.lng });
        } else {
          const citySpots = spots.filter((s) => s.city === city);
          const avgLat =
            citySpots.length > 0
              ? citySpots.reduce((sum, s) => sum + s.lat, 0) / citySpots.length
              : 0;
          const avgLng =
            citySpots.length > 0
              ? citySpots.reduce((sum, s) => sum + s.lng, 0) / citySpots.length
              : 0;
          list.push({ city, country, lat: avgLat, lng: avgLng });
        }
      }
    }
    return list;
  }, [countries, countryToCities, spots]);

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

        {/* Country -> City 2-Step Isolated Selector + Search */}
        <div className="order-3 flex w-full items-center gap-1.5 sm:order-2 sm:w-auto sm:min-w-[360px] md:min-w-[460px]">
          <select
            value={activeCountry}
            onChange={(e) => {
              const nextCountry = e.target.value;
              const firstCity = countryToCities[nextCountry]?.[0];
              if (firstCity) {
                setMapViewMode("city");
                setSelectedSpotId(null);
                setActiveCourseId(null);
                setShowDayOnMap(false);
                setCityFilter(firstCity);
              }
            }}
            aria-label="나라 선택"
            className="shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-800 outline-none focus:border-slate-900 sm:text-sm"
          >
            {countries.map((country) => {
              const flag = COUNTRY_FLAGS[country] ?? "🌍";
              const count = countryToCities[country].reduce(
                (acc, c) => acc + (cityCounts[c] || 0),
                0
              );
              return (
                <option key={country} value={country}>
                  {flag} {country} ({count})
                </option>
              );
            })}
          </select>

          <select
            value={cityFilter}
            onChange={(e) => {
              setMapViewMode("city");
              setSelectedSpotId(null);
              setActiveCourseId(null);
              setShowDayOnMap(false);
              setCityFilter(e.target.value);
            }}
            aria-label="도시 선택"
            className="shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900 sm:text-sm"
          >
            {citiesInActiveCountry.map((city) => (
              <option key={city} value={city}>
                {city} ({cityCounts[city] || 0})
              </option>
            ))}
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

      {/* Main Split Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Desktop Sidebar / Mobile Draggable Bottom Sheet */}
        <aside
          className={`fixed inset-x-0 bottom-0 z-[450] flex flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-[0_-10px_30px_rgba(15,23,42,0.14)] transition-[height] duration-200 ease-out md:static md:z-10 md:h-full md:w-[400px] md:shrink-0 md:rounded-none md:border-r md:border-t-0 md:shadow-none lg:w-[430px] ${mobileSheetHeightClass}`}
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
                  ? `스팟 ${listSpots.length}개`
                  : sidebarTab === "courses"
                    ? `${cityFilter} 코스 ${cityCourses.length}개`
                    : `내 일정 ${totalItinerarySpots}곳`}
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

          {/* Mode Tabs (3 tabs: Spots / Courses / Multi-Day Itinerary) */}
          <div className="grid shrink-0 grid-cols-3 gap-1.5 border-b border-slate-100 p-3">
            <button
              type="button"
              onClick={() => {
                setSidebarTab("spots");
                setActiveCourseId(null);
                setShowDayOnMap(false);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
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
              onClick={() => {
                setSidebarTab("courses");
                setShowDayOnMap(false);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
                sidebarTab === "courses"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <Route className="h-3.5 w-3.5" />
              코스 ({cityCourses.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSidebarTab("itinerary");
                setActiveCourseId(null);
              }}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition ${
                sidebarTab === "itinerary"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              내 일정 {totalItinerarySpots > 0 && `(${totalItinerarySpots})`}
            </button>
          </div>

          {sidebarTab === "spots" ? (
            <>
              {/* Category, Personal (Heart/Visited), Distance Sort & Theme Chips */}
              <div className="shrink-0 space-y-2 border-b border-slate-100 px-3 py-2.5">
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

                {/* Price Tier 2nd-Axis Filter (무료 / £ / ££ / £££) */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPriceFilter("all")}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                      priceFilter === "all"
                        ? "border-slate-800 bg-slate-800 text-white"
                        : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    전체 가격
                  </button>
                  {(["free", "low", "mid", "high"] as PriceTier[]).map((tier) => {
                    const meta = PRICE_TIER_META[tier];
                    const active = priceFilter === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        title={meta.hint}
                        onClick={() =>
                          setPriceFilter((prev) => (prev === tier ? "all" : tier))
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          active
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>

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

                {/* Theme & Budget Quick Filter Chips */}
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
                    const sub = getSpotSubType(spot);
                    const priceTier = getPriceTier(spot);
                    const priceMeta = priceTier ? PRICE_TIER_META[priceTier] : null;
                    const isSelected = selectedSpotId === spot.id;
                    const inDraft = draftCourseSpotIds.includes(spot.id);
                    const isFav = favoriteSet.has(spot.id);
                    const isVis = visitedSet.has(spot.id);
                    const hasNote = Boolean(notesById[spot.id]);
                    const hasPhoto = Boolean(spot.imageUrl);
                    const distText =
                      sortByDistance || isUserNearMap
                        ? formatDistance(distanceById[spot.id] ?? Infinity)
                        : "";
                    const accentBorder =
                      spot.category === "beauty"
                        ? "border-l-[3px] border-l-rose-400"
                        : spot.category === "food"
                          ? "border-l-[3px] border-l-amber-400"
                          : "border-l-[3px] border-l-indigo-400";

                    return (
                      <article
                        key={spot.id}
                        onClick={() => {
                          setSelectedSpotId(spot.id);
                          setSheetSnap("peek");
                        }}
                        className={`group cursor-pointer overflow-hidden rounded-2xl border bg-white transition ${
                          !hasPhoto ? accentBorder : ""
                        } ${
                          isSelected
                            ? "border-slate-900 ring-2 ring-slate-900/10"
                            : "border-slate-200/90 hover:border-slate-300 hover:shadow-sm"
                        }`}
                      >
                        <div className={hasPhoto ? "flex gap-3 p-3" : "px-3.5 py-3"}>
                          {hasPhoto && (
                            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                              <img
                                src={spot.imageUrl}
                                alt={spot.title}
                                loading="lazy"
                                className={`h-full w-full object-cover transition duration-300 group-hover:scale-105 ${
                                  isVis ? "opacity-80" : ""
                                }`}
                              />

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
                          )}

                          <div className="flex min-w-0 flex-1 flex-col justify-between">
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 flex-wrap items-center gap-1">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${cat.badgeClass}`}
                                  >
                                    {sub.emoji} {sub.label}
                                  </span>
                                  {distText && (
                                    <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                                      {distText}
                                    </span>
                                  )}
                                  {priceMeta && (
                                    <span
                                      title={spot.priceRange || priceMeta.hint}
                                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${priceMeta.badgeClass}`}
                                    >
                                      {priceMeta.short}
                                    </span>
                                  )}
                                  {!hasPhoto && isVis && (
                                    <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                      ✓ 다녀옴
                                    </span>
                                  )}
                                </div>

                                <div className="flex shrink-0 items-center gap-1.5">
                                  <span className="max-w-[110px] truncate text-[11px] font-medium text-slate-400">
                                    {spot.district || spot.city}
                                  </span>
                                  {!hasPhoto && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleFavorite(spot.id);
                                      }}
                                      aria-label={isFav ? "찜 해제" : "찜하기"}
                                      className={`flex h-6 w-6 items-center justify-center rounded-full transition ${
                                        isFav
                                          ? "bg-rose-50 text-rose-600"
                                          : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                      }`}
                                    >
                                      <Heart
                                        className={`h-3.5 w-3.5 ${isFav ? "fill-current" : ""}`}
                                      />
                                    </button>
                                  )}
                                </div>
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
                                {spot.tags.slice(0, hasPhoto ? 2 : 3).map((tag) => (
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
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold">
                      내 코스 담기 ({draftCourseSpotIds.length}개 선택)
                    </span>
                    <div className="flex items-center gap-2">
                      {draftCourseSpotIds.length >= 3 && (
                        <button
                          type="button"
                          onClick={handleOptimizeDraftCourse}
                          className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-white/25"
                        >
                          <Wand2 className="h-3 w-3" /> 최단 정렬
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDraftCourseSpotIds([])}
                        className="text-slate-400 hover:text-white"
                      >
                        초기화
                      </button>
                    </div>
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
                </div>
              )}
            </>
          ) : sidebarTab === "courses" ? (
            /* Courses List (isolated to active city) */
            <div className="flex-1 space-y-3 overflow-y-auto p-3">
              {cityCourses.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-4 py-12 text-center">
                  <Route className="h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    {cityFilter} 추천 코스가 아직 없습니다
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    스팟 목록에서 원하는 장소를 담아 나만의 {cityFilter} 코스를 만들어 보세요.
                  </p>
                </div>
              ) : (
                cityCourses.map((course) => {
                const isActive = activeCourseId === course.id;
                const courseSpots = course.spotIds
                  .map((id) => allSpotsById[id])
                  .filter(Boolean);
                const routeUrl = buildGoogleMapsRouteUrl(courseSpots);

                return (
                  <div
                    key={course.id}
                    onClick={() => {
                      setShowDayOnMap(false);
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

                    <ol className="mt-3 space-y-1">
                      {courseSpots.map((sp, idx) => {
                        const nextSp = courseSpots[idx + 1];
                        const legMeters = nextSp ? haversineMeters(sp, nextSp) : null;
                        return (
                          <li key={sp.id}>
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowDayOnMap(false);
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
                            </div>
                            {legMeters !== null && (
                              <div
                                className={`ml-4 py-0.5 pl-2.5 text-[10px] font-medium ${
                                  isActive ? "text-slate-400" : "text-slate-400"
                                }`}
                              >
                                ↓ 도보 약 {estimateWalkMinutes(legMeters)}분 ({formatDistance(legMeters)})
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>

                    {/* Course Actions: Google Maps Multi-Stop, Copy Text, Share Link */}
                    <div
                      className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/20 pt-2.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {courseSpots.length >= 2 && (
                        <a
                          href={routeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                            isActive
                              ? "bg-white text-slate-900 hover:bg-slate-100"
                              : "bg-slate-900 text-white hover:bg-slate-800"
                          }`}
                        >
                          <Navigation className="h-3 w-3" /> 구글 지도 길찾기
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          copyTextToClipboard(
                            formatItineraryText(
                              course.title,
                              [{ dayLabel: `${course.city} 코스`, spots: courseSpots }],
                              notesById
                            ),
                            "코스 일정이 복사되었습니다!"
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                          isActive
                            ? "bg-white/15 text-white hover:bg-white/25"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        <Copy className="h-3 w-3" /> 복사
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShareCourse(course.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                          isActive
                            ? "bg-white/15 text-white hover:bg-white/25"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        <Share2 className="h-3 w-3" /> 공유
                      </button>
                    </div>
                  </div>
                );
                })
              )}
            </div>
          ) : (
            /* Multi-Day Itinerary Planner Tab (isolated per city + multi-city trip chain) */
            <div className="flex flex-1 flex-col overflow-hidden">
              {/* Multi-City Connected Trip Route Bar */}
              <div className="shrink-0 border-b border-slate-100 bg-indigo-50/60 px-3 py-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-indigo-950">
                  <span>
                    🧭 여행 루트 ({connectedCityNodes.length}개 도시)
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCourseId(null);
                        setShowDayOnMap(false);
                        setMapViewMode((m) => (m === "world" ? "city" : "world"));
                        setSheetSnap("peek");
                      }}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                        mapViewMode === "world"
                          ? "bg-amber-500 text-white"
                          : "bg-white text-amber-800 shadow-2xs hover:bg-amber-50"
                      }`}
                    >
                      🧩 세계지도
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCourseId(null);
                        setShowDayOnMap(false);
                        setMapViewMode((m) => (m === "route" ? "city" : "route"));
                        setSheetSnap("peek");
                      }}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition ${
                        mapViewMode === "route"
                          ? "bg-rose-600 text-white"
                          : "bg-white text-rose-700 shadow-2xs hover:bg-rose-50"
                      }`}
                    >
                      🧭 도시 연결
                    </button>
                    {connectedCityNodes.length >= 2 && (
                      <button
                        type="button"
                        onClick={handleCopyMultiCityTrip}
                        className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold text-indigo-700 shadow-2xs transition hover:bg-indigo-100"
                      >
                        전체 복사
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowAddCityPicker((v) => !v)}
                      className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white transition hover:bg-indigo-700"
                    >
                      {showAddCityPicker ? "닫기" : "+ 도시 연결"}
                    </button>
                  </div>
                </div>

                {connectedCityNodes.length > 0 ? (
                  <div className="mt-1.5 flex items-center gap-1 overflow-x-auto pb-0.5">
                    {connectedCityNodes.map((leg, idx) => {
                      const isCurrent = leg.city === cityFilter && mapViewMode === "city";
                      const nextLeg = connectedCityNodes[idx + 1];
                      const coordA = CITY_COORDS[leg.city];
                      const coordB = nextLeg ? CITY_COORDS[nextLeg.city] : null;
                      const rawKm =
                        coordA && coordB ? haversineMeters(coordA, coordB) / 1000 : 0;
                      const mode: TransportMode =
                        leg.transportToNext ?? (rawKm > 900 ? "flight" : "train");
                      const tMeta = TRANSPORT_META[mode];
                      const travel =
                        coordA && coordB
                          ? estimateInterCityTravel(
                              coordA,
                              coordB,
                              tMeta.speedKmh,
                              mode === "flight"
                            )
                          : null;

                      return (
                        <div key={leg.city} className="inline-flex shrink-0 items-center gap-1">
                          <div
                            className={`inline-flex items-center rounded-full border text-[11px] font-bold transition ${
                              isCurrent
                                ? "border-indigo-600 bg-indigo-600 text-white"
                                : "border-indigo-200 bg-white text-indigo-900 hover:border-indigo-400"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setMapViewMode("city");
                                setSelectedSpotId(null);
                                setActiveCourseId(null);
                                setShowDayOnMap(false);
                                setCityFilter(leg.city);
                              }}
                              className="py-0.5 pl-2 pr-1.5"
                            >
                              {COUNTRY_FLAGS[leg.country] ?? "📍"} {leg.city}
                              {leg.spotCount > 0 && (
                                <span className="ml-1 text-[10px] opacity-80">
                                  ({leg.spotCount})
                                </span>
                              )}
                            </button>
                            {leg.spotCount === 0 && (
                              <button
                                type="button"
                                onClick={() => removeCityFromTripRoute(leg.city)}
                                aria-label={`${leg.city} 루트에서 제거`}
                                title={`${leg.city} 연결 해제`}
                                className={`mr-1 flex h-3.5 w-3.5 items-center justify-center rounded-full transition ${
                                  isCurrent
                                    ? "text-indigo-100 hover:bg-white/20 hover:text-white"
                                    : "text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                                }`}
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </div>

                          {nextLeg && (
                            <button
                              type="button"
                              onClick={() => {
                                // Ensure leg exists in tripRoute before cycling transport
                                if (!tripRoute.some((l) => l.city === leg.city)) {
                                  addCityToTripRoute(leg.city, leg.country, true);
                                }
                                cycleCityTransport(leg.city);
                              }}
                              title={`클릭해 이동 수단 변경 (${tMeta.label}${travel ? ` · ${travel.label}` : ""})`}
                              className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-dashed border-indigo-300 bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 transition hover:border-indigo-500 hover:bg-white"
                            >
                              <span>{tMeta.emoji}</span>
                              {travel && <span>{travel.km}km</span>}
                              <span>→</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-1 text-[10px] font-medium text-indigo-700/80">
                    Day 1·Day 2에 여러 도시 스팟을 담거나 &ldquo;+ 도시 연결&rdquo;을 눌러보세요.
                  </p>
                )}

                {showAddCityPicker && (
                  <div className="mt-2 flex flex-wrap gap-1 border-t border-indigo-100 pt-2">
                    {allAvailableCities
                      .filter((c) => !connectedCityNodes.some((l) => l.city === c.city))
                      .map((c) => (
                        <button
                          key={c.city}
                          type="button"
                          onClick={() => {
                            addCityToTripRoute(c.city, c.country);
                            if (connectedCityNodes.length >= 1) {
                              setMapViewMode("route");
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 transition hover:border-indigo-500 hover:bg-indigo-50"
                        >
                          + {COUNTRY_FLAGS[c.country] ?? "📍"} {c.city}
                        </button>
                      ))}
                    {allAvailableCities.every((c) =>
                      connectedCityNodes.some((l) => l.city === c.city)
                    ) && (
                      <span className="text-[10px] font-medium text-indigo-600">
                        모든 도시가 여행 루트에 연결되어 있습니다.
                      </span>
                    )}
                  </div>
                )}
              </div>
              {/* Day Pills */}
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-100 px-3 py-2.5">
                {itinerary.map((day) => {
                  const active = day.id === activeDay?.id;
                  const canRemove = itinerary.length > 1;
                  const dayCities = Array.from(
                    new Set(
                      day.spotIds
                        .map((id) => allSpotsById[id]?.city)
                        .filter((c): c is string => Boolean(c))
                    )
                  );
                  return (
                    <div
                      key={day.id}
                      className={`inline-flex shrink-0 items-center rounded-full text-xs font-bold transition ${
                        active
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDayId(day.id);
                          if (mapViewMode === "city" && dayCities.length === 1 && dayCities[0] !== cityFilter) {
                            setCityFilter(dayCities[0]);
                          }
                        }}
                        className={`py-1 pl-3 ${
                          active && canRemove ? "pr-1.5" : "pr-3"
                        }`}
                      >
                        {day.label}
                        {dayCities.length > 0 && (
                          <span className="ml-1 text-[10px] opacity-85">
                            · {dayCities.join("/")} ({day.spotIds.length})
                          </span>
                        )}
                      </button>
                      {active && canRemove && (
                        <button
                          type="button"
                          onClick={() => removeDay(day.id)}
                          aria-label={`${day.label} 삭제`}
                          title={`${day.label} 삭제`}
                          className="mr-1.5 flex h-4 w-4 items-center justify-center rounded-full text-indigo-100 transition hover:bg-white/20 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={addNewDay}
                  className="shrink-0 rounded-full border border-dashed border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-500 hover:border-slate-500 hover:text-slate-800"
                >
                  + Day
                </button>
              </div>

              {/* Active Day Toolbar */}
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
                {activeDaySpots.length >= 3 && (
                  <button
                    type="button"
                    onClick={optimizeActiveDay}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 transition hover:bg-amber-200"
                  >
                    <Wand2 className="h-3 w-3" /> 최단 동선 정렬
                  </button>
                )}
                {activeDaySpots.length >= 2 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setAutoConnectDay((v) => !v)}
                      title="일정에 담긴 스팟과 동네를 지도 위 점선으로 자동 연결"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        autoConnectDay
                          ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                          : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
                      }`}
                    >
                      <Route className="h-3 w-3" />
                      {autoConnectDay ? "자동 선 연결 ON" : "자동 선 연결 OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCourseId(null);
                        setShowDayOnMap((v) => !v);
                        setSheetSnap("peek");
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        showDayOnMap
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      {showDayOnMap ? "집중 보기 해제" : "경로만 집중 보기"}
                    </button>
                    <a
                      href={buildGoogleMapsRouteUrl(activeDaySpots)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                    >
                      <Navigation className="h-3 w-3" /> 구글 지도
                    </a>
                  </>
                )}
                {totalItinerarySpots > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyAllItinerary}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Copy className="h-3 w-3" /> 전체 복사
                  </button>
                )}
              </div>

              {/* Active Day Summary (Total Walking Time + Estimated Budget) */}
              {activeDaySpots.length > 0 && (() => {
                const budget = estimateDayBudget(activeDaySpots);
                const totalWalk =
                  activeDaySpots.length >= 2 ? estimateTotalWalkMinutes(activeDaySpots) : 0;
                return (
                  <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-100 bg-white px-3 py-2 text-[11px] font-bold text-slate-600">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                      총 {activeDaySpots.length}곳
                    </span>
                    {totalWalk > 0 && (
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sky-800">
                        🚶 총 도보 약 {totalWalk}분
                      </span>
                    )}
                    {budget.label && (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-800">
                        💷 예상 경비 {budget.label}
                      </span>
                    )}
                  </div>
                );
              })()}

              {/* Connected Neighborhood (Village / District) Chain for Active Day */}
              {activeDistrictChain.length >= 2 && (
                <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-rose-100 bg-rose-50/50 px-3 py-1.5 text-[11px] font-bold text-rose-900">
                  <span className="shrink-0 text-[10px] text-rose-600">🏘️ 마을 동선</span>
                  {activeDistrictChain.map((item, idx) => (
                    <span
                      key={`${item.district}-${idx}`}
                      className="inline-flex shrink-0 items-center gap-1"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSpotId(item.firstSpotId);
                          setSheetSnap("peek");
                        }}
                        className="rounded-full border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-bold text-rose-800 transition hover:border-rose-400 hover:bg-rose-50"
                      >
                        {item.district}
                        {item.count > 1 ? ` (${item.count})` : ""}
                      </button>
                      {idx < activeDistrictChain.length - 1 && (
                        <span className="text-rose-400">→</span>
                      )}
                    </span>
                  ))}
                </div>
              )}

              {/* Active Day Spots List */}
              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                {activeDaySpots.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center">
                    <CalendarDays className="h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-sm font-semibold text-slate-700">
                      {activeDay?.label} 일정이 비어 있습니다
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      스팟 상세 화면에서 &ldquo;{activeDay?.label} 추가&rdquo;를 누르거나 찜한 곳을 한 번에 불러오세요.
                    </p>
                    {cityFavoriteCount > 0 && (
                      <button
                        type="button"
                        onClick={importFavoritesToActiveDay}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
                      >
                        <Heart className="h-3.5 w-3.5 fill-current" />
                        {cityFilter} 찜한 곳 {cityFavoriteCount}개 → {activeDay?.label}에 담기
                      </button>
                    )}
                  </div>
                ) : (
                  <ol className="space-y-1">
                    {activeDaySpots.map((sp, idx) => {
                      const nextSp = activeDaySpots[idx + 1];
                      const legMeters = nextSp ? haversineMeters(sp, nextSp) : null;
                      const slotKey = activeDay?.timeSlots?.[sp.id];
                      const slotMeta = slotKey ? TIME_SLOT_META[slotKey] : null;
                      return (
                        <li key={sp.id}>
                          <div
                            onClick={() => {
                              setSelectedSpotId(sp.id);
                              setSheetSnap("peek");
                            }}
                            className="flex cursor-pointer flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-slate-300 hover:shadow-xs"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                                {idx + 1}
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs">{CATEGORY_META[sp.category].emoji}</span>
                                  <p className="truncate text-xs font-bold text-slate-900">
                                    {sp.title}
                                  </p>
                                </div>
                                <p className="truncate text-[11px] text-slate-500">
                                  {sp.district ? `${sp.district} · ` : ""}
                                  {notesById[sp.id] || sp.priceRange || sp.address}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    moveSpotInActiveDay(sp.id, -1);
                                  }}
                                  aria-label="위로 이동"
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                                >
                                  <ChevronUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === activeDaySpots.length - 1}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    moveSpotInActiveDay(sp.id, 1);
                                  }}
                                  aria-label="아래로 이동"
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                                >
                                  <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleSpotInActiveDay(sp.id);
                                  }}
                                  aria-label="일정에서 제거"
                                  className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Time-slot chip & Day transfer selector */}
                            <div
                              className="flex items-center justify-between gap-2 pl-8"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={() => cycleSpotTimeSlot(sp.id)}
                                title="클릭해 오전/점심/오후/저녁 시간대 설정"
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                                  slotMeta
                                    ? slotMeta.badgeClass
                                    : "border-dashed border-slate-300 bg-slate-50 text-slate-500 hover:border-slate-400"
                                }`}
                              >
                                {slotMeta ? `${slotMeta.emoji} ${slotMeta.label}` : "+ 시간대"}
                              </button>

                              {itinerary.length > 1 && (
                                <select
                                  value={activeDay?.id ?? ""}
                                  onChange={(e) => moveSpotToDay(sp.id, e.target.value)}
                                  aria-label="다른 날짜로 이동"
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 outline-none hover:border-slate-300"
                                >
                                  {itinerary.map((d) => (
                                    <option key={d.id} value={d.id}>
                                      {d.id === activeDay?.id ? d.label : `→ ${d.label}로 이동`}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          </div>
                          {legMeters !== null && (
                            <div className="ml-5 py-1 pl-3 text-[11px] font-semibold text-slate-400">
                              ↓ 도보 약 {estimateWalkMinutes(legMeters)}분 ({formatDistance(legMeters)})
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </div>
          )}
        </aside>

        {/* Right Interactive Map (Keep MapView mounted to prevent WebGL context loss on view switches) */}
        <main className="relative flex-1 overflow-hidden">
          <div
            className={`h-full w-full ${
              mapViewMode !== "city" && !activeCourse ? "pointer-events-none invisible" : ""
            }`}
          >
            <MapView
              spots={filteredSpots}
              plannedSpots={autoConnectDay ? activeDaySpots : []}
              allPlannedSpots={allItinerarySpots}
              multiCityView={false}
              connectedCities={connectedCityNodes}
              onSelectCityFromMap={(city) => {
                setMapViewMode("city");
                setCityFilter(city);
              }}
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
              isVisible={mapViewMode === "city" || Boolean(activeCourse)}
            />

            {/* Floating Top-Center Switcher: World Map & Connected City Route Board */}
            {!activeCourse && mapViewMode === "city" && (
              <div className="absolute left-1/2 top-3 z-[400] flex -translate-x-1/2 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMapViewMode("world")}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] px-3 py-1.5 text-xs font-extrabold text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.18)] transition hover:bg-[#fde7a8]/60"
                >
                  🧩 세계지도
                  {connectedCityNodes.length > 0 && (
                    <span className="rounded-full bg-[#6b4e3d] px-1.5 py-0.5 text-[10px] font-black text-white">
                      {connectedCityNodes.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMapViewMode("route")}
                  className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] px-3 py-1.5 text-xs font-extrabold text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.18)] transition hover:bg-[#fff2f6]"
                >
                  🧭 도시 연결 루트
                  {connectedCityNodes.length >= 2 && (
                    <span className="rounded-full bg-[#f43f5e] px-1.5 py-0.5 text-[10px] font-black text-white">
                      {connectedCityNodes.length}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          {mapViewMode === "world" && !activeCourse && (
            <div className="absolute inset-0 z-[420]">
              <WorldPuzzleMap
                availableCities={allAvailableCities}
                connectedCities={connectedCityNodes}
                allPlannedSpots={allItinerarySpots}
                activeCity={cityFilter}
                onSelectCity={(city) => {
                  setMapViewMode("city");
                  setSelectedSpotId(null);
                  setActiveCourseId(null);
                  setShowDayOnMap(false);
                  setCityFilter(city);
                }}
                onSelectSpot={(spot) => {
                  setSelectedSpotId(spot.id);
                }}
                onOpenRouteBoard={() => setMapViewMode("route")}
                onClosePuzzle={() => setMapViewMode("city")}
              />
            </div>
          )}

          {mapViewMode === "route" && !activeCourse && (
            <div className="absolute inset-0 z-[420]">
              <CityChainMap
                connectedCities={connectedCityNodes}
                allPlannedSpots={allItinerarySpots}
                activeCity={cityFilter}
                onSelectCity={(city) => {
                  setMapViewMode("city");
                  setSelectedSpotId(null);
                  setActiveCourseId(null);
                  setShowDayOnMap(false);
                  setCityFilter(city);
                }}
                onSelectSpot={(spot) => {
                  setSelectedSpotId(spot.id);
                }}
                onCycleTransport={(city) => {
                  const target = connectedCityNodes.find((c) => c.city === city);
                  if (target && !tripRoute.some((l) => l.city === city)) {
                    addCityToTripRoute(target.city, target.country, true);
                  }
                  cycleCityTransport(city);
                }}
                onOpenWorldMap={() => setMapViewMode("world")}
                onOpenDetailMap={() => setMapViewMode("city")}
              />
            </div>
          )}

          {/* Active Course / Day Route Banner on Map */}
          {activeCourse && (
            <div className="absolute bottom-24 left-1/2 z-[400] flex w-[92%] max-w-lg -translate-x-1/2 items-center justify-between gap-2.5 rounded-2xl bg-slate-900/95 px-4 py-3 text-white shadow-xl backdrop-blur md:bottom-5">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-rose-300">
                  경로 표시 중 · {activeCourseSpots.length}개 스팟
                </p>
                <p className="truncate text-sm font-bold">{activeCourse.title}</p>
              </div>
              {activeCourseSpots.length >= 2 && (
                <a
                  href={buildGoogleMapsRouteUrl(activeCourseSpots)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
                >
                  <Navigation className="h-3.5 w-3.5" /> 길찾기
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setActiveCourseId(null);
                  setShowDayOnMap(false);
                }}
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
        activeDayLabel={activeDay?.label}
        isInActiveDay={
          selectedSpot && activeDay ? activeDay.spotIds.includes(selectedSpot.id) : false
        }
        itineraryDays={itinerary}
        nearbySpots={nearbySpots}
        onClose={() => setSelectedSpotId(null)}
        onSelectNearbySpot={(near) => setSelectedSpotId(near.id)}
        onToggleDraftCourse={toggleDraftCourseSpot}
        onToggleActiveDay={toggleSpotInActiveDay}
        onToggleSpotInDay={toggleSpotInDay}
        onToggleFavorite={toggleFavorite}
        onToggleVisited={toggleVisited}
        onSaveNote={handleSaveNote}
        onShareSpot={handleShareSpot}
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

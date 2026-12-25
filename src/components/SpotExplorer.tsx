"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowUpDown,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Clock,
  CloudRain,
  Compass,
  Copy,
  Globe,
  GripVertical,
  Heart,
  Image as ImageIcon,
  Layers,
  Link2,
  MapPin,
  MoreHorizontal,
  Navigation,
  NotebookPen,
  Pencil,
  Plus,
  Route,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Stamp,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import type { LatLngBounds } from "leaflet";
import type { Category, Course, Spot } from "@/types";
import { CATEGORY_META, CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import {
  COUNTRY_MAJOR_CITIES,
  CURATED_CITY_PRIORITY,
  WORLD_COUNTRY_CAPITALS,
  type Continent,
} from "@/lib/worldCapitals";
import {
  getCityEnglishName,
  scoreCountryMatch,
  searchCitiesFuzzy,
} from "@/lib/citySearch";
import { hasThemeSearchIntent, matchesSpotQuery } from "@/lib/spotSearch";
import {
  buildGoogleMapsRouteUrl,
  computeDayTimeline,
  estimateDayBudget,
  estimateInterCityTravel,
  estimateTotalWalkMinutes,
  estimateWalkMinutes,
  extractDistrictChain,
  formatDistance,
  formatItineraryText,
  getPriceTier,
  getPriceTierLabel,
  getSpotSubType,
  haversineMeters,
  normalizeDistrictName,
  optimizeSpotOrder,
  PRICE_TIER_META,
  THEME_CHIPS,
  type LatLngPoint,
  type PriceTier,
} from "@/lib/geo";
import {
  computeDDayLabel,
  createEmptyTrip,
  DEFAULT_ITINERARY,
  formatDayCalendarDate,
  loadFavorites,
  loadNotes,
  loadTripsStore,
  loadVisited,
  saveFavorites,
  saveNotes,
  saveTripsStore,
  saveVisited,
  TIME_SLOT_META,
  TIME_SLOT_ORDER,
  TRANSPORT_META,
  TRANSPORT_ORDER,
  type ChecklistItem,
  type DayPlan,
  type TimeSlot,
  type TransportMode,
  type TripLeg,
  type TripPlan,
} from "@/lib/userState";
import type { ConnectedCityNode } from "@/components/MapView";
import SpotDetailModal, { type NearbySpotItem } from "@/components/SpotDetailModal";
import IngestModal from "@/components/IngestModal";
import WorldPuzzleMap from "@/components/WorldPuzzleMap";
import CityChainMap from "@/components/CityChainMap";
import DayRouteBoard from "@/components/DayRouteBoard";
import PassportBookModal from "@/components/PassportBookModal";
import TripPostcardModal from "@/components/TripPostcardModal";
import RainyPlanBModal from "@/components/RainyPlanBModal";
import AutoItineraryModal from "@/components/AutoItineraryModal";
import TripChecklistModal from "@/components/TripChecklistModal";
import TripInsightsModal, { DAY_ROUTE_PALETTE } from "@/components/TripInsightsModal";
import {
  buildMergedTripChecklist,
  clusterFavoritesIntoDays,
  findNearbyDayTripCities,
  type GeneratedMultiDayTrip,
} from "@/lib/autoItinerary";
import {
  compressImageFileToDataUrl,
  deleteSpotPhotoMemory,
  loadAllPhotoMemories,
  saveSpotPhotoMemory,
} from "@/lib/localPhotos";
import {
  buildPassportSummary,
  decodeTripShare,
  encodeTripShare,
  findCorridorSpots,
  findRainyDayPlanB,
  loadBasecamps,
  parsePinNoteBackup,
  saveBasecamps,
  serializePinNoteBackup,
  type CityBasecamp,
} from "@/lib/tripExtras";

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
type MapViewMode = "city" | "world" | "route" | "day-route";

interface SpotExplorerProps {
  initialSpots: Spot[];
  initialCourses: Course[];
  initialCity?: string;
  initialCitySpotCounts?: Record<string, number>;
}

export default function SpotExplorer({
  initialSpots,
  initialCourses,
  initialCity,
  initialCitySpotCounts = {},
}: SpotExplorerProps) {
  const [spots, setSpots] = useState<Spot[]>(initialSpots);
  const [courses, setCourses] = useState<Course[]>(initialCourses);
  const [loadedCities, setLoadedCities] = useState<Set<string>>(
    () => new Set(initialCity ? [initialCity] : initialSpots.map((s) => s.city))
  );
  const loadedCitiesRef = useRef<Set<string>>(loadedCities);
  loadedCitiesRef.current = loadedCities;
  const inflightCitiesRef = useRef<Set<string>>(new Set());
  const [isLoadingCitySpots, setIsLoadingCitySpots] = useState<boolean>(false);

  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("spots");
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>("half");
  const touchStartYRef = useRef<number | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [priceFilter, setPriceFilter] = useState<PriceTier | "all">("all");
  const [personalFilter, setPersonalFilter] = useState<PersonalFilter>("all");
  const [activeThemeId, setActiveThemeId] = useState<string | null>(null);
  const [districtFilter, setDistrictFilter] = useState<string | null>(null);
  const [sortByDistance, setSortByDistance] = useState<boolean>(false);
  const [top10Only, setTop10Only] = useState<boolean>(false);
  const [globalSearchResults, setGlobalSearchResults] = useState<Spot[]>([]);
  const [isGlobalSearching, setIsGlobalSearching] = useState<boolean>(false);
  const [globalSearchQueried, setGlobalSearchQueried] = useState<string>("");
  const [draggingSpotIdx, setDraggingSpotIdx] = useState<number | null>(null);
  const [dragOverSpotIdx, setDragOverSpotIdx] = useState<number | null>(null);

  const defaultCity =
    initialCity || (initialSpots.some((s) => s.city === "런던") ? "런던" : "전체");
  const [cityFilter, setCityFilter] = useState<string>(defaultCity);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [mapBounds, setMapBounds] = useState<LatLngBounds | null>(null);
  const [mapCenter, setMapCenter] = useState<LatLngPoint>(() => {
    const preset = CITY_COORDS[defaultCity];
    return preset ? { lat: preset.lat, lng: preset.lng } : { lat: 51.5115, lng: -0.125 };
  });

  // Geolocation state
  const [userLocation, setUserLocation] = useState<LatLngPoint | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locateRequestKey, setLocateRequestKey] = useState(0);

  // Client-persisted personal state (favorites, visited, 1-line notes, multi-trip itineraries)
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [visitedIds, setVisitedIds] = useState<string[]>([]);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [trips, setTrips] = useState<TripPlan[]>([
    {
      id: "trip-default",
      name: "내 여행 1",
      days: DEFAULT_ITINERARY,
      tripRoute: [],
      createdAt: "",
    },
  ]);
  const [activeTripId, setActiveTripId] = useState<string>("trip-default");
  const [tripsHydrated, setTripsHydrated] = useState<boolean>(false);
  const activeTripIdRef = useRef<string>(activeTripId);
  activeTripIdRef.current = activeTripId;
  const [showTripSwitcher, setShowTripSwitcher] = useState<boolean>(false);
  const [renamingTripId, setRenamingTripId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>("");
  const [activeDayId, setActiveDayId] = useState<string>("day-1");
  const [showDayOnMap, setShowDayOnMap] = useState<boolean>(false);
  const [autoConnectDay, setAutoConnectDay] = useState<boolean>(true);
  const [mapViewMode, setMapViewMode] = useState<MapViewMode>("city");
  const [showAddCityPicker, setShowAddCityPicker] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [showDetailFilters, setShowDetailFilters] = useState<boolean>(false);
  const [showCityPopover, setShowCityPopover] = useState<boolean>(false);
  const [cityPickerQuery, setCityPickerQuery] = useState<string>("");
  const [cityPickerContinent, setCityPickerContinent] = useState<Continent | "전체">("전체");
  const [pickerCountry, setPickerCountry] = useState<string>("영국");
  const [addCityQuery, setAddCityQuery] = useState<string>("");
  const [showItineraryMenu, setShowItineraryMenu] = useState<boolean>(false);
  const [visibleSpotCount, setVisibleSpotCount] = useState<number>(30);
  const loadMoreSpotsRef = useRef<HTMLDivElement | null>(null);

  const [isAdmin, setIsAdmin] = useState(false);
  const [urlReady, setUrlReady] = useState(false);

  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [draftCourseSpotIds, setDraftCourseSpotIds] = useState<string[]>([]);
  const [newCourseTitle, setNewCourseTitle] = useState("");
  const [isSavingCourse, setIsSavingCourse] = useState(false);

  const [isIngestOpen, setIsIngestOpen] = useState(false);
  const [isPassportOpen, setIsPassportOpen] = useState(false);
  const [postcardModalMode, setPostcardModalMode] = useState<"day" | "cities" | null>(null);
  const [isRainyPlanBOpen, setIsRainyPlanBOpen] = useState(false);
  const [isAutoPlanOpen, setIsAutoPlanOpen] = useState(false);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
  const [isInsightsOpen, setIsInsightsOpen] = useState(false);
  const [showAllDaysOnMap, setShowAllDaysOnMap] = useState(false);
  const [expandedCorridorKey, setExpandedCorridorKey] = useState<string | null>(null);
  const [basecampsByCity, setBasecampsByCity] = useState<Record<string, CityBasecamp>>({});
  const [basecampPickMode, setBasecampPickMode] = useState(false);
  const [incomingSharedTrip, setIncomingSharedTrip] = useState<TripPlan | null>(null);
  const [photoMemories, setPhotoMemories] = useState<Record<string, string>>({});
  const mainSearchInputRef = useRef<HTMLInputElement | null>(null);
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
    setBasecampsByCity(loadBasecamps());
    loadAllPhotoMemories().then((mem) => {
      if (Object.keys(mem).length > 0) setPhotoMemories(mem);
    });

    const urlTrip = params.get("trip");
    if (urlTrip) {
      const decoded = decodeTripShare(urlTrip);
      if (decoded) {
        setIncomingSharedTrip(decoded);
      }
    }

    const urlCity = params.get("city");
    const resolvedCity =
      urlCity &&
      urlCity !== "전체" &&
      (initialSpots.some((s) => s.city === urlCity) ||
        Boolean(initialCitySpotCounts[urlCity]) ||
        Boolean(CITY_COORDS[urlCity]))
        ? urlCity
        : defaultCity;
    setCityFilter(resolvedCity);
    const knownCities = Array.from(
      new Set([...initialSpots.map((s) => s.city), ...Object.keys(initialCitySpotCounts)])
    );
    const store = loadTripsStore(knownCities);
    setTrips(store.trips);
    setActiveTripId(store.activeTripId);
    activeTripIdRef.current = store.activeTripId;
    const activeT = store.trips.find((t) => t.id === store.activeTripId) ?? store.trips[0];
    if (activeT?.days[0]) setActiveDayId(activeT.days[0].id);
    setTripsHydrated(true);
    const urlCat = params.get("cat");
    if (urlCat === "beauty" || urlCat === "shopping") {
      setCategoryFilter("beauty");
    } else if (urlCat === "food" || urlCat === "travel") {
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
    if (urlView === "world" || urlView === "route" || urlView === "day-route") {
      setMapViewMode(urlView);
    }
    setUrlReady(true);
  }, [initialSpots, initialCourses, initialCitySpotCounts, defaultCity]);

  // Lazy-load spots for the active city when switching to a city not yet in memory
  useEffect(() => {
    if (!urlReady || !cityFilter || cityFilter === "전체") return;
    if (loadedCitiesRef.current.has(cityFilter) || inflightCitiesRef.current.has(cityFilter)) {
      return;
    }
    const expectedCount = initialCitySpotCounts[cityFilter];
    if (expectedCount === 0) {
      setLoadedCities((prev) => {
        const next = new Set(prev);
        next.add(cityFilter);
        return next;
      });
      return;
    }

    let cancelled = false;
    inflightCitiesRef.current.add(cityFilter);
    setIsLoadingCitySpots(true);

    fetch(`/api/spots?city=${encodeURIComponent(cityFilter)}`)
      .then((res) => (res.ok ? res.json() : { spots: [] }))
      .then((data: { spots?: Spot[] }) => {
        if (cancelled) return;
        const fetched = Array.isArray(data.spots) ? data.spots : [];
        if (fetched.length > 0) {
          setSpots((prev) => {
            const seen = new Set(prev.map((s) => s.id));
            const additions = fetched.filter((s) => !seen.has(s.id));
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
        }
        setLoadedCities((prev) => {
          const next = new Set(prev);
          next.add(cityFilter);
          return next;
        });
      })
      .catch(() => {
        // Ignore transient network errors; user can re-select city
      })
      .finally(() => {
        inflightCitiesRef.current.delete(cityFilter);
        if (!cancelled) setIsLoadingCitySpots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [cityFilter, urlReady, initialCitySpotCounts]);

  // Hydrate any itinerary/favorite/visited spots belonging to cities not yet loaded
  const requestedMissingIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!tripsHydrated) return;
    const loadedIds = new Set(spots.map((s) => s.id));
    const needed = new Set<string>();
    for (const t of trips) {
      for (const d of t.days) {
        for (const id of d.spotIds) {
          if (!loadedIds.has(id) && !requestedMissingIdsRef.current.has(id)) {
            needed.add(id);
          }
        }
      }
    }
    if (incomingSharedTrip) {
      for (const d of incomingSharedTrip.days) {
        for (const id of d.spotIds) {
          if (!loadedIds.has(id) && !requestedMissingIdsRef.current.has(id)) {
            needed.add(id);
          }
        }
      }
    }
    for (const id of favoriteIds) {
      if (!loadedIds.has(id) && !requestedMissingIdsRef.current.has(id)) needed.add(id);
    }
    for (const id of visitedIds) {
      if (!loadedIds.has(id) && !requestedMissingIdsRef.current.has(id)) needed.add(id);
    }
    if (needed.size === 0) return;

    const batch = Array.from(needed).slice(0, 250);
    for (const id of batch) requestedMissingIdsRef.current.add(id);

    fetch(`/api/spots?ids=${encodeURIComponent(batch.join(","))}`)
      .then((res) => (res.ok ? res.json() : { spots: [] }))
      .then((data: { spots?: Spot[] }) => {
        const fetched = Array.isArray(data.spots) ? data.spots : [];
        if (fetched.length > 0) {
          setSpots((prev) => {
            const seen = new Set(prev.map((s) => s.id));
            const additions = fetched.filter((s) => !seen.has(s.id));
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
        }
      })
      .catch(() => {});
  }, [tripsHydrated, trips, incomingSharedTrip, favoriteIds, visitedIds, spots]);

  // Sync key view state to URL query params without reloading (preserves ?admin)
  // Push a history entry when opening a spot modal so Browser Back closes the modal cleanly
  const prevSpotForHistoryRef = useRef<string | null>(null);
  const closingFromPopStateRef = useRef(false);

  useEffect(() => {
    if (!urlReady) return;
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const urlSpot = params.get("spot");
      closingFromPopStateRef.current = true;
      setSelectedSpotId(urlSpot || null);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [urlReady]);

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

    const openedModal = !prevSpotForHistoryRef.current && Boolean(selectedSpotId);
    prevSpotForHistoryRef.current = selectedSpotId;

    if (closingFromPopStateRef.current) {
      closingFromPopStateRef.current = false;
      window.history.replaceState(null, "", nextUrl);
    } else if (openedModal) {
      window.history.pushState({ spotModal: selectedSpotId }, "", nextUrl);
    } else {
      window.history.replaceState(null, "", nextUrl);
    }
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
    setBasecampPickMode(false);
    setDistrictFilter(null);
    setTop10Only(false);
  }, [cityFilter, urlReady]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const visitedSet = useMemo(() => new Set(visitedIds), [visitedIds]);

  const allSpotsById = useMemo(() => {
    const map: Record<string, Spot> = {};
    for (const s of spots) map[s.id] = s;
    return map;
  }, [spots]);

  const activeTrip = useMemo(
    () => trips.find((t) => t.id === activeTripId) ?? trips[0],
    [trips, activeTripId]
  );

  const itinerary = activeTrip?.days ?? DEFAULT_ITINERARY;
  const tripRoute = activeTrip?.tripRoute ?? [];

  const activeDay = useMemo(
    () => itinerary.find((d) => d.id === activeDayId) ?? itinerary[0],
    [itinerary, activeDayId]
  );

  const totalItinerarySpots = useMemo(
    () => itinerary.reduce((sum, d) => sum + d.spotIds.length, 0),
    [itinerary]
  );

  // Single authoritative persistence effect for multi-trip store (avoids StrictMode updater side effects)
  useEffect(() => {
    if (!tripsHydrated || trips.length === 0) return;
    const validActiveId = trips.some((t) => t.id === activeTripId)
      ? activeTripId
      : trips[0].id;
    saveTripsStore({ activeTripId: validActiveId, trips });
  }, [trips, activeTripId, tripsHydrated]);

  function updateItinerary(updater: (prev: DayPlan[]) => DayPlan[]) {
    const targetId = activeTripIdRef.current;
    setTrips((prevTrips) => {
      const resolvedId = prevTrips.some((t) => t.id === targetId)
        ? targetId
        : prevTrips[0]?.id;
      return prevTrips.map((t) =>
        t.id === resolvedId ? { ...t, days: updater(t.days) } : t
      );
    });
  }

  function updateTripRoute(updater: (prev: TripLeg[]) => TripLeg[]) {
    const targetId = activeTripIdRef.current;
    setTrips((prevTrips) => {
      const resolvedId = prevTrips.some((t) => t.id === targetId)
        ? targetId
        : prevTrips[0]?.id;
      return prevTrips.map((t) =>
        t.id === resolvedId ? { ...t, tripRoute: updater(t.tripRoute) } : t
      );
    });
  }

  function handleCreateTrip(rawName = "") {
    let label = rawName.trim();
    if (!label) {
      const usedNames = new Set(trips.map((t) => t.name));
      let nextNum = trips.length + 1;
      while (usedNames.has(`내 여행 ${nextNum}`)) {
        nextNum += 1;
      }
      label = `내 여행 ${nextNum}`;
    }
    const created = createEmptyTrip(label);
    activeTripIdRef.current = created.id;
    setTrips((prev) => [created, ...prev]);
    setActiveTripId(created.id);
    setActiveDayId(created.days[0].id);
    // Clear any active course/selection from previous trip so the new trip starts 100% clean
    setActiveCourseId(null);
    setDraftCourseSpotIds([]);
    setSelectedSpotId(null);
    setShowDayOnMap(false);
    setShowAddCityPicker(false);
    setShowTripSwitcher(false);
    setRenamingTripId(null);
    showToast(`"${created.name}" 새 여행 일정을 만들었습니다.`);
  }

  function handleSwitchTrip(tripId: string) {
    const target = trips.find((t) => t.id === tripId);
    if (!target) return;
    activeTripIdRef.current = target.id;
    setActiveTripId(target.id);
    setActiveDayId(target.days[0]?.id ?? "day-1");
    setActiveCourseId(null);
    setDraftCourseSpotIds([]);
    setSelectedSpotId(null);
    setShowDayOnMap(false);
    setShowAddCityPicker(false);
    setShowTripSwitcher(false);
    setRenamingTripId(null);
    showToast(`"${target.name}" 일정으로 전환했습니다.`);
  }

  function handleRenameTrip(tripId: string, rawName: string) {
    const trimmed = rawName.trim();
    if (!trimmed) {
      setRenamingTripId(null);
      return;
    }
    setTrips((prev) => prev.map((t) => (t.id === tripId ? { ...t, name: trimmed } : t)));
    setRenamingTripId(null);
    showToast(`일정 이름을 "${trimmed}"(으)로 변경했습니다.`);
  }

  function handleDeleteTrip(tripId: string) {
    const target = trips.find((t) => t.id === tripId);
    if (!target) return;

    if (trips.length <= 1) {
      // Deleting the last remaining trip completely wipes it and starts a clean empty trip
      const fresh = createEmptyTrip("내 여행 1");
      activeTripIdRef.current = fresh.id;
      setTrips([fresh]);
      setActiveTripId(fresh.id);
      setActiveDayId(fresh.days[0].id);
      setActiveCourseId(null);
      setDraftCourseSpotIds([]);
      setSelectedSpotId(null);
      setShowDayOnMap(false);
      setShowAddCityPicker(false);
      setShowTripSwitcher(false);
      setRenamingTripId(null);
      showToast(`"${target.name}" 일정을 완전히 비웠습니다.`);
      return;
    }

    const nextTrips = trips.filter((t) => t.id !== tripId);
    const nextActiveId = activeTripId === tripId ? nextTrips[0].id : activeTripId;
    const nextActive = nextTrips.find((t) => t.id === nextActiveId) ?? nextTrips[0];
    activeTripIdRef.current = nextActive.id;
    setTrips(nextTrips);
    setActiveTripId(nextActive.id);
    setActiveDayId(nextActive.days[0]?.id ?? "day-1");
    setActiveCourseId(null);
    setDraftCourseSpotIds([]);
    setSelectedSpotId(null);
    setShowDayOnMap(false);
    setShowAddCityPicker(false);
    setRenamingTripId(null);
    showToast(`"${target.name}" 일정을 완전히 삭제했습니다.`);
  }

  function addCityToTripRoute(city: string, country: string, silent = false) {
    let added = false;
    updateTripRoute((prev) => {
      if (prev.some((l) => l.city === city)) return prev;
      added = true;
      return [...prev, { city, country }];
    });
    if (added && !silent) {
      showToast(`${city}을(를) 여행 루트에 연결했습니다.`);
    }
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
    const nextDays = itinerary.map((d) => {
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
    });
    updateItinerary(() => nextDays);

    // If removing the last spot of a city, prune any stale city entry from tripRoute
    if (exists) {
      const removedCity = allSpotsById[spotId]?.city;
      if (removedCity) {
        const stillHasCity = nextDays.some((d) =>
          d.spotIds.some((id) => allSpotsById[id]?.city === removedCity)
        );
        if (!stillHasCity) {
          updateTripRoute((prev) => prev.filter((l) => l.city !== removedCity));
        }
      }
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

  function reorderSpotInActiveDay(fromIdx: number, toIdx: number) {
    if (!activeDay || fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id !== activeDay.id) return d;
        if (fromIdx >= d.spotIds.length || toIdx >= d.spotIds.length) return d;
        const copy = [...d.spotIds];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        return { ...d, spotIds: copy };
      })
    );
  }

  async function handleGlobalSpotSearch(query: string) {
    const q = query.trim();
    if (q.length < 2) return;
    setIsGlobalSearching(true);
    setGlobalSearchQueried(q);
    try {
      const res = await fetch(
        `/api/spots?q=${encodeURIComponent(q)}&limit=18&excludeCity=${encodeURIComponent(cityFilter)}`
      );
      if (res.ok) {
        const data = (await res.json()) as { spots?: Spot[] };
        setGlobalSearchResults(Array.isArray(data.spots) ? data.spots : []);
      }
    } catch {
      setGlobalSearchResults([]);
    } finally {
      setIsGlobalSearching(false);
    }
  }

  function handleJumpToGlobalSpot(sp: Spot) {
    setSpots((prev) => (prev.some((x) => x.id === sp.id) ? prev : [sp, ...prev]));
    setMapViewMode("city");
    setActiveCourseId(null);
    setShowDayOnMap(false);
    setSearchQuery("");
    setGlobalSearchResults([]);
    setGlobalSearchQueried("");
    setCityFilter(sp.city);
    // Select spot slightly after city change effect runs so it stays open
    window.setTimeout(() => {
      setSelectedSpotId(sp.id);
    }, 60);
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

  function addDayWithSpot(spotId: string) {
    const nextNum = itinerary.length + 1;
    const newDay: DayPlan = {
      id: `day-${Date.now()}`,
      label: `Day ${nextNum}`,
      spotIds: [spotId],
    };
    updateItinerary((prev) => [...prev, newDay]);
    setActiveDayId(newDay.id);
    showToast(`${newDay.label} 일정을 만들고 스팟을 추가했습니다.`);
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
    // Prune any city from tripRoute whose spots were only in the deleted Day
    const deletedCities = new Set(
      target.spotIds
        .map((id) => allSpotsById[id]?.city)
        .filter((c): c is string => Boolean(c))
    );
    if (deletedCities.size > 0) {
      const remainingCities = new Set(
        remaining.flatMap((d) =>
          d.spotIds
            .map((id) => allSpotsById[id]?.city)
            .filter((c): c is string => Boolean(c))
        )
      );
      updateTripRoute((prev) =>
        prev.filter((l) => !deletedCities.has(l.city) || remainingCities.has(l.city))
      );
    }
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

  function handleSplitFavoritesIntoDays() {
    const cityFavSpots = favoriteIds
      .map((id) => allSpotsById[id])
      .filter((s): s is Spot => Boolean(s) && s.city === cityFilter);
    if (cityFavSpots.length < 4) {
      showToast(`${cityFilter}에 찜한 스팟이 4개 이상일 때 지역별 N일 자동 배분이 동작합니다.`);
      return;
    }
    const dayCount = Math.min(4, Math.max(2, Math.round(cityFavSpots.length / 4)));
    const clusters = clusterFavoritesIntoDays(cityFavSpots, dayCount);
    if (clusters.length === 0) return;

    const uid = Date.now();
    const newDays: DayPlan[] = clusters.map((c, idx) => ({
      id: `day-split-${uid}-${idx + 1}`,
      label: `Day ${idx + 1}`,
      spotIds: c.spots.map((s) => s.id),
      timeSlots: c.timeSlots,
    }));

    updateItinerary(() => newDays);
    setActiveDayId(newDays[0].id);
    setShowAllDaysOnMap(true);
    setMapViewMode("city");
    showToast(
      `${cityFilter} 찜 ${cityFavSpots.length}곳을 지역별 ${newDays.length}일 일정으로 자동 배분했습니다!`
    );
  }

  async function handleSaveUserPhoto(spotId: string, file: File) {
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      await saveSpotPhotoMemory(spotId, dataUrl);
      setPhotoMemories((prev) => ({ ...prev, [spotId]: dataUrl }));
      showToast("내 여행 사진을 저장했습니다! 여권 포토 일기에서도 확인할 수 있어요.");
    } catch {
      showToast("사진 저장에 실패했습니다. 다른 이미지로 시도해 주세요.");
    }
  }

  async function handleDeleteUserPhoto(spotId: string) {
    try {
      await deleteSpotPhotoMemory(spotId);
      setPhotoMemories((prev) => {
        const next = { ...prev };
        delete next[spotId];
        return next;
      });
      showToast("저장된 내 사진을 삭제했습니다.");
    } catch {
      showToast("사진 삭제에 실패했습니다.");
    }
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

  function handleShareTripLink() {
    if (!activeTrip) return;
    const encoded = encodeTripShare(activeTrip);
    const url = `${window.location.origin}${window.location.pathname}?trip=${encodeURIComponent(encoded)}`;
    copyTextToClipboard(url, "여행 일정 공유 링크가 복사되었습니다! 친구에게 바로 보내보세요.");
  }

  function handleImportSharedTrip() {
    if (!incomingSharedTrip) return;
    const imported: TripPlan = {
      ...incomingSharedTrip,
      id: `trip-import-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    activeTripIdRef.current = imported.id;
    setTrips((prev) => [imported, ...prev]);
    setActiveTripId(imported.id);
    setActiveDayId(imported.days[0]?.id ?? "day-1");
    setSidebarTab("itinerary");
    setIncomingSharedTrip(null);

    // Strip ?trip= from URL after importing
    const params = new URLSearchParams(window.location.search);
    params.delete("trip");
    const qs = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);

    // Jump to first spot's city if available
    const firstSpotId = imported.days.flatMap((d) => d.spotIds)[0];
    const firstCity =
      (firstSpotId && allSpotsById[firstSpotId]?.city) || imported.tripRoute[0]?.city;
    if (firstCity) {
      setCityFilter(firstCity);
    }
    showToast(`"${imported.name}" 일정을 내 여행으로 가져왔습니다!`);
  }

  function handleDismissSharedTrip() {
    setIncomingSharedTrip(null);
    const params = new URLSearchParams(window.location.search);
    params.delete("trip");
    const qs = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
  }

  function handleInsertSpotBetween(afterIndex: number, spotId: string) {
    if (!activeDay) return;
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id !== activeDay.id) return d;
        if (d.spotIds.includes(spotId)) return d;
        const nextIds = [...d.spotIds];
        nextIds.splice(afterIndex + 1, 0, spotId);
        return { ...d, spotIds: nextIds };
      })
    );
    setExpandedCorridorKey(null);
    const title = allSpotsById[spotId]?.title ?? "스팟";
    showToast(`가는 길에 "${title}"을(를) 끼워 넣었습니다!`);
  }

  function handleReplaceSpotInActiveDay(outdoorSpotId: string, indoorSpot: Spot) {
    if (!activeDay) return;
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id !== activeDay.id) return d;
        const nextIds = d.spotIds.map((id) => (id === outdoorSpotId ? indoorSpot.id : id));
        const nextSlots = { ...(d.timeSlots ?? {}) };
        if (nextSlots[outdoorSpotId]) {
          nextSlots[indoorSpot.id] = nextSlots[outdoorSpotId];
          delete nextSlots[outdoorSpotId];
        }
        return { ...d, spotIds: nextIds, timeSlots: nextSlots };
      })
    );
    showToast(`실내 스팟 "${indoorSpot.title}"(으)로 교체했습니다!`);
  }

  function handleReplaceAllRainySpots(pairs: { outdoorSpotId: string; indoorSpot: Spot }[]) {
    if (!activeDay || pairs.length === 0) return;
    const map = new Map(pairs.map((p) => [p.outdoorSpotId, p.indoorSpot.id]));
    updateItinerary((prev) =>
      prev.map((d) => {
        if (d.id !== activeDay.id) return d;
        const nextSlots = { ...(d.timeSlots ?? {}) };
        const nextIds = d.spotIds.map((id) => {
          const replacement = map.get(id);
          if (!replacement) return id;
          if (nextSlots[id]) {
            nextSlots[replacement] = nextSlots[id];
            delete nextSlots[id];
          }
          return replacement;
        });
        return { ...d, spotIds: nextIds, timeSlots: nextSlots };
      })
    );
    showToast(`야외 ${pairs.length}곳을 비 오는 날 실내 플랜 B로 전환했습니다!`);
  }

  function handlePickBasecamp(lat: number, lng: number) {
    const next: Record<string, CityBasecamp> = {
      ...basecampsByCity,
      [cityFilter]: { lat, lng, label: "내 숙소" },
    };
    setBasecampsByCity(next);
    saveBasecamps(next);
    setBasecampPickMode(false);
    showToast(`${cityFilter} 숙소 기준 도보 10·20분 반경을 표시했습니다!`);
  }

  function handleClearBasecamp() {
    const next = { ...basecampsByCity };
    delete next[cityFilter];
    setBasecampsByCity(next);
    saveBasecamps(next);
    setBasecampPickMode(false);
    showToast(`${cityFilter} 숙소 반경을 해제했습니다.`);
  }

  function handleExportBackup() {
    const json = serializePinNoteBackup({
      activeTripId,
      trips,
      favorites: favoriteIds,
      visited: visitedIds,
      notes: notesById,
      basecamps: basecampsByCity,
    });
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `PinNote_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("내 여행 전체 데이터를 JSON 파일로 백업했습니다!");
  }

  function handleImportBackup(rawJson: string) {
    const backup = parsePinNoteBackup(rawJson);
    if (!backup) {
      showToast("올바른 PinNote 백업 JSON 파일이 아닙니다.");
      return;
    }
    activeTripIdRef.current = backup.activeTripId;
    setTrips(backup.trips);
    setActiveTripId(backup.activeTripId);
    const restoredActive =
      backup.trips.find((t) => t.id === backup.activeTripId) ?? backup.trips[0];
    if (restoredActive?.days[0]) setActiveDayId(restoredActive.days[0].id);
    setFavoriteIds(backup.favorites);
    saveFavorites(backup.favorites);
    setVisitedIds(backup.visited);
    saveVisited(backup.visited);
    setNotesById(backup.notes);
    saveNotes(backup.notes);
    setBasecampsByCity(backup.basecamps);
    saveBasecamps(backup.basecamps);
    setIsPassportOpen(false);
    showToast(`여행 ${backup.trips.length}개와 스탬프·메모를 모두 복원했습니다!`);
  }

  function handleSetTripStartDate(dateStr: string) {
    const targetId = activeTripIdRef.current;
    setTrips((prev) =>
      prev.map((t) =>
        t.id === targetId ? { ...t, startDate: dateStr || undefined } : t
      )
    );
  }

  const handleAutoModalSpotsFetched = useCallback(
    (fetchedCity: string, fetchedSpots: Spot[]) => {
      if (fetchedSpots.length > 0) {
        setSpots((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          const additions = fetchedSpots.filter((s) => !seen.has(s.id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }
      setLoadedCities((prev) => {
        if (prev.has(fetchedCity)) return prev;
        const next = new Set(prev);
        next.add(fetchedCity);
        return next;
      });
    },
    []
  );

  function handleApplyAutoPlanToCurrentDay(
    targetCity: string,
    spotIds: string[],
    timeSlots: Record<string, TimeSlot>
  ) {
    if (!activeDay || spotIds.length === 0) return;
    if (targetCity && targetCity !== cityFilter) {
      setCityFilter(targetCity);
    }
    updateItinerary((prev) =>
      prev.map((d) =>
        d.id === activeDay.id ? { ...d, spotIds, timeSlots } : d
      )
    );
    setMapViewMode("city");
    setSidebarTab("itinerary");
    showToast(`${targetCity} 맞춤 코스 ${spotIds.length}곳을 ${activeDay.label}에 적용했습니다!`);
  }

  function handleApplyAutoPlanToNewDay(
    targetCity: string,
    spotIds: string[],
    timeSlots: Record<string, TimeSlot>
  ) {
    if (spotIds.length === 0) return;
    if (targetCity && targetCity !== cityFilter) {
      setCityFilter(targetCity);
    }
    const nextNum = itinerary.length + 1;
    const newDay: DayPlan = {
      id: `day-${Date.now()}`,
      label: `Day ${nextNum}`,
      spotIds,
      timeSlots,
    };
    updateItinerary((prev) => [...prev, newDay]);
    setActiveDayId(newDay.id);
    setMapViewMode("city");
    setSidebarTab("itinerary");
    showToast(`${newDay.label}에 ${targetCity} 맞춤 코스 ${spotIds.length}곳을 추가했습니다!`);
  }

  function handleApplyMultiDayAutoTrip(
    generated: GeneratedMultiDayTrip,
    mode: "new-trip" | "replace-current"
  ) {
    if (generated.days.length === 0) return;
    const uid = Date.now();
    const newDays: DayPlan[] = generated.days.map((d, idx) => ({
      id: `day-auto-${uid}-${idx + 1}`,
      label: `Day ${idx + 1}`,
      spotIds: d.spots.map((s) => s.id),
      timeSlots: d.timeSlots,
    }));
    const firstCountry =
      generated.days[0]?.spots[0]?.country ??
      allAvailableCities.find((c) => c.city === generated.city)?.country ??
      "";

    if (mode === "new-trip") {
      const created: TripPlan = {
        id: `trip-auto-${uid}`,
        name: generated.tripTitle,
        days: newDays,
        tripRoute: firstCountry ? [{ city: generated.city, country: firstCountry }] : [],
        createdAt: new Date().toISOString(),
      };
      activeTripIdRef.current = created.id;
      setTrips((prev) => [created, ...prev]);
      setActiveTripId(created.id);
    } else {
      updateItinerary(() => newDays);
      if (firstCountry) {
        updateTripRoute(() => [{ city: generated.city, country: firstCountry }]);
      }
    }

    if (generated.city && generated.city !== cityFilter) {
      setCityFilter(generated.city);
    }
    setActiveDayId(newDays[0].id);
    setActiveCourseId(null);
    setShowDayOnMap(false);
    setShowAllDaysOnMap(true);
    setMapViewMode("city");
    setSidebarTab("itinerary");
    showToast(
      `"${generated.tripTitle}" (${newDays.length}일 · ${generated.totalSpots}곳) 일정이 생성되었습니다!`
    );
  }

  function handleToggleChecklistItem(item: ChecklistItem) {
    const targetId = activeTripIdRef.current;
    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== targetId) return t;
        const list = t.checklist ?? [];
        const exists = list.some((x) => x.id === item.id);
        const nextList = exists
          ? list.map((x) => (x.id === item.id ? { ...x, checked: !x.checked } : x))
          : [...list, { ...item, checked: !item.checked }];
        return { ...t, checklist: nextList };
      })
    );
  }

  function handleAddCustomChecklistItem(text: string) {
    const targetId = activeTripIdRef.current;
    const newItem: ChecklistItem = {
      id: `custom:${Date.now()}`,
      text,
      checked: false,
      group: "custom",
    };
    setTrips((prev) =>
      prev.map((t) =>
        t.id === targetId ? { ...t, checklist: [...(t.checklist ?? []), newItem] } : t
      )
    );
  }

  function handleDeleteCustomChecklistItem(id: string) {
    const targetId = activeTripIdRef.current;
    setTrips((prev) =>
      prev.map((t) =>
        t.id === targetId
          ? { ...t, checklist: (t.checklist ?? []).filter((x) => x.id !== id) }
          : t
      )
    );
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
    const liveCounts: Record<string, number> = {};
    for (const s of spots) {
      liveCounts[s.city] = (liveCounts[s.city] || 0) + 1;
    }
    const merged: Record<string, number> = { ...initialCitySpotCounts };
    for (const [city, count] of Object.entries(liveCounts)) {
      if (loadedCities.has(city)) {
        merged[city] = count;
      } else {
        merged[city] = Math.max(merged[city] || 0, count);
      }
    }
    return merged;
  }, [spots, initialCitySpotCounts, loadedCities]);

  const countryContinentMap = useMemo(() => {
    const m: Record<string, Continent> = {};
    for (const item of WORLD_COUNTRY_CAPITALS) {
      m[item.country] = item.continent;
    }
    return m;
  }, []);

  const countryToCities = useMemo(() => {
    const map: Record<string, string[]> = {};
    // Seed all 197 sovereign world countries & their capitals first
    for (const item of WORLD_COUNTRY_CAPITALS) {
      if (!map[item.country]) map[item.country] = [];
      if (!map[item.country].includes(item.capital)) {
        map[item.country].push(item.capital);
      }
    }
    // Seed additional regional medium-to-large cities (e.g., UK cities)
    for (const item of COUNTRY_MAJOR_CITIES) {
      if (!map[item.country]) map[item.country] = [];
      if (!map[item.country].includes(item.city)) {
        map[item.country].push(item.city);
      }
    }
    // Merge any additional curated cities from spots (e.g., Edinburgh, Shanghai, New York)
    for (const s of spots) {
      const country = s.country || "기타";
      if (!map[country]) map[country] = [];
      if (!map[country].includes(s.city)) map[country].push(s.city);
    }
    for (const country of Object.keys(map)) {
      map[country].sort((a, b) => {
        const prioA = CURATED_CITY_PRIORITY[`${country}::${a}`] ?? 0;
        const prioB = CURATED_CITY_PRIORITY[`${country}::${b}`] ?? 0;
        // Capitals always appear first
        if ((prioA >= 1000) !== (prioB >= 1000)) return prioB - prioA;
        // Curated major/tourist cities appear ahead of uncurated spillover towns
        const curatedA = prioA > 0;
        const curatedB = prioB > 0;
        if (curatedA !== curatedB) return curatedA ? -1 : 1;
        // Within curated cities, preserve curated prominence order (so London/Edinburgh/Manchester/Oxford/Cambridge lead UK)
        if (curatedA && curatedB && prioA !== prioB) return prioB - prioA;
        return (cityCounts[b] || 0) - (cityCounts[a] || 0);
      });
    }
    return map;
  }, [spots, cityCounts]);

  const countries = useMemo(
    () =>
      Object.keys(countryToCities).sort((a, b) => {
        const sumA = countryToCities[a].reduce((acc, c) => acc + (cityCounts[c] || 0), 0);
        const sumB = countryToCities[b].reduce((acc, c) => acc + (cityCounts[c] || 0), 0);
        if (sumB !== sumA) return sumB - sumA;
        return a.localeCompare(b, "ko");
      }),
    [countryToCities, cityCounts]
  );

  const activeCountry = useMemo(() => {
    const found = countries.find((c) => countryToCities[c]?.includes(cityFilter));
    return found ?? countries[0] ?? "영국";
  }, [countries, countryToCities, cityFilter]);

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

  const cityTopDistricts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of spots) {
      if (s.city !== cityFilter) continue;
      const d = normalizeDistrictName(s.district);
      if (d && d !== cityFilter) {
        counts.set(d, (counts.get(d) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [spots, cityFilter]);

  const filteredSpots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return spots.filter((s) => {
      if (s.city !== cityFilter) return false;
      if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
      if (priceFilter !== "all" && getPriceTier(s) !== priceFilter) return false;
      if (districtFilter && normalizeDistrictName(s.district) !== districtFilter) return false;
      if (
        top10Only &&
        (categoryFilter === "all"
          ? (s.cityRank ?? 999999) > 10
          : (s.categoryRank ?? 999999) > 10)
      ) {
        return false;
      }
      if (personalFilter === "favorites" && !favoriteSet.has(s.id)) return false;
      if (personalFilter === "visited" && !visitedSet.has(s.id)) return false;
      if (activeTheme && !activeTheme.match(s)) return false;
      if (q && !matchesSpotQuery(s, q, notesById[s.id] ?? "")) {
        return false;
      }
      return true;
    });
  }, [
    spots,
    cityFilter,
    categoryFilter,
    priceFilter,
    districtFilter,
    top10Only,
    personalFilter,
    favoriteSet,
    visitedSet,
    activeTheme,
    searchQuery,
    notesById,
  ]);

  const isSearching = searchQuery.trim().length > 0;
  const ignoreBounds =
    isSearching || personalFilter !== "all" || Boolean(districtFilter) || top10Only;

  const { listSpots, distanceById } = useMemo(() => {
    const base =
      ignoreBounds || !mapBounds
        ? filteredSpots
        : filteredSpots.filter((s) => mapBounds.contains([s.lat, s.lng]));

    const distMap: Record<string, number> = {};
    for (const s of base) {
      distMap[s.id] = haversineMeters(distanceOrigin, { lat: s.lat, lng: s.lng });
    }

    const sorted = sortByDistance
      ? [...base].sort((a, b) => distMap[a.id] - distMap[b.id])
      : [...base].sort((a, b) => {
          const rankA =
            categoryFilter === "all"
              ? (a.cityRank ?? 999999)
              : (a.categoryRank ?? 999999);
          const rankB =
            categoryFilter === "all"
              ? (b.cityRank ?? 999999)
              : (b.categoryRank ?? 999999);
          return rankA - rankB;
        });

    return { listSpots: sorted, distanceById: distMap };
  }, [filteredSpots, mapBounds, ignoreBounds, distanceOrigin, sortByDistance, categoryFilter]);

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
    if (!selectedSpot || !isUserNearMap || !userLocation) return "";
    const meters = haversineMeters(userLocation, {
      lat: selectedSpot.lat,
      lng: selectedSpot.lng,
    });
    return formatDistance(meters);
  }, [selectedSpot, isUserNearMap, userLocation]);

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

  // Similar vibe spots in the same city for SpotDetailModal (up to 3)
  const similarSpots: Spot[] = useMemo(() => {
    if (!selectedSpot) return [];
    const nearIds = new Set(nearbySpots.map((n) => n.spot.id));
    const targetSub = getSpotSubType(selectedSpot).label;
    const targetTags = new Set(selectedSpot.tags.map((t) => t.toLowerCase()));
    const scored: { spot: Spot; score: number }[] = [];

    for (const s of spots) {
      if (s.id === selectedSpot.id || nearIds.has(s.id) || s.city !== selectedSpot.city) continue;
      if (s.category !== selectedSpot.category) continue;
      let sc = 10;
      if (getSpotSubType(s).label === targetSub) sc += 25;
      for (const tg of s.tags) {
        if (targetTags.has(tg.toLowerCase())) sc += 8;
      }
      if (s.imageUrl) sc += 6;
      if (s.district && s.district !== selectedSpot.district) sc += 4;
      scored.push({ spot: s, score: sc });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 3).map((x) => x.spot);
  }, [selectedSpot, spots, nearbySpots]);

  const multiDayOverlayRoutes = useMemo(() => {
    if (!showAllDaysOnMap) return [];
    return itinerary
      .map((d, idx) => ({
        dayLabel: d.label,
        color: DAY_ROUTE_PALETTE[idx % DAY_ROUTE_PALETTE.length],
        spots: d.spotIds
          .map((id) => allSpotsById[id])
          .filter((s): s is Spot => Boolean(s) && s.city === cityFilter),
      }))
      .filter((r) => r.spots.length > 0);
  }, [showAllDaysOnMap, itinerary, allSpotsById, cityFilter]);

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

  const activeDayTimeline = useMemo(() => {
    const arr = computeDayTimeline(activeDaySpots, 10);
    const map = new Map(arr.map((t) => [t.spotId, t]));
    return map;
  }, [activeDaySpots]);

  const activeDistrictChain = useMemo(
    () => extractDistrictChain(activeDaySpots),
    [activeDaySpots]
  );

  const passportSummary = useMemo(
    () => buildPassportSummary(visitedIds, favoriteIds, trips, allSpotsById),
    [visitedIds, favoriteIds, trips, allSpotsById]
  );

  const rainyPlanBSuggestions = useMemo(
    () => findRainyDayPlanB(activeDaySpots, spots),
    [activeDaySpots, spots]
  );

  const mergedChecklist = useMemo(
    () =>
      activeTrip ? buildMergedTripChecklist(activeTrip, allSpotsById) : [],
    [activeTrip, allSpotsById]
  );

  const checklistDoneCount = useMemo(
    () => mergedChecklist.filter((i) => i.checked).length,
    [mergedChecklist]
  );

  const activeDDayLabel = useMemo(
    () => computeDDayLabel(activeTrip?.startDate, itinerary.length),
    [activeTrip?.startDate, itinerary.length]
  );

  const activeBasecamp = basecampsByCity[cityFilter] ?? null;

  const basecampStats = useMemo(() => {
    if (!activeBasecamp) return null;
    const plannedSet = new Set(activeDaySpots.map((s) => s.id));
    let walk10Spots = 0;
    let walk20Spots = 0;
    let walk20Saved = 0;
    for (const s of spots) {
      if (s.city !== cityFilter) continue;
      const m = haversineMeters(activeBasecamp, s);
      if (m <= 800) walk10Spots += 1;
      if (m <= 1600) {
        walk20Spots += 1;
        if (favoriteSet.has(s.id) || plannedSet.has(s.id)) {
          walk20Saved += 1;
        }
      }
    }
    return { walk10Spots, walk20Spots, walk20Saved };
  }, [activeBasecamp, spots, cityFilter, favoriteSet, activeDaySpots]);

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

  // Keyboard shortcuts: Escape closes popovers/pick mode, "/" focuses search bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showCityPopover) setShowCityPopover(false);
        if (showTripSwitcher) {
          setShowTripSwitcher(false);
          setRenamingTripId(null);
        }
        if (showItineraryMenu) setShowItineraryMenu(false);
        if (basecampPickMode) setBasecampPickMode(false);
        return;
      }
      if (
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        mainSearchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showCityPopover, showTripSwitcher, showItineraryMenu, basecampPickMode]);

  const nearbyDayTrips = useMemo(() => {
    const activeCoord =
      CITY_COORDS[cityFilter] ??
      allAvailableCities.find((c) => c.city === cityFilter) ??
      null;
    return findNearbyDayTripCities(
      cityFilter,
      activeCountry,
      activeCoord ? { lat: activeCoord.lat, lng: activeCoord.lng } : null,
      allAvailableCities,
      cityCounts,
      CURATED_CITY_PRIORITY,
      6
    );
  }, [cityFilter, activeCountry, allAvailableCities, cityCounts]);

  // Reset progressive list window & stale global search whenever filters or city change
  useEffect(() => {
    setVisibleSpotCount(30);
    setGlobalSearchResults([]);
    setGlobalSearchQueried("");
  }, [cityFilter, categoryFilter, priceFilter, districtFilter, personalFilter, activeThemeId, searchQuery]);

  // Auto-load next 30 spot cards as user scrolls near the bottom of the list
  useEffect(() => {
    const el = loadMoreSpotsRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleSpotCount((prev) => prev + 30);
        }
      },
      { rootMargin: "240px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [sidebarTab, visibleSpotCount, cityFilter]);

  const worldMapCities = useMemo(() => {
    const connectedSet = new Set(connectedCityNodes.map((n) => n.city));
    return allAvailableCities.filter(
      (c) => (cityCounts[c.city] || 0) > 0 || connectedSet.has(c.city) || c.city === cityFilter
    );
  }, [allAvailableCities, cityCounts, connectedCityNodes, cityFilter]);

  const filteredPickerCountries = useMemo(() => {
    const q = cityPickerQuery.trim();
    const base = countries.filter(
      (country) =>
        cityPickerContinent === "전체" ||
        countryContinentMap[country] === cityPickerContinent
    );
    if (!q) return base;
    return base
      .map((country) => ({ country, score: scoreCountryMatch(q, country) }))
      .filter((x) => x.score >= 42)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.country);
  }, [countries, cityPickerQuery, cityPickerContinent, countryContinentMap]);

  const pickerFuzzyCities = useMemo(() => {
    const q = cityPickerQuery.trim();
    if (!q) return [];
    const pool = allAvailableCities.filter(
      (c) =>
        cityPickerContinent === "전체" ||
        countryContinentMap[c.country] === cityPickerContinent
    );
    return searchCitiesFuzzy(q, pool, 24);
  }, [cityPickerQuery, allAvailableCities, cityPickerContinent, countryContinentMap]);

  const mainSearchCitySuggestions = useMemo(() => {
    const q = searchQuery.trim();
    if (q.length < 2 || hasThemeSearchIntent(q)) return [];
    return searchCitiesFuzzy(q, allAvailableCities, 6);
  }, [searchQuery, allAvailableCities]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50">
      {/* Top Header (Clean Logo + Unified Country·City Selector + Roomy Search) */}
      <header className="relative z-[600] flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white px-4 py-2 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff2442] via-rose-500 to-indigo-600 text-white shadow-xs">
            <Compass className="h-4 w-4" />
          </div>
          <h1 className="text-base font-extrabold tracking-tight text-slate-900">
            PinNote
          </h1>
        </div>

        {/* Unified Country · City Popover Selector + Search */}
        <div className="order-3 flex w-full items-center gap-2 sm:order-2 sm:w-auto sm:flex-1 sm:max-w-[580px]">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowCityPopover((v) => {
                  const next = !v;
                  if (next) setPickerCountry(activeCountry);
                  return next;
                });
              }}
              aria-label="나라 및 도시 선택"
              aria-expanded={showCityPopover}
              className="relative z-50 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:border-slate-300 hover:bg-white sm:text-sm"
            >
              <span>{COUNTRY_FLAGS[activeCountry] ?? "🌍"}</span>
              <span>{activeCountry}</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-900">{cityFilter}</span>
              <span className="text-[11px] font-semibold text-slate-400">
                ({cityCounts[cityFilter] || 0})
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                  showCityPopover ? "rotate-180" : ""
                }`}
              />
            </button>

            {showCityPopover && (() => {
              const q = cityPickerQuery.trim().toLowerCase();
              const resolvedPickerCountry = filteredPickerCountries.includes(pickerCountry)
                ? pickerCountry
                : filteredPickerCountries[0] ?? activeCountry;
              const rightCities = countryToCities[resolvedPickerCountry] ?? [];

              const selectCityFromPicker = (city: string) => {
                setMapViewMode("city");
                setSelectedSpotId(null);
                setActiveCourseId(null);
                setShowDayOnMap(false);
                setCityFilter(city);
                setShowCityPopover(false);
                setCityPickerQuery("");
              };

              return (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowCityPopover(false)}
                  />
                  <div className="absolute left-0 top-full z-50 mt-1.5 w-[420px] max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xl">
                    {/* Search input inside Country·City picker */}
                    <div className="relative mb-2">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        id="city-picker-search"
                        name="city-picker-search"
                        type="text"
                        value={cityPickerQuery}
                        onChange={(e) => setCityPickerQuery(e.target.value)}
                        placeholder={`전 세계 ${countries.length}개국 나라·도시 검색...`}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs font-medium text-slate-800 outline-none focus:border-slate-900 focus:bg-white"
                      />
                      {cityPickerQuery && (
                        <button
                          type="button"
                          onClick={() => setCityPickerQuery("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Clean non-clipping Continent quick-filter pills */}
                    <div className="mb-2 flex flex-wrap items-center gap-1 border-b border-slate-100 pb-2">
                      {(["전체", "아시아", "유럽", "북미", "남미", "아프리카", "오세아니아"] as const).map(
                        (cont) => (
                          <button
                            key={cont}
                            type="button"
                            onClick={() => setCityPickerContinent(cont)}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                              cityPickerContinent === cont
                                ? "bg-slate-900 text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            }`}
                          >
                            {cont}
                          </button>
                        )
                      )}
                    </div>

                    {q ? (
                      /* Search Mode: English + Korean + Typo-Tolerant Fuzzy City Results */
                      <div className="max-h-72 space-y-1 overflow-y-auto pr-0.5">
                        {pickerFuzzyCities.length === 0 ? (
                          <p className="py-8 text-center text-xs text-slate-400">
                            일치하는 나라 또는 도시가 없습니다.
                          </p>
                        ) : (
                          pickerFuzzyCities.map((item) => {
                            const isCurrent = item.city === cityFilter;
                            const count = cityCounts[item.city] || 0;
                            const flag = COUNTRY_FLAGS[item.country] ?? "🌍";
                            return (
                              <button
                                key={`${item.country}-${item.city}`}
                                type="button"
                                onClick={() => selectCityFromPicker(item.city)}
                                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold transition ${
                                  isCurrent
                                    ? "bg-slate-900 text-white"
                                    : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-1.5 truncate">
                                  <span>{flag}</span>
                                  <span className="truncate">{item.city}</span>
                                  {item.englishName && (
                                    <span
                                      className={`truncate text-[10px] font-semibold ${
                                        isCurrent ? "text-slate-300" : "text-slate-400"
                                      }`}
                                    >
                                      {item.englishName}
                                    </span>
                                  )}
                                </span>
                                <span
                                  className={`ml-2 shrink-0 text-[10px] font-semibold ${
                                    isCurrent ? "text-slate-300" : "text-slate-400"
                                  }`}
                                >
                                  {item.country}
                                  {count > 0 ? ` · ${count}` : ""}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    ) : (
                      /* Browse Mode: Clean 2-Column Split (Left: Countries / Right: Selected Country's Cities) */
                      <div className="flex h-72 gap-2">
                        {/* Left Pane: Countries */}
                        <div className="w-[152px] shrink-0 space-y-0.5 overflow-y-auto border-r border-slate-100 pr-1.5">
                          {filteredPickerCountries.map((country) => {
                            const flag = COUNTRY_FLAGS[country] ?? "🌍";
                            const isSelected = country === resolvedPickerCountry;
                            const cityCount = countryToCities[country]?.length ?? 0;
                            return (
                              <button
                                key={country}
                                type="button"
                                onClick={() => setPickerCountry(country)}
                                className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs font-bold transition ${
                                  isSelected
                                    ? "bg-slate-900 text-white"
                                    : "text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                <span className="truncate">
                                  {flag} {country}
                                </span>
                                {cityCount > 1 && (
                                  <span
                                    className={`ml-1 shrink-0 rounded-full px-1.5 text-[10px] ${
                                      isSelected
                                        ? "bg-white/20 text-white"
                                        : "bg-slate-100 text-slate-500"
                                    }`}
                                  >
                                    {cityCount}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {/* Right Pane: Cities of Selected Country */}
                        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                          <div className="mb-1.5 flex shrink-0 items-center justify-between px-1">
                            <span className="truncate text-xs font-extrabold text-slate-800">
                              {COUNTRY_FLAGS[resolvedPickerCountry] ?? "🌍"} {resolvedPickerCountry}
                            </span>
                            <span className="shrink-0 text-[10px] font-semibold text-slate-400">
                              {rightCities.length}개 도시
                            </span>
                          </div>
                          <div className="grid flex-1 auto-rows-max grid-cols-2 gap-1 overflow-y-auto pr-0.5">
                            {rightCities.map((city) => {
                              const isCurrent = city === cityFilter;
                              const count = cityCounts[city] || 0;
                              return (
                                <button
                                  key={city}
                                  type="button"
                                  onClick={() => selectCityFromPicker(city)}
                                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                                    isCurrent
                                      ? "bg-indigo-600 text-white"
                                      : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                                  }`}
                                >
                                  <span className="truncate">{city}</span>
                                  {count > 0 && (
                                    <span
                                      className={`ml-1 shrink-0 text-[10px] ${
                                        isCurrent ? "text-indigo-200" : "text-slate-400"
                                      }`}
                                    >
                                      {count}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Nearby Day-Trip Suggestions from Active City */}
                    {!q && nearbyDayTrips.length > 0 && (
                      <div className="mt-2 border-t border-slate-100 pt-2">
                        <p className="mb-1 text-[10px] font-extrabold text-slate-400">
                          🚆 {cityFilter} 근교 당일치기 추천
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {nearbyDayTrips.slice(0, 5).map((dt) => (
                            <button
                              key={`dt-${dt.city}`}
                              type="button"
                              onClick={() => selectCityFromPicker(dt.city)}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-50/90 px-2 py-0.5 text-[10px] font-bold text-amber-900 transition hover:bg-amber-100"
                            >
                              <span>{dt.city}</span>
                              <span className="text-[9px] font-semibold text-amber-700/80">
                                {dt.timeLabel}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>

          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={mainSearchInputRef}
              id="main-spot-search"
              name="main-spot-search"
              type="text"
              value={searchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => {
                // Delay blur slightly so clicks on suggestion buttons register cleanly
                window.setTimeout(() => setIsSearchFocused(false), 160);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && mainSearchCitySuggestions.length > 0) {
                  const top = mainSearchCitySuggestions[0];
                  // Jump directly to top fuzzy-matched city on Enter when score is strong
                  if (top.score >= 55) {
                    e.preventDefault();
                    setMapViewMode("city");
                    setSelectedSpotId(null);
                    setActiveCourseId(null);
                    setShowDayOnMap(false);
                    setCityFilter(top.city);
                    setSearchQuery("");
                    setIsSearchFocused(false);
                  }
                }
              }}
              onChange={(e) => {
                const nextVal = e.target.value;
                setSearchQuery(nextVal);
                setIsSearchFocused(true);
                if (nextVal.trim() && sidebarTab !== "spots") {
                  setSidebarTab("spots");
                }
                if (nextVal.trim() && sheetSnap === "peek") {
                  setSheetSnap("half");
                }
              }}
              placeholder="도시·테마 검색 (예: paris, 인도 식당, rooftop bar)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-8 text-sm outline-none transition focus:border-slate-900 focus:bg-white"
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

            {/* Instant English/Korean/Typo-Tolerant City Jump Suggestions */}
            {isSearchFocused && mainSearchCitySuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <div className="px-2 py-1 text-[10px] font-bold text-slate-400">
                  도시로 바로 이동 (Enter)
                </div>
                <div className="space-y-0.5">
                  {mainSearchCitySuggestions.map((item) => {
                    const flag = COUNTRY_FLAGS[item.country] ?? "🌍";
                    const count = cityCounts[item.city] || 0;
                    return (
                      <button
                        key={`jump-${item.country}-${item.city}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setMapViewMode("city");
                          setSelectedSpotId(null);
                          setActiveCourseId(null);
                          setShowDayOnMap(false);
                          setCityFilter(item.city);
                          setSearchQuery("");
                          setIsSearchFocused(false);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-bold text-slate-800 transition hover:bg-slate-100"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 truncate">
                          <span>{flag}</span>
                          <span className="truncate">{item.city}</span>
                          {item.englishName && (
                            <span className="truncate text-[11px] font-medium text-slate-400">
                              {item.englishName}
                            </span>
                          )}
                        </span>
                        <span className="ml-2 shrink-0 text-[11px] font-semibold text-slate-400">
                          {item.country}
                          {count > 0 ? ` · ${count}곳` : ""}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Smart Trip Recommender + Passport Stamp Book + Optional Admin CTA */}
        <div className="order-2 flex items-center gap-1.5 sm:order-3 sm:gap-2">
          <button
            type="button"
            onClick={() => setIsAutoPlanOpen(true)}
            title="도시·일수·성향별 맞춤 여행 자동 추천"
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/80 bg-gradient-to-r from-rose-500 to-indigo-600 px-2.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110 sm:text-sm"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>맞춤 추천</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPassportOpen(true)}
            title="내 여행 여권 & 도시 스탬프 도감"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#6b4e3d]/30 bg-[#fffaf0] px-2.5 py-1.5 text-xs font-extrabold text-[#5a4236] shadow-2xs transition hover:border-[#6b4e3d]/60 hover:bg-[#fde7a8]/45 sm:text-sm"
          >
            <Stamp className="h-3.5 w-3.5 text-[#f43f5e]" />
            <span>여권</span>
            {passportSummary.stamps.length > 0 && (
              <span className="rounded-full bg-[#f43f5e] px-1.5 py-0.2 text-[10px] font-black text-white">
                {passportSummary.visitedCityCount > 0
                  ? passportSummary.visitedCityCount
                  : passportSummary.stamps.length}
              </span>
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsIngestOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              <span>정보 올리기</span>
            </button>
          )}
        </div>
      </header>

      {/* Shared Trip Import Banner (?trip=...) */}
      {incomingSharedTrip && (
        <div className="relative z-[550] flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-indigo-200 bg-indigo-600 px-4 py-2 text-xs font-bold text-white">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 shrink-0 text-indigo-200" />
            <span>
              공유받은 여행 일정 <strong>&ldquo;{incomingSharedTrip.name}&rdquo;</strong> (
              {incomingSharedTrip.days.length}일 · 스팟{" "}
              {incomingSharedTrip.days.reduce((sum, d) => sum + d.spotIds.length, 0)}곳)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleImportSharedTrip}
              className="rounded-full bg-white px-3 py-1 text-[11px] font-black text-indigo-700 transition hover:bg-indigo-50"
            >
              내 여행에 가져오기
            </button>
            <button
              type="button"
              onClick={handleDismissSharedTrip}
              className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/25"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Desktop Sidebar / Mobile Draggable Bottom Sheet (z-[650] stays cleanly above isolated map markers) */}
        <aside
          className={`fixed inset-x-0 bottom-0 z-[650] flex flex-col rounded-t-3xl border-t border-slate-200 bg-white shadow-[0_-10px_30px_rgba(15,23,42,0.14)] transition-all duration-200 ease-out md:static md:z-10 md:h-full md:shrink-0 md:rounded-none md:border-r md:border-t-0 md:shadow-none ${mobileSheetHeightClass} ${
            isSidebarCollapsed
              ? "md:w-0 md:overflow-hidden md:border-r-0"
              : "md:w-[390px] lg:w-[410px]"
          }`}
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

          {/* Mode Tabs (2 clean tabs: Spots / Multi-Day Itinerary) */}
          <div className="grid shrink-0 grid-cols-2 gap-1.5 border-b border-slate-100 p-3">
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
              {/* Streamlined 2-Row Filter Bar + Collapsible Detail Filters */}
              {(() => {
                const detailFilterCount =
                  (priceFilter !== "all" ? 1 : 0) +
                  (personalFilter === "visited" ? 1 : 0) +
                  (activeThemeId ? 1 : 0) +
                  (districtFilter ? 1 : 0);
                return (
                  <div className="shrink-0 space-y-2 border-b border-slate-100 px-3 py-2">
                    {/* Row 1: Core Category Pills */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCategoryFilter("all")}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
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
                            className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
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

                    {/* Row 2: TOP 10 + Detail Filter Toggle + Heart + Popularity/Distance Sort + Result Count */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTop10Only((v) => !v)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                          top10Only
                            ? "border-amber-500 bg-amber-500 text-white shadow-2xs"
                            : "border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100/80"
                        }`}
                      >
                        🏆 TOP 10
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowDetailFilters((v) => !v)}
                        aria-expanded={showDetailFilters}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                          showDetailFilters || detailFilterCount > 0
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        필터
                        {detailFilterCount > 0 && (
                          <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-black text-white">
                            {detailFilterCount}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPersonalFilter((p) => (p === "favorites" ? "all" : "favorites"))
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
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
                        찜{favoriteIds.length > 0 && ` ${favoriteIds.length}`}
                      </button>

                      <button
                        type="button"
                        onClick={() => setSortByDistance((v) => !v)}
                        title={
                          sortByDistance
                            ? "인기 순위로 정렬 전환"
                            : "가까운 거리 순으로 정렬 전환"
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition ${
                          sortByDistance
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100/70"
                        }`}
                      >
                        <ArrowUpDown className="h-3 w-3" />
                        {sortByDistance ? "📍 가까운 순" : "🔥 인기순"}
                      </button>

                      <span className="ml-auto text-[11px] font-semibold text-slate-400">
                        {listSpots.length}곳
                      </span>
                    </div>

                    {/* Collapsible Detail Filter Drawer (Price, Visited, Theme Keywords) */}
                    {showDetailFilters && (
                      <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="mr-1 text-[10px] font-bold text-slate-400">가격</span>
                          <button
                            type="button"
                            onClick={() => setPriceFilter("all")}
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                              priceFilter === "all"
                                ? "border-slate-800 bg-slate-800 text-white"
                                : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                            }`}
                          >
                            전체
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
                                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
                                  active
                                    ? "border-slate-900 bg-slate-900 text-white"
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                }`}
                              >
                                {getPriceTierLabel(tier, activeCountry)}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() =>
                              setPersonalFilter((p) => (p === "visited" ? "all" : "visited"))
                            }
                            className={`ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold transition ${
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
                            가본 곳{visitedIds.length > 0 && ` (${visitedIds.length})`}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          {THEME_CHIPS.map((chip) => {
                            const active = activeThemeId === chip.id;
                            return (
                              <button
                                key={chip.id}
                                type="button"
                                onClick={() =>
                                  setActiveThemeId((prev) => (prev === chip.id ? null : chip.id))
                                }
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                  active
                                    ? "bg-slate-900 text-white"
                                    : "bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-100"
                                }`}
                              >
                                {chip.label}
                              </button>
                            );
                          })}
                        </div>

                        {cityTopDistricts.length > 0 && (
                          <div className="space-y-1 border-t border-slate-200/70 pt-2">
                            <span className="text-[10px] font-bold text-slate-400">
                              🏘️ 동네별 보기 ({cityFilter})
                            </span>
                            <div className="flex flex-wrap items-center gap-1">
                              {cityTopDistricts.map(([dist, cnt]) => {
                                const active = districtFilter === dist;
                                return (
                                  <button
                                    key={dist}
                                    type="button"
                                    onClick={() =>
                                      setDistrictFilter((prev) => (prev === dist ? null : dist))
                                    }
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                      active
                                        ? "bg-indigo-600 text-white"
                                        : "bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-indigo-50"
                                    }`}
                                  >
                                    {dist} <span className="opacity-70">{cnt}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {detailFilterCount > 0 && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setPriceFilter("all");
                                setActiveThemeId(null);
                                setDistrictFilter(null);
                                if (personalFilter === "visited") setPersonalFilter("all");
                              }}
                              className="text-[11px] font-bold text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
                            >
                              상세 필터 초기화
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Spot Cards List */}
              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                {isLoadingCitySpots && listSpots.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-12 text-center">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-800" />
                    <p className="mt-2.5 text-xs font-semibold text-slate-500">
                      {cityFilter} 스팟을 불러오는 중...
                    </p>
                  </div>
                ) : listSpots.length === 0 ? (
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
                    {isSearching && searchQuery.trim().length >= 2 && (
                      <div className="mt-3 w-full max-w-[300px] px-3">
                        <button
                          type="button"
                          disabled={isGlobalSearching}
                          onClick={() => handleGlobalSpotSearch(searchQuery)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          {isGlobalSearching
                            ? "전세계 20만 스팟 검색 중..."
                            : `전세계에서 "${searchQuery.trim()}" 검색`}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                  {listSpots.slice(0, visibleSpotCount).map((spot) => {
                    const cat = CATEGORY_META[spot.category];
                    const sub = getSpotSubType(spot);
                    const priceTier = getPriceTier(spot);
                    const priceMeta = priceTier ? PRICE_TIER_META[priceTier] : null;
                    const isSelected = selectedSpotId === spot.id;
                    const inActiveDay = Boolean(activeDay?.spotIds.includes(spot.id));
                    const isFav = favoriteSet.has(spot.id);
                    const isVis = visitedSet.has(spot.id);
                    const hasNote = Boolean(notesById[spot.id]);
                    const hasPhoto = Boolean(spot.imageUrl);
                    const displayRank =
                      categoryFilter === "all" ? spot.cityRank : spot.categoryRank;
                    const distText = sortByDistance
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
                                  {displayRank && displayRank <= 30 && (
                                    <span
                                      className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-black ${
                                        displayRank === 1
                                          ? "border-amber-300 bg-amber-100 text-amber-900"
                                          : displayRank === 2
                                            ? "border-slate-300 bg-slate-100 text-slate-800"
                                            : displayRank === 3
                                              ? "border-orange-300 bg-orange-100 text-orange-900"
                                              : displayRank <= 10
                                                ? "border-amber-200 bg-amber-50 text-amber-800"
                                                : "border-slate-200 bg-slate-50 text-slate-600"
                                      }`}
                                    >
                                      {displayRank === 1
                                        ? "🥇 1위"
                                        : displayRank === 2
                                          ? "🥈 2위"
                                          : displayRank === 3
                                            ? "🥉 3위"
                                            : displayRank <= 10
                                              ? `TOP ${displayRank}`
                                              : `#${displayRank}`}
                                    </span>
                                  )}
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
                                  {priceMeta && priceTier && (
                                    <span
                                      title={spot.priceRange || priceMeta.hint}
                                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${priceMeta.badgeClass}`}
                                    >
                                      {getPriceTierLabel(priceTier, spot.country)}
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
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (activeDay) {
                                    toggleSpotInDay(activeDay.id, spot.id);
                                  }
                                }}
                                className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                                  inActiveDay
                                    ? "bg-indigo-600 text-white hover:bg-indigo-700"
                                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                }`}
                              >
                                {inActiveDay ? (
                                  <>
                                    <Check className="h-3 w-3" /> {activeDay?.label ?? "Day 1"}
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" /> {activeDay?.label ?? "Day 1"}
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                  {visibleSpotCount < listSpots.length && (
                    <div ref={loadMoreSpotsRef} className="py-2 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleSpotCount((prev) => prev + 30)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100"
                      >
                        더 보기 ({listSpots.length - visibleSpotCount}곳 남음)
                      </button>
                    </div>
                  )}
                  {isSearching && searchQuery.trim().length >= 2 && globalSearchQueried !== searchQuery.trim() && (
                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={isGlobalSearching}
                        onClick={() => handleGlobalSpotSearch(searchQuery)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        {isGlobalSearching
                          ? "전세계 스팟 검색 중..."
                          : `다른 도시에서도 "${searchQuery.trim()}" 찾기`}
                      </button>
                    </div>
                  )}
                  </>
                )}

                {/* Global Cross-City Search Results Drawer */}
                {globalSearchQueried && (
                  <div className="space-y-2 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3">
                    <div className="flex items-center justify-between text-xs font-black text-indigo-900">
                      <span className="inline-flex items-center gap-1">
                        <Globe className="h-3.5 w-3.5 text-indigo-600" />
                        전세계 검색 결과 ({globalSearchResults.length}곳)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setGlobalSearchResults([]);
                          setGlobalSearchQueried("");
                        }}
                        className="text-[11px] font-bold text-indigo-500 hover:text-indigo-800"
                      >
                        닫기
                      </button>
                    </div>
                    {globalSearchResults.length === 0 ? (
                      <p className="py-3 text-center text-xs text-slate-500">
                        다른 도시에서도 일치하는 스팟을 찾지 못했습니다.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {globalSearchResults.map((sp) => (
                          <button
                            key={`global-${sp.id}`}
                            type="button"
                            onClick={() => handleJumpToGlobalSpot(sp)}
                            className="flex w-full items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-white px-3 py-2 text-left transition hover:border-indigo-300 hover:shadow-2xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[10px] font-bold text-indigo-700">
                                <span>
                                  {COUNTRY_FLAGS[sp.country] ?? "🌍"} {sp.country} · {sp.city}
                                </span>
                                <span className="text-slate-400">
                                  {CATEGORY_META[sp.category].emoji} {CATEGORY_META[sp.category].label}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs font-bold text-slate-900">
                                {sp.title}
                              </p>
                            </div>
                            <span className="shrink-0 text-[11px] font-bold text-indigo-600">
                              이동 →
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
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
                      id="new-course-title"
                      name="new-course-title"
                      type="text"
                      value={newCourseTitle}
                      onChange={(e) => setNewCourseTitle(e.target.value)}
                      placeholder="코스 이름 (예: 런던 1일 쇼핑 코스)"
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
                        onClick={() => {
                          if (!activeDay) return;
                          const idsToAdd = courseSpots
                            .map((sp) => sp.id)
                            .filter((id) => !activeDay.spotIds.includes(id));
                          if (idsToAdd.length === 0) {
                            showToast(`이미 "${activeTrip?.name}" ${activeDay.label}에 모두 담겨 있습니다.`);
                            return;
                          }
                          updateItinerary((prev) =>
                            prev.map((d) =>
                              d.id === activeDay.id
                                ? { ...d, spotIds: [...d.spotIds, ...idsToAdd] }
                                : d
                            )
                          );
                          showToast(
                            `"${activeTrip?.name}" ${activeDay.label}에 ${idsToAdd.length}곳을 담았습니다.`
                          );
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${
                          isActive
                            ? "bg-indigo-500 text-white hover:bg-indigo-400"
                            : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                        }`}
                      >
                        <Plus className="h-3 w-3" /> {activeTrip?.name ?? "내 여행"} · {activeDay?.label ?? "Day 1"}에 담기
                      </button>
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
            /* Multi-Day Itinerary Planner Tab (multi-trip switcher + Day tabs + 1-line summary + overflow menu) */
            <div className="flex flex-1 flex-col overflow-hidden">
              {/* Trip Selector & "+ 새 여행" Bar */}
              <div className="relative shrink-0 border-b border-slate-100 bg-white px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="relative min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowTripSwitcher((v) => !v);
                      }}
                      aria-expanded={showTripSwitcher}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-slate-100/90 px-2.5 py-1.5 text-xs font-extrabold text-slate-800 transition hover:bg-slate-200/70"
                    >
                      <span className="truncate">✈️ {activeTrip?.name ?? "내 여행 1"}</span>
                      <span className="shrink-0 text-[10px] font-bold text-slate-400">
                        ({trips.length})
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                          showTripSwitcher ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {showTripSwitcher && (
                      <>
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => {
                            setShowTripSwitcher(false);
                            setRenamingTripId(null);
                          }}
                        />
                        <div className="absolute left-0 top-full z-50 mt-1.5 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                          <div className="mb-1.5 flex items-center justify-between px-1.5">
                            <span className="text-[11px] font-bold text-slate-400">
                              저장된 여행 일정 ({trips.length})
                            </span>
                          </div>
                          <div className="max-h-64 space-y-1 overflow-y-auto">
                            {trips.map((trip) => {
                              const isCurrent = trip.id === activeTrip?.id;
                              const spotTotal = trip.days.reduce(
                                (sum, d) => sum + d.spotIds.length,
                                0
                              );
                              const isRenaming = renamingTripId === trip.id;

                              return (
                                <div
                                  key={trip.id}
                                  className={`flex items-center gap-1 rounded-xl px-2 py-1.5 transition ${
                                    isCurrent
                                      ? "bg-indigo-50 ring-1 ring-indigo-200"
                                      : "hover:bg-slate-50"
                                  }`}
                                >
                                  {isRenaming ? (
                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        handleRenameTrip(trip.id, renameDraft);
                                      }}
                                      className="flex flex-1 items-center gap-1"
                                    >
                                      <input
                                        id={`rename-trip-${trip.id}`}
                                        name="rename-trip"
                                        type="text"
                                        autoFocus
                                        value={renameDraft}
                                        onChange={(e) => setRenameDraft(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === "Escape") setRenamingTripId(null);
                                        }}
                                        className="min-w-0 flex-1 rounded-md border border-indigo-300 bg-white px-2 py-0.5 text-xs font-bold text-slate-800 outline-none"
                                      />
                                      <button
                                        type="submit"
                                        className="rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white"
                                      >
                                        저장
                                      </button>
                                    </form>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleSwitchTrip(trip.id)}
                                        className="min-w-0 flex-1 text-left"
                                      >
                                        <p
                                          className={`truncate text-xs font-bold ${
                                            isCurrent ? "text-indigo-900" : "text-slate-800"
                                          }`}
                                        >
                                          {trip.name}
                                        </p>
                                        <p className="text-[10px] font-medium text-slate-400">
                                          {trip.days.length}일 · 스팟 {spotTotal}곳
                                        </p>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRenamingTripId(trip.id);
                                          setRenameDraft(trip.name);
                                        }}
                                        aria-label="일정 이름 변경"
                                        title="이름 변경"
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white hover:text-slate-700"
                                      >
                                        <Pencil className="h-3 w-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteTrip(trip.id)}
                                        aria-label="일정 삭제"
                                        title={trips.length === 1 ? "일정 비우기 및 초기화" : "일정 삭제"}
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCreateTrip("")}
                            className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/50 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100/70"
                          >
                            <Plus className="h-3.5 w-3.5" /> 새 여행 일정 만들기
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIsInsightsOpen(true)}
                      title="여행 요약 · 원화 예산 · PDF 인쇄"
                      aria-label="여행 요약 및 예산 리포트"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600 transition hover:bg-indigo-50"
                    >
                      <BarChart3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsChecklistOpen(true)}
                      title="준비물 & 사전 예약 체크리스트"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        {checklistDoneCount}/{mergedChecklist.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCreateTrip("")}
                      className="relative z-50 inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800"
                    >
                      <Plus className="h-3 w-3" /> 새 여행
                    </button>
                  </div>
                </div>

                {/* Compact Start Date & D-Day Row */}
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <label
                    htmlFor="trip-start-date"
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-500"
                  >
                    <CalendarDays className="h-3 w-3 text-indigo-500" />
                    <span>출발일</span>
                    <input
                      id="trip-start-date"
                      name="trip-start-date"
                      type="date"
                      value={activeTrip?.startDate ?? ""}
                      onChange={(e) => handleSetTripStartDate(e.target.value)}
                      className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 outline-none focus:border-indigo-500 focus:bg-white"
                    />
                  </label>
                  <div className="flex items-center gap-1.5">
                    {activeDDayLabel && (
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-black text-rose-600">
                        {activeDDayLabel}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsAutoPlanOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-rose-500 to-indigo-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs transition hover:opacity-90"
                    >
                      <Sparkles className="h-2.5 w-2.5" /> 자동 코스
                    </button>
                  </div>
                </div>
              </div>

              {/* Day Pills (Primary Navigation) */}
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-100 px-3 py-2.5">
                {itinerary.map((day, dayIdx) => {
                  const active = day.id === activeDay?.id;
                  const canRemove = itinerary.length > 1;
                  const calDate = formatDayCalendarDate(activeTrip?.startDate, dayIdx);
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
                        {calDate && (
                          <span className="ml-1 text-[10px] opacity-85">({calDate})</span>
                        )}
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

              {/* Compact 1-Line Summary + Overflow Actions Menu (⋯) */}
              {(() => {
                const budget = estimateDayBudget(activeDaySpots);
                const totalWalk =
                  activeDaySpots.length >= 2 ? estimateTotalWalkMinutes(activeDaySpots) : 0;
                return (
                  <div className="relative flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] font-bold text-slate-600">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-white px-2 py-0.5 text-slate-700 ring-1 ring-slate-200/80">
                        {activeDaySpots.length}곳
                      </span>
                      {totalWalk > 0 && (
                        <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-800">
                          🚶 {totalWalk}분
                        </span>
                      )}
                      {budget.label && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">
                          💳 {budget.label}
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveCourseId(null);
                          setMapViewMode((m) => (m === "day-route" ? "city" : "day-route"));
                          setSheetSnap("peek");
                        }}
                        title="하루 여행 동선 보드로 보기"
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          mapViewMode === "day-route"
                            ? "bg-rose-600 text-white shadow-xs"
                            : "bg-rose-100 text-rose-800 hover:bg-rose-200"
                        }`}
                      >
                        <Route className="h-3 w-3" /> 하루 동선
                      </button>

                      {activeDaySpots.length >= 1 && (
                        <button
                          type="button"
                          onClick={() => setIsRainyPlanBOpen(true)}
                          title="야외 스팟을 근처 실내 대체 코스로 추천 교체"
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-100 px-2 py-1 text-[11px] font-bold text-sky-900 transition hover:bg-sky-200"
                        >
                          <CloudRain className="h-3 w-3" />
                          플랜 B
                          {rainyPlanBSuggestions.length > 0 && (
                            <span className="rounded-full bg-sky-600 px-1 text-[9px] font-black text-white">
                              {rainyPlanBSuggestions.length}
                            </span>
                          )}
                        </button>
                      )}

                      {activeDaySpots.length >= 3 && (
                        <button
                          type="button"
                          onClick={optimizeActiveDay}
                          title="최단 동선 자동 정렬"
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[11px] font-bold text-amber-900 transition hover:bg-amber-200"
                        >
                          <Wand2 className="h-3 w-3" /> 정렬
                        </button>
                      )}

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setShowItineraryMenu((v) => !v)}
                          aria-label="일정 추가 기능"
                          aria-expanded={showItineraryMenu}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                            showItineraryMenu
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>

                        {showItineraryMenu && (
                          <>
                            <div
                              className="fixed inset-0 z-40"
                              onClick={() => setShowItineraryMenu(false)}
                            />
                            <div className="absolute right-0 top-full z-50 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                              {activeDaySpots.length >= 2 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAutoConnectDay((v) => !v);
                                      setShowItineraryMenu(false);
                                    }}
                                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Route className="h-3.5 w-3.5 text-rose-500" />
                                      자동 선 연결
                                    </span>
                                    <span
                                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                        autoConnectDay
                                          ? "bg-rose-100 text-rose-700"
                                          : "bg-slate-100 text-slate-500"
                                      }`}
                                    >
                                      {autoConnectDay ? "ON" : "OFF"}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveCourseId(null);
                                      setShowDayOnMap((v) => !v);
                                      setSheetSnap("peek");
                                      setShowItineraryMenu(false);
                                    }}
                                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                                    {showDayOnMap ? "경로 집중 보기 해제" : "경로만 집중 보기"}
                                  </button>
                                  <a
                                    href={buildGoogleMapsRouteUrl(activeDaySpots)}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={() => setShowItineraryMenu(false)}
                                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Navigation className="h-3.5 w-3.5 text-sky-500" />
                                    구글 지도 경로 열기
                                  </a>
                                  <div className="my-1 border-t border-slate-100" />
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setShowAllDaysOnMap((v) => !v);
                                  setMapViewMode("city");
                                  setShowItineraryMenu(false);
                                }}
                                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Layers className="h-3.5 w-3.5 text-violet-600" />
                                  전체 Day 컬러 보기
                                </span>
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                    showAllDaysOnMap
                                      ? "bg-violet-100 text-violet-700"
                                      : "bg-slate-100 text-slate-500"
                                  }`}
                                >
                                  {showAllDaysOnMap ? "ON" : "OFF"}
                                </span>
                              </button>

                              {cityFavoriteCount >= 4 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSplitFavoritesIntoDays();
                                    setShowItineraryMenu(false);
                                  }}
                                  className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  <Sparkles className="h-3.5 w-3.5 text-rose-500" />
                                  찜 {cityFavoriteCount}곳 → 지역별 자동 배분
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setShowAddCityPicker((v) => !v);
                                  setShowItineraryMenu(false);
                                }}
                                className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <Plus className="h-3.5 w-3.5 text-indigo-600" />
                                {showAddCityPicker ? "도시 연결 닫기" : "다른 도시 연결 추가"}
                              </button>

                              {totalItinerarySpots > 0 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsInsightsOpen(true);
                                      setShowItineraryMenu(false);
                                    }}
                                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <BarChart3 className="h-3.5 w-3.5 text-indigo-600" />
                                    요약 리포트 · PDF 인쇄
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPostcardModalMode(
                                        activeDaySpots.length > 0 ? "day" : "cities"
                                      );
                                      setShowItineraryMenu(false);
                                    }}
                                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                                    여행 엽서 PNG 저장
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleShareTripLink();
                                      setShowItineraryMenu(false);
                                    }}
                                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Link2 className="h-3.5 w-3.5 text-indigo-600" />
                                    여행 링크 1줄 공유
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (connectedCityNodes.length >= 2) {
                                        handleCopyMultiCityTrip();
                                      } else {
                                        handleCopyAllItinerary();
                                      }
                                      setShowItineraryMenu(false);
                                    }}
                                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                                    전체 일정 텍스트 복사
                                  </button>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Compact Connected Cities Strip (shown when 2+ cities, any 0-spot linked city, or adding a city) */}
              {(connectedCityNodes.length >= 2 ||
                connectedCityNodes.some((n) => n.spotCount === 0) ||
                showAddCityPicker) && (
                <div className="shrink-0 border-b border-slate-100 bg-indigo-50/40 px-3 py-1.5">
                  {connectedCityNodes.length >= 1 && (
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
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
                              className={`inline-flex items-center rounded-full border text-[10px] font-bold transition ${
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
                              </button>
                              {leg.spotCount === 0 && (
                                <button
                                  type="button"
                                  onClick={() => removeCityFromTripRoute(leg.city)}
                                  aria-label={`${leg.city} 루트에서 제거`}
                                  className={`mr-1 flex h-3.5 w-3.5 items-center justify-center rounded-full ${
                                    isCurrent
                                      ? "text-indigo-100 hover:bg-white/20"
                                      : "text-slate-400 hover:text-rose-600"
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
                                  if (!tripRoute.some((l) => l.city === leg.city)) {
                                    addCityToTripRoute(leg.city, leg.country, true);
                                  }
                                  cycleCityTransport(leg.city);
                                }}
                                title={`이동 수단 변경 (${tMeta.label}${travel ? ` · ${travel.label}` : ""})`}
                                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-white"
                              >
                                <span>{tMeta.emoji}</span>
                                {travel && <span>{travel.timeLabel}</span>}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {showAddCityPicker && (() => {
                    const q = addCityQuery.trim();
                    const unconnected = allAvailableCities.filter(
                      (c) => !connectedCityNodes.some((l) => l.city === c.city)
                    );
                    const visible = q
                      ? searchCitiesFuzzy(q, unconnected, 24)
                      : unconnected.slice(0, 18).map((c) => ({
                          city: c.city,
                          country: c.country,
                          englishName: getCityEnglishName(c.city),
                          score: 100,
                        }));
                    return (
                      <div className="mt-1.5 space-y-1.5 border-t border-indigo-100 pt-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            id="add-city-route-search"
                            name="add-city-route-search"
                            type="text"
                            value={addCityQuery}
                            onChange={(e) => setAddCityQuery(e.target.value)}
                            placeholder="연결할 나라·수도 검색 (예: 로마, 베른, 도쿄)..."
                            className="flex-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 outline-none focus:border-indigo-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setShowAddCityPicker(false);
                              setAddCityQuery("");
                            }}
                            className="shrink-0 text-[10px] font-bold text-slate-400 hover:text-slate-700"
                          >
                            닫기
                          </button>
                        </div>
                        {!q && nearbyDayTrips.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[10px] font-extrabold text-amber-700">
                              🚆 {cityFilter} 근교:
                            </span>
                            {nearbyDayTrips
                              .filter((dt) => !connectedCityNodes.some((l) => l.city === dt.city))
                              .slice(0, 4)
                              .map((dt) => (
                                <button
                                  key={`route-dt-${dt.city}`}
                                  type="button"
                                  onClick={() => {
                                    addCityToTripRoute(dt.city, dt.country);
                                    if (connectedCityNodes.length >= 1) {
                                      setMapViewMode("route");
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900 transition hover:bg-amber-100"
                                >
                                  + {dt.city} ({dt.timeLabel})
                                </button>
                              ))}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1">
                          {visible.map((c) => (
                            <button
                              key={`${c.country}-${c.city}`}
                              type="button"
                              onClick={() => {
                                addCityToTripRoute(c.city, c.country);
                                setAddCityQuery("");
                                if (connectedCityNodes.length >= 1) {
                                  setMapViewMode("route");
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 transition hover:border-indigo-500 hover:bg-indigo-50"
                            >
                              + {COUNTRY_FLAGS[c.country] ?? "📍"} {c.city}
                            </button>
                          ))}
                          {visible.length === 0 && (
                            <span className="text-[10px] font-medium text-indigo-600">
                              일치하는 미연결 도시가 없습니다.
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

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
                      스팟을 직접 담거나 {cityFilter} 원클릭 하루 코스를 자동 생성해 보세요.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsAutoPlanOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-90"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {cityFilter} 하루 코스 자동 생성
                      </button>
                      {cityFavoriteCount >= 4 ? (
                        <button
                          type="button"
                          onClick={handleSplitFavoritesIntoDays}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
                        >
                          <Heart className="h-3.5 w-3.5 fill-current" />
                          찜 {cityFavoriteCount}곳 지역별 자동 배분
                        </button>
                      ) : cityFavoriteCount > 0 ? (
                        <button
                          type="button"
                          onClick={importFavoritesToActiveDay}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
                        >
                          <Heart className="h-3.5 w-3.5 fill-current" />
                          찜한 곳 {cityFavoriteCount}개 담기
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <ol className="space-y-1">
                    {activeDaySpots.map((sp, idx) => {
                      const nextSp = activeDaySpots[idx + 1];
                      const legMeters = nextSp ? haversineMeters(sp, nextSp) : null;
                      const slotKey = activeDay?.timeSlots?.[sp.id];
                      const slotMeta = slotKey ? TIME_SLOT_META[slotKey] : null;
                      const tl = activeDayTimeline.get(sp.id);
                      const isDragOver = dragOverSpotIdx === idx && draggingSpotIdx !== null && draggingSpotIdx !== idx;
                      return (
                        <li
                          key={sp.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingSpotIdx(idx);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dragOverSpotIdx !== idx) setDragOverSpotIdx(idx);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (draggingSpotIdx !== null) {
                              reorderSpotInActiveDay(draggingSpotIdx, idx);
                            }
                            setDraggingSpotIdx(null);
                            setDragOverSpotIdx(null);
                          }}
                          onDragEnd={() => {
                            setDraggingSpotIdx(null);
                            setDragOverSpotIdx(null);
                          }}
                        >
                          <div
                            onClick={() => {
                              setSelectedSpotId(sp.id);
                              setSheetSnap("peek");
                            }}
                            className={`flex cursor-pointer flex-col gap-2 rounded-2xl border bg-white p-3 transition hover:border-slate-300 hover:shadow-xs ${
                              isDragOver
                                ? "border-indigo-500 ring-2 ring-indigo-300"
                                : draggingSpotIdx === idx
                                  ? "border-slate-300 opacity-60"
                                  : "border-slate-200"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                title="드래그해서 순서 변경"
                                className="cursor-grab text-slate-300 hover:text-slate-500 active:cursor-grabbing"
                              >
                                <GripVertical className="h-4 w-4" />
                              </span>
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
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                                  {tl && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.2 font-bold text-slate-600">
                                      <Clock className="h-2.5 w-2.5" />
                                      {tl.startLabel}~{tl.endLabel}
                                    </span>
                                  )}
                                  <span className="truncate">
                                    {sp.district ? `${sp.district} · ` : ""}
                                    {notesById[sp.id] || sp.priceRange || sp.address}
                                  </span>
                                </div>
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
                                  id={`move-day-${sp.id}`}
                                  name={`move-day-${sp.id}`}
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
                          {legMeters !== null && nextSp && (() => {
                            const legKey = `${sp.id}->${nextSp.id}`;
                            const activeDayIdSet = new Set(activeDay?.spotIds ?? []);
                            const corridorRecs = findCorridorSpots(sp, nextSp, spots, activeDayIdSet);
                            const isExpanded = expandedCorridorKey === legKey;
                            return (
                              <div className="ml-5 py-1 pl-3">
                                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-semibold text-slate-400">
                                  <span>
                                    ↓ 도보 약 {estimateWalkMinutes(legMeters)}분 ({formatDistance(legMeters)})
                                  </span>
                                  {corridorRecs.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedCorridorKey((prev) =>
                                          prev === legKey ? null : legKey
                                        )
                                      }
                                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                                        isExpanded
                                          ? "bg-amber-500 text-white"
                                          : "bg-amber-50 text-amber-800 hover:bg-amber-100"
                                      }`}
                                    >
                                      <Sparkles className="h-2.5 w-2.5" />
                                      가는 길 추천 ({corridorRecs.length})
                                    </button>
                                  )}
                                </div>

                                {isExpanded && corridorRecs.length > 0 && (
                                  <div className="mt-1.5 space-y-1.5 rounded-xl border border-amber-200/80 bg-amber-50/50 p-2">
                                    <p className="text-[10px] font-bold text-amber-900">
                                      이동 경로 350m 이내 추천 들르기
                                    </p>
                                    {corridorRecs.map(({ spot: rec, detourMeters, vibeTag }) => (
                                      <div
                                        key={rec.id}
                                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/60 bg-white px-2.5 py-1.5"
                                      >
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedSpotId(rec.id);
                                            setSheetSnap("peek");
                                          }}
                                          className="min-w-0 flex-1 text-left"
                                        >
                                          <div className="flex items-center gap-1.5 text-[10px] font-bold">
                                            <span className="text-amber-700">{vibeTag}</span>
                                            <span className="text-slate-400">
                                              우회 {detourMeters}m
                                            </span>
                                          </div>
                                          <p className="truncate text-[11px] font-bold text-slate-900">
                                            {rec.title}
                                          </p>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleInsertSpotBetween(idx, rec.id)}
                                          className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-indigo-700"
                                        >
                                          <Plus className="h-3 w-3" /> 끼워넣기
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </div>
          )}
        </aside>

        {/* Right Interactive Map (isolated stacking context so MapLibre markers never bleed above mobile sheet) */}
        <main className="relative isolate flex-1 overflow-hidden">
          {/* Desktop Sidebar Collapse / Expand Toggle Button */}
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((v) => !v)}
            aria-label={isSidebarCollapsed ? "목록 패널 열기" : "목록 패널 접기"}
            title={isSidebarCollapsed ? "목록 패널 열기" : "지도 넓게 보기"}
            className="absolute left-2.5 top-1/2 z-[440] hidden h-10 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-600 shadow-md backdrop-blur transition hover:bg-white hover:text-slate-900 md:flex"
          >
            {isSidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
          <div
            className={`h-full w-full ${
              mapViewMode !== "city" && !activeCourse ? "pointer-events-none invisible" : ""
            }`}
          >
            <MapView
              spots={filteredSpots}
              plannedSpots={autoConnectDay ? activeDaySpots : []}
              multiDayRoutes={multiDayOverlayRoutes}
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
              basecamp={activeBasecamp}
              basecampPickMode={basecampPickMode}
              basecampStats={basecampStats}
              onToggleBasecampPickMode={() => setBasecampPickMode((v) => !v)}
              onPickBasecamp={handlePickBasecamp}
              onClearBasecamp={handleClearBasecamp}
              isVisible={mapViewMode === "city" || Boolean(activeCourse)}
            />

            {/* Floating Top-Center Switcher: World Map & Connected City Route Board */}
            {!activeCourse && mapViewMode === "city" && (
              <div className="absolute left-1/2 top-2.5 z-[400] flex max-w-[calc(100%-12px)] -translate-x-1/2 items-center gap-1 sm:top-3 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => setMapViewMode("world")}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] px-2 py-1 text-[11px] font-extrabold text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.18)] transition hover:bg-[#fde7a8]/60 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  🧩 <span className="sm:hidden">세계</span><span className="hidden sm:inline">세계지도</span>
                  {connectedCityNodes.length > 0 && (
                    <span className="rounded-full bg-[#6b4e3d] px-1.5 py-0.5 text-[10px] font-black text-white">
                      {connectedCityNodes.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMapViewMode("route")}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] px-2 py-1 text-[11px] font-extrabold text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.18)] transition hover:bg-[#fff2f6] sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  🧭 <span className="sm:hidden">루트</span><span className="hidden sm:inline">도시 연결 루트</span>
                  {connectedCityNodes.length >= 2 && (
                    <span className="rounded-full bg-[#f43f5e] px-1.5 py-0.5 text-[10px] font-black text-white">
                      {connectedCityNodes.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMapViewMode("day-route")}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] px-2 py-1 text-[11px] font-extrabold text-[#5a4236] shadow-[0_3px_0_rgba(107,78,61,0.18)] transition hover:bg-[#fff2f6] sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
                >
                  📍 <span className="sm:hidden">동선</span><span className="hidden sm:inline">하루 동선</span>
                  {activeDaySpots.length > 0 && (
                    <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                      {activeDaySpots.length}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          {mapViewMode === "world" && !activeCourse && (
            <div className="absolute inset-0 z-[420]">
              <WorldPuzzleMap
                availableCities={worldMapCities}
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
                onOpenDayRoute={() => setMapViewMode("day-route")}
                onOpenWorldMap={() => setMapViewMode("world")}
                onOpenDetailMap={() => setMapViewMode("city")}
                onOpenPostcard={() => setPostcardModalMode("cities")}
              />
            </div>
          )}

          {mapViewMode === "day-route" && !activeCourse && (
            <div className="absolute inset-0 z-[420]">
              <DayRouteBoard
                tripName={activeTrip?.name ?? "내 여행 1"}
                days={itinerary}
                activeDayId={activeDay?.id ?? itinerary[0]?.id ?? "day-1"}
                allSpotsById={allSpotsById}
                activeCity={cityFilter}
                onSelectDay={(dayId) => setActiveDayId(dayId)}
                onSelectSpot={(spot) => {
                  setSelectedSpotId(spot.id);
                }}
                onOpenCityRoute={() => setMapViewMode("route")}
                onOpenWorldMap={() => setMapViewMode("world")}
                onOpenDetailMap={() => setMapViewMode("city")}
                onOpenPostcard={() => setPostcardModalMode("day")}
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
        similarSpots={similarSpots}
        userPhotoUrl={selectedSpot ? photoMemories[selectedSpot.id] ?? null : null}
        onClose={() => setSelectedSpotId(null)}
        onSelectNearbySpot={(near) => setSelectedSpotId(near.id)}
        onToggleActiveDay={toggleSpotInActiveDay}
        onToggleSpotInDay={toggleSpotInDay}
        onAddDayWithSpot={addDayWithSpot}
        onToggleFavorite={toggleFavorite}
        onToggleVisited={toggleVisited}
        onSaveNote={handleSaveNote}
        onSaveUserPhoto={handleSaveUserPhoto}
        onDeleteUserPhoto={handleDeleteUserPhoto}
        onShareSpot={handleShareSpot}
        onCopyAddress={(addr) => copyTextToClipboard(addr, "주소가 복사되었습니다!")}
        onSetAsBasecamp={(sp) => {
          const shortLbl = sp.title.replace(/\s*\([^)]*\)/g, "").trim().slice(0, 10) || "기준점";
          const next = {
            ...basecampsByCity,
            [sp.city]: { lat: sp.lat, lng: sp.lng, label: shortLbl },
          };
          setBasecampsByCity(next);
          saveBasecamps(next);
          setBasecampPickMode(false);
          setMapViewMode("city");
          showToast(`"${shortLbl}" 기준 도보 10·20분 반경을 표시했습니다!`);
        }}
        onDeleteSpot={isAdmin ? handleDeleteSpot : undefined}
        onUpdateSpotImage={isAdmin ? handleUpdateSpotImage : undefined}
      />

      {/* Passport Stamp Book Modal */}
      <PassportBookModal
        isOpen={isPassportOpen}
        summary={passportSummary}
        photoMemories={photoMemories}
        allSpotsById={allSpotsById}
        onClose={() => setIsPassportOpen(false)}
        onSelectCity={(city) => {
          setMapViewMode("city");
          setSelectedSpotId(null);
          setActiveCourseId(null);
          setShowDayOnMap(false);
          setCityFilter(city);
        }}
        onSelectSpot={(spotId) => {
          window.setTimeout(() => setSelectedSpotId(spotId), 60);
        }}
        onOpenWorldMap={() => setMapViewMode("world")}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
      />

      {/* Travel Postcard / Story Card PNG Exporter Modal */}
      <TripPostcardModal
        isOpen={postcardModalMode !== null}
        initialMode={postcardModalMode ?? "day"}
        tripName={activeTrip?.name ?? "내 여행 1"}
        activeDay={activeDay}
        activeDaySpots={activeDaySpots}
        connectedCities={connectedCityNodes}
        allPlannedSpots={allItinerarySpots}
        onClose={() => setPostcardModalMode(null)}
      />

      {/* Trip Insights, KRW Budget & Printable PDF Modal */}
      <TripInsightsModal
        isOpen={isInsightsOpen}
        tripName={activeTrip?.name ?? "내 여행 1"}
        startDate={activeTrip?.startDate}
        days={itinerary}
        allSpotsById={allSpotsById}
        notesById={notesById}
        onClose={() => setIsInsightsOpen(false)}
      />

      {/* Multi-Day Traveler Persona Trip Recommender Modal */}
      <AutoItineraryModal
        isOpen={isAutoPlanOpen}
        city={cityFilter}
        allSpots={spots}
        allCities={allAvailableCities}
        cityCounts={cityCounts}
        activeDayLabel={activeDay?.label ?? "Day 1"}
        basecampsByCity={basecampsByCity}
        onSpotsFetched={handleAutoModalSpotsFetched}
        onClose={() => setIsAutoPlanOpen(false)}
        onApplyToCurrentDay={handleApplyAutoPlanToCurrentDay}
        onApplyToNewDay={handleApplyAutoPlanToNewDay}
        onApplyMultiDayTrip={handleApplyMultiDayAutoTrip}
      />

      {/* Trip Packing & Booking Checklist Modal */}
      <TripChecklistModal
        isOpen={isChecklistOpen}
        tripName={activeTrip?.name ?? "내 여행 1"}
        items={mergedChecklist}
        onClose={() => setIsChecklistOpen(false)}
        onToggleItem={handleToggleChecklistItem}
        onAddCustomItem={handleAddCustomChecklistItem}
        onDeleteCustomItem={handleDeleteCustomChecklistItem}
        onSelectSpot={(spotId) => setSelectedSpotId(spotId)}
      />

      {/* Rainy-Day Indoor Plan B Modal */}
      <RainyPlanBModal
        isOpen={isRainyPlanBOpen}
        dayLabel={activeDay?.label ?? "Day 1"}
        suggestions={rainyPlanBSuggestions}
        onClose={() => setIsRainyPlanBOpen(false)}
        onReplaceSpot={handleReplaceSpotInActiveDay}
        onReplaceAll={handleReplaceAllRainySpots}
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
        <div className="fixed left-1/2 top-5 z-[1300] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-2.5 text-xs font-bold text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

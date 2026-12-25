"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import * as maplibregl from "maplibre-gl";
import { Building2, Loader2, LocateFixed, X } from "lucide-react";
import type { Course, Spot } from "@/types";
import {
  estimateInterCityTravel,
  estimateWalkMinutes,
  haversineMeters,
  normalizeDistrictName,
  type LatLngPoint,
} from "@/lib/geo";
import { CITY_BOUNDS, CITY_COORDS, COUNTRY_FLAGS } from "@/lib/constants";
import { CITY_OUTLINES } from "@/lib/cityOutlines";
import {
  buildCityIslandGeoJson,
  buildCurvedArc,
  buildMultiCityIslandsGeoJson,
  expandIslandRingToEncloseSpots,
  getNookMapStyle,
} from "@/lib/nookMapStyle";
import { getLondonSpriteKey, LONDON_SPRITE_META } from "@/lib/londonSprites";
import { TRANSPORT_META, type TransportMode } from "@/lib/userState";
import { buildWalkRadiusGeoJson, type CityBasecamp } from "@/lib/tripExtras";

export interface ConnectedCityNode {
  city: string;
  country: string;
  dayLabels: string[];
  spotCount: number;
  transportToNext?: TransportMode;
}

const ROUTE_SOURCE_ID = "pinnote-course-route";
const ROUTE_LAYER_ID = "pinnote-course-route-line";
const PLANNED_ROUTE_SOURCE_ID = "pinnote-planned-route";
const PLANNED_ROUTE_HALO_ID = "pinnote-planned-route-halo";
const PLANNED_ROUTE_LINE_ID = "pinnote-planned-route-line";
const MULTI_CITY_ARC_SOURCE_ID = "pinnote-multi-city-arc";
const MULTI_CITY_ARC_HALO_ID = "pinnote-multi-city-arc-halo";
const MULTI_CITY_ARC_LINE_ID = "pinnote-multi-city-arc-line";

const ISLAND_MASK_SOURCE = "pinnote-city-mask";
const ISLAND_BORDER_SOURCE = "pinnote-city-border";
const ISLAND_RIPPLE_SOURCE = "pinnote-city-ripple";
const ISLAND_MASK_LAYER = "pinnote-city-mask-fill";
const ISLAND_SAND_LAYER = "pinnote-city-sand-rim";
const ISLAND_OUTLINE_LAYER = "pinnote-city-ink-outline";
const ISLAND_RIPPLE_LAYER = "pinnote-city-water-ripple";

const BASECAMP_OUTER_SOURCE = "pinnote-basecamp-outer";
const BASECAMP_INNER_SOURCE = "pinnote-basecamp-inner";
const BASECAMP_RINGS_SOURCE = "pinnote-basecamp-rings";
const BASECAMP_OUTER_LAYER = "pinnote-basecamp-outer-fill";
const BASECAMP_INNER_LAYER = "pinnote-basecamp-inner-fill";
const BASECAMP_RINGS_LAYER = "pinnote-basecamp-rings-line";

export interface MultiDayOverlayRoute {
  dayLabel: string;
  color: string;
  spots: Spot[];
}

interface MapViewProps {
  spots: Spot[];
  plannedSpots?: Spot[];
  multiDayRoutes?: MultiDayOverlayRoute[];
  allPlannedSpots?: Spot[];
  multiCityView?: boolean;
  connectedCities?: ConnectedCityNode[];
  onSelectCityFromMap?: (city: string) => void;
  selectedSpotId: string | null;
  activeCourse: Course | null;
  allSpotsById: Record<string, Spot>;
  focusCity: string;
  onSelectSpot: (spot: Spot) => void;
  onBoundsChange?: (bounds: L.LatLngBounds) => void;
  onCenterChange?: (center: LatLngPoint) => void;
  userLocation?: LatLngPoint | null;
  locateRequestKey?: number;
  isLocating?: boolean;
  onRequestLocation?: () => void;
  favoriteIds?: Set<string>;
  visitedIds?: Set<string>;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  basecamp?: CityBasecamp | null;
  basecampPickMode?: boolean;
  basecampStats?: { walk10Spots: number; walk20Spots: number; walk20Saved: number } | null;
  onToggleBasecampPickMode?: () => void;
  onPickBasecamp?: (lat: number, lng: number) => void;
  onClearBasecamp?: () => void;
  isVisible?: boolean;
}

export default function MapView({
  spots,
  plannedSpots = [],
  multiDayRoutes = [],
  allPlannedSpots = [],
  multiCityView = false,
  connectedCities = [],
  onSelectCityFromMap,
  selectedSpotId,
  activeCourse,
  allSpotsById,
  focusCity,
  onSelectSpot,
  onBoundsChange,
  onCenterChange,
  userLocation = null,
  locateRequestKey = 0,
  isLocating = false,
  onRequestLocation,
  favoriteIds,
  visitedIds,
  pickMode = false,
  pickedCoords = null,
  onPickCoords,
  basecamp = null,
  basecampPickMode = false,
  basecampStats = null,
  onToggleBasecampPickMode,
  onPickBasecamp,
  onClearBasecamp,
  isVisible = true,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const basecampMarkerRef = useRef<maplibregl.Marker | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [styleRevision, setStyleRevision] = useState(0);
  const [mapZoom, setMapZoom] = useState<number>(13);
  const [remountKey, setRemountKey] = useState(0);

  const spotsRef = useRef<Spot[]>(spots);
  spotsRef.current = spots;
  const onBoundsChangeRef = useRef(onBoundsChange);
  onBoundsChangeRef.current = onBoundsChange;
  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;
  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;
  const onPickCoordsRef = useRef(onPickCoords);
  onPickCoordsRef.current = onPickCoords;
  const basecampPickModeRef = useRef(basecampPickMode);
  basecampPickModeRef.current = basecampPickMode;
  const onPickBasecampRef = useRef(onPickBasecamp);
  onPickBasecampRef.current = onPickBasecamp;
  const focusCityRef = useRef(focusCity);
  focusCityRef.current = focusCity;

  const allSpotsByIdRef = useRef(allSpotsById);
  allSpotsByIdRef.current = allSpotsById;

  const focusCityAllSpotsKey = (() => {
    let count = 0;
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const s of Object.values(allSpotsById)) {
      if (s.city !== focusCity) continue;
      count += 1;
      if (s.lng < minLng) minLng = s.lng;
      if (s.lng > maxLng) maxLng = s.lng;
      if (s.lat < minLat) minLat = s.lat;
      if (s.lat > maxLat) maxLat = s.lat;
    }
    return count > 0
      ? `${focusCity}:${count}:${minLng.toFixed(3)}:${maxLng.toFixed(3)}:${minLat.toFixed(3)}:${maxLat.toFixed(3)}`
      : `${focusCity}:0`;
  })();

  // Initialize MapLibre GL map once with the unified pastel game map style
  // (auto-recovers cleanly if Chrome evicts the WebGL context)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    let contextLostTimer: number | null = null;
    let canvasEl: HTMLCanvasElement | null = null;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (contextLostTimer !== null) window.clearTimeout(contextLostTimer);
      contextLostTimer = window.setTimeout(() => {
        if (!cancelled) {
          setRemountKey((k) => k + 1);
        }
      }, 600);
    };

    const handleContextRestored = () => {
      if (contextLostTimer !== null) {
        window.clearTimeout(contextLostTimer);
        contextLostTimer = null;
      }
      if (!cancelled && mapRef.current) {
        mapRef.current.resize();
        mapRef.current.triggerRepaint();
        setStyleRevision((r) => r + 1);
      }
    };

    const init = async () => {
      let initialStyle: maplibregl.StyleSpecification;
      try {
        initialStyle = await getNookMapStyle();
      } catch {
        // Retry once after short delay on transient style fetch failure
        await new Promise((r) => setTimeout(r, 800));
        if (cancelled) return;
        initialStyle = await getNookMapStyle();
      }
      if (cancelled || !containerRef.current) return;

      maplibregl.setWorkerUrl("/maplibre-gl-worker.js");
      const workerCount =
        typeof navigator !== "undefined" && navigator.hardwareConcurrency
          ? Math.max(2, Math.min(4, Math.floor(navigator.hardwareConcurrency / 2)))
          : 2;
      maplibregl.setWorkerCount(workerCount);

      // Compute exact target city bounds upfront so MapLibre downloads ONLY the right zoom tiles on frame 1
      const initialCity = focusCityRef.current;
      const initialOutline = CITY_OUTLINES[initialCity];
      let initialBounds: maplibregl.LngLatBoundsLike | undefined;
      if (initialOutline && initialOutline.length >= 3) {
        const b = new maplibregl.LngLatBounds();
        for (const pt of initialOutline) b.extend(pt);
        initialBounds = b;
      } else if (CITY_BOUNDS[initialCity]) {
        initialBounds = CITY_BOUNDS[initialCity].bounds;
      }

      const initialPreset = CITY_COORDS[initialCity];
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: initialStyle,
        ...(initialBounds
          ? {
              bounds: initialBounds,
              fitBoundsOptions: { padding: { top: 68, bottom: 32, left: 32, right: 32 } },
            }
          : {
              center: initialPreset ? [initialPreset.lng, initialPreset.lat] : [-0.125, 51.5115],
              zoom: initialPreset?.zoom ?? 12,
            }),
        pitch: 0,
        bearing: 0,
        fadeDuration: 0,
        maxTileCacheSize: 150,
        pitchWithRotate: false,
        dragRotate: false,
      });

      canvasEl = map.getCanvas();
      canvasEl.addEventListener("webglcontextlost", handleContextLost, false);
      canvasEl.addEventListener("webglcontextrestored", handleContextRestored, false);

      map.addControl(
        new maplibregl.NavigationControl({ showCompass: false }),
        "bottom-right"
      );

      const reportViewport = () => {
        const b = map.getBounds();
        const sw = b.getSouthWest();
        const ne = b.getNorthEast();
        onBoundsChangeRef.current?.(L.latLngBounds([sw.lat, sw.lng], [ne.lat, ne.lng]));
        const c = map.getCenter();
        onCenterChangeRef.current?.({ lat: c.lat, lng: c.lng });
      };

      let readySignaled = false;
      const markReady = () => {
        if (!readySignaled) {
          readySignaled = true;
          setMapZoom(Math.round(map.getZoom()));
          setMapReady(true);
          reportViewport();
        }
        setStyleRevision((r) => r + 1);
      };

      // Ready immediately on style.load (don't block island border & pins waiting for slowest remote tiles)
      map.on("style.load", markReady);
      map.on("load", markReady);

      map.on("zoomend", () => {
        setMapZoom(Math.round(map.getZoom()));
      });

      map.on("moveend", reportViewport);

      map.on("click", (e) => {
        if (pickModeRef.current && onPickCoordsRef.current) {
          onPickCoordsRef.current(
            Number(e.lngLat.lat.toFixed(5)),
            Number(e.lngLat.lng.toFixed(5))
          );
          return;
        }
        if (basecampPickModeRef.current && onPickBasecampRef.current) {
          onPickBasecampRef.current(
            Number(e.lngLat.lat.toFixed(5)),
            Number(e.lngLat.lng.toFixed(5))
          );
        }
      });

      mapRef.current = map;
    };

    void init();

    return () => {
      cancelled = true;
      if (contextLostTimer !== null) window.clearTimeout(contextLostTimer);
      if (canvasEl) {
        canvasEl.removeEventListener("webglcontextlost", handleContextLost, false);
        canvasEl.removeEventListener("webglcontextrestored", handleContextRestored, false);
      }
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      pickMarkerRef.current?.remove();
      pickMarkerRef.current = null;
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      basecampMarkerRef.current?.remove();
      basecampMarkerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [remountKey]);

  // Repaint and resize when returning from overlay views or when container resizes (e.g. sidebar collapse)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !isVisible) return;
    const rafId = window.requestAnimationFrame(() => {
      map.resize();
      map.triggerRepaint();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [isVisible, mapReady]);

  useEffect(() => {
    const el = containerRef.current;
    const map = mapRef.current;
    if (!el || !map || !mapReady || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mapReady]);

  // Render simplified game-island border & pastel sea mask around active city (or all connected cities)
  const connectedCitiesKey = connectedCities.map((c) => c.city).join("|");
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const isMulti = multiCityView && connectedCities.length >= 2;
    let mask: GeoJSON.Feature<GeoJSON.Polygon>;
    let border: GeoJSON.Feature<GeoJSON.LineString | GeoJSON.MultiLineString>;
    let ripple: GeoJSON.Feature<GeoJSON.LineString | GeoJSON.MultiLineString>;

    if (isMulti) {
      const built = buildMultiCityIslandsGeoJson(connectedCities.map((c) => c.city));
      mask = built.mask;
      border = built.border;
      ripple = built.ripple;
    } else {
      const citySpots = Object.values(allSpotsByIdRef.current).filter((s) => s.city === focusCity);
      const citySpotPoints: [number, number][] = citySpots.map((s) => [s.lng, s.lat]);
      let bounds: [[number, number], [number, number]];
      const presetBound = CITY_BOUNDS[focusCity];
      if (presetBound) {
        bounds = presetBound.bounds;
      } else {
        if (citySpots.length > 0) {
          const b = new maplibregl.LngLatBounds();
          citySpots.forEach((s) => b.extend([s.lng, s.lat]));
          const sw = b.getSouthWest();
          const ne = b.getNorthEast();
          bounds = [
            [sw.lng - 0.14, sw.lat - 0.1],
            [ne.lng + 0.14, ne.lat + 0.1],
          ];
        } else if (CITY_COORDS[focusCity]) {
          const preset = CITY_COORDS[focusCity];
          bounds = [
            [preset.lng - 0.16, preset.lat - 0.11],
            [preset.lng + 0.16, preset.lat + 0.11],
          ];
        } else {
          return;
        }
      }
      const built = buildCityIslandGeoJson(bounds, focusCity, citySpotPoints);
      mask = built.mask;
      border = built.border;
      ripple = built.ripple;
    }

    // Fast path: update existing GeoJSON sources in-place (works even while vector tiles are still loading!)
    const existingMask = map.getSource(ISLAND_MASK_SOURCE) as maplibregl.GeoJSONSource | undefined;
    const existingBorder = map.getSource(ISLAND_BORDER_SOURCE) as maplibregl.GeoJSONSource | undefined;
    const existingRipple = map.getSource(ISLAND_RIPPLE_SOURCE) as maplibregl.GeoJSONSource | undefined;

    if (existingMask && existingBorder && existingRipple) {
      existingMask.setData(mask);
      existingBorder.setData(border);
      existingRipple.setData(ripple);
      if (map.getLayer(ISLAND_MASK_LAYER)) {
        map.setLayoutProperty(ISLAND_MASK_LAYER, "visibility", isMulti ? "none" : "visible");
      }
      return;
    }

    const applyInitialIslandLayers = () => {
      try {
        [ISLAND_OUTLINE_LAYER, ISLAND_SAND_LAYER, ISLAND_RIPPLE_LAYER, ISLAND_MASK_LAYER].forEach(
          (lid) => {
            if (map.getLayer(lid)) map.removeLayer(lid);
          }
        );
        [ISLAND_MASK_SOURCE, ISLAND_BORDER_SOURCE, ISLAND_RIPPLE_SOURCE].forEach((sid) => {
          if (map.getSource(sid)) map.removeSource(sid);
        });

        map.addSource(ISLAND_MASK_SOURCE, { type: "geojson", data: mask });
        map.addSource(ISLAND_BORDER_SOURCE, { type: "geojson", data: border });
        map.addSource(ISLAND_RIPPLE_SOURCE, { type: "geojson", data: ripple });

        map.addLayer({
          id: ISLAND_MASK_LAYER,
          type: "fill",
          source: ISLAND_MASK_SOURCE,
          layout: { visibility: isMulti ? "none" : "visible" },
          paint: {
            "fill-color": "#b7e5f8",
            "fill-opacity": 1,
          },
        });

        map.addLayer({
          id: ISLAND_RIPPLE_LAYER,
          type: "line",
          source: ISLAND_RIPPLE_SOURCE,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#ffffff",
            "line-width": 2.5,
            "line-opacity": 0.72,
            "line-dasharray": [4, 6],
          },
        });

        map.addLayer({
          id: ISLAND_SAND_LAYER,
          type: "line",
          source: ISLAND_BORDER_SOURCE,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#fde7a8",
            "line-width": ["interpolate", ["linear"], ["zoom"], 5, 6, 10, 10, 14, 14],
            "line-opacity": 0.96,
          },
        });

        map.addLayer({
          id: ISLAND_OUTLINE_LAYER,
          type: "line",
          source: ISLAND_BORDER_SOURCE,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#6b4e3d",
            "line-width": ["interpolate", ["linear"], ["zoom"], 5, 2.2, 10, 3],
            "line-opacity": 0.85,
          },
        });
      } catch {
        // Style not yet ready; retry on styledata
      }
    };

    if (map.isStyleLoaded()) {
      applyInitialIslandLayers();
    } else {
      map.once("styledata", applyInitialIslandLayers);
    }
  }, [focusCity, multiCityView, connectedCitiesKey, mapReady, styleRevision, focusCityAllSpotsKey]);

  // Render pastel 10-min (800m) and 20-min (1.6km) walk-radius rings around pinned hotel/station basecamp
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const canvas = map.getCanvas();
    if (canvas) {
      canvas.style.cursor = basecampPickMode || pickMode ? "crosshair" : "";
    }

    if (basecampMarkerRef.current) {
      basecampMarkerRef.current.remove();
      basecampMarkerRef.current = null;
    }

    const emptyFc: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

    if (!basecamp || pickMode || multiCityView) {
      const sOuter = map.getSource(BASECAMP_OUTER_SOURCE) as maplibregl.GeoJSONSource | undefined;
      const sInner = map.getSource(BASECAMP_INNER_SOURCE) as maplibregl.GeoJSONSource | undefined;
      const sRings = map.getSource(BASECAMP_RINGS_SOURCE) as maplibregl.GeoJSONSource | undefined;
      sOuter?.setData(emptyFc);
      sInner?.setData(emptyFc);
      sRings?.setData(emptyFc);
      return;
    }

    const built = buildWalkRadiusGeoJson(basecamp);
    const applyBasecampLayers = () => {
      const sOuter = map.getSource(BASECAMP_OUTER_SOURCE) as maplibregl.GeoJSONSource | undefined;
      const sInner = map.getSource(BASECAMP_INNER_SOURCE) as maplibregl.GeoJSONSource | undefined;
      const sRings = map.getSource(BASECAMP_RINGS_SOURCE) as maplibregl.GeoJSONSource | undefined;
      if (sOuter && sInner && sRings) {
        sOuter.setData(built.outerFill);
        sInner.setData(built.innerFill);
        sRings.setData(built.rings);
        return;
      }
      try {
        map.addSource(BASECAMP_OUTER_SOURCE, { type: "geojson", data: built.outerFill });
        map.addSource(BASECAMP_INNER_SOURCE, { type: "geojson", data: built.innerFill });
        map.addSource(BASECAMP_RINGS_SOURCE, { type: "geojson", data: built.rings });

        const beforeId = map.getLayer(ISLAND_MASK_LAYER) ? ISLAND_MASK_LAYER : undefined;
        map.addLayer(
          {
            id: BASECAMP_OUTER_LAYER,
            type: "fill",
            source: BASECAMP_OUTER_SOURCE,
            paint: { "fill-color": "#818cf8", "fill-opacity": 0.1 },
          },
          beforeId
        );
        map.addLayer(
          {
            id: BASECAMP_INNER_LAYER,
            type: "fill",
            source: BASECAMP_INNER_SOURCE,
            paint: { "fill-color": "#6366f1", "fill-opacity": 0.14 },
          },
          beforeId
        );
        map.addLayer(
          {
            id: BASECAMP_RINGS_LAYER,
            type: "line",
            source: BASECAMP_RINGS_SOURCE,
            paint: {
              "line-color": "#4f46e5",
              "line-width": 2,
              "line-opacity": 0.72,
              "line-dasharray": [4, 3],
            },
          },
          beforeId
        );
      } catch {
        // retry on styledata if needed
      }
    };

    if (map.getSource(BASECAMP_RINGS_SOURCE) || map.isStyleLoaded()) {
      applyBasecampLayers();
    } else {
      map.once("styledata", applyBasecampLayers);
    }

    const wrapper = document.createElement("div");
    wrapper.className = "pin-wrapper relative";
    wrapper.style.zIndex = "650";
    wrapper.innerHTML = `<div style="display:flex;align-items:center;gap:4px;background:#4f46e5;color:#fff;border:2.5px solid #fffcf5;border-radius:9999px;padding:3px 9px;font-size:11px;font-weight:900;white-space:nowrap;box-shadow:0 4px 10px rgba(79,70,229,0.35);"><span>🏨</span><span>${basecamp.label}</span></div>`;
    basecampMarkerRef.current = new maplibregl.Marker({ element: wrapper, anchor: "center" })
      .setLngLat([basecamp.lng, basecamp.lat])
      .addTo(map);
  }, [basecamp, basecampPickMode, pickMode, multiCityView, mapReady, styleRevision]);

  // Render blue pulsing dot for user's current geolocation
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (userLocation && !pickMode) {
      const el = document.createElement("div");
      el.className = "pin-wrapper relative";
      el.innerHTML = `<div class="user-location-dot"></div><div class="spot-hover-tooltip">내 위치</div>`;
      userMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    }
  }, [userLocation, pickMode, mapReady]);

  // Fly to user's geolocation when explicitly requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !userLocation || !locateRequestKey || pickMode) return;
    map.flyTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: Math.max(map.getZoom(), 14),
      duration: 800,
    });
  }, [locateRequestKey, userLocation, pickMode, mapReady]);

  // Render picked marker in pickMode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }

    if (pickMode && pickedCoords) {
      const el = document.createElement("div");
      el.className = "nook-pin-marker active";
      el.style.width = "34px";
      el.style.height = "34px";
      el.style.background = "#5a4236";
      el.style.fontSize = "15px";
      el.textContent = "📍";
      pickMarkerRef.current = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([pickedCoords.lng, pickedCoords.lat])
        .addTo(map);
      map.flyTo({
        center: [pickedCoords.lng, pickedCoords.lat],
        zoom: Math.max(map.getZoom(), 13),
        duration: 600,
      });
    }
  }, [pickMode, pickedCoords, mapReady]);

  // Render Chiikawa kawaii sticker pins, cream cluster pills, spiderfy, and active course route
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (map.isStyleLoaded()) {
      if (map.getLayer(ROUTE_LAYER_ID)) map.removeLayer(ROUTE_LAYER_ID);
      if (map.getSource(ROUTE_SOURCE_ID)) map.removeSource(ROUTE_SOURCE_ID);
      if (map.getLayer(PLANNED_ROUTE_LINE_ID)) map.removeLayer(PLANNED_ROUTE_LINE_ID);
      if (map.getLayer(PLANNED_ROUTE_HALO_ID)) map.removeLayer(PLANNED_ROUTE_HALO_ID);
      if (map.getSource(PLANNED_ROUTE_SOURCE_ID)) map.removeSource(PLANNED_ROUTE_SOURCE_ID);
      if (map.getLayer("pinnote-multiday-route-line")) map.removeLayer("pinnote-multiday-route-line");
      if (map.getLayer("pinnote-multiday-route-halo")) map.removeLayer("pinnote-multiday-route-halo");
      if (map.getSource("pinnote-multiday-route")) map.removeSource("pinnote-multiday-route");
      if (map.getLayer(MULTI_CITY_ARC_LINE_ID)) map.removeLayer(MULTI_CITY_ARC_LINE_ID);
      if (map.getLayer(MULTI_CITY_ARC_HALO_ID)) map.removeLayer(MULTI_CITY_ARC_HALO_ID);
      if (map.getSource(MULTI_CITY_ARC_SOURCE_ID)) map.removeSource(MULTI_CITY_ARC_SOURCE_ID);
    }

    // Multi-city connected island overview mode: draw curved arcs + city island labels + planned pins across all connected cities
    if (multiCityView && connectedCities.length >= 2 && !activeCourse && !pickMode) {
      const arcFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [];

      const getCityAnchor = (city: string): [number, number] | null => {
        const ring = CITY_OUTLINES[city];
        if (ring && ring.length >= 4) {
          const n = ring.length - 1;
          let sumLng = 0;
          let sumLat = 0;
          for (let i = 0; i < n; i++) {
            sumLng += ring[i][0];
            sumLat += ring[i][1];
          }
          return [sumLng / n, sumLat / n];
        }
        const c = CITY_COORDS[city];
        return c ? [c.lng, c.lat] : null;
      };

      for (let i = 0; i < connectedCities.length - 1; i++) {
        const nodeA = connectedCities[i];
        const nodeB = connectedCities[i + 1];
        const anchorA = getCityAnchor(nodeA.city);
        const anchorB = getCityAnchor(nodeB.city);
        if (!anchorA || !anchorB) continue;

        const { coords, midpoint } = buildCurvedArc(anchorA, anchorB);
        arcFeatures.push({
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: coords },
        });

        const rawKm = haversineMeters(
          { lng: anchorA[0], lat: anchorA[1] },
          { lng: anchorB[0], lat: anchorB[1] }
        ) / 1000;
        const mode: TransportMode =
          nodeA.transportToNext ?? (rawKm > 900 ? "flight" : "train");
        const meta = TRANSPORT_META[mode];
        const travel = estimateInterCityTravel(
          { lng: anchorA[0], lat: anchorA[1] },
          { lng: anchorB[0], lat: anchorB[1] },
          meta.speedKmh,
          mode === "flight"
        );

        const ptA = map.project(anchorA);
        const ptB = map.project(anchorB);
        const pxDist = Math.hypot(ptB.x - ptA.x, ptB.y - ptA.y);
        if (pxDist >= 95) {
          const arcWrapper = document.createElement("div");
          arcWrapper.style.zIndex = "150";
          const badge = document.createElement("div");
          badge.style.cssText =
            "pointer-events:none;background:#fffcf5;color:#5a4236;border:2px solid #f43f5e;border-radius:9999px;padding:2.5px 9px;font-size:11px;font-weight:800;white-space:nowrap;box-shadow:0 3px 8px rgba(90,66,54,0.18);";
          badge.textContent = `${meta.emoji} ${travel.label}`;
          arcWrapper.appendChild(badge);
          const arcMarker = new maplibregl.Marker({ element: arcWrapper, anchor: "center" })
            .setLngLat(midpoint)
            .addTo(map);
          markersRef.current.push(arcMarker);
        }
      }

      if (arcFeatures.length > 0 && map.isStyleLoaded()) {
        map.addSource(MULTI_CITY_ARC_SOURCE_ID, {
          type: "geojson",
          data: { type: "FeatureCollection", features: arcFeatures },
        });
        map.addLayer({
          id: MULTI_CITY_ARC_HALO_ID,
          type: "line",
          source: MULTI_CITY_ARC_SOURCE_ID,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#fffcf5",
            "line-width": 7,
            "line-opacity": 0.92,
          },
        });
        map.addLayer({
          id: MULTI_CITY_ARC_LINE_ID,
          type: "line",
          source: MULTI_CITY_ARC_SOURCE_ID,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#f43f5e",
            "line-width": 3.5,
            "line-opacity": 0.95,
            "line-dasharray": [2.5, 2],
          },
        });
      }

      // Render clickable city island nodes (never touch root wrapper's transform so MapLibre keeps exact geo position!)
      const placedLabels: { x: number; y: number }[] = [];
      connectedCities.forEach((node, idx) => {
        const anchor = getCityAnchor(node.city);
        if (!anchor) return;
        const flag = COUNTRY_FLAGS[node.country] ?? "📍";
        const dayText = node.dayLabels.length > 0 ? node.dayLabels.join("·") : `Step ${idx + 1}`;

        // Avoid stacked label overlap when nearby cities (e.g. London/Edinburgh/Paris) appear in a global zoom
        const proj = map.project(anchor);
        let offsetY = -14;
        for (const prev of placedLabels) {
          if (Math.abs(prev.x - proj.x) < 110 && Math.abs(prev.y - (proj.y + offsetY)) < 30) {
            offsetY -= 32;
          }
        }
        placedLabels.push({ x: proj.x, y: proj.y + offsetY });

        const wrapper = document.createElement("div");
        wrapper.style.zIndex = String(300 + idx);

        const container = document.createElement("div");
        container.style.cssText =
          "display:flex;flex-direction:column;align-items:center;pointer-events:auto;";

        const pill = document.createElement("button");
        pill.type = "button";
        pill.style.cssText =
          `cursor:pointer;display:inline-flex;align-items:center;gap:5px;background:#fffcf5;color:#5a4236;border:2.5px solid #6b4e3d;border-radius:9999px;padding:3.5px 10px;font-size:11.5px;font-weight:900;white-space:nowrap;box-shadow:0 4px 10px rgba(90,66,54,0.22);transform:translateY(${offsetY}px);transition:background 0.15s ease;`;
        pill.innerHTML = `<span style="background:#f43f5e;color:#fff;border-radius:9999px;padding:1px 6px;font-size:10px;">${dayText}</span><span>${flag} ${node.city}</span>${node.spotCount > 0 ? `<span style="color:#f43f5e;font-size:11px;">(${node.spotCount})</span>` : ""}`;
        pill.addEventListener("mouseenter", () => {
          pill.style.background = "#fff2f6";
        });
        pill.addEventListener("mouseleave", () => {
          pill.style.background = "#fffcf5";
        });
        pill.addEventListener("click", (e) => {
          e.stopPropagation();
          onSelectCityFromMap?.(node.city);
        });

        const anchorDot = document.createElement("div");
        anchorDot.style.cssText =
          "width:14px;height:14px;border-radius:9999px;background:#f43f5e;border:3px solid #fffcf5;box-shadow:0 2px 6px rgba(90,66,54,0.35);cursor:pointer;";
        anchorDot.addEventListener("click", (e) => {
          e.stopPropagation();
          onSelectCityFromMap?.(node.city);
        });

        container.appendChild(pill);
        container.appendChild(anchorDot);
        wrapper.appendChild(container);

        const cityMarker = new maplibregl.Marker({ element: wrapper, anchor: "bottom" })
          .setLngLat(anchor)
          .addTo(map);
        markersRef.current.push(cityMarker);
      });

      // Render compact dots for all planned spots when zoomed in enough to distinguish them
      if (mapZoom >= 6) {
        allPlannedSpots.forEach((sp) => {
          const dotWrapper = document.createElement("div");
          dotWrapper.style.zIndex = "200";
          const dot = document.createElement("div");
          dot.style.cssText =
            "width:9px;height:9px;border-radius:9999px;background:#f43f5e;border:2px solid #fffcf5;box-shadow:0 1px 4px rgba(90,66,54,0.35);cursor:pointer;";
          dot.title = `${sp.title} (${sp.city})`;
          dot.addEventListener("click", (e) => {
            e.stopPropagation();
            onSelectSpot(sp);
          });
          dotWrapper.appendChild(dot);
          const m = new maplibregl.Marker({ element: dotWrapper, anchor: "center" })
            .setLngLat([sp.lng, sp.lat])
            .addTo(map);
          markersRef.current.push(m);
        });
      }
      return;
    }

    const courseOrderMap = new Map<string, number>();
    const courseSpots: Spot[] = [];
    if (activeCourse) {
      activeCourse.spotIds.forEach((id, idx) => {
        const s = allSpotsById[id];
        if (s) {
          courseOrderMap.set(id, idx + 1);
          courseSpots.push(s);
        }
      });
    }

    const plannedOrderMap = new Map<string, number>();
    const multiDayPinMeta = new Map<string, { badge: string; color: string }>();
    const hasMultiDayOverlay = !activeCourse && !pickMode && multiDayRoutes.length > 0;
    if (hasMultiDayOverlay) {
      multiDayRoutes.forEach((route, dIdx) => {
        const dayNum = route.dayLabel.match(/\d+/)?.[0] ?? String(dIdx + 1);
        route.spots.forEach((s, sIdx) => {
          if (!multiDayPinMeta.has(s.id)) {
            multiDayPinMeta.set(s.id, {
              badge: `D${dayNum}·${sIdx + 1}`,
              color: route.color,
            });
          }
        });
      });
    } else if (!activeCourse && !pickMode) {
      plannedSpots.forEach((s, idx) => {
        plannedOrderMap.set(s.id, idx + 1);
      });
    }

    const displaySpots = activeCourse ? courseSpots : spots;

    if (hasMultiDayOverlay && map.isStyleLoaded()) {
      const features: GeoJSON.Feature<GeoJSON.LineString>[] = [];
      for (const route of multiDayRoutes) {
        if (route.spots.length < 2) continue;
        features.push({
          type: "Feature",
          properties: { color: route.color },
          geometry: {
            type: "LineString",
            coordinates: route.spots.map((s) => [s.lng, s.lat] as [number, number]),
          },
        });
      }
      if (features.length > 0) {
        map.addSource("pinnote-multiday-route", {
          type: "geojson",
          data: { type: "FeatureCollection", features },
        });
        map.addLayer({
          id: "pinnote-multiday-route-halo",
          type: "line",
          source: "pinnote-multiday-route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#fffcf5", "line-width": 7, "line-opacity": 0.92 },
        });
        map.addLayer({
          id: "pinnote-multiday-route-line",
          type: "line",
          source: "pinnote-multiday-route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["get", "color"],
            "line-width": 3.5,
            "line-opacity": 0.92,
            "line-dasharray": [2.2, 1.8],
          },
        });
      }
    }

    if (activeCourse && courseSpots.length >= 2 && map.isStyleLoaded()) {
      const coords = courseSpots.map((s) => [s.lng, s.lat] as [number, number]);
      map.addSource(ROUTE_SOURCE_ID, {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: coords,
          },
        },
      });
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": "#6b4e3d",
          "line-width": 4,
          "line-opacity": 0.84,
          "line-dasharray": [2, 2],
        },
      });

      const bounds = new maplibregl.LngLatBounds();
      coords.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, { padding: 70, maxZoom: 15, duration: 700 });
    } else if (!activeCourse && !pickMode && !hasMultiDayOverlay && plannedSpots.length >= 2 && map.isStyleLoaded()) {
      const coords = plannedSpots.map((s) => [s.lng, s.lat] as [number, number]);
      map.addSource(PLANNED_ROUTE_SOURCE_ID, {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: coords,
          },
        },
      });
      map.addLayer({
        id: PLANNED_ROUTE_HALO_ID,
        type: "line",
        source: PLANNED_ROUTE_SOURCE_ID,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#fffcf5",
          "line-width": 6.5,
          "line-opacity": 0.92,
        },
      });
      map.addLayer({
        id: PLANNED_ROUTE_LINE_ID,
        type: "line",
        source: PLANNED_ROUTE_SOURCE_ID,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#f43f5e",
          "line-width": 3.5,
          "line-opacity": 0.9,
          "line-dasharray": [2.2, 1.8],
        },
      });

      // Render subtle midpoint badges showing district transition or walk time
      for (let i = 0; i < plannedSpots.length - 1; i++) {
        const a = plannedSpots[i];
        const b = plannedSpots[i + 1];
        const ptA = map.project([a.lng, a.lat]);
        const ptB = map.project([b.lng, b.lat]);
        const pxDist = Math.hypot(ptB.x - ptA.x, ptB.y - ptA.y);
        if (pxDist < 62) continue;

        const distA = (a.district || "").split("·")[0].trim();
        const distB = (b.district || "").split("·")[0].trim();
        const walkMin = estimateWalkMinutes(haversineMeters(a, b));
        const label =
          distA && distB && distA !== distB
            ? `${distA}→${distB} · ${walkMin}분`
            : `🚶 ${walkMin}분`;

        const pill = document.createElement("div");
        pill.style.cssText =
          "pointer-events:none;background:#fffcf5;color:#5a4236;border:1.5px solid #f43f5e;border-radius:9999px;padding:1.5px 7px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 6px rgba(90,66,54,0.18);";
        pill.textContent = label;

        const midMarker = new maplibregl.Marker({ element: pill, anchor: "center" })
          .setLngLat([(a.lng + b.lng) / 2, (a.lat + b.lat) / 2])
          .addTo(map);
        markersRef.current.push(midMarker);
      }
    }

    const renderSinglePin = (spot: Spot, overrideLngLat?: [number, number]) => {
      const isSelected = spot.id === selectedSpotId;
      const isFav = favoriteIds?.has(spot.id) ?? false;
      const isVisited = visitedIds?.has(spot.id) ?? false;
      const orderNum = courseOrderMap.get(spot.id);
      const plannedNum = plannedOrderMap.get(spot.id);
      const multiMeta = multiDayPinMeta.get(spot.id);
      const size = isSelected ? 40 : orderNum ? 34 : mapZoom >= 16 ? 34 : 30;

      const isTop10 = Boolean(spot.cityRank && spot.cityRank <= 10);
      const wrapper = document.createElement("div");
      wrapper.className = "pin-wrapper relative";
      wrapper.style.zIndex = String(
        isSelected
          ? 1000
          : orderNum
            ? 500
            : multiMeta || plannedNum
              ? 450
              : isFav
                ? 300
                : isTop10
                  ? 120
                  : 10
      );

      if (!orderNum) {
        const spriteKey = getLondonSpriteKey(spot);
        const spriteMeta = LONDON_SPRITE_META[spriteKey];
        const baseW = isSelected ? 52 : mapZoom >= 17 ? 42 : mapZoom >= 15 ? 38 : 34;
        const imgW = Math.round(baseW * spriteMeta.widthScale);

        const pinEl = document.createElement("div");
        pinEl.className = `kawaii-sticker-pin ${isSelected ? "active" : ""}`;
        pinEl.innerHTML = `<img src="${spriteMeta.src}" alt="" class="kawaii-sticker-img" style="width:${imgW}px;height:auto;${isVisited && !isSelected ? "opacity:0.75;" : ""}" />`;

        if (multiMeta) {
          const dayBadge = document.createElement("span");
          dayBadge.style.cssText =
            `position:absolute;top:-6px;left:-6px;padding:0 5px;height:18px;border-radius:9999px;background:${multiMeta.color};color:#fff;font-size:9.5px;font-weight:900;display:flex;align-items:center;justify-content:center;border:1.5px solid #fffcf5;box-shadow:0 2px 4px rgba(90,66,54,0.3);white-space:nowrap;`;
          dayBadge.textContent = multiMeta.badge;
          pinEl.appendChild(dayBadge);
        } else if (plannedNum) {
          const numBadge = document.createElement("span");
          numBadge.style.cssText =
            "position:absolute;top:-4px;left:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:9999px;background:#f43f5e;color:#fff;font-size:10px;font-weight:900;display:flex;align-items:center;justify-content:center;border:1.5px solid #fffcf5;box-shadow:0 2px 4px rgba(90,66,54,0.28);";
          numBadge.textContent = String(plannedNum);
          pinEl.appendChild(numBadge);
        }

        if (isVisited) {
          const check = document.createElement("span");
          check.style.cssText =
            "position:absolute;bottom:-2px;right:-2px;width:15px;height:15px;border-radius:9999px;background:#4ade80;color:#fff;font-size:9px;font-weight:900;display:flex;align-items:center;justify-content:center;border:1.5px solid #5a4236;";
          check.textContent = "✓";
          pinEl.appendChild(check);
        }

        if (isFav) {
          const fav = document.createElement("span");
          fav.style.cssText =
            "position:absolute;top:-2px;right:-2px;width:15px;height:15px;border-radius:9999px;background:#f472b6;color:#fff;font-size:8px;display:flex;align-items:center;justify-content:center;border:1.5px solid #5a4236;";
          fav.textContent = "♥";
          pinEl.appendChild(fav);
        }
        wrapper.appendChild(pinEl);
      } else {
        const pinEl = document.createElement("div");
        pinEl.className = `nook-pin-marker ${isSelected ? "active" : ""}`;
        pinEl.style.width = `${size}px`;
        pinEl.style.height = `${size}px`;
        pinEl.style.background = "#5a4236";
        pinEl.style.fontSize = "13px";
        pinEl.textContent = `${orderNum}`;
        wrapper.appendChild(pinEl);
      }

      const tooltip = document.createElement("div");
      tooltip.className = "spot-hover-tooltip";
      const rankPrefix = !orderNum && isTop10 ? `🏆#${spot.cityRank} ` : "";
      tooltip.textContent = `${orderNum ? `${orderNum}. ` : rankPrefix}${isVisited ? "✓ " : ""}${spot.title} · ${spot.district || spot.city}`;

      wrapper.appendChild(tooltip);
      wrapper.addEventListener("click", (e) => {
        e.stopPropagation();
        if (basecampPickModeRef.current && onPickBasecampRef.current) {
          onPickBasecampRef.current(
            Number(spot.lat.toFixed(5)),
            Number(spot.lng.toFixed(5))
          );
          return;
        }
        if (!pickModeRef.current) {
          onSelectSpot(spot);
        }
      });

      const pos: [number, number] = overrideLngLat ?? [spot.lng, spot.lat];
      const marker = new maplibregl.Marker({
        element: wrapper,
        anchor: "center",
      })
        .setLngLat(pos)
        .addTo(map);
      markersRef.current.push(marker);
    };

    const shouldCluster = !activeCourse && !pickMode && displaySpots.length > 1;

    if (!shouldCluster) {
      displaySpots.forEach((s) => renderSinglePin(s));
    } else {
      const CLUSTER_RADIUS =
        mapZoom <= 10
          ? 56
          : mapZoom <= 12
            ? 62
            : mapZoom <= 13
              ? 56
              : mapZoom <= 15
                ? 46
                : mapZoom <= 17
                  ? 34
                  : 24;

      const clusters: { x: number; y: number; spots: Spot[] }[] = [];

      for (const spot of displaySpots) {
        if (spot.id === selectedSpotId || plannedOrderMap.has(spot.id) || multiDayPinMeta.has(spot.id)) {
          renderSinglePin(spot);
          continue;
        }
        const pt = map.project([spot.lng, spot.lat]);
        let matched = null;
        for (const c of clusters) {
          const dx = c.x - pt.x;
          const dy = c.y - pt.y;
          if (dx * dx + dy * dy <= CLUSTER_RADIUS * CLUSTER_RADIUS) {
            matched = c;
            break;
          }
        }
        if (matched) {
          matched.spots.push(spot);
          const n = matched.spots.length;
          matched.x = (matched.x * (n - 1) + pt.x) / n;
          matched.y = (matched.y * (n - 1) + pt.y) / n;
        } else {
          clusters.push({ x: pt.x, y: pt.y, spots: [spot] });
        }
      }

      // Assign unique district labels to largest clusters first so duplicate labels (e.g. "리치몬드 5" x2)
      // or repetitive city-name pills (e.g. "케임브리지 N" x55) never clutter the island
      const clustersBySizeDesc = [...clusters].sort((a, b) => b.spots.length - a.spots.length);
      const usedDistrictLabels = new Set<string>();
      const clusterLabelMap = new Map<typeof clusters[number], string>();
      for (const cluster of clustersBySizeDesc) {
        if (cluster.spots.length <= 1 || mapZoom > 13) continue;
        if (mapZoom <= 6) {
          const cityName = cluster.spots[0].city;
          if (cityName && !usedDistrictLabels.has(cityName)) {
            usedDistrictLabels.add(cityName);
            clusterLabelMap.set(cluster, cityName);
          }
          continue;
        }
        // Pick the most frequent normalized explicit district inside this cluster (skipping generic city name)
        const distCounts = new Map<string, number>();
        for (const sp of cluster.spots) {
          const d = normalizeDistrictName(sp.district);
          if (d && d !== sp.city) {
            distCounts.set(d, (distCounts.get(d) || 0) + 1);
          }
        }
        let bestDistrict = "";
        let bestCount = 0;
        for (const [d, c] of distCounts.entries()) {
          if (c > bestCount) {
            bestCount = c;
            bestDistrict = d;
          }
        }
        if (bestDistrict && !usedDistrictLabels.has(bestDistrict)) {
          usedDistrictLabels.add(bestDistrict);
          clusterLabelMap.set(cluster, bestDistrict);
        }
      }

      // Sort ascending so larger clusters render on top (higher z-index)
      clusters.sort((a, b) => a.spots.length - b.spots.length);

      for (const cluster of clusters) {
        if (cluster.spots.length === 1) {
          renderSinglePin(cluster.spots[0]);
          continue;
        }

        if (mapZoom >= 18 && cluster.spots.length <= 8) {
          const count = cluster.spots.length;
          const ringPx = count <= 4 ? 24 : 30;
          cluster.spots.forEach((sp, idx) => {
            const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
            const ll = map.unproject([
              cluster.x + Math.cos(angle) * ringPx,
              cluster.y + Math.sin(angle) * ringPx,
            ]);
            renderSinglePin(sp, [ll.lng, ll.lat]);
          });
          continue;
        }

        const count = cluster.spots.length;
        const avgLat = cluster.spots.reduce((sum, s) => sum + s.lat, 0) / count;
        const avgLng = cluster.spots.reduce((sum, s) => sum + s.lng, 0) / count;

        const wrapper = document.createElement("div");
        wrapper.className = "pin-wrapper relative";
        wrapper.style.zIndex = "200";

        const repKey = getLondonSpriteKey(cluster.spots[0]);
        const repMeta = LONDON_SPRITE_META[repKey];
        const districtLabel = clusterLabelMap.get(cluster) ?? "";

        const cEl = document.createElement("div");
        cEl.className = "atlas-cluster-pin";
        cEl.innerHTML = `<img src="${repMeta.src}" alt="" class="kawaii-sticker-img" style="width:20px;height:20px;" /><span class="atlas-cluster-badge">${districtLabel ? `${districtLabel} ` : ""}${count}</span>`;
        wrapper.appendChild(cEl);

        const tooltip = document.createElement("div");
        tooltip.className = "spot-hover-tooltip";
        tooltip.textContent = `${count}개 스팟 (클릭해서 확대)`;
        wrapper.appendChild(tooltip);

        wrapper.addEventListener("click", (e) => {
          e.stopPropagation();
          if (basecampPickModeRef.current && onPickBasecampRef.current) {
            onPickBasecampRef.current(
              Number(avgLat.toFixed(5)),
              Number(avgLng.toFixed(5))
            );
            return;
          }
          const bounds = new maplibregl.LngLatBounds();
          cluster.spots.forEach((s) => bounds.extend([s.lng, s.lat]));
          if (
            bounds.getNorthEast().lat === bounds.getSouthWest().lat &&
            bounds.getNorthEast().lng === bounds.getSouthWest().lng
          ) {
            map.flyTo({
              center: [avgLng, avgLat],
              zoom: Math.min(map.getZoom() + 2, 18),
              duration: 550,
            });
          } else {
            map.fitBounds(bounds, {
              padding: 70,
              maxZoom: Math.min(Math.max(map.getZoom() + 2, 17), 18),
              duration: 550,
            });
          }
        });

        wrapper.style.zIndex = String(100 + Math.min(cluster.spots.length, 400));
        const marker = new maplibregl.Marker({ element: wrapper, anchor: "center" })
          .setLngLat([avgLng, avgLat])
          .addTo(map);
        markersRef.current.push(marker);
      }
    }

    // Ensure every planned stop always has a visible numbered pin even when filters narrow displaySpots
    if (!activeCourse && !pickMode) {
      const renderedIds = new Set(displaySpots.map((s) => s.id));
      const forceSpots = hasMultiDayOverlay
        ? multiDayRoutes.flatMap((r) => r.spots)
        : plannedSpots;
      for (const ps of forceSpots) {
        if (!renderedIds.has(ps.id)) {
          renderedIds.add(ps.id);
          renderSinglePin(ps);
        }
      }
    }
  }, [
    spots,
    plannedSpots,
    multiDayRoutes,
    allPlannedSpots,
    multiCityView,
    connectedCities,
    onSelectCityFromMap,
    selectedSpotId,
    activeCourse,
    allSpotsById,
    onSelectSpot,
    pickMode,
    mapZoom,
    favoriteIds,
    visitedIds,
    mapReady,
    styleRevision,
  ]);

  // Center & fit selected city island (or all connected city islands in multiCityView)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || activeCourse || pickMode) return;

    if (multiCityView && connectedCities.length >= 2) {
      map.setMaxBounds(null);
      map.setMinZoom(1.5);
      const combined = new maplibregl.LngLatBounds();
      for (const node of connectedCities) {
        const ring = CITY_OUTLINES[node.city];
        if (ring && ring.length >= 3) {
          for (const pt of ring) combined.extend(pt);
        } else if (CITY_COORDS[node.city]) {
          const c = CITY_COORDS[node.city];
          combined.extend([c.lng, c.lat]);
        }
      }
      if (!combined.isEmpty()) {
        map.fitBounds(combined, {
          padding: { top: 72, bottom: 56, left: 56, right: 56 },
          animate: false,
        });
        const fittedZoom = map.getZoom();
        setMapZoom(Math.round(fittedZoom));
        map.setMinZoom(Math.max(1.5, fittedZoom - 0.5));
        const viewBounds = map.getBounds();
        const swLng = Math.min(combined.getSouthWest().lng, viewBounds.getSouthWest().lng);
        const swLat = Math.min(combined.getSouthWest().lat, viewBounds.getSouthWest().lat);
        const neLng = Math.max(combined.getNorthEast().lng, viewBounds.getNorthEast().lng);
        const neLat = Math.max(combined.getNorthEast().lat, viewBounds.getNorthEast().lat);
        const spanLng = Math.max(neLng - swLng, 0.5);
        const spanLat = Math.max(neLat - swLat, 0.5);
        map.setMaxBounds([
          [Math.max(-179, swLng - spanLng * 0.12), Math.max(-84, swLat - spanLat * 0.12)],
          [Math.min(179, neLng + spanLng * 0.12), Math.min(84, neLat + spanLat * 0.12)],
        ]);
      }
      return;
    }

    const outline = CITY_OUTLINES[focusCity];
    const citySpotsForFocus = Object.values(allSpotsByIdRef.current).filter(
      (s) => s.city === focusCity
    );
    const citySpotPointsForFocus: [number, number][] = citySpotsForFocus.map((s) => [s.lng, s.lat]);

    if (outline && outline.length >= 3) {
      map.resize();
      map.setMaxBounds(null);
      map.setMinZoom(4);

      const expandedOutline = expandIslandRingToEncloseSpots(outline, citySpotPointsForFocus);
      const coreBounds = new maplibregl.LngLatBounds();
      for (const pt of outline) coreBounds.extend(pt);
      const expandedBounds = new maplibregl.LngLatBounds();
      for (const pt of expandedOutline) expandedBounds.extend(pt);

      // Fit camera snugly to the recognizable municipal city core (with top room for floating buttons)
      // unless >35% of spots lie outside the core (in which case fit the expanded island).
      const coreSw = coreBounds.getSouthWest();
      const coreNe = coreBounds.getNorthEast();
      const outsideCoreCount = citySpotPointsForFocus.filter(
        ([lng, lat]) =>
          lng < coreSw.lng || lng > coreNe.lng || lat < coreSw.lat || lat > coreNe.lat
      ).length;
      const useExpandedForInitialFit =
        citySpotPointsForFocus.length > 0 &&
        outsideCoreCount / citySpotPointsForFocus.length > 0.35;

      // Compute minZoom from full expanded island so user can always zoom out to see suburban spots too
      map.fitBounds(expandedBounds, {
        padding: { top: 68, bottom: 28, left: 28, right: 28 },
        animate: false,
      });
      const minAllowedZoom = map.getZoom();
      const fullViewBounds = map.getBounds();

      if (!useExpandedForInitialFit) {
        map.fitBounds(coreBounds, {
          padding: { top: 68, bottom: 32, left: 32, right: 32 },
          animate: false,
        });
      }

      const fittedZoom = map.getZoom();
      setMapZoom(Math.round(fittedZoom));
      map.setMinZoom(Math.min(minAllowedZoom, fittedZoom));

      // Keep maxBounds tight & symmetric around the full expanded island viewport
      const swLng = Math.min(expandedBounds.getSouthWest().lng, fullViewBounds.getSouthWest().lng);
      const swLat = Math.min(expandedBounds.getSouthWest().lat, fullViewBounds.getSouthWest().lat);
      const neLng = Math.max(expandedBounds.getNorthEast().lng, fullViewBounds.getNorthEast().lng);
      const neLat = Math.max(expandedBounds.getNorthEast().lat, fullViewBounds.getNorthEast().lat);
      const spanLng = Math.max(neLng - swLng, 0.05);
      const spanLat = Math.max(neLat - swLat, 0.04);
      map.setMaxBounds([
        [swLng - spanLng * 0.06, swLat - spanLat * 0.06],
        [neLng + spanLng * 0.06, neLat + spanLat * 0.06],
      ]);
      return;
    }

    const cityBound = CITY_BOUNDS[focusCity];
    if (cityBound) {
      map.setMaxBounds(null);
      map.setMinZoom(4);
      map.fitBounds(cityBound.bounds, {
        padding: { top: 68, bottom: 28, left: 28, right: 28 },
        animate: false,
      });
      const fittedZoom = map.getZoom();
      setMapZoom(Math.round(fittedZoom));
      map.setMinZoom(fittedZoom);
      const viewBounds = map.getBounds();
      const spanLng = Math.max(
        viewBounds.getNorthEast().lng - viewBounds.getSouthWest().lng,
        0.05
      );
      const spanLat = Math.max(
        viewBounds.getNorthEast().lat - viewBounds.getSouthWest().lat,
        0.04
      );
      map.setMaxBounds([
        [viewBounds.getSouthWest().lng - spanLng * 0.06, viewBounds.getSouthWest().lat - spanLat * 0.06],
        [viewBounds.getNorthEast().lng + spanLng * 0.06, viewBounds.getNorthEast().lat + spanLat * 0.06],
      ]);
      return;
    }

    const citySpots = spotsRef.current.filter((s) => s.city === focusCity);
    if (citySpots.length > 0) {
      map.setMaxBounds(null);
      map.setMinZoom(8);
      const bounds = new maplibregl.LngLatBounds();
      citySpots.forEach((s) => bounds.extend([s.lng, s.lat]));
      map.fitBounds(bounds, { padding: 70, maxZoom: 14, animate: false });
      const sw = bounds.getSouthWest();
      const ne = bounds.getNorthEast();
      map.setMaxBounds([
        [sw.lng - 0.25, sw.lat - 0.18],
        [ne.lng + 0.25, ne.lat + 0.18],
      ]);
    } else if (CITY_COORDS[focusCity]) {
      const preset = CITY_COORDS[focusCity];
      map.setMaxBounds(null);
      map.setMinZoom(4);
      const defaultBounds: [[number, number], [number, number]] = [
        [preset.lng - 0.16, preset.lat - 0.11],
        [preset.lng + 0.16, preset.lat + 0.11],
      ];
      map.fitBounds(defaultBounds, {
        padding: { top: 68, bottom: 28, left: 28, right: 28 },
        animate: false,
      });
      const fittedZoom = map.getZoom();
      setMapZoom(Math.round(fittedZoom));
      map.setMinZoom(fittedZoom);
      const viewBounds = map.getBounds();
      const spanLng = Math.max(
        viewBounds.getNorthEast().lng - viewBounds.getSouthWest().lng,
        0.05
      );
      const spanLat = Math.max(
        viewBounds.getNorthEast().lat - viewBounds.getSouthWest().lat,
        0.04
      );
      map.setMaxBounds([
        [viewBounds.getSouthWest().lng - spanLng * 0.06, viewBounds.getSouthWest().lat - spanLat * 0.06],
        [viewBounds.getNorthEast().lng + spanLng * 0.06, viewBounds.getNorthEast().lat + spanLat * 0.06],
      ]);
    }
  }, [focusCity, multiCityView, connectedCitiesKey, activeCourse, pickMode, mapReady, focusCityAllSpotsKey]);

  // Fly gently to selected spot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedSpotId || pickMode) return;
    const spot = allSpotsById[selectedSpotId];
    if (spot) {
      map.flyTo({
        center: [spot.lng, spot.lat],
        zoom: Math.max(map.getZoom(), 14),
        duration: 700,
      });
    }
  }, [selectedSpotId, allSpotsById, pickMode, mapReady]);

  return (
    <div className="nook-map-mode relative h-full w-full bg-[#b7e5f8]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Basecamp Pick Mode Instruction Banner */}
      {!pickMode && basecampPickMode && (
        <div className="absolute bottom-24 left-1/2 z-[410] flex -translate-x-1/2 items-center gap-2.5 rounded-full border-2 border-indigo-600 bg-[#fffcf5]/95 px-4 py-2 text-xs font-extrabold text-indigo-950 shadow-lg backdrop-blur md:bottom-5">
          <span>🏨 지도에서 내 숙소나 기준 역 위치를 클릭하세요</span>
          {onToggleBasecampPickMode && (
            <button
              type="button"
              onClick={onToggleBasecampPickMode}
              className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-200"
            >
              취소
            </button>
          )}
        </div>
      )}

      {/* Multi-Day Color Legend Pill when viewing all Days together */}
      {!pickMode && !basecampPickMode && multiDayRoutes.length > 0 && (
        <div
          className={`absolute left-3 z-[410] flex flex-wrap items-center gap-1.5 rounded-2xl border-2 border-[#6b4e3d]/50 bg-[#fffcf5]/95 px-3 py-1.5 text-[11px] font-extrabold text-[#5a4236] shadow-md backdrop-blur ${
            basecamp ? "bottom-36 md:bottom-16" : "bottom-24 md:bottom-4"
          }`}
        >
          <span className="text-[10px] font-black text-[#8c7263]">전체 Day</span>
          {multiDayRoutes.map((r) => (
            <span key={r.dayLabel} className="inline-flex items-center gap-1">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: r.color }}
              />
              <span>
                {r.dayLabel} ({r.spots.length})
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Active Basecamp 10/20-min Walk Radius Summary Pill */}
      {!pickMode && !basecampPickMode && basecamp && basecampStats && (
        <div className="absolute bottom-24 left-3 z-[410] flex flex-wrap items-center gap-1.5 rounded-2xl border-2 border-indigo-500/70 bg-[#fffcf5]/95 px-3 py-1.5 text-[11px] font-extrabold text-[#5a4236] shadow-md backdrop-blur md:bottom-4">
          <span className="text-indigo-700">🏨 숙소 반경</span>
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-800">
            도보 10분 내 {basecampStats.walk10Spots}곳
          </span>
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-800">
            20분 내 {basecampStats.walk20Spots}곳
            {basecampStats.walk20Saved > 0 ? ` (찜·일정 ${basecampStats.walk20Saved})` : ""}
          </span>
          {onToggleBasecampPickMode && (
            <button
              type="button"
              onClick={onToggleBasecampPickMode}
              className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-200"
            >
              변경
            </button>
          )}
          {onClearBasecamp && (
            <button
              type="button"
              onClick={onClearBasecamp}
              aria-label="숙소 반경 지우기"
              className="flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Basecamp Walk-Radius Toggle Button (right above Locate Me) */}
      {!pickMode && onToggleBasecampPickMode && (
        <button
          type="button"
          onClick={onToggleBasecampPickMode}
          title={basecamp ? "숙소 도보 반경 위치 변경" : "숙소 기준 도보 10·20분 반경 표시"}
          aria-label="숙소 도보 반경 표시"
          className={`absolute bottom-36 right-2.5 z-[400] flex h-9 w-9 items-center justify-center rounded-full border-2 shadow-[0_3px_0_rgba(107,78,61,0.16)] transition md:bottom-36 ${
            basecampPickMode || basecamp
              ? "border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700"
              : "border-[#6b4e3d] bg-[#fffcf5] text-[#5a4236] hover:bg-[#fff2f6]"
          }`}
        >
          <Building2 className="h-4 w-4" />
        </button>
      )}

      {!pickMode && onRequestLocation && (
        <button
          type="button"
          onClick={onRequestLocation}
          disabled={isLocating}
          title="내 위치로 이동"
          aria-label="내 위치로 이동"
          className={`absolute bottom-24 right-2.5 z-[400] flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#6b4e3d] bg-[#fffcf5] shadow-[0_3px_0_rgba(107,78,61,0.16)] transition hover:bg-[#fff2f6] md:bottom-24 ${
            userLocation ? "text-[#38bdf8]" : "text-[#5a4236]"
          }`}
        >
          {isLocating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="h-4 w-4" />
          )}
        </button>
      )}
    </div>
  );
}

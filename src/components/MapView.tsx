"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import * as maplibregl from "maplibre-gl";
import { Loader2, LocateFixed } from "lucide-react";
import type { Course, Spot } from "@/types";
import type { LatLngPoint } from "@/lib/geo";
import { CATEGORY_META, CITY_COORDS } from "@/lib/constants";
import {
  getNookMapStyle,
  getRasterMapStyle,
  MAP_STYLE_LABELS,
  type MapStyle,
} from "@/lib/nookMapStyle";

const ROUTE_SOURCE_ID = "pinnote-course-route";
const ROUTE_LAYER_ID = "pinnote-course-route-line";

/**
 * Hand-crafted cute Animal Crossing illustrated house / cafe / tower SVGs
 * matching the rounded-roof pastel village aesthetic.
 */
function getNookHouseSvg(
  category: Spot["category"],
  isVisited: boolean,
  size: number
): string {
  if (category === "travel" && !isVisited) {
    // Cute Big Ben / Golden Landmark Mini-Tower
    const w = Math.round(size * 0.82);
    const h = Math.round(size * 1.12);
    return `<svg width="${w}" height="${h}" viewBox="0 0 28 38" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="14" cy="35" rx="10" ry="3" fill="rgba(92,69,50,0.22)"/>
      <rect x="6" y="12" width="16" height="22" rx="3" fill="#f5d78c" stroke="#5c4532" stroke-width="2"/>
      <path d="M4 13 L14 2 L24 13 Z" fill="#475569" stroke="#5c4532" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="14" cy="19" r="4.6" fill="#fffdf4" stroke="#b45309" stroke-width="1.6"/>
      <line x1="14" y1="19" x2="14" y2="16.5" stroke="#5c4532" stroke-width="1.4" stroke-linecap="round"/>
      <line x1="14" y1="19" x2="16.2" y2="19" stroke="#5c4532" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M11 34 V28 A3 3 0 0 1 17 28 V34 Z" fill="#8d5b38"/>
    </svg>`;
  }

  const roof = isVisited
    ? "#34d399"
    : category === "beauty"
      ? "#f472b6"
      : "#fb923c";
  const wall = isVisited
    ? "#ecfdf5"
    : category === "beauty"
      ? "#fff8f2"
      : "#fef9e7";
  const w = Math.round(size * 1.08);
  const h = Math.round(size * 1.02);

  return `<svg width="${w}" height="${h}" viewBox="0 0 36 34" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="18" cy="31" rx="13" ry="3" fill="rgba(92,69,50,0.22)"/>
    <rect x="23" y="4" width="4.5" height="8" rx="1.5" fill="#c9866b" stroke="#5c4532" stroke-width="1.6"/>
    <rect x="6" y="13" width="24" height="17" rx="4" fill="${wall}" stroke="#5c4532" stroke-width="2"/>
    <path d="M3 15 Q18 1 33 15 Z" fill="${roof}" stroke="#5c4532" stroke-width="2" stroke-linejoin="round"/>
    <path d="M15 30 V22 A3 3 0 0 1 21 22 V30 Z" fill="#8d5b38"/>
    <rect x="9" y="18" width="4.5" height="4.5" rx="1.2" fill="#93c5fd" stroke="#fffdf4" stroke-width="1.2"/>
    <rect x="22.5" y="18" width="4.5" height="4.5" rx="1.2" fill="#93c5fd" stroke="#fffdf4" stroke-width="1.2"/>
    ${isVisited ? `<circle cx="18" cy="10" r="3.6" fill="#fffdf4"/><path d="M16.4 10 L17.6 11.2 L19.8 8.8" fill="none" stroke="#16a34a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` : ""}
  </svg>`;
}

interface MapViewProps {
  spots: Spot[];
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
}

export default function MapView({
  spots,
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
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);

  const [mapStyle, setMapStyle] = useState<MapStyle>("nook");
  const [is25d, setIs25d] = useState<boolean>(true);
  const [mapReady, setMapReady] = useState(false);
  const [styleRevision, setStyleRevision] = useState(0);
  const [mapZoom, setMapZoom] = useState<number>(12);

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

  // Initialize MapLibre GL map once with seamless global Animal Crossing style
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;

    const init = async () => {
      let initialStyle;
      try {
        initialStyle = await getNookMapStyle();
      } catch {
        initialStyle = getRasterMapStyle("esri");
      }
      if (cancelled || !containerRef.current) return;

      maplibregl.setWorkerUrl("/maplibre-gl-worker.js");

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: initialStyle,
        center: [-0.1276, 51.5074],
        zoom: 13,
        pitch: 46,
        bearing: -10,
        maxPitch: 60,
        pitchWithRotate: true,
        dragRotate: true,
      });

      map.addControl(
        new maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }),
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

      map.on("load", () => {
        setMapZoom(Math.round(map.getZoom()));
        setMapReady(true);
        setStyleRevision((r) => r + 1);
        reportViewport();
      });

      map.on("style.load", () => {
        setStyleRevision((r) => r + 1);
      });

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
        }
      });

      mapRef.current = map;
    };

    init();

    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      pickMarkerRef.current?.remove();
      pickMarkerRef.current = null;
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Smoothly toggle between 2.5D tilted perspective and flat 2D view
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (pickMode) {
      map.easeTo({ pitch: 0, bearing: 0, duration: 400 });
      return;
    }
    if (is25d) {
      map.easeTo({ pitch: 46, bearing: -10, duration: 600 });
    } else {
      map.easeTo({ pitch: 0, bearing: 0, duration: 500 });
    }
  }, [is25d, pickMode, mapReady]);

  // Switch map style (Global Animal Crossing vector vs Esri / OSM / Satellite raster)
  const initializedStyleRef = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!initializedStyleRef.current) {
      initializedStyleRef.current = true;
      return;
    }

    let cancelled = false;
    const applyStyle = async () => {
      const nextStyle =
        mapStyle === "nook"
          ? await getNookMapStyle().catch(() => getRasterMapStyle("esri"))
          : getRasterMapStyle(mapStyle);
      if (!cancelled && mapRef.current) {
        mapRef.current.setStyle(nextStyle);
      }
    };
    applyStyle();
    return () => {
      cancelled = true;
    };
  }, [mapStyle, mapReady]);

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
      el.className = "pin-marker active";
      el.style.width = "34px";
      el.style.height = "34px";
      el.style.background = "#0f172a";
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

  // Render spot pins, clusters, spiderfy, and active course route
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    if (map.isStyleLoaded()) {
      if (map.getLayer(ROUTE_LAYER_ID)) map.removeLayer(ROUTE_LAYER_ID);
      if (map.getSource(ROUTE_SOURCE_ID)) map.removeSource(ROUTE_SOURCE_ID);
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

    const displaySpots = activeCourse ? courseSpots : spots;
    const isNook = mapStyle === "nook";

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
          "line-color": isNook ? "#5c4532" : "#0f172a",
          "line-width": 4,
          "line-opacity": 0.82,
          "line-dasharray": [2, 2],
        },
      });

      const bounds = new maplibregl.LngLatBounds();
      coords.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, { padding: 70, maxZoom: 15, duration: 700 });
    }

    const renderSinglePin = (spot: Spot, overrideLngLat?: [number, number]) => {
      const meta = CATEGORY_META[spot.category];
      const isSelected = spot.id === selectedSpotId;
      const isFav = favoriteIds?.has(spot.id) ?? false;
      const isVisited = visitedIds?.has(spot.id) ?? false;
      const orderNum = courseOrderMap.get(spot.id);
      const size = isSelected ? 40 : orderNum ? 34 : mapZoom >= 16 ? 34 : 30;

      const wrapper = document.createElement("div");
      wrapper.className = "pin-wrapper relative";
      wrapper.style.zIndex = String(
        isSelected ? 1000 : orderNum ? 500 : isFav ? 300 : 10
      );

      if (isNook && !orderNum) {
        const houseEl = document.createElement("div");
        houseEl.className = `nook-house-pin ${isSelected ? "active" : ""}`;
        houseEl.innerHTML = getNookHouseSvg(spot.category, isVisited, size);

        if (isFav) {
          const fav = document.createElement("span");
          fav.style.cssText =
            "position:absolute;top:-2px;right:-2px;width:15px;height:15px;border-radius:9999px;background:#f43f5e;color:#fff;font-size:8px;display:flex;align-items:center;justify-content:center;border:1.5px solid #fffdf4;";
          fav.textContent = "♥";
          houseEl.appendChild(fav);
        }
        wrapper.appendChild(houseEl);
      } else {
        const inner = orderNum ? `${orderNum}` : isVisited ? "✓" : meta.emoji;
        const bg = orderNum
          ? isNook
            ? "#5c4532"
            : "#0f172a"
          : isVisited
            ? "#475569"
            : meta.color;

        const pinEl = document.createElement("div");
        pinEl.className = `${isNook ? "nook-pin-marker" : "pin-marker"} ${isSelected ? "active" : ""}`;
        pinEl.style.width = `${size}px`;
        pinEl.style.height = `${size}px`;
        pinEl.style.background = bg;
        pinEl.style.fontSize = orderNum || isVisited ? "13px" : "14px";
        pinEl.textContent = inner;

        if (isFav && !orderNum) {
          const fav = document.createElement("span");
          fav.style.cssText =
            "position:absolute;top:-4px;right:-4px;width:14px;height:14px;border-radius:9999px;background:#f43f5e;color:#fff;font-size:8px;display:flex;align-items:center;justify-content:center;border:1.5px solid #fffdf4;";
          fav.textContent = "♥";
          pinEl.appendChild(fav);
        }
        wrapper.appendChild(pinEl);
      }

      const tooltip = document.createElement("div");
      tooltip.className = "spot-hover-tooltip";
      tooltip.textContent = `${orderNum ? `${orderNum}. ` : ""}${isVisited ? "✓ " : ""}${spot.title} · ${spot.district || spot.city}`;

      wrapper.appendChild(tooltip);
      wrapper.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!pickModeRef.current) {
          onSelectSpot(spot);
        }
      });

      const pos: [number, number] = overrideLngLat ?? [spot.lng, spot.lat];
      const marker = new maplibregl.Marker({
        element: wrapper,
        anchor: isNook && !orderNum ? "bottom" : "center",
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
        mapZoom <= 12
          ? 56
          : mapZoom <= 14
            ? 48
            : mapZoom <= 16
              ? 40
              : mapZoom === 17
                ? 32
                : 26;

      const clusters: { x: number; y: number; spots: Spot[] }[] = [];

      for (const spot of displaySpots) {
        if (spot.id === selectedSpotId) {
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

        if (isNook) {
          // Cute Animal Crossing cream-pill village cluster badge
          const pill = document.createElement("div");
          pill.className = "nook-village-cluster";
          const topDistrict =
            mapZoom <= 6
              ? cluster.spots[0].city
              : (cluster.spots[0].district || cluster.spots[0].city).split("·")[0].trim();
          pill.innerHTML = `<span>🏡</span><span>${mapZoom <= 13 ? `${topDistrict} ` : ""}${count}</span>`;
          wrapper.appendChild(pill);
        } else {
          const size = count >= 50 ? 44 : count >= 15 ? 38 : 34;
          const bg = count >= 30 ? "#e11d48" : count >= 10 ? "#0f172a" : "#334155";
          const pinEl = document.createElement("div");
          pinEl.className = "pin-marker";
          pinEl.style.width = `${size}px`;
          pinEl.style.height = `${size}px`;
          pinEl.style.background = bg;
          pinEl.style.fontSize = "12px";
          pinEl.textContent = String(count);
          wrapper.appendChild(pinEl);
        }

        const tooltip = document.createElement("div");
        tooltip.className = "spot-hover-tooltip";
        tooltip.textContent = `${count}개 스팟 (클릭해서 확대)`;
        wrapper.appendChild(tooltip);

        wrapper.addEventListener("click", (e) => {
          e.stopPropagation();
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

        const marker = new maplibregl.Marker({ element: wrapper, anchor: "center" })
          .setLngLat([avgLng, avgLat])
          .addTo(map);
        markersRef.current.push(marker);
      }
    }
  }, [
    spots,
    selectedSpotId,
    activeCourse,
    allSpotsById,
    onSelectSpot,
    pickMode,
    mapZoom,
    favoriteIds,
    visitedIds,
    mapStyle,
    mapReady,
    styleRevision,
  ]);

  // Fly to selected city when focusCity changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || activeCourse || pickMode) return;

    const preset = CITY_COORDS[focusCity];
    if (preset) {
      map.flyTo({
        center: [preset.lng, preset.lat],
        zoom: preset.zoom,
        duration: 900,
      });
      return;
    }

    const citySpots = spotsRef.current.filter((s) => s.city === focusCity);
    if (citySpots.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      citySpots.forEach((s) => bounds.extend([s.lng, s.lat]));
      map.fitBounds(bounds, { padding: 70, maxZoom: 14, duration: 900 });
    }
  }, [focusCity, activeCourse, pickMode, mapReady]);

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

  const isNook = mapStyle === "nook";

  return (
    <div
      className={`relative h-full w-full ${
        isNook ? "nook-map-mode bg-[#6ad3d8]" : "standard-map-mode bg-slate-100"
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />
      {!pickMode && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-wrap gap-1.5">
            <span
              className={
                isNook
                  ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] px-3 py-1 text-xs font-extrabold text-[#5c4532] shadow-[0_3px_0_rgba(102,76,54,0.14)]"
                  : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: isNook ? "#f472b6" : "#e11d48" }}
              />{" "}
              뷰티
            </span>
            <span
              className={
                isNook
                  ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] px-3 py-1 text-xs font-extrabold text-[#5c4532] shadow-[0_3px_0_rgba(102,76,54,0.14)]"
                  : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: isNook ? "#fb923c" : "#ea580c" }}
              />{" "}
              맛집
            </span>
            <span
              className={
                isNook
                  ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] px-3 py-1 text-xs font-extrabold text-[#5c4532] shadow-[0_3px_0_rgba(102,76,54,0.14)]"
                  : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: isNook ? "#eab308" : "#4f46e5" }}
              />{" "}
              여행
            </span>
          </div>

          <div
            className={
              isNook
                ? "absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] p-1 shadow-[0_3px_0_rgba(102,76,54,0.14)]"
                : "absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-xl bg-white/95 p-1 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
            }
          >
            <button
              type="button"
              onClick={() => setIs25d((prev) => !prev)}
              title="2.5D 기울기 전환 (우클릭 드래그로 회전 가능)"
              className={
                isNook
                  ? `rounded-full px-2.5 py-1 text-xs font-extrabold transition ${
                      is25d
                        ? "bg-[#2ea399] text-white shadow-sm"
                        : "text-[#664c36] hover:bg-[#f6efd8]"
                    }`
                  : `rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      is25d
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`
              }
            >
              {is25d ? "2.5D" : "2D"}
            </button>
            <span className={isNook ? "h-4 w-px bg-[#e6d8b8]" : "h-4 w-px bg-slate-200"} />
            {(["nook", "esri", "osm", "satellite"] as MapStyle[]).map((styleKey) => (
              <button
                key={styleKey}
                type="button"
                onClick={() => setMapStyle(styleKey)}
                className={
                  isNook
                    ? `rounded-full px-2.5 py-1 text-xs font-extrabold transition ${
                        mapStyle === styleKey
                          ? "bg-[#72c757] text-white shadow-sm"
                          : "text-[#664c36] hover:bg-[#f6efd8]"
                      }`
                    : `rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        mapStyle === styleKey
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`
                }
              >
                {MAP_STYLE_LABELS[styleKey]}
              </button>
            ))}
          </div>

          {onRequestLocation && (
            <button
              type="button"
              onClick={onRequestLocation}
              disabled={isLocating}
              title="내 위치로 이동"
              aria-label="내 위치로 이동"
              className={
                isNook
                  ? `absolute bottom-24 right-2.5 z-[400] flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] shadow-[0_3px_0_rgba(102,76,54,0.14)] transition hover:bg-[#faf3dc] md:bottom-24 ${
                      userLocation ? "text-[#2ea399]" : "text-[#664c36]"
                    }`
                  : `absolute bottom-24 right-2.5 z-[400] flex h-9 w-9 items-center justify-center rounded-xl bg-white/95 shadow-md ring-1 ring-slate-200/80 backdrop-blur transition hover:bg-white md:bottom-24 ${
                      userLocation ? "text-blue-600" : "text-slate-700"
                    }`
              }
            >
              {isLocating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LocateFixed className="h-4 w-4" />
              )}
            </button>
          )}
        </>
      )}
    </div>
  );
}

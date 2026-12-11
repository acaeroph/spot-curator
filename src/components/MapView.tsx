"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import * as maplibregl from "maplibre-gl";
import { Loader2, LocateFixed } from "lucide-react";
import type { Course, Spot } from "@/types";
import type { LatLngPoint } from "@/lib/geo";
import { CATEGORY_META, CITY_COORDS } from "@/lib/constants";
import {
  getHd25dMapStyle,
  getNookMapStyle,
  getRasterMapStyle,
  MAP_STYLE_LABELS,
  type MapStyle,
} from "@/lib/nookMapStyle";
import {
  CUTE_BUILDING_PATTERN_EXPRESSION,
  LONDON_CUTE_LANDMARKS,
  registerCuteBuildingPatterns,
} from "@/lib/cuteLandmarks";

const NOOK_CATEGORY_COLORS: Record<Spot["category"], string> = {
  beauty: "#f472b6", // soft pastel rose
  food: "#fb923c",   // warm apricot orange
  travel: "#6366f1", // cozy periwinkle
};

const HD25D_CATEGORY_COLORS: Record<Spot["category"], string> = {
  beauty: "#d9466f", // warm crimson-rose
  food: "#d97706",   // warm amber-gold
  travel: "#4338ca", // deep royal indigo
};

function getHd25dSpriteSvg(category: Spot["category"], isVisited: boolean): string {
  if (isVisited) {
    return `<svg width="16" height="16" viewBox="0 0 12 12" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="6" width="2" height="2" fill="#fff"/>
      <rect x="4" y="8" width="2" height="2" fill="#fff"/>
      <rect x="6" y="6" width="2" height="2" fill="#fff"/>
      <rect x="8" y="4" width="2" height="2" fill="#fff"/>
      <rect x="9" y="2" width="2" height="2" fill="#fff"/>
    </svg>`;
  }
  if (category === "beauty") {
    return `<svg width="16" height="16" viewBox="0 0 12 12" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="1" width="4" height="2" fill="#fde047"/>
      <rect x="5" y="3" width="2" height="1" fill="#fff"/>
      <rect x="3" y="4" width="6" height="6" fill="#fff"/>
      <rect x="4" y="5" width="4" height="4" fill="#fda4af"/>
      <rect x="4" y="5" width="1" height="2" fill="#fff"/>
    </svg>`;
  }
  if (category === "food") {
    return `<svg width="16" height="16" viewBox="0 0 12 12" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="2" width="6" height="2" fill="#fde68a"/>
      <rect x="2" y="4" width="8" height="1" fill="#f59e0b"/>
      <rect x="2" y="5" width="8" height="1" fill="#4ade80"/>
      <rect x="2" y="6" width="8" height="2" fill="#7c2d12"/>
      <rect x="3" y="8" width="6" height="2" fill="#fde68a"/>
    </svg>`;
  }
  return `<svg width="16" height="16" viewBox="0 0 12 12" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
    <rect x="5" y="1" width="2" height="2" fill="#fde047"/>
    <rect x="4" y="3" width="4" height="2" fill="#fde047"/>
    <rect x="1" y="4" width="10" height="2" fill="#fde047"/>
    <rect x="3" y="6" width="6" height="2" fill="#facc15"/>
    <rect x="2" y="8" width="3" height="2" fill="#facc15"/>
    <rect x="7" y="8" width="3" height="2" fill="#facc15"/>
  </svg>`;
}

const ROUTE_SOURCE_ID = "pinnote-course-route";
const ROUTE_LAYER_ID = "pinnote-course-route-line";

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
  const landmarkMarkersRef = useRef<maplibregl.Marker[]>([]);
  const pickMarkerRef = useRef<maplibregl.Marker | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);

  const [mapStyle, setMapStyle] = useState<MapStyle>("nook");
  const mapStyleRef = useRef<MapStyle>(mapStyle);
  mapStyleRef.current = mapStyle;
  const [mapReady, setMapReady] = useState(false);
  const [styleRevision, setStyleRevision] = useState(0);
  const [mapZoom, setMapZoom] = useState<number>(3);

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

  // Initialize MapLibre GL map once with Animal Crossing (NookPhone) style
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
        zoom: 12,
        pitchWithRotate: false,
        dragRotate: false,
      });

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

      map.on("load", () => {
        setMapZoom(Math.round(map.getZoom()));
        setMapReady(true);
        setStyleRevision((r) => r + 1);
        reportViewport();
      });

      map.on("style.load", () => {
        if (mapStyleRef.current === "hd25d" && map.getLayer("building-3d")) {
          registerCuteBuildingPatterns(map);
          map.setPaintProperty(
            "building-3d",
            "fill-extrusion-pattern",
            CUTE_BUILDING_PATTERN_EXPRESSION as unknown as maplibregl.DataDrivenPropertyValueSpecification<string>
          );
        }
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
      landmarkMarkersRef.current.forEach((m) => m.remove());
      landmarkMarkersRef.current = [];
      pickMarkerRef.current?.remove();
      pickMarkerRef.current = null;
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Switch map style (NookPhone vector vs HD-2.5D 3D vector vs Esri / OSM / Satellite raster)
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
          : mapStyle === "hd25d"
            ? await getHd25dMapStyle().catch(() => getRasterMapStyle("esri"))
            : getRasterMapStyle(mapStyle);
      if (!cancelled && mapRef.current) {
        mapRef.current.setStyle(nextStyle);
        if (mapStyle === "hd25d") {
          mapRef.current.dragRotate.enable();
          mapRef.current.easeTo({
            pitch: 52,
            bearing: -18,
            zoom: Math.max(mapRef.current.getZoom(), 14.5),
            duration: 750,
          });
        } else {
          mapRef.current.dragRotate.disable();
          mapRef.current.easeTo({
            pitch: 0,
            bearing: 0,
            duration: 500,
          });
        }
      }
    };
    applyStyle();
    return () => {
      cancelled = true;
    };
  }, [mapStyle, mapReady]);

  // Render 12 cute upright pixel-art London landmarks in HD-2.5D mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    landmarkMarkersRef.current.forEach((m) => m.remove());
    landmarkMarkersRef.current = [];

    if (mapStyle !== "hd25d" || pickMode || mapZoom < 11) return;

    for (const lm of LONDON_CUTE_LANDMARKS) {
      const el = document.createElement("div");
      el.className = "cute-landmark-stand";
      el.style.zIndex = "5";
      el.innerHTML = `
        <div class="cute-landmark-svg" style="width:${lm.width}px;height:${lm.height}px;">${lm.svg}</div>
        <div class="cute-landmark-label">${lm.name}</div>
      `;
      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([lm.lng, lm.lat])
        .addTo(map);
      landmarkMarkersRef.current.push(marker);
    }
  }, [mapStyle, pickMode, mapReady, mapZoom]);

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

    // Clear previous markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Clear previous route layer/source if present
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
    const isHd25d = mapStyle === "hd25d";

    // Draw course route line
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
          "line-color": isNook || isHd25d ? "#664c36" : "#0f172a",
          "line-width": 4,
          "line-opacity": 0.8,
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
      const size = isSelected ? 38 : orderNum ? 34 : mapZoom >= 17 ? 32 : 28;
      const inner = orderNum ? `${orderNum}` : isVisited ? "✓" : meta.emoji;
      const bg = orderNum
        ? isHd25d
          ? "#2b2119"
          : isNook
            ? "#664c36"
            : "#0f172a"
        : isVisited
          ? isHd25d
            ? "#15803d"
            : isNook
              ? "#34d399"
              : "#475569"
          : isHd25d
            ? HD25D_CATEGORY_COLORS[spot.category]
            : isNook
              ? NOOK_CATEGORY_COLORS[spot.category]
              : meta.color;

      const wrapper = document.createElement("div");
      wrapper.className = "pin-wrapper relative";
      wrapper.style.zIndex = String(
        isSelected ? 1000 : orderNum ? 500 : isFav ? 300 : 10
      );

      if (isHd25d) {
        const stand = document.createElement("div");
        stand.className = `hd25d-pin-stand ${isSelected ? "active" : ""}`;

        const badge = document.createElement("div");
        badge.className = "hd25d-pin-badge";
        badge.style.width = `${size}px`;
        badge.style.height = `${size}px`;
        badge.style.background = bg;
        badge.style.fontSize = "13px";
        if (orderNum) {
          badge.textContent = `${orderNum}`;
        } else {
          badge.innerHTML = getHd25dSpriteSvg(spot.category, isVisited);
        }

        if (isFav && !orderNum) {
          const fav = document.createElement("span");
          fav.style.cssText =
            "position:absolute;top:-5px;right:-5px;width:14px;height:14px;border-radius:3px;background:#e11d48;color:#fff;font-size:8px;display:flex;align-items:center;justify-content:center;border:1.5px solid #2b2119;";
          fav.textContent = "♥";
          badge.appendChild(fav);
        }

        const shadow = document.createElement("div");
        shadow.className = "hd25d-pin-shadow";

        stand.appendChild(badge);
        stand.appendChild(shadow);
        wrapper.appendChild(stand);
      } else {
        const pinEl = document.createElement("div");
        pinEl.className = `${isNook ? "nook-pin-marker" : "pin-marker"} ${isSelected ? "active" : ""}`;
        pinEl.style.width = `${size}px`;
        pinEl.style.height = `${size}px`;
        pinEl.style.background = bg;
        pinEl.style.fontSize =
          orderNum || isVisited ? "13px" : size <= 28 ? "13px" : "15px";
        if (isVisited && !isSelected && !orderNum) {
          pinEl.style.opacity = "0.88";
        }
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
        anchor: isHd25d ? "bottom" : "center",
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
          ? 52
          : mapZoom <= 14
            ? 44
            : mapZoom <= 16
              ? 36
              : mapZoom === 17
                ? 30
                : 24;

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

        // At max street zoom (>= 18), fan out co-located pins in a clean ring
        if (mapZoom >= 18 && cluster.spots.length <= 8) {
          const count = cluster.spots.length;
          const ringPx = count <= 4 ? 22 : 28;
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
        const size = count >= 50 ? 44 : count >= 15 ? 38 : 34;
        const bg = isHd25d
          ? count >= 30
            ? "#d9466f"
            : count >= 10
              ? "#4a3728"
              : "#6b5038"
          : isNook
            ? count >= 30
              ? "#f472b6"
              : count >= 10
                ? "#664c36"
                : "#8c6f52"
            : count >= 30
              ? "#e11d48"
              : count >= 10
                ? "#0f172a"
                : "#334155";

        const wrapper = document.createElement("div");
        wrapper.className = "pin-wrapper relative";
        wrapper.style.zIndex = "200";

        if (isHd25d) {
          const stand = document.createElement("div");
          stand.className = "hd25d-pin-stand";
          const badge = document.createElement("div");
          badge.className = "hd25d-pin-badge";
          badge.style.width = `${size}px`;
          badge.style.height = `${size}px`;
          badge.style.background = bg;
          badge.style.fontSize = "12px";
          badge.textContent = String(count);
          const shadow = document.createElement("div");
          shadow.className = "hd25d-pin-shadow";
          stand.appendChild(badge);
          stand.appendChild(shadow);
          wrapper.appendChild(stand);
        } else {
          const pinEl = document.createElement("div");
          pinEl.className = isNook ? "nook-pin-marker" : "pin-marker";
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

        const marker = new maplibregl.Marker({
          element: wrapper,
          anchor: isHd25d ? "bottom" : "center",
        })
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
  const isHd25d = mapStyle === "hd25d";

  return (
    <div
      className={`relative h-full w-full ${
        isNook
          ? "nook-map-mode bg-[#f5efd6]"
          : isHd25d
            ? "hd25d-map-mode bg-[#efe6ce]"
            : "standard-map-mode bg-slate-100"
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />
      {isHd25d && <div className="hd25d-vignette absolute inset-0 z-[300]" />}
      {!pickMode && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-wrap gap-1.5">
            <span
              className={
                isNook
                  ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] px-3 py-1 text-xs font-extrabold text-[#5c4532] shadow-[0_3px_0_rgba(102,76,54,0.14)]"
                  : isHd25d
                    ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border-2 border-[#8f6b47] bg-[#fdf8ea] px-2.5 py-1 text-xs font-extrabold text-[#4a3728] shadow-[0_3px_0_rgba(43,33,25,0.25)]"
                    : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: isNook ? "#f472b6" : isHd25d ? "#d9466f" : "#e11d48" }}
              />{" "}
              뷰티
            </span>
            <span
              className={
                isNook
                  ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] px-3 py-1 text-xs font-extrabold text-[#5c4532] shadow-[0_3px_0_rgba(102,76,54,0.14)]"
                  : isHd25d
                    ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border-2 border-[#8f6b47] bg-[#fdf8ea] px-2.5 py-1 text-xs font-extrabold text-[#4a3728] shadow-[0_3px_0_rgba(43,33,25,0.25)]"
                    : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: isNook ? "#fb923c" : isHd25d ? "#d97706" : "#ea580c" }}
              />{" "}
              맛집
            </span>
            <span
              className={
                isNook
                  ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] px-3 py-1 text-xs font-extrabold text-[#5c4532] shadow-[0_3px_0_rgba(102,76,54,0.14)]"
                  : isHd25d
                    ? "pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border-2 border-[#8f6b47] bg-[#fdf8ea] px-2.5 py-1 text-xs font-extrabold text-[#4a3728] shadow-[0_3px_0_rgba(43,33,25,0.25)]"
                    : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" /> 여행
            </span>
          </div>

          <div
            className={
              isNook
                ? "absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-full border-2 border-[#e6d8b8] bg-[#fffdf4] p-1 shadow-[0_3px_0_rgba(102,76,54,0.14)]"
                : isHd25d
                  ? "absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-xl border-2 border-[#8f6b47] bg-[#fdf8ea] p-1 shadow-[0_3px_0_rgba(43,33,25,0.28)]"
                  : "absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-xl bg-white/95 p-1 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
            }
          >
            {(["nook", "hd25d", "esri", "osm", "satellite"] as MapStyle[]).map((styleKey) => (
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
                    : isHd25d
                      ? `rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                          mapStyle === styleKey
                            ? "bg-[#4a3728] text-[#fde68a] shadow-sm"
                            : "text-[#4a3728] hover:bg-[#f2e4c4]"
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
                  : isHd25d
                    ? `absolute bottom-24 right-2.5 z-[400] flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#8f6b47] bg-[#fdf8ea] shadow-[0_3px_0_rgba(43,33,25,0.28)] transition hover:bg-[#f5e8c8] md:bottom-24 ${
                        userLocation ? "text-[#2c827d]" : "text-[#4a3728]"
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

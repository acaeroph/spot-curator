"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import * as maplibregl from "maplibre-gl";
import { Loader2, LocateFixed } from "lucide-react";
import type { Course, Spot } from "@/types";
import { estimateWalkMinutes, haversineMeters, type LatLngPoint } from "@/lib/geo";
import { CITY_BOUNDS, CITY_COORDS } from "@/lib/constants";
import { CITY_OUTLINES } from "@/lib/cityOutlines";
import { buildCityIslandGeoJson, getNookMapStyle } from "@/lib/nookMapStyle";
import { getLondonSpriteKey, LONDON_SPRITE_META } from "@/lib/londonSprites";

const ROUTE_SOURCE_ID = "pinnote-course-route";
const ROUTE_LAYER_ID = "pinnote-course-route-line";
const PLANNED_ROUTE_SOURCE_ID = "pinnote-planned-route";
const PLANNED_ROUTE_HALO_ID = "pinnote-planned-route-halo";
const PLANNED_ROUTE_LINE_ID = "pinnote-planned-route-line";

const ISLAND_MASK_SOURCE = "pinnote-city-mask";
const ISLAND_BORDER_SOURCE = "pinnote-city-border";
const ISLAND_RIPPLE_SOURCE = "pinnote-city-ripple";
const ISLAND_MASK_LAYER = "pinnote-city-mask-fill";
const ISLAND_SAND_LAYER = "pinnote-city-sand-rim";
const ISLAND_OUTLINE_LAYER = "pinnote-city-ink-outline";
const ISLAND_RIPPLE_LAYER = "pinnote-city-water-ripple";

interface MapViewProps {
  spots: Spot[];
  plannedSpots?: Spot[];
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
  plannedSpots = [],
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

  const [mapReady, setMapReady] = useState(false);
  const [styleRevision, setStyleRevision] = useState(0);
  const [mapZoom, setMapZoom] = useState<number>(13);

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

  // Initialize MapLibre GL map once with the unified pastel game map style
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;

    const init = async () => {
      const initialStyle = await getNookMapStyle();
      if (cancelled || !containerRef.current) return;

      maplibregl.setWorkerUrl("/maplibre-gl-worker.js");

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: initialStyle,
        center: [-0.125, 51.5115],
        zoom: 13,
        pitch: 0,
        bearing: 0,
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

    void init();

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

  // Render simplified game-island border & pastel sea mask around active city
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !map.isStyleLoaded()) return;

    let bounds: [[number, number], [number, number]];
    const presetBound = CITY_BOUNDS[focusCity];
    if (presetBound) {
      bounds = presetBound.bounds;
    } else {
      const citySpots = spotsRef.current.filter((s) => s.city === focusCity);
      if (citySpots.length === 0) return;
      const b = new maplibregl.LngLatBounds();
      citySpots.forEach((s) => b.extend([s.lng, s.lat]));
      const sw = b.getSouthWest();
      const ne = b.getNorthEast();
      bounds = [
        [sw.lng - 0.18, sw.lat - 0.12],
        [ne.lng + 0.18, ne.lat + 0.12],
      ];
    }

    const { mask, border, ripple } = buildCityIslandGeoJson(bounds, focusCity);

    // Clean old island layers/sources before adding updated city contour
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

    // Place mask & storybook island rim cleanly above roads/land but below labels if needed
    map.addLayer({
      id: ISLAND_MASK_LAYER,
      type: "fill",
      source: ISLAND_MASK_SOURCE,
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
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 10, 14, 14],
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
        "line-width": 3,
        "line-opacity": 0.85,
      },
    });
  }, [focusCity, mapReady, styleRevision]);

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
    if (!activeCourse && !pickMode) {
      plannedSpots.forEach((s, idx) => {
        plannedOrderMap.set(s.id, idx + 1);
      });
    }

    const displaySpots = activeCourse ? courseSpots : spots;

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
    } else if (!activeCourse && !pickMode && plannedSpots.length >= 2 && map.isStyleLoaded()) {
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
      const size = isSelected ? 40 : orderNum ? 34 : mapZoom >= 16 ? 34 : 30;

      const wrapper = document.createElement("div");
      wrapper.className = "pin-wrapper relative";
      wrapper.style.zIndex = String(
        isSelected ? 1000 : orderNum ? 500 : plannedNum ? 450 : isFav ? 300 : 10
      );

      if (!orderNum) {
        const spriteKey = getLondonSpriteKey(spot);
        const spriteMeta = LONDON_SPRITE_META[spriteKey];
        const baseW = isSelected ? 52 : mapZoom >= 17 ? 42 : mapZoom >= 15 ? 38 : 34;
        const imgW = Math.round(baseW * spriteMeta.widthScale);

        const pinEl = document.createElement("div");
        pinEl.className = `kawaii-sticker-pin ${isSelected ? "active" : ""}`;
        pinEl.innerHTML = `<img src="${spriteMeta.src}" alt="" class="kawaii-sticker-img" style="width:${imgW}px;height:auto;${isVisited && !isSelected ? "opacity:0.75;" : ""}" />`;

        if (plannedNum) {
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
        if (spot.id === selectedSpotId || plannedOrderMap.has(spot.id)) {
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

        const repKey = getLondonSpriteKey(cluster.spots[0]);
        const repMeta = LONDON_SPRITE_META[repKey];
        const topDistrict =
          mapZoom <= 6
            ? cluster.spots[0].city
            : (cluster.spots[0].district || cluster.spots[0].city).split("·")[0].trim();

        const cEl = document.createElement("div");
        cEl.className = "atlas-cluster-pin";
        cEl.innerHTML = `<img src="${repMeta.src}" alt="" class="kawaii-sticker-img" style="width:20px;height:20px;" /><span class="atlas-cluster-badge">${mapZoom <= 13 ? `${topDistrict} ` : ""}${count}</span>`;
        wrapper.appendChild(cEl);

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

    // Ensure every planned stop always has a visible numbered pin even when filters narrow displaySpots
    if (!activeCourse && !pickMode && plannedSpots.length > 0) {
      const renderedIds = new Set(displaySpots.map((s) => s.id));
      for (const ps of plannedSpots) {
        if (!renderedIds.has(ps.id)) {
          renderSinglePin(ps);
        }
      }
    }
  }, [
    spots,
    plannedSpots,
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

  // Center & fit selected city island cleanly in the viewport and lock pan bounds symmetrically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || activeCourse || pickMode) return;

    const outline = CITY_OUTLINES[focusCity];
    if (outline && outline.length >= 3) {
      map.setMaxBounds(null);
      map.setMinZoom(4);

      const outlineBounds = new maplibregl.LngLatBounds();
      for (const pt of outline) {
        outlineBounds.extend(pt);
      }

      map.fitBounds(outlineBounds, {
        padding: { top: 28, bottom: 28, left: 28, right: 28 },
        animate: false,
      });

      const fittedZoom = map.getZoom();
      setMapZoom(Math.round(fittedZoom));
      map.setMinZoom(fittedZoom);

      // Keep maxBounds tight & symmetric around the fitted viewport + island
      // so zooming out stops cleanly at the full island without excessive blue sea margin
      const viewBounds = map.getBounds();
      const swLng = Math.min(outlineBounds.getSouthWest().lng, viewBounds.getSouthWest().lng);
      const swLat = Math.min(outlineBounds.getSouthWest().lat, viewBounds.getSouthWest().lat);
      const neLng = Math.max(outlineBounds.getNorthEast().lng, viewBounds.getNorthEast().lng);
      const neLat = Math.max(outlineBounds.getNorthEast().lat, viewBounds.getNorthEast().lat);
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
        padding: { top: 28, bottom: 28, left: 28, right: 28 },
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
      map.jumpTo({ center: [preset.lng, preset.lat], zoom: preset.zoom });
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

  return (
    <div className="nook-map-mode relative h-full w-full bg-[#b7e5f8]">
      <div ref={containerRef} className="h-full w-full" />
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

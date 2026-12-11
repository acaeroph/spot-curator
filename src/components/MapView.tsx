"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Loader2, LocateFixed } from "lucide-react";
import type { Course, Spot } from "@/types";
import type { LatLngPoint } from "@/lib/geo";
import { CATEGORY_META, CITY_COORDS } from "@/lib/constants";

type MapStyle = "pixel" | "esri" | "osm" | "satellite";

const TILE_PROVIDERS: Record<
  MapStyle,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  pixel: {
    label: "도트 맵",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  esri: {
    label: "다국어",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    maxZoom: 19,
  },
  osm: {
    label: "기본",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  satellite: {
    label: "위성",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    maxZoom: 18,
  },
};

// Clean 9-color pastel 2D pixel-art palette (zero dark noise speckles)
const PIXEL_PALETTE: [number, number, number][] = [
  [126, 200, 248], // Thames / sky-blue water
  [164, 219, 252], // shallow water edge
  [140, 209, 122], // lush park green
  [178, 228, 152], // light meadow green
  [255, 253, 245], // crisp cream street
  [255, 232, 163], // golden main avenue
  [250, 204, 138], // warm highway
  [244, 239, 228], // clean light land
  [226, 219, 204], // soft urban building block
];

function quantizePixelRgb(r: number, g: number, b: number): [number, number, number] {
  // Gently boost saturation so parks and rivers stay vibrant without dark artifacts
  const avg = (r + g + b) / 3;
  const sr = Math.min(255, Math.max(0, avg + (r - avg) * 1.35));
  const sg = Math.min(255, Math.max(0, avg + (g - avg) * 1.35));
  const sb = Math.min(255, Math.max(0, avg + (b - avg) * 1.35));

  let best = PIXEL_PALETTE[0];
  let bestDist = Infinity;
  for (let i = 0; i < PIXEL_PALETTE.length; i++) {
    const p = PIXEL_PALETTE[i];
    const dr = sr - p[0];
    const dg = sg - p[1];
    const db = sb - p[2];
    const d = dr * dr + dg * dg + db * db;
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function createPixelTileLayer(): L.GridLayer {
  const PixelGrid = L.GridLayer.extend({
    createTile(coords: L.Coords, done: L.DoneCallback) {
      const tile = document.createElement("canvas");
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      tile.style.imageRendering = "pixelated";

      const ctx = tile.getContext("2d");
      if (!ctx) {
        done(undefined, tile);
        return tile;
      }

      ctx.fillStyle = "#f4efe4";
      ctx.fillRect(0, 0, size.x, size.y);

      const subdomains = ["a", "b", "c", "d"];
      const sub = subdomains[Math.abs(coords.x + coords.y) % subdomains.length];
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          // Use label-free Carto Voyager tiles at 85x85 (~3x3px clean dot blocks)
          const grid = 85;
          const off = document.createElement("canvas");
          off.width = grid;
          off.height = grid;
          const octx = off.getContext("2d");
          if (octx) {
            octx.imageSmoothingEnabled = false;
            octx.drawImage(img, 0, 0, grid, grid);
            const imgData = octx.getImageData(0, 0, grid, grid);
            const data = imgData.data;
            for (let i = 0; i < data.length; i += 4) {
              const [qr, qg, qb] = quantizePixelRgb(data[i], data[i + 1], data[i + 2]);
              data[i] = qr;
              data[i + 1] = qg;
              data[i + 2] = qb;
            }
            octx.putImageData(imgData, 0, 0);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(off, 0, 0, size.x, size.y);
          }
        } catch {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, 0, 0, size.x, size.y);
        }
        done(undefined, tile);
      };
      img.onerror = () => {
        done(undefined, tile);
      };
      img.src = `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager_nolabels/${coords.z}/${coords.x}/${coords.y}.png`;
      return tile;
    },
  });

  const layer = new (PixelGrid as unknown as new (opts: L.GridLayerOptions) => L.GridLayer)({
    attribution: "&copy; OpenStreetMap &copy; CARTO",
    maxZoom: TILE_PROVIDERS.pixel.maxZoom,
  });
  return layer;
}

function createCleanLabelLayer(): L.TileLayer {
  return L.tileLayer(
    "https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}.png",
    {
      subdomains: "abcd",
      maxZoom: 19,
      opacity: 0.9,
      pane: "overlayPane",
    }
  );
}

// Hand-crafted 12x12 SVG pixel-art sprites (crispEdges) for 2D Dot Map mode
function getPixelSpriteSvg(category: Spot["category"], isVisited: boolean): string {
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
    // Pixel perfume / potion bottle
    return `<svg width="16" height="16" viewBox="0 0 12 12" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="1" width="4" height="2" fill="#fde047"/>
      <rect x="5" y="3" width="2" height="1" fill="#fff"/>
      <rect x="3" y="4" width="6" height="6" fill="#fff"/>
      <rect x="4" y="5" width="4" height="4" fill="#fda4af"/>
      <rect x="4" y="5" width="1" height="2" fill="#fff"/>
    </svg>`;
  }
  if (category === "food") {
    // Pixel burger / pastry
    return `<svg width="16" height="16" viewBox="0 0 12 12" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="2" width="6" height="2" fill="#fde68a"/>
      <rect x="2" y="4" width="8" height="1" fill="#f59e0b"/>
      <rect x="2" y="5" width="8" height="1" fill="#4ade80"/>
      <rect x="2" y="6" width="8" height="2" fill="#7c2d12"/>
      <rect x="3" y="8" width="6" height="2" fill="#fde68a"/>
    </svg>`;
  }
  // Travel: pixel landmark flag / star
  return `<svg width="16" height="16" viewBox="0 0 12 12" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
    <rect x="5" y="1" width="2" height="2" fill="#fde047"/>
    <rect x="4" y="3" width="4" height="2" fill="#fde047"/>
    <rect x="1" y="4" width="10" height="2" fill="#fde047"/>
    <rect x="3" y="6" width="6" height="2" fill="#facc15"/>
    <rect x="2" y="8" width="3" height="2" fill="#facc15"/>
    <rect x="7" y="8" width="3" height="2" fill="#facc15"/>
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
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.GridLayer | null>(null);
  const labelLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const pickMarkerRef = useRef<L.Marker | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const [mapStyle, setMapStyle] = useState<MapStyle>("pixel");
  const [mapZoom, setMapZoom] = useState<number>(3);
  const spotsRef = useRef<Spot[]>(spots);
  spotsRef.current = spots;
  const onBoundsChangeRef = useRef(onBoundsChange);
  onBoundsChangeRef.current = onBoundsChange;
  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [34.5, 118.0],
      zoom: 3,
      zoomControl: false,
      worldCopyJump: true,
    });

    tileLayerRef.current = createPixelTileLayer().addTo(map);
    labelLayerRef.current = createCleanLabelLayer().addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const handleZoomEnd = () => {
      setMapZoom(map.getZoom());
    };
    map.on("zoomend", handleZoomEnd);

    // Report visible area and center so the list can follow the map viewport
    const handleMoveEnd = () => {
      onBoundsChangeRef.current?.(map.getBounds());
      const c = map.getCenter();
      onCenterChangeRef.current?.({ lat: c.lat, lng: c.lng });
    };
    map.on("moveend", handleMoveEnd);

    return () => {
      map.off("zoomend", handleZoomEnd);
      map.off("moveend", handleMoveEnd);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      labelLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  // Render blue pulsing dot for user's current geolocation
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (userLocation && !pickMode) {
      const icon = L.divIcon({
        className: "custom-pin-wrapper",
        html: `<div class="${mapStyle === "pixel" ? "pixel-user-dot" : "user-location-dot"}"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      userMarkerRef.current = L.marker([userLocation.lat, userLocation.lng], {
        icon,
        zIndexOffset: 1200,
      })
        .bindTooltip("내 위치", {
          direction: "top",
          offset: [0, -10],
          className: "spot-tooltip",
        })
        .addTo(map);
    }
  }, [userLocation, pickMode, mapStyle]);

  // Fly to user's geolocation when explicitly requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation || !locateRequestKey || pickMode) return;
    map.flyTo([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), 14), {
      duration: 0.8,
    });
  }, [locateRequestKey, userLocation, pickMode]);

  // Switch tile layer when mapStyle changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }
    if (labelLayerRef.current) {
      labelLayerRef.current.remove();
      labelLayerRef.current = null;
    }
    if (mapStyle === "pixel") {
      tileLayerRef.current = createPixelTileLayer().addTo(map);
      labelLayerRef.current = createCleanLabelLayer().addTo(map);
    } else {
      const provider = TILE_PROVIDERS[mapStyle];
      tileLayerRef.current = L.tileLayer(provider.url, {
        attribution: provider.attribution,
        maxZoom: provider.maxZoom,
      }).addTo(map);
    }
  }, [mapStyle]);

  // Handle click-to-pick coordinates when in pickMode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (pickMode && onPickCoords) {
        onPickCoords(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    };

    map.on("click", handleClick);
    return () => {
      map.off("click", handleClick);
    };
  }, [pickMode, onPickCoords]);

  // Render picked marker in pickMode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (pickMarkerRef.current) {
      pickMarkerRef.current.remove();
      pickMarkerRef.current = null;
    }

    if (pickMode && pickedCoords) {
      const icon = L.divIcon({
        className: "custom-pin-wrapper",
        html: `<div class="pin-marker active" style="width:34px;height:34px;background:#0f172a;font-size:15px;">📍</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });
      pickMarkerRef.current = L.marker([pickedCoords.lat, pickedCoords.lng], { icon }).addTo(map);
      map.flyTo([pickedCoords.lat, pickedCoords.lng], Math.max(map.getZoom(), 13), {
        duration: 0.6,
      });
    }
  }, [pickMode, pickedCoords]);

  // Render spot pins and active course route
  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    const routeLayer = routeLayerRef.current;
    if (!map || !markersLayer || !routeLayer) return;

    markersLayer.clearLayers();
    routeLayer.clearLayers();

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

    // Draw polyline if course is active
    if (activeCourse && courseSpots.length >= 2) {
      const latlngs: L.LatLngExpression[] = courseSpots.map((s) => [s.lat, s.lng]);
      L.polyline(latlngs, {
        color: "#0f172a",
        weight: 3.5,
        opacity: 0.78,
        dashArray: "8, 8",
      }).addTo(routeLayer);

      const bounds = L.latLngBounds(latlngs);
      map.fitBounds(bounds.pad(0.28), { maxZoom: 15, animate: true });
    }

    const isPixel = mapStyle === "pixel";
    const renderSinglePin = (spot: Spot, overrideLatLng?: [number, number]) => {
      const meta = CATEGORY_META[spot.category];
      const isSelected = spot.id === selectedSpotId;
      const isFav = favoriteIds?.has(spot.id) ?? false;
      const isVisited = visitedIds?.has(spot.id) ?? false;
      const orderNum = courseOrderMap.get(spot.id);
      const size = isSelected ? 38 : orderNum ? 34 : mapZoom >= 17 ? 30 : 26;
      const inner = orderNum
        ? `${orderNum}`
        : isPixel
          ? getPixelSpriteSvg(spot.category, isVisited)
          : isVisited
            ? "✓"
            : meta.emoji;
      const bg = orderNum
        ? "#1e1b2e"
        : isVisited
          ? isPixel
            ? "#16a34a"
            : "#475569"
          : meta.color;
      const opacityStyle = isVisited && !isSelected && !orderNum ? "opacity:0.85;" : "";
      const favBadge =
        isFav && !orderNum
          ? `<span style="position:absolute;top:-5px;right:-5px;width:13px;height:13px;border-radius:${isPixel ? "2px" : "9999px"};background:#e11d48;color:#fff;font-size:8px;display:flex;align-items:center;justify-content:center;border:1.5px solid ${isPixel ? "#1e1b2e" : "#fff"};">♥</span>`
          : "";

      const pinClass = isPixel ? "pixel-pin-marker" : "pin-marker";
      const icon = L.divIcon({
        className: "custom-pin-wrapper",
        html: `<div class="${pinClass} ${isSelected ? "active" : ""}" style="position:relative;width:${size}px;height:${size}px;background:${bg};font-size:${orderNum || isVisited ? "13px" : size <= 26 ? "12px" : "14px"};${opacityStyle}">${inner}${favBadge}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const pos: L.LatLngExpression = overrideLatLng ?? [spot.lat, spot.lng];
      const marker = L.marker(pos, {
        icon,
        zIndexOffset: isSelected ? 1000 : orderNum ? 500 : isFav ? 300 : 0,
      });

      marker.bindTooltip(
        `${orderNum ? `${orderNum}. ` : ""}${isVisited ? "✓ " : ""}${spot.title} · ${spot.district || spot.city}`,
        {
          direction: "top",
          offset: [0, -Math.round(size / 2) - 2],
          className: "spot-tooltip",
        }
      );

      marker.on("click", () => {
        if (!pickMode) {
          onSelectSpot(spot);
        }
      });

      marker.addTo(markersLayer);
    };

    const shouldCluster = !activeCourse && !pickMode && displaySpots.length > 1;

    if (!shouldCluster) {
      displaySpots.forEach((s) => renderSinglePin(s));
    } else {
      // Zoom-adaptive pixel clustering so pins NEVER overlap in dense districts (Soho, Covent Garden, etc.)
      const CLUSTER_RADIUS =
        mapZoom <= 12
          ? 54
          : mapZoom <= 14
            ? 46
            : mapZoom <= 16
              ? 38
              : mapZoom === 17
                ? 32
                : 24;

      const clusters: { x: number; y: number; spots: Spot[] }[] = [];

      for (const spot of displaySpots) {
        if (spot.id === selectedSpotId) {
          renderSinglePin(spot);
          continue;
        }
        const pt = map.project([spot.lat, spot.lng], mapZoom);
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

        // At max street zoom (>= 18), fan out co-located pins cleanly in a small ring so every shop is clickable
        if (mapZoom >= 18 && cluster.spots.length <= 8) {
          const count = cluster.spots.length;
          const ringPx = count <= 4 ? 22 : 28;
          cluster.spots.forEach((sp, idx) => {
            const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
            const offsetPt = L.point(
              cluster.x + Math.cos(angle) * ringPx,
              cluster.y + Math.sin(angle) * ringPx
            );
            const latlng = map.unproject(offsetPt, mapZoom);
            renderSinglePin(sp, [latlng.lat, latlng.lng]);
          });
          continue;
        }

        const count = cluster.spots.length;
        const avgLat = cluster.spots.reduce((sum, s) => sum + s.lat, 0) / count;
        const avgLng = cluster.spots.reduce((sum, s) => sum + s.lng, 0) / count;
        const size = count >= 50 ? 44 : count >= 15 ? 38 : 32;
        const bg = count >= 30 ? "#e11d48" : count >= 10 ? "#1e1b2e" : "#334155";

        const icon = L.divIcon({
          className: "custom-pin-wrapper",
          html: isPixel
            ? `<div class="pixel-pin-marker" style="width:${size}px;height:${size}px;background:${bg};font-size:13px;">${count}</div>`
            : `<div class="pin-marker" style="width:${size}px;height:${size}px;background:${bg};font-size:12px;box-shadow:0 0 0 4px rgba(15,23,42,0.14),0 4px 12px rgba(15,23,42,0.28);">${count}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });

        const marker = L.marker([avgLat, avgLng], { icon, zIndexOffset: 200 });
        marker.bindTooltip(`${count}개 스팟 (클릭해서 확대)`, {
          direction: "top",
          offset: [0, -size / 2],
          className: "spot-tooltip",
        });
        marker.on("click", () => {
          const bounds = L.latLngBounds(
            cluster.spots.map((s) => [s.lat, s.lng] as L.LatLngExpression)
          );
          if (bounds.getNorthEast().equals(bounds.getSouthWest()) || mapZoom >= 17) {
            map.flyTo([avgLat, avgLng], Math.min(mapZoom + 2, 18), { duration: 0.55 });
          } else {
            map.fitBounds(bounds.pad(0.28), {
              maxZoom: Math.min(Math.max(mapZoom + 2, 17), 18),
              animate: true,
            });
          }
        });
        marker.addTo(markersLayer);
      }
    }
  }, [spots, selectedSpotId, activeCourse, allSpotsById, onSelectSpot, pickMode, mapZoom, favoriteIds, visitedIds, mapStyle]);

  // Fly to selected city when focusCity changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeCourse || pickMode) return;

    const preset = CITY_COORDS[focusCity];
    if (preset) {
      map.flyTo([preset.lat, preset.lng], preset.zoom, { duration: 0.9 });
      return;
    }

    const citySpots = spotsRef.current.filter((s) => s.city === focusCity);
    if (citySpots.length > 0) {
      const bounds = L.latLngBounds(citySpots.map((s) => [s.lat, s.lng] as L.LatLngExpression));
      map.fitBounds(bounds.pad(0.3), { maxZoom: 14, animate: true });
    }
  }, [focusCity, activeCourse, pickMode]);

  // Fly gently to selected spot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedSpotId || pickMode) return;
    const spot = allSpotsById[selectedSpotId];
    if (spot) {
      map.flyTo([spot.lat, spot.lng], Math.max(map.getZoom(), 14), { duration: 0.7 });
    }
  }, [selectedSpotId, allSpotsById, pickMode]);

  const isPixelMode = mapStyle === "pixel";

  return (
    <div className={`relative h-full w-full ${isPixelMode ? "pixel-map-mode" : ""}`}>
      <div ref={containerRef} className="h-full w-full" />
      {!pickMode && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 z-[400] flex flex-wrap gap-1.5">
            <span
              className={
                isPixelMode
                  ? "pointer-events-auto inline-flex items-center gap-1.5 border-2 border-[#1e1b2e] bg-[#fff9e6] px-2.5 py-1 font-mono text-xs font-black text-[#1e1b2e] shadow-[2px_2px_0_#1e1b2e]"
                  : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span className={`h-2.5 w-2.5 bg-rose-600 ${isPixelMode ? "border border-[#1e1b2e]" : "rounded-full"}`} /> 뷰티
            </span>
            <span
              className={
                isPixelMode
                  ? "pointer-events-auto inline-flex items-center gap-1.5 border-2 border-[#1e1b2e] bg-[#fff9e6] px-2.5 py-1 font-mono text-xs font-black text-[#1e1b2e] shadow-[2px_2px_0_#1e1b2e]"
                  : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span className={`h-2.5 w-2.5 bg-orange-600 ${isPixelMode ? "border border-[#1e1b2e]" : "rounded-full"}`} /> 맛집
            </span>
            <span
              className={
                isPixelMode
                  ? "pointer-events-auto inline-flex items-center gap-1.5 border-2 border-[#1e1b2e] bg-[#fff9e6] px-2.5 py-1 font-mono text-xs font-black text-[#1e1b2e] shadow-[2px_2px_0_#1e1b2e]"
                  : "pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
              }
            >
              <span className={`h-2.5 w-2.5 bg-indigo-600 ${isPixelMode ? "border border-[#1e1b2e]" : "rounded-full"}`} /> 여행
            </span>
          </div>

          <div
            className={
              isPixelMode
                ? "absolute right-3 top-3 z-[400] flex items-center gap-1 border-2 border-[#1e1b2e] bg-[#fff9e6] p-1 shadow-[3px_3px_0_#1e1b2e]"
                : "absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-xl bg-white/95 p-1 shadow-sm ring-1 ring-slate-200/80 backdrop-blur"
            }
          >
            {(["pixel", "esri", "osm", "satellite"] as MapStyle[]).map((styleKey) => (
              <button
                key={styleKey}
                type="button"
                onClick={() => setMapStyle(styleKey)}
                className={
                  isPixelMode
                    ? `px-2.5 py-1 font-mono text-xs font-black transition ${
                        mapStyle === styleKey
                          ? "bg-[#1e1b2e] text-[#fde047]"
                          : "text-[#1e1b2e] hover:bg-[#fde68a]"
                      }`
                    : `rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        mapStyle === styleKey
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`
                }
              >
                {TILE_PROVIDERS[styleKey].label}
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
                isPixelMode
                  ? `absolute bottom-24 right-2.5 z-[400] flex h-9 w-9 items-center justify-center border-2 border-[#1e1b2e] bg-[#fff9e6] shadow-[3px_3px_0_#1e1b2e] transition hover:bg-[#fde68a] md:bottom-24 ${
                      userLocation ? "text-blue-600" : "text-[#1e1b2e]"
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

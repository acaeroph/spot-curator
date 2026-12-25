import type { Category, SourcePlatform } from "@/types";
import { WORLD_CAPITAL_COORDS, WORLD_COUNTRY_FLAGS } from "@/lib/worldCapitals";

export const CATEGORY_META: Record<
  Category,
  {
    label: string;
    emoji: string;
    color: string;
    badgeClass: string;
    pillActiveClass: string;
  }
> = {
  beauty: {
    label: "쇼핑",
    emoji: "🛍️",
    color: "#e11d48",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    pillActiveClass: "bg-rose-600 text-white border-rose-600",
  },
  food: {
    label: "맛집",
    emoji: "🍽️",
    color: "#ea580c",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
    pillActiveClass: "bg-orange-600 text-white border-orange-600",
  },
  travel: {
    label: "여행",
    emoji: "✈️",
    color: "#4f46e5",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
    pillActiveClass: "bg-indigo-600 text-white border-indigo-600",
  },
};

export const SOURCE_META: Record<
  SourcePlatform,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
  }
> = {
  xiaohongshu: {
    label: "샤오홍슈",
    shortLabel: "RED",
    badgeClass: "bg-[#ff2442] text-white",
  },
  instagram: {
    label: "인스타그램",
    shortLabel: "IG",
    badgeClass: "bg-gradient-to-r from-fuchsia-600 via-rose-500 to-amber-500 text-white",
  },
};

export const COUNTRY_FLAGS: Record<string, string> = {
  ...WORLD_COUNTRY_FLAGS,
  영국: "🇬🇧",
  프랑스: "🇫🇷",
  대한민국: "🇰🇷",
  일본: "🇯🇵",
  중국: "🇨🇳",
  태국: "🇹🇭",
  미국: "🇺🇸",
};

export const CITY_COORDS: Record<string, { lat: number; lng: number; zoom: number }> = {
  ...WORLD_CAPITAL_COORDS,
  런던: { lat: 51.5115, lng: -0.125, zoom: 13 },
  에든버러: { lat: 55.951, lng: -3.191, zoom: 14 },
  서울: { lat: 37.5444, lng: 127.049, zoom: 13 },
  도쿄: { lat: 35.665, lng: 139.705, zoom: 13 },
  상하이: { lat: 31.22, lng: 121.455, zoom: 13 },
  파리: { lat: 48.86, lng: 2.352, zoom: 13 },
  방콕: { lat: 13.744, lng: 100.515, zoom: 13 },
  뉴욕: { lat: 40.724, lng: -73.996, zoom: 13 },
};

/** Per-city map travel bounds [[swLng, swLat], [neLng, neLat]] & minZoom so each city acts as a dedicated isolated map. */
export const CITY_BOUNDS: Record<
  string,
  { bounds: [[number, number], [number, number]]; minZoom: number }
> = {
  런던: { bounds: [[-0.58, 51.25], [0.34, 51.72]], minZoom: 10 },
  에든버러: { bounds: [[-3.45, 55.82], [-2.95, 56.05]], minZoom: 11 },
  파리: { bounds: [[2.15, 48.74], [2.56, 48.98]], minZoom: 11 },
  서울: { bounds: [[126.75, 37.4], [127.25, 37.72]], minZoom: 11 },
  도쿄: { bounds: [[139.48, 35.5], [139.96, 35.84]], minZoom: 11 },
  상하이: { bounds: [[121.2, 31.02], [121.75, 31.42]], minZoom: 10 },
  방콕: { bounds: [[100.32, 13.58], [100.82, 13.94]], minZoom: 10 },
  뉴욕: { bounds: [[-74.26, 40.54], [-73.7, 40.94]], minZoom: 11 },
};

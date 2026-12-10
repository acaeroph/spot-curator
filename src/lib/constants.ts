import type { Category, SourcePlatform } from "@/types";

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
    label: "뷰티",
    emoji: "💄",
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

export const CITY_COORDS: Record<string, { lat: number; lng: number; zoom: number }> = {
  전체: { lat: 36.0, lng: 40.0, zoom: 2 },
  런던: { lat: 51.5115, lng: -0.125, zoom: 13 },
  에든버러: { lat: 55.951, lng: -3.191, zoom: 14 },
  서울: { lat: 37.5444, lng: 127.049, zoom: 14 },
  도쿄: { lat: 35.665, lng: 139.705, zoom: 14 },
  상하이: { lat: 31.22, lng: 121.455, zoom: 13 },
  파리: { lat: 48.86, lng: 2.352, zoom: 13 },
  방콕: { lat: 13.744, lng: 100.515, zoom: 13 },
  뉴욕: { lat: 40.724, lng: -73.996, zoom: 15 },
};

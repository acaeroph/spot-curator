export type Category = "beauty" | "food" | "travel";

export type SourcePlatform = "xiaohongshu" | "instagram";

export interface Spot {
  id: string;
  title: string;
  subtitle: string;
  category: Category;
  source: SourcePlatform;
  sourceUrl: string;
  authorHandle: string;
  country: string;
  city: string;
  district?: string;
  address: string;
  lat: number;
  lng: number;
  summary: string[];
  highlights: string[];
  tips: string;
  priceRange?: string;
  tags: string[];
  imageUrl: string;
  savedCount: number;
  cityRank?: number;
  categoryRank?: number;
  popularityScore?: number;
  createdAt: string;
}

export interface Course {
  id: string;
  title: string;
  city: string;
  country: string;
  description: string;
  duration: string;
  spotIds: string[];
  createdAt: string;
}

export interface DatabaseSchema {
  spots: Spot[];
  courses: Course[];
}

export interface IngestDraft {
  title: string;
  subtitle: string;
  category: Category;
  source: SourcePlatform;
  sourceUrl: string;
  authorHandle: string;
  country: string;
  city: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  summary: string[];
  highlights: string[];
  tips: string;
  priceRange: string;
  tags: string[];
  imageUrl: string;
  fetchNotice?: string;
}

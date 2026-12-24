import { NextRequest, NextResponse } from "next/server";
import {
  addSpot,
  addSpotsBatch,
  deleteSpot,
  getCitySpotCounts,
  getSpots,
  getSpotsByCity,
  getSpotsByIds,
  searchGlobalSpots,
  updateSpotImage,
} from "@/lib/store";
import type { Spot } from "@/types";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  if (searchParams.get("counts") === "1") {
    const citySpotCounts = await getCitySpotCounts();
    return NextResponse.json({ citySpotCounts });
  }

  const idsParam = searchParams.get("ids");
  if (idsParam) {
    const ids = idsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 500);
    const spots = await getSpotsByIds(ids);
    return NextResponse.json({ spots });
  }

  const category = searchParams.get("category");
  const source = searchParams.get("source");
  const city = searchParams.get("city");
  const excludeCity = searchParams.get("excludeCity");
  const limitParam = Number(searchParams.get("limit") || "0");
  const q = searchParams.get("q")?.trim().toLowerCase();

  // Fast global search path across all 200,000+ spots without materializing full DB
  if (q && (!city || city === "all" || city === "전체")) {
    const spots = await searchGlobalSpots(q, {
      limit: Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 30,
      category,
      excludeCity,
    });
    return NextResponse.json({ spots });
  }

  let spots =
    city && city !== "all" && city !== "전체"
      ? await getSpotsByCity(city)
      : await getSpots();

  if (category && category !== "all") {
    spots = spots.filter((s) => s.category === category);
  }
  if (source && source !== "all") {
    spots = spots.filter((s) => s.source === source);
  }
  if (q) {
    spots = spots.filter((s) => {
      const haystack = [
        s.title,
        s.subtitle,
        s.city,
        s.country,
        s.district ?? "",
        s.address,
        s.tips,
        ...s.summary,
        ...s.highlights,
        ...s.tags,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  return NextResponse.json({ spots });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Support batch upload: { spots: [...] }
    if (Array.isArray(body.spots)) {
      const now = new Date().toISOString();
      const normalized: Spot[] = body.spots.map((item: Partial<Spot>, idx: number) => ({
        id: item.id || `spot-batch-${Date.now()}-${idx}`,
        title: String(item.title || "제목 없는 스팟"),
        subtitle: String(item.subtitle || ""),
        category: item.category === "beauty" || item.category === "food" || item.category === "travel" ? item.category : "travel",
        source: item.source === "xiaohongshu" ? "xiaohongshu" : "instagram",
        sourceUrl: String(item.sourceUrl || ""),
        authorHandle: String(item.authorHandle || "@curator"),
        country: String(item.country || "대한민국"),
        city: String(item.city || "서울"),
        district: item.district ? String(item.district) : undefined,
        address: String(item.address || `${item.country || ""} ${item.city || ""}`.trim()),
        lat: Number(item.lat ?? 37.5665),
        lng: Number(item.lng ?? 126.978),
        summary: Array.isArray(item.summary) ? item.summary.map(String) : [],
        highlights: Array.isArray(item.highlights) ? item.highlights.map(String) : [],
        tips: String(item.tips || ""),
        priceRange: item.priceRange ? String(item.priceRange) : undefined,
        tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
        imageUrl: String(
          item.imageUrl ||
            "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=900&q=80"
        ),
        savedCount: Number(item.savedCount ?? 1),
        createdAt: item.createdAt || now,
      }));
      const added = await addSpotsBatch(normalized);
      return NextResponse.json({ addedCount: added.length, spots: added }, { status: 201 });
    }

    const spot: Spot = {
      id: body.id || `spot-${Date.now()}`,
      title: String(body.title || "").trim(),
      subtitle: String(body.subtitle || "").trim(),
      category: body.category === "beauty" || body.category === "food" || body.category === "travel" ? body.category : "travel",
      source: body.source === "xiaohongshu" ? "xiaohongshu" : "instagram",
      sourceUrl: String(body.sourceUrl || "").trim(),
      authorHandle: String(body.authorHandle || "@curator").trim(),
      country: String(body.country || "대한민국").trim(),
      city: String(body.city || "서울").trim(),
      district: body.district ? String(body.district).trim() : undefined,
      address: String(body.address || "").trim(),
      lat: Number(body.lat),
      lng: Number(body.lng),
      summary: Array.isArray(body.summary) ? body.summary.filter(Boolean).map(String) : [],
      highlights: Array.isArray(body.highlights) ? body.highlights.filter(Boolean).map(String) : [],
      tips: String(body.tips || "").trim(),
      priceRange: body.priceRange ? String(body.priceRange).trim() : undefined,
      tags: Array.isArray(body.tags) ? body.tags.filter(Boolean).map(String) : [],
      imageUrl:
        String(body.imageUrl || "").trim() ||
        "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=900&q=80",
      savedCount: Number(body.savedCount ?? 1),
      createdAt: new Date().toISOString(),
    };

    if (!spot.title || Number.isNaN(spot.lat) || Number.isNaN(spot.lng)) {
      return NextResponse.json(
        { error: "제목과 유효한 위도/경도 좌표가 필요합니다." },
        { status: 400 }
      );
    }

    const created = await addSpot(spot);
    return NextResponse.json({ spot: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl.trim() : "";
    if (!id) {
      return NextResponse.json({ error: "id가 필요합니다." }, { status: 400 });
    }
    const updated = await updateSpotImage(id, imageUrl);
    if (!updated) {
      return NextResponse.json({ error: "해당 스팟을 찾을 수 없습니다." }, { status: 404 });
    }
    return NextResponse.json({ spot: updated });
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id가 필요합니다." }, { status: 400 });
  }
  const removed = await deleteSpot(id);
  if (!removed) {
    return NextResponse.json({ error: "해당 스팟을 찾을 수 없습니다." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}

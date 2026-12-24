import { NextRequest, NextResponse } from "next/server";

const photoCache = new Map<string, string | null>();
const MAX_CACHE_ENTRIES = 5000;

/**
 * Official Google Places API (New) real place photo resolver.
 * Set GOOGLE_PLACES_API_KEY in .env.local to automatically fetch real Google Maps
 * place photos for spots that don't have a Wikimedia Commons photograph (e.g., local
 * boutiques, perfume houses, cafes), which SpotDetailModal then renders in anime style.
 */
export async function GET(request: NextRequest) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ configured: false, photoUrl: null });
  }

  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title")?.trim() || "";
  const city = searchParams.get("city")?.trim() || "";
  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));

  if (!title) {
    return NextResponse.json({ configured: true, photoUrl: null }, { status: 400 });
  }

  const cacheKey = `${title.toLowerCase()}|${city.toLowerCase()}|${
    Number.isFinite(lat) ? lat.toFixed(3) : ""
  }|${Number.isFinite(lng) ? lng.toFixed(3) : ""}`;

  if (photoCache.has(cacheKey)) {
    return NextResponse.json({ configured: true, photoUrl: photoCache.get(cacheKey) ?? null });
  }

  try {
    const textQuery = city ? `${title} ${city}` : title;
    const body: Record<string, unknown> = {
      textQuery,
      maxResultCount: 1,
    };
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      body.locationBias = {
        circle: {
          center: { latitude: lat, longitude: lng },
          radius: 1500.0,
        },
      };
    }

    const searchRes = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": "places.photos",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });

    if (!searchRes.ok) {
      return NextResponse.json({ configured: true, photoUrl: null });
    }

    const searchData = (await searchRes.json()) as {
      places?: Array<{ photos?: Array<{ name?: string }> }>;
    };
    const photoName = searchData.places?.[0]?.photos?.[0]?.name;
    if (!photoName) {
      if (photoCache.size < MAX_CACHE_ENTRIES) photoCache.set(cacheKey, null);
      return NextResponse.json({ configured: true, photoUrl: null });
    }

    const mediaRes = await fetch(
      `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=900&skipHttpRedirect=true&key=${encodeURIComponent(
        apiKey
      )}`,
      { signal: AbortSignal.timeout(8000) }
    );

    if (!mediaRes.ok) {
      return NextResponse.json({ configured: true, photoUrl: null });
    }

    const mediaData = (await mediaRes.json()) as { photoUri?: string };
    const photoUrl = mediaData.photoUri || null;

    if (photoCache.size < MAX_CACHE_ENTRIES) {
      photoCache.set(cacheKey, photoUrl);
    }
    return NextResponse.json({ configured: true, photoUrl });
  } catch {
    return NextResponse.json({ configured: true, photoUrl: null });
  }
}

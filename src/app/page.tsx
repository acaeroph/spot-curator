import SpotExplorer from "@/components/SpotExplorer";
import {
  getCitySpotCounts,
  getCourses,
  getSpotsByCity,
  getSpotsByIds,
} from "@/lib/store";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams?: Promise<{ city?: string; spot?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedParams = searchParams ? await searchParams : {};
  const requestedCity = resolvedParams?.city?.trim();
  const requestedSpotId = resolvedParams?.spot?.trim();

  const [citySpotCounts, courses] = await Promise.all([
    getCitySpotCounts(),
    getCourses(),
  ]);

  let targetCity =
    requestedCity && requestedCity !== "전체"
      ? requestedCity
      : citySpotCounts["런던"]
        ? "런던"
        : Object.keys(citySpotCounts)[0] ?? "런던";

  let extraSpot: Awaited<ReturnType<typeof getSpotsByIds>> = [];
  if (requestedSpotId) {
    extraSpot = await getSpotsByIds([requestedSpotId]);
    if (!requestedCity && extraSpot[0]?.city) {
      targetCity = extraSpot[0].city;
    }
  }

  const citySpots = await getSpotsByCity(targetCity);
  const seen = new Set(citySpots.map((s) => s.id));
  const initialSpots = [
    ...citySpots,
    ...extraSpot.filter((s) => !seen.has(s.id)),
  ];

  return (
    <SpotExplorer
      initialSpots={initialSpots}
      initialCourses={courses}
      initialCity={targetCity}
      initialCitySpotCounts={citySpotCounts}
    />
  );
}

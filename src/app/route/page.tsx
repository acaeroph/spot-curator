import { getSpots } from "@/lib/store";
import RoutePageClient from "@/components/RoutePageClient";

export const dynamic = "force-dynamic";

export default async function RoutePage() {
  const spots = await getSpots();
  return <RoutePageClient initialSpots={spots} />;
}

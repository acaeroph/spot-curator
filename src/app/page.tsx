import SpotExplorer from "@/components/SpotExplorer";
import { getCourses, getSpots } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [spots, courses] = await Promise.all([getSpots(), getCourses()]);

  return <SpotExplorer initialSpots={spots} initialCourses={courses} />;
}

import type { Category, Spot } from "@/types";
import { getSpotAnimeIllustration } from "@/lib/spotIllustration";

/**
 * Cute Studio-Ghibli-inspired pastel anime illustration stand-in for spots
 * without a licensed photograph (AGENTS.md 4.1).
 */
export default function CategoryPlaceholder({
  category,
  spot,
}: {
  category: Category;
  spot?: Pick<Spot, "category" | "title" | "subtitle" | "highlights" | "tags" | "country">;
  variant?: "light" | "dark";
  iconClassName?: string;
}) {
  const src = getSpotAnimeIllustration(spot, category);
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#fffaf2]">
      <img
        src={src}
        alt={spot?.title ?? "스팟 일러스트"}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

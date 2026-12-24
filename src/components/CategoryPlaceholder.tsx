import { MapPin } from "lucide-react";
import type { Category, Spot } from "@/types";

const TONES: Record<Category, string> = {
  beauty: "from-[#f9dce6] via-[#f4e4f7] to-[#2e1e2b]",
  food: "from-[#fbe7c6] via-[#f7d8c4] to-[#2f2018]",
  travel: "from-[#d4ecfb] via-[#dce8f8] to-[#1c2938]",
};

/**
 * Clean minimal editorial stand-in when a spot has no real photo yet
 * (no repetitive generic clipart or color-swapped icons).
 */
export default function CategoryPlaceholder({
  category,
  spot,
}: {
  category: Category;
  spot?: Pick<Spot, "id" | "category" | "title" | "subtitle" | "highlights" | "tags" | "country" | "city" | "lat" | "lng">;
  variant?: "light" | "dark";
  iconClassName?: string;
}) {
  return (
    <div
      className={`relative flex h-full w-full items-start justify-center bg-gradient-to-br pt-7 ${TONES[spot?.category ?? category]}`}
    >
      <div className="flex flex-col items-center gap-1 text-center opacity-70">
        <MapPin className="h-5 w-5 text-slate-700/75" strokeWidth={1.7} aria-hidden="true" />
        <span className="rounded-full bg-white/75 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-700 backdrop-blur-xs">
          실제 사진은 구글 지도에서 확인
        </span>
      </div>
    </div>
  );
}

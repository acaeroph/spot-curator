import { Landmark, Sparkles, UtensilsCrossed } from "lucide-react";
import type { Category } from "@/types";

const ICONS = { beauty: Sparkles, food: UtensilsCrossed, travel: Landmark } as const;

const TONES: Record<Category, { light: string; dark: string }> = {
  beauty: { light: "bg-rose-50 text-rose-300", dark: "bg-gradient-to-br from-rose-900 to-slate-900 text-rose-200/25" },
  food: { light: "bg-amber-50 text-amber-300", dark: "bg-gradient-to-br from-amber-900 to-slate-900 text-amber-200/25" },
  travel: { light: "bg-sky-50 text-sky-300", dark: "bg-gradient-to-br from-sky-900 to-slate-900 text-sky-200/25" },
};

/** Quiet stand-in for spots without a licensed photo (AGENTS.md 4.1). */
export default function CategoryPlaceholder({
  category,
  variant = "light",
  iconClassName = "h-7 w-7",
}: {
  category: Category;
  variant?: "light" | "dark";
  iconClassName?: string;
}) {
  const Icon = ICONS[category];
  return (
    <div className={`flex h-full w-full items-center justify-center ${TONES[category][variant]}`}>
      <Icon className={iconClassName} strokeWidth={1.5} aria-hidden="true" />
    </div>
  );
}

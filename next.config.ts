import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

// `next dev` uses .next; `next build` / `next start` use .next-build,
// so running a build never overwrites a running dev server's files.
export default function nextConfig(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next" : ".next-build",
    images: {
      unoptimized: true,
    },
  };
}

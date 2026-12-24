import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PinNote — 파스텔 여행 지도 & 플래너",
    short_name: "PinNote",
    description:
      "전 세계 20만 여행 스팟을 파스텔 동화 지도, 하루 동선, 도시 연결 루트, 여행 여권으로 계획하고 기록하세요.",
    start_url: "/",
    display: "standalone",
    background_color: "#fffaf2",
    theme_color: "#f43f5e",
    lang: "ko",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}

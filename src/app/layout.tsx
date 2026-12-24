import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PinNote — 파스텔 여행 지도 & 플래너",
  description:
    "전 세계 뷰티·맛집·여행 스팟을 파스텔 동화 지도, 하루 동선, 도시 연결 루트, 여행 여권으로 탐색하고 계획하세요.",
  appleWebApp: {
    capable: true,
    title: "PinNote",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#f43f5e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://tiles.openfreemap.org" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://tiles.openfreemap.org" />
      </head>
      <body className="antialiased selection:bg-rose-100 selection:text-rose-900">
        {children}
      </body>
    </html>
  );
}

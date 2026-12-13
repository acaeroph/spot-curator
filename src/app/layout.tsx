import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PinNote — 뷰티·맛집·세계 여행 지도",
  description:
    "글로벌 뷰티, 맛집, 세계 여행 스팟을 지도와 코스로 탐색하세요.",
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

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PinNote — 샤오홍슈 · 인스타그램 뷰티·맛집·세계 여행 지도",
  description:
    "샤오홍슈(레드북)와 인스타그램에서 정리한 글로벌 뷰티, 맛집, 세계 여행 스팟을 지도와 코스로 탐색하세요.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased selection:bg-rose-100 selection:text-rose-900">
        {children}
      </body>
    </html>
  );
}

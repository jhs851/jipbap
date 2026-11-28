import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "집밥 플래너",
  description: "일주일 식단을 정하고 장보기 목록을 만든다",
  // 검색 엔진 제외 (T8). 같은 표시가 모든 응답의 X-Robots-Tag 헤더에도 있다 (next.config.ts).
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

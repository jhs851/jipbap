import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "집밥 플래너",
  description: "일주일 식단을 정하고 장보기 목록을 만든다",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}

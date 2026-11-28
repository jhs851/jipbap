import type { Metadata, Viewport } from "next";
import { BottomTabs } from "./_components/bottom-tabs";
import "./globals.css";

// Pretendard 가변 글꼴의 다이내믹 서브셋 (docs/design.md 1.4). 외부에서 불러온다 (T8: 자체 호스팅하지 않음).
const PRETENDARD_STYLESHEET =
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";

export const metadata: Metadata = {
  title: "집밥 플래너",
  description: "일주일 식단을 정하고 장보기 목록을 만든다",
  // 검색 엔진 제외 (T8). 같은 표시가 모든 응답의 X-Robots-Tag 헤더에도 있다 (next.config.ts).
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  // 화면 모드는 폰 설정을 따른다 (V3). CSS가 오기 전의 바탕색도 모드를 따르게 한다.
  colorScheme: "light dark",
  // 하단 탭이 아이폰 아래 안전 영역 값을 읽을 수 있게 한다 (globals.css의 pb-safe-area).
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <head>
        <link rel="stylesheet" href={PRETENDARD_STYLESHEET} />
      </head>
      <body className="break-keep bg-canvas font-sans text-body text-ink">
        {/* 넓은 화면에서도 내용과 하단 탭이 폭 480px 열 안에 놓인다. 가로 모드에서는 좌우 안전 영역만큼 더 들인다 (docs/design.md 1.1) */}
        <div className="mx-auto flex min-h-dvh max-w-column flex-col px-safe-area">
          {/* 화면이 아래 고정 줄을 하단 탭 바로 위에 붙일 수 있게 세로 flex로 둔다 (식단 화면 2.1) */}
          <main className="flex flex-1 flex-col">{children}</main>
          <BottomTabs />
        </div>
      </body>
    </html>
  );
}

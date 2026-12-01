import type { Metadata, Viewport } from "next";
import "./globals.css";

// Pretendard 가변 글꼴의 다이내믹 서브셋 (docs/design.md 1.4, design-v2 23.5 "글꼴은 v1 웹 그대로"). 외부에서 불러온다 (T8).
const PRETENDARD_STYLESHEET =
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";

export const metadata: Metadata = {
  // 브라우저 탭 제목 (design-v2 23.2)
  title: "집밥",
  description: "집밥은 이제 iOS 앱에서 씁니다",
  // 검색 엔진 제외 (T8). 같은 표시가 모든 응답의 X-Robots-Tag 헤더에도 있다 (next.config.ts).
  robots: { index: false, follow: false },
  // Search Console 소유 확인 (URL 접두어 속성, HTML 태그 방식). Google OAuth 브랜드 확인의 홈페이지 요건이다.
  // 공개 페이지에 나가는 확인용 값이라 비밀이 아니다. noindex 페이지도 이 태그로 확인된다.
  verification: { google: "WPb2VaW1V0smKIRjQ1Rjz9eGUMp9bClEtU_eR0gSgTI" },
};

export const viewport: Viewport = {
  // 화면 모드는 기기 설정을 따른다 (V3, design-v2 23.5). CSS가 오기 전의 바탕색도 모드를 따르게 한다.
  colorScheme: "light dark",
  // 홈 화면 바로가기(전체 화면)로 열 때 좌우 안전 영역 값을 읽을 수 있게 한다
  viewportFit: "cover",
};

/**
 * v1 웹 화면을 걷어낸 뒤(F2-30)의 바탕: 안내 한 장(app/page.tsx)과 404만 남는다. 탭 막대는 없다 (design-v2 23.2).
 * 넓은 화면에서도 폭 480px 가운데 열 (docs/design.md 1.1).
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <head>
        <link rel="stylesheet" href={PRETENDARD_STYLESHEET} />
      </head>
      <body className="break-keep bg-canvas font-sans text-body text-ink">
        <main className="mx-auto flex min-h-dvh max-w-column flex-col px-safe-area">
          {children}
        </main>
      </body>
    </html>
  );
}

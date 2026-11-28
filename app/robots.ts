import type { MetadataRoute } from "next";

/**
 * 검색 엔진 제외 (T8). 수집은 막지 않고, 색인은 모든 응답의 noindex 표시로 막는다.
 *
 * robots.txt에서 수집을 전부 막으면(Disallow: /) 검색 엔진이 페이지를 읽지 못해
 * noindex 표시도 보지 못한다. 그러면 다른 곳에 링크가 걸렸을 때 주소만 검색 결과에
 * 나올 수 있다 (Google 검색 문서). 그래서 수집은 열어 두고 noindex를 읽게 한다.
 * noindex는 next.config.ts의 X-Robots-Tag 헤더와 app/layout.tsx의 metadata.robots에 있다.
 * 근거와 버린 대안은 docs/stack.md의 T8.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
  };
}

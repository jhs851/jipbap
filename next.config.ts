import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  /**
   * v1 웹 화면이 있던 주소 (F2-30, design-v2 23.1). 웹 화면을 걷어낸 뒤 같은 안내 한 장(app/page.tsx)을 주소 그대로 보인다.
   * 옛 즐겨찾기·홈 화면 바로가기로 들어와도 고장으로 보이지 않게 한다. 그 밖의 없는 주소는 일반 404다.
   * 식단 화면은 `/`(주가 실린 `/?week=…` 포함)라 따로 적지 않는다. `/api/…`는 상관없다.
   */
  async rewrites() {
    return [
      "/shopping",
      "/recipes",
      "/recipes/new",
      "/recipes/:id",
      "/settings",
    ].map((source) => ({ source, destination: "/" }));
  },
  async headers() {
    return [
      {
        // 검색 엔진 제외 (T8): 모든 응답에 "색인하지 말라"는 표시를 붙인다.
        // 화면뿐 아니라 정적 파일과 robots.txt 응답에도 붙는다.
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default nextConfig;

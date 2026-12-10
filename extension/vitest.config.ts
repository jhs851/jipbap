import { defineConfig } from "vitest/config";

// 웹뷰 주입이 쓰는 순수 모듈의 단위 테스트 (Q-EXT7 가의 (1)). Playwright e2e(e2e/mobile-cart/)는 여기서 돌지 않는다.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
  },
});

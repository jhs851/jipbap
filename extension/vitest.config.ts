import { defineConfig } from "vitest/config";
import { WxtVitest } from "wxt/testing/vitest-plugin";

// 확장의 단위 테스트 (Q-EXT7 가의 (1)). Playwright E2E(e2e/)는 여기서 돌지 않는다.
export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    include: ["src/**/*.test.ts"],
  },
});

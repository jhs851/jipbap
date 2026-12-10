import { defineConfig } from "@playwright/test";

/**
 * 모바일 쿠팡 담기 모듈 e2e (F3-40·F3-43·F3-44의 화면과 상관없는 부분, decisions 391행 ①).
 *
 * - 확장을 띄우지 않는다. src/mobile-cart/를 한 파일로 묶어(e2e/mobile-cart/build-module.ts) 가짜 모바일 쿠팡 상품 화면에 넣고 부른다 —
 *   Safari 콘텐츠 스크립트와 앱 웹뷰 주입 스크립트 어느 쪽 운반 층에도 기대지 않는다는 확인이다.
 * - `https://www.coupang.com/**`는 전부 e2e/mobile-cart/fixtures/의 가짜 페이지로 돌려준다. **진짜 쿠팡에는 요청을 보내지 않는다.**
 * - 서버·DB가 필요 없어 playwright.config.ts(확장 e2e)와 따로 돈다: `pnpm e2e:mobile`.
 */
export default defineConfig({
  testDir: "./e2e/mobile-cart",
  testMatch: "**/*.mobile.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  globalSetup: "./e2e/mobile-cart/build-module.ts",
  use: {
    channel: "chromium",
    trace: "retain-on-failure",
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  },
});

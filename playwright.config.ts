import { defineConfig } from "@playwright/test";

// 개발 서버(3000)와 겹치지 않는 포트에서 E2E 전용 서버를 띄운다.
const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;

// 폰과 같은 조건: 터치, 모바일 뷰포트, 한국어, 한국 시간
const PHONE = {
  isMobile: true,
  hasTouch: true,
  locale: "ko-KR",
  timezoneId: "Asia/Seoul",
};

export default defineConfig({
  testDir: "./e2e",
  // Vitest의 기본 패턴(*.test.ts, *.spec.ts)과 겹치지 않는 이름을 쓴다. `pnpm check`는 E2E를 돌리지 않는다 (F4).
  testMatch: "**/*.e2e.ts",
  // 테스트용 DB를 하나만 쓰므로 한 번에 하나씩 돌린다 (docs/stack.md 12.1의 R5)
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
  },
  // QA가 폰 화면을 확인하는 두 폭 (docs/tickets.md의 fe 공통 조건)
  projects: [
    {
      name: "width-360",
      use: { ...PHONE, viewport: { width: 360, height: 740 } },
    },
    {
      name: "width-430",
      use: { ...PHONE, viewport: { width: 430, height: 932 } },
    },
  ],
  // 운영 빌드로 확인한다 (Next.js 문서의 권고). 이미 떠 있는 서버는 쓰지 않는다.
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

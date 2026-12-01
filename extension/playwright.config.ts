import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";
import { E2E_AUTH_SECRET } from "../db/e2e/account.ts";
import { LOCAL_E2E_PORT } from "../db/e2e/local-target.ts";
import { readE2eServerEnv } from "../db/e2e/server-env.ts";

/**
 * 쿠팡 확장 E2E (Q-EXT7 가의 (2), docs/stack-v2.md 쿠팡 확장 절).
 *
 * - 확장은 `pnpm build:e2e`(서버 주소 127.0.0.1:3100)로 만든 것을 Playwright의 Chromium에 띄운다 (e2e/extension-test.ts).
 * - 쿠팡 페이지는 `context.route`로 e2e/fixtures/의 가짜 페이지를 돌려준다. **진짜 쿠팡에는 요청을 보내지 않는다.**
 * - 서버와 DB는 웹 E2E와 같은 것(docs/api-v2.md 7.2)이라 같은 포트를 쓴다. `pnpm e2e`는 공용 테스트 잠금을 잡고 돈다.
 */
const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
/**
 * 서버(Next)와 E2E DB를 띄울 저장소 폴더. 보통은 이 저장소다.
 * 다른 역할이 작업 중인 코드 때문에 지금 작업 트리의 `next build`가 깨져 있으면, 커밋된 코드를 꺼낸 git worktree 폴더를 준다
 * (예: `JIPBAP_E2E_SERVER_ROOT=<worktree> pnpm --filter extension e2e`). 확장 자체는 이 폴더에서 빌드한다.
 */
const SERVER_ROOT = process.env.JIPBAP_E2E_SERVER_ROOT ?? REPO_ROOT;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  // 테스트용 DB를 하나만 쓰므로 한 번에 하나씩 돌린다 (루트 playwright.config.ts와 같다)
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  globalSetup: "./e2e/build-extension.ts",
  use: {
    trace: "retain-on-failure",
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  },
  webServer: [
    {
      command: "pnpm e2e:db",
      cwd: SERVER_ROOT,
      port: LOCAL_E2E_PORT,
      reuseExistingServer: false,
    },
    {
      command: `pnpm build && pnpm start --port ${PORT}`,
      cwd: SERVER_ROOT,
      url: BASE_URL,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        // 빼면 안 된다: 빼면 서버가 .env.local의 개발용 DB에 접속한다 (루트 playwright.config.ts와 같은 이유)
        ...readE2eServerEnv(),
        // 로그인 라이브러리(v3): E2E 전용 서명 키(개발 전용, 운영 비밀 아님)와 이 서버 주소. 없으면 서버가 모든 요청에서 멈춘다
        BETTER_AUTH_SECRET: E2E_AUTH_SECRET,
        BETTER_AUTH_URL: BASE_URL,
        // F2-28 2번의 오늘: 2026-12-06(일)
        E2E_TODAY: "2026-12-06",
      },
    },
  ],
});

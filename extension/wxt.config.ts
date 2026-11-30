import { defineConfig } from "wxt";

/**
 * 쿠팡 PC Chrome 확장 (docs/stack-v2.md "쿠팡 확장 절", F2-27 컨펌 2026-11-30).
 *
 * 서버 주소는 빌드 모드마다 여기 한 곳에서 정한다 (E.3 "서버 주소"). 공개 주소라 비밀이 아니다.
 * 앱의 eas.json(빌드 설정마다 EXPO_PUBLIC_API_BASE_URL)과 같은 생각이다. 비밀 값은 넣지 않는다.
 * host_permissions에는 그 서버 하나와 쿠팡만 둔다 (E.3 "권한").
 */
const API_BASE_URL_BY_MODE = {
  // `pnpm build` (심바가 설치하는 것)
  production: "https://jipbap.vercel.app",
  // `pnpm dev` (로컬 `pnpm dev` 서버, 개발용 DB)
  development: "http://localhost:3000",
  // `pnpm build:e2e` (E2E 서버, docs/api-v2.md 7.2)
  e2e: "http://127.0.0.1:3100",
} as const;

type BuildMode = keyof typeof API_BASE_URL_BY_MODE;

function isBuildMode(mode: string): mode is BuildMode {
  return Object.hasOwn(API_BASE_URL_BY_MODE, mode);
}

function apiBaseUrlFor(mode: string): string {
  if (!isBuildMode(mode)) {
    throw new Error(
      `모르는 빌드 모드: ${mode} (production, development, e2e 중 하나)`,
    );
  }
  return API_BASE_URL_BY_MODE[mode];
}

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  // 보이지 않는 자동 import는 끈다. 쓰는 것은 모두 import 줄로 적는다 (E.2 Q-EXT1 가의 단점).
  imports: false,
  // 정식 Chrome은 Chrome 137부터 --load-extension을 막아 자동 열기가 안 된다. 평소 Chrome에 손으로 로드한다 (E.5).
  webExt: { disabled: true },
  vite: ({ mode }) => ({
    define: {
      "import.meta.env.JIPBAP_API_BASE_URL": JSON.stringify(
        apiBaseUrlFor(mode),
      ),
    },
  }),
  manifest: ({ mode }) => ({
    name: "집밥 장보기",
    description: "쿠팡 화면에 이번 주 집밥 장보기 목록을 띄운다",
    // storage: 펼침·보던 주·스크롤·마지막 장보기를 storage.session에 둔다 (design-v2 20.2·20.8).
    permissions: ["storage"],
    host_permissions: [
      "https://www.coupang.com/*",
      // 장바구니 (별도 호스트, design-v2 20.1). 콘텐츠 스크립트 matches와 같게 둔다
      "https://cart.coupang.com/*",
      `${new URL(apiBaseUrlFor(mode)).origin}/*`,
    ],
    // 도구 막대 아이콘. 목록이 붙은 쿠팡 탭에서는 펴고 접고, 그 밖에서는 팝업 안내 (design-v2 20.9, src/background/tab-status.ts). 팝업(popup.html)은 entrypoints/popup/에서 WXT가 manifest에 넣는다.
    action: { default_title: "집밥 장보기" },
  }),
});

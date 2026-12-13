import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // mobile/(Expo 앱)은 자기 테스트(jest-expo)를 가진다 (docs/stack-v2.md F.9 R3).
    // extension/(웹뷰 주입 순수 모듈)도 자기 Vitest 설정으로 돈다 (stack-v2 E.16).
    exclude: [...configDefaults.exclude, "mobile/**", "extension/**"],
    // 식단 생성 테스트는 "생성 반복 검사"(시드 100개)를 한 테스트 안에서 돌린다. B3-82(레시피 고르게 쓰기) 뒤 생성 한 번이
    // 20~300ms라 기본 5초를 넘는다. 여러 에이전트가 함께 돌려 컴퓨터가 바쁠 때도 넘지 않게 넉넉히 둔다.
    testTimeout: 120_000,
    alias: {
      // data/의 파일이 첫 줄에 적는 `import "server-only"`를 테스트에서는 빈 모듈로 바꾼다.
      "server-only": fileURLToPath(
        new URL("./data/testing/server-only.ts", import.meta.url),
      ),
    },
  },
});

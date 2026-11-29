import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // mobile/(Expo 앱)은 자기 테스트(jest-expo)를 가진다 (docs/stack-v2.md F.9 R3).
    // extension/(쿠팡 Chrome 확장)도 자기 Vitest 설정(WXT 가짜 브라우저)으로 돈다 (stack-v2 쿠팡 확장 절).
    exclude: [...configDefaults.exclude, "mobile/**", "extension/**"],
    alias: {
      // data/의 파일이 첫 줄에 적는 `import "server-only"`를 테스트에서는 빈 모듈로 바꾼다.
      "server-only": fileURLToPath(
        new URL("./data/testing/server-only.ts", import.meta.url),
      ),
    },
  },
});

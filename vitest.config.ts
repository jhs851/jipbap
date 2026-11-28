import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    alias: {
      // data/의 파일이 첫 줄에 적는 `import "server-only"`를 테스트에서는 빈 모듈로 바꾼다.
      "server-only": fileURLToPath(
        new URL("./data/testing/server-only.ts", import.meta.url),
      ),
    },
  },
});

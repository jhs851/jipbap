import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** E2E 전에 확장을 E2E 모드(서버 127.0.0.1:3100)로 새로 빌드한다. 지난 빌드를 쓰지 않는다. */
export default function buildExtension(): void {
  execFileSync("pnpm", ["build:e2e"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    stdio: "inherit",
  });
}

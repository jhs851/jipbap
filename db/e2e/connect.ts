/**
 * E2E 테스트용 DB에 접속한다. 주소 검사(db/e2e/e2e-target.ts)를 통과해야만 접속한다.
 * db/e2e/의 명령과 준비 함수는 전부 이 함수로만 접속한다. 앱이 쓰는 주소로는 접속하지 않는다.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { type AppDatabase, connect } from "../client.ts";
import { assertE2eTarget } from "./e2e-target.ts";

/**
 * .env.local의 값을 읽어 들인다. 이미 환경에 있는 값은 덮어쓰지 않는다.
 * Playwright는 .env.local을 읽어 주지 않아서, 테스트에서 준비 함수를 부를 때 필요하다.
 * pnpm 명령은 실행할 때 이미 읽으므로 한 번 더 불러도 달라지는 것이 없다.
 */
export function loadLocalEnv(): void {
  const path = resolve(process.cwd(), ".env.local");
  if (existsSync(path)) process.loadEnvFile(path);
}

export function connectE2e(): { db: AppDatabase; close: () => Promise<void> } {
  loadLocalEnv();
  assertE2eTarget(process.env);
  return connect("E2E_DATABASE_URL_SESSION");
}

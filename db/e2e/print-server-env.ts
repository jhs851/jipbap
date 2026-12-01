/**
 * E2E 앱 서버의 환경 변수(db/e2e/server-env.ts의 readE2eServerEnv)를 한 줄에 하나씩 `이름=값`으로 찍는다.
 * 셸 스크립트(mobile/scripts/maestro.sh)가 값을 따로 적지 않고 이것을 읽어 `env`에 넘긴다. 값은 모두 개발 전용이다.
 */
import { readE2eServerEnv } from "./server-env.ts";

for (const [name, value] of Object.entries(readE2eServerEnv())) {
  console.log(`${name}=${value}`);
}

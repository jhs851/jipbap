/**
 * E2E 테스트 때 앱 서버에 줄 환경 변수를 만든다. playwright.config.ts의 webServer.env에 펼쳐 넣는다.
 *
 * 앱은 DATABASE_URL로 접속한다. 여기서 그 값을 E2E 테스트용 DB의 주소로 바꿔 준다.
 * 이 값을 주지 않으면 `next start`가 .env.local의 개발용 주소를 읽어, 테스트가 개발용 DB에 식단을 쓰게 된다.
 * E2E용 주소가 없거나 앱이 쓰는 DB와 같으면 무엇을 해야 하는지 적힌 오류를 던진다.
 */
import { loadLocalEnv } from "./connect.ts";
import {
  assertE2eTarget,
  E2E_APP_URL_ENV,
  E2E_SESSION_URL_ENV,
} from "./e2e-target.ts";

export function readE2eServerEnv(): {
  DATABASE_URL: string;
  DATABASE_URL_SESSION: string;
} {
  loadLocalEnv();
  assertE2eTarget(process.env);
  return {
    DATABASE_URL: process.env[E2E_APP_URL_ENV] ?? "",
    DATABASE_URL_SESSION: process.env[E2E_SESSION_URL_ENV] ?? "",
  };
}

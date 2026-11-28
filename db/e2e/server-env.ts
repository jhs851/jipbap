/**
 * E2E 테스트 때 앱 서버에 줄 환경 변수. playwright.config.ts의 webServer.env에 펼쳐 넣는다.
 *
 * 앱은 DATABASE_URL로 접속한다. 여기서 그 값을 E2E용 로컬 DB의 주소로 바꿔 준다.
 * 이 값을 주지 않으면 `next start`가 .env.local의 개발용 주소를 읽어, 테스트가 개발용 DB에 식단을 쓰게 된다.
 */
import { LOCAL_E2E_DATABASE_URL } from "./local-target.ts";

export function readE2eServerEnv(): {
  DATABASE_URL: string;
  DATABASE_URL_SESSION: string;
} {
  return {
    DATABASE_URL: LOCAL_E2E_DATABASE_URL,
    DATABASE_URL_SESSION: LOCAL_E2E_DATABASE_URL,
  };
}

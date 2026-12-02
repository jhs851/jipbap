/**
 * E2E 테스트 때 앱 서버에 줄 환경 변수를 한곳에 모은다. 쿠팡 확장 E2E는 extension/playwright.config.ts의 webServer.env에 펼쳐 넣고,
 * 앱 Maestro는 mobile/scripts/maestro.sh가 `node db/e2e/print-server-env.ts`로 같은 값을 받아 서버를 띄운다
 * (README "E2E 테스트 서버와 잠금", docs/api-v2.md 7.2).
 *
 * - DATABASE_URL·DATABASE_URL_SESSION: E2E용 로컬 DB의 주소. 이 값을 주지 않으면 `next start`가 .env.local의 개발용 주소를 읽어,
 *   테스트가 개발용 DB에 식단을 쓰게 된다.
 * - BETTER_AUTH_SECRET·BETTER_AUTH_URL: 로그인 라이브러리(v3)의 E2E 전용 서명 키와 이 서버 주소. 없으면 서버가 모든 요청에서 멈춘다.
 *   서명 키는 개발 전용이고 운영 비밀이 아니다 (db/e2e/account.ts).
 * - ANTHROPIC_API_KEY: 늘 빈 값. `next start`는 .env.local을 읽지만 이미 있는 환경 변수는 덮지 않는다(빈 값도 "있음"이다,
 *   Next 문서 "Environment Variable Load Order", server-env.test.ts에서 @next/env로 확인). 그래서 .env.local에 실제 키가 있어도
 *   E2E 서버는 키 없이 뜨고 실제 Claude를 부르지 않는다. AI가 필요한 흐름은 가짜 AI(E2E_AI_SCRIPT)를 쓴다.
 *   서버 쪽에도 같은 막이 있다: E2E 서버에서는 키가 있어도 hasAiKey()가 거짓이다 (data/ai/claude.ts).
 */
import { E2E_AUTH_SECRET } from "./account.ts";
import { LOCAL_E2E_DATABASE_URL } from "./local-target.ts";

/** E2E 앱 서버의 포트와 주소. 확장 E2E 빌드(extension/wxt.config.ts의 e2e)와 앱 Maestro 번들이 이 주소로 부른다. */
export const E2E_SERVER_PORT = 3100;
export const E2E_SERVER_BASE_URL = `http://127.0.0.1:${E2E_SERVER_PORT}`;

export type E2eServerEnv = {
  DATABASE_URL: string;
  DATABASE_URL_SESSION: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  ANTHROPIC_API_KEY: "";
};

export function readE2eServerEnv(): E2eServerEnv {
  return {
    DATABASE_URL: LOCAL_E2E_DATABASE_URL,
    DATABASE_URL_SESSION: LOCAL_E2E_DATABASE_URL,
    BETTER_AUTH_SECRET: E2E_AUTH_SECRET,
    BETTER_AUTH_URL: E2E_SERVER_BASE_URL,
    ANTHROPIC_API_KEY: "",
  };
}

/**
 * E2E 테스트용 "오늘 고정" 값을 읽는다 (B-21 1·2번). 순수 함수다. 환경 변수와 쿠키 값을 인자로 받는다.
 *
 * - 환경 변수 E2E_TODAY에 날짜(YYYY-MM-DD)가 있으면 서버의 오늘이 그 날짜가 된다.
 * - 고정이 켜져 있을 때만, 요청에 실린 날짜가 환경 변수의 날짜보다 먼저 쓰인다.
 *   테스트 도중에 "날짜가 바뀐 뒤"를 만들 때 쓴다 (F-12 3번). 고정이 꺼져 있으면 요청의 값은 읽지 않는다.
 *   웹 화면은 쿠키 e2e-today로, 앱용 API는 머리글 X-E2E-Today로 싣는다 (B2-01 4번, docs/api-v2.md 7.2).
 * - Vercel에서 도는 배포본은 어느 쪽도 읽지 않는다. Vercel은 빌드와 실행 환경에 VERCEL=1을 넣어 준다.
 */
import { isDateString } from "../domain/date.ts";

/** 서버를 띄울 때 주는 환경 변수의 이름. */
export const FIXED_TODAY_ENV = "E2E_TODAY";
/** 테스트 도중에 날짜를 바꿀 때 쓰는 쿠키의 이름 (웹 화면). */
export const FIXED_TODAY_COOKIE = "e2e-today";
/** 테스트 도중에 날짜를 바꿀 때 쓰는 머리글의 이름 (앱용 API). 머리글 이름은 대소문자를 가리지 않는다. */
export const FIXED_TODAY_HEADER = "X-E2E-Today";

const VERCEL_MARKERS = ["VERCEL", "VERCEL_ENV", "VERCEL_URL"] as const;

type Env = Record<string, string | undefined>;

function isSet(value: string | undefined): value is string {
  return value !== undefined && value.trim() !== "";
}

/** 오늘 고정이 켜져 있는지. 켜져 있을 때만 쿠키·머리글을 읽으면 된다. */
export function isTodayFixed(env: Env): boolean {
  if (VERCEL_MARKERS.some((name) => isSet(env[name]))) return false;
  return isSet(env[FIXED_TODAY_ENV]);
}

/**
 * 고정된 오늘을 돌려준다. 고정이 꺼져 있으면 null이다 (실제 날짜를 쓴다).
 * 환경 변수의 값이 날짜가 아니면 오류를 던진다. 고정한 줄 알고 실제 날짜로 테스트가 도는 일을 막는다.
 * 요청에 실린 값(쿠키 또는 머리글)이 날짜가 아니면 무시한다 (밖에서 온 값이다).
 */
export function readFixedToday(
  env: Env,
  requestValue: string | undefined,
): string | null {
  if (!isTodayFixed(env)) return null;
  const fromEnv = env[FIXED_TODAY_ENV]?.trim();
  if (!isDateString(fromEnv)) {
    throw new Error(
      `${FIXED_TODAY_ENV} 값이 날짜가 아닙니다. YYYY-MM-DD 모양으로 넣어 주세요 (예: 2026-12-06).`,
    );
  }
  return isDateString(requestValue) ? requestValue : fromEnv;
}

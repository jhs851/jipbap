/**
 * 예약 작업 요청이 Vercel에서 온 것인지 본다 (B-22 2번). 순수 함수다.
 *
 * Vercel은 프로젝트 환경 변수 CRON_SECRET의 값을 `Authorization: Bearer <값>` 헤더로 실어 보낸다
 * (Vercel 문서 "Managing Cron Jobs" > Securing cron jobs, 2026-08-11).
 *
 * - 서버에 CRON_SECRET이 없거나 비어 있으면 무조건 거절한다. "비밀이 없으면 아무나 통과"를 막는다.
 * - 비교는 두 값의 SHA-256을 timingSafeEqual로 한다. 길이나 앞 글자가 맞는지가 응답 시간으로 새지 않는다.
 * - 값은 어디에도 남기지 않는다. 돌려주는 것은 true/false뿐이다.
 */
import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function isCronRequestAuthorized(
  authorizationHeader: string | null,
  cronSecret: string | undefined,
): boolean {
  if (cronSecret === undefined || cronSecret === "") return false;
  if (authorizationHeader === null) return false;
  return timingSafeEqual(
    digest(authorizationHeader),
    digest(`Bearer ${cronSecret}`),
  );
}

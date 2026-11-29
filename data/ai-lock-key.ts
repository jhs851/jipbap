import "server-only";

/**
 * AI 잠금의 unlockKey 만들기와 검사 (B2-16 1·3·4번, docs/api-v2.md 9.2). DB를 쓰지 않는다.
 *
 * - unlockKey = HMAC-SHA256(키: 서버의 코드 AI_LOCK_CODE, 내용: "jipbap-ai-unlock-v1")의 16진수.
 *   서버는 저장하지 않고 요청마다 다시 계산해 비교한다. 만료가 없다 (v2 Q24).
 *   Vercel에서 코드를 바꾸고 재배포하면 계산 결과가 달라져 옛 값이 모두 맞지 않는다 (v2 Q26).
 * - 비교는 두 값의 SHA-256을 timingSafeEqual로 한다 (app/api/cron/wake-db/cron-auth.ts와 같다).
 * - 서버에 코드가 없거나 비어 있으면 무엇도 맞지 않는다 ("코드가 없으면 아무나 통과"를 막는다).
 * - 코드와 값은 로그에 남기지 않는다.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** HMAC의 내용. 바꾸면 모든 기기가 다시 잠긴다 (형식을 바꿀 때만 v2로 올린다). */
const UNLOCK_KEY_PURPOSE = "jipbap-ai-unlock-v1";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function sameText(a: string, b: string): boolean {
  return timingSafeEqual(digest(a), digest(b));
}

/** 서버의 코드. 없거나 비어 있으면(공백뿐인 값 포함) null이다. unlockKey는 이 값 그대로로 만든다. */
export function readServerCode(env: NodeJS.ProcessEnv): string | null {
  const code = env.AI_LOCK_CODE;
  return code === undefined || code.trim() === "" ? null : code;
}

/** 코드로 unlockKey를 만든다. */
export function unlockKeyOf(code: string): string {
  return createHmac("sha256", code).update(UNLOCK_KEY_PURPOSE).digest("hex");
}

/**
 * 받은 코드가 서버의 코드와 같은가. 서버에 코드가 없으면 false.
 * 앞뒤 공백은 양쪽 다 떼고 비교한다(붙여 넣기에 딸려 오는 공백, Vercel에 넣을 때 딸려 온 줄바꿈). 대소문자는 구분한다.
 */
export function isServerCode(
  received: string,
  env: NodeJS.ProcessEnv,
): boolean {
  const code = readServerCode(env);
  return code !== null && sameText(received.trim(), code.trim());
}

/** `Authorization: Bearer <unlockKey>` 머리글이 지금 서버의 코드로 만든 값과 맞는가. */
export function isUnlockedRequest(
  authorizationHeader: string | null,
  env: NodeJS.ProcessEnv,
): boolean {
  const code = readServerCode(env);
  if (code === null || authorizationHeader === null) return false;
  return sameText(authorizationHeader, `Bearer ${unlockKeyOf(code)}`);
}

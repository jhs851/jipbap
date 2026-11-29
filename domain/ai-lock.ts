/**
 * v2 K1 AI 잠금의 값과 결과 타입 (B2-16, docs/api-v2.md 9장). 앱이 `import type`으로 가져간다.
 *
 * - 돈이 드는 AI 기능(T1 대화 입력 전체)에만 건다. 식단·장보기·레시피·설정·평가 API는 잠금과 상관없다 (B2-16 6번).
 * - 앱은 잠금 풀기에서 받은 unlockKey를 기기의 보안 저장소에 두고, AI API에 `Authorization: Bearer <unlockKey>`로 보낸다.
 * - unlockKey에는 만료가 없다 (v2 Q24: 한 번 풀면 그 기기에서 계속). 서버의 코드를 바꾸면 옛 값이 모두 맞지 않는다 (Q26).
 */

/** 틀린 시도 제한: 이 시간 동안 (B2-16 7번, Q-API6). */
export const AI_UNLOCK_WINDOW_MINUTES = 10;
/** 틀린 시도 제한: 이 횟수만큼 틀리면 그 뒤 잠금 풀기를 멈춘다. */
export const AI_UNLOCK_MAX_FAILURES = 10;

/**
 * 잠금 풀기(POST /api/ai-lock/unlock)의 결과.
 * - wrong_code: 코드가 틀렸다 (200. 규칙에 따른 거절)
 * - too_many_attempts: 최근 10분 동안 10번 틀려 잠금 풀기를 멈췄다. 맞는 코드도 거절한다 (API에서는 429)
 * - not_configured: 서버에 잠금 코드(AI_LOCK_CODE)가 없거나 비어 있다. 어떤 코드로도 풀리지 않고, 틀린 시도로 세지 않는다
 *   (200. 서버 오류가 아니라 거절, B2-16 8번)
 *
 * 코드 비교 (B2-16 8번): 받은 코드와 서버 코드의 앞뒤 공백(줄바꿈 포함)은 떼고 비교한다(붙여 넣을 때 딸려 오는 공백).
 * 대소문자는 구분한다: 대소문자만 다른 코드는 틀린 코드다.
 */
export type UnlockAiResult =
  | { ok: true; unlockKey: string }
  | {
      ok: false;
      reason: "wrong_code" | "too_many_attempts" | "not_configured";
    };

/** 잠금 상태(GET /api/ai-lock/status)의 성공 본문. unlocked: 보낸 unlockKey가 지금 코드와 맞는가. */
export type AiLockStatus = { ok: true; unlocked: boolean };

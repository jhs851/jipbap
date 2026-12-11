/**
 * AI를 부르는 앱용 API의 입구 (v3 B3-13, docs/v3-auth-design.md 1.7의 6번, docs/api-v3.md 2장).
 *
 * 대화 입력(`POST /api/assistant/proposals`)과 할 일 적용(`…/apply`)은 runApi 대신 runAiApi로 감싼다.
 * 승인된 사용자 검사 뒤, 그 사용자의 AI가 꺼졌으면 403 ai_disabled, 유효한 AI 동의가 없으면 403 ai_consent_required이고
 * work를 부르지 않는다. 그래서 AI가 꺼진 사람의 요청은 AI 서비스에 닿지 않는다 (B3-13 1·2번).
 * 적용은 AI를 부르지 않지만 같은 입구다: 심바가 AI를 끈 뒤의 적용 요청도 ai_disabled다 (B3-13 6번).
 * v2의 AI 잠금 값(Authorization: Bearer <unlockKey>)은 더 보지 않는다. 식단·장보기·레시피·설정·평가 API는 이 검사를 거치지 않는다 (B3-13 4번).
 */
import { resolveAiAccess, resolvePhotoAiAccess } from "../../../data/access.ts";
import type { UserId } from "../../../domain/account.ts";
import { rejectAtApiLayer } from "./api-json.ts";
import { runPublicApi } from "./run-api.ts";

export function runAiApi(
  request: Request,
  work: (userId: UserId) => Promise<Response>,
): Promise<Response> {
  return runPublicApi(request, async () => {
    const result = await resolveAiAccess(request.headers);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return work(result.userId);
  });
}

/**
 * 사진 판독 주소(B3-70)의 입구. runAiApi와 같고, 사진이 든 문구의 동의가 없으면 403 ai_reconsent_required다 (B3-71 2번).
 * 거절이면 본문(사진)을 읽기 전에 끝난다.
 */
export function runPhotoAiApi(
  request: Request,
  work: (userId: UserId) => Promise<Response>,
): Promise<Response> {
  return runPublicApi(request, async () => {
    const result = await resolvePhotoAiAccess(request.headers);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return work(result.userId);
  });
}

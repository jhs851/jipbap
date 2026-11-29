/**
 * 일요일 다음 주 초안 예약 작업의 주소 (B2-15 골격, v2 P1, docs/api-v2.md 10.4).
 *
 * - Vercel 예약 실행이 `Authorization: Bearer <CRON_SECRET>`로 부른다 (wake-db와 같은 비밀 값, cron-auth.ts).
 *   값이 없거나 틀리면 401이고 DB에 닿지 않는다.
 * - data/의 createSundayDraft를 부른다. 다음 주 식단이 이미 있으면 아무것도 하지 않는다 (v2 Q29).
 * - vercel.json의 crons가 일요일 UTC 06시(한국 15시, Hobby는 그 한 시간 안 어딘가)에 부른다 (v2 Q28).
 * - 싫어하는 재료 판정(v2 Q32)은 Claude API로 한다 (data/ai/disliked-judge.ts). 키(ANTHROPIC_API_KEY)가 없으면
 *   판정 없이 만든다. 판정이 실패해도 빼지 않고 만든다 (2026-11-29 심바 결정).
 * - 로그에는 결과(만듦/이미 있음/거절 사유)만 남긴다. 응답은 저장되지 않게 한다.
 */
import { hasAiKey } from "../../../../data/ai/claude.ts";
import { createDislikedRecipeJudge } from "../../../../data/ai/disliked-judge.ts";
import { createSundayDraft } from "../../../../data/sunday-draft.ts";
import { isCronRequestAuthorized } from "../wake-db/cron-auth.ts";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: Request): Promise<Response> {
  if (
    !isCronRequestAuthorized(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    )
  ) {
    console.warn("[일요일 초안] 비밀 값이 없거나 맞지 않아 거절했습니다");
    return Response.json({ ok: false }, { status: 401, headers: NO_STORE });
  }
  try {
    if (!hasAiKey()) {
      console.warn(
        "[일요일 초안] ANTHROPIC_API_KEY가 없어 싫은 재료 판정 없이 만듭니다",
      );
    }
    const result = await createSundayDraft({
      judgeDisliked: hasAiKey() ? createDislikedRecipeJudge() : undefined,
      whenJudgeFails: "proceed_without_exclusion",
    });
    console.info(
      `[일요일 초안] ${result.weekStart}: ${
        !result.ok
          ? `만들지 못함 (${result.reason})`
          : result.created
            ? `만듦 (기준 못 맞춘 날 ${result.missedDayCount}일)`
            : `만들지 않음 (${result.reason})`
      }`,
    );
    return Response.json(result, {
      status: result.ok ? 200 : 500,
      headers: NO_STORE,
    });
  } catch (error) {
    console.error("[일요일 초안] 실패했습니다", error);
    return Response.json({ ok: false }, { status: 500, headers: NO_STORE });
  }
}

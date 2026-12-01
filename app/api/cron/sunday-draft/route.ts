/**
 * 일요일 다음 주 초안 예약 작업의 주소 (B2-15 골격, v2 P1, docs/api-v2.md 10.4).
 *
 * - Vercel 예약 실행이 `Authorization: Bearer <CRON_SECRET>`로 부른다 (wake-db와 같은 비밀 값, cron-auth.ts).
 *   값이 없거나 틀리면 401이고 DB에 닿지 않는다.
 * - data/의 createSundayDraft를 부른다. 다음 주 식단이 이미 있으면 아무것도 하지 않는다 (v2 Q29).
 * - vercel.json의 crons가 일요일 UTC 06시(한국 15시, Hobby는 그 한 시간 안 어딘가)에 부른다 (v2 Q28).
 * - 싫어하는 재료 판정(v2 Q32)은 Claude API로 한다 (data/ai/disliked-judge.ts). 키(ANTHROPIC_API_KEY)가 없거나
 *   판정이 실패하면 빼지 않고 만들고, 빼고 나니 레시피가 모자라도 빼지 않고 만든다 (172·194행, B2-15 9·10번).
 *   그 사실은 식단에 남아 앱이 알린다(4.1 plan.dislikedNotExcluded). 로그에도 남긴다.
 * - v3 B3-09·B3-17: 승인된 사용자마다 한 번씩 createSundayDraft를 부른다 (data/의 findSundayDraftUsers).
 *   AI 판정기는 키가 있고 그 사람이 AI 켜짐·AI 첫 사용 동의일 때만 넘긴다. 아니면 판정 없이 만든다(판정 실패와 같은 처리).
 *   한 사람이 거절되거나 예외가 나도 다음 사람은 돈다. 하나라도 실패하면 500이다.
 * - 로그와 응답에는 결과(만듦/이미 있음/거절 사유)만 남긴다. 사용자 id·이메일은 남기지 않는다(몇 번째 사람인지만). 응답은 저장되지 않게 한다.
 */
import { hasAiKey } from "../../../../data/ai/claude.ts";
import {
  askClaudeJudgeFor,
  createDislikedRecipeJudge,
} from "../../../../data/ai/disliked-judge.ts";
import {
  createSundayDraft,
  findSundayDraftUsers,
  type SundayDraftResult,
} from "../../../../data/sunday-draft.ts";
import { isCronRequestAuthorized } from "../wake-db/cron-auth.ts";

const NO_STORE = { "Cache-Control": "no-store" } as const;

type UserDraftResult = SundayDraftResult | { ok: false; reason: "unexpected" };

function describeResult(result: UserDraftResult): string {
  if (!result.ok) return `만들지 못함 (${result.reason})`;
  if (!result.created) return `만들지 않음 (${result.reason})`;
  const disliked =
    result.dislikedNotExcluded === null
      ? ""
      : `, 싫어하는 재료를 빼지 못함: ${result.dislikedNotExcluded.reason}`;
  return `만듦 (기준 못 맞춘 날 ${result.missedDayCount}일${disliked})`;
}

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
    const users = await findSundayDraftUsers();
    if (users.length === 0) {
      console.warn("[일요일 초안] 초안을 만들 사용자가 없습니다");
    }
    const results: UserDraftResult[] = [];
    for (const [index, user] of users.entries()) {
      const label = `[일요일 초안] 사용자 ${index + 1}/${users.length}`;
      try {
        const result = await createSundayDraft(user.userId, {
          // AI가 꺼졌거나 동의 전인 사람에게는 AI를 부르지 않는다 (B3-17 3번)
          judgeDisliked:
            hasAiKey() && user.aiJudgeAllowed
              ? createDislikedRecipeJudge(askClaudeJudgeFor(user.userId))
              : undefined,
        });
        if (!user.aiJudgeAllowed) {
          console.info(`${label} AI 꺼짐 또는 동의 전이라 판정 없이 만듭니다`);
        }
        console.info(`${label} ${result.weekStart}: ${describeResult(result)}`);
        results.push(result);
      } catch (error) {
        // 한 사람의 실패가 다른 사람의 초안을 막지 않는다
        console.error(`${label} 실패했습니다`, error);
        results.push({ ok: false, reason: "unexpected" });
      }
    }
    const ok = results.every((result) => result.ok);
    return Response.json(
      { ok, results },
      { status: ok ? 200 : 500, headers: NO_STORE },
    );
  } catch (error) {
    console.error("[일요일 초안] 실패했습니다", error);
    return Response.json({ ok: false }, { status: 500, headers: NO_STORE });
  }
}

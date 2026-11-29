"use server";

/**
 * 장보기 화면의 서버 액션 (docs/api.md 17장). 얇게 둔다: be의 saveShoppingCheck 하나를 부르고,
 * 장보기 화면을 다시 그리게 하고, 결과를 돌려준다. 판단(과거 주인지, 값이 맞는지)은 전부 data/ 함수가 한다.
 *
 * - 체크는 식단 화면(/)에 보이지 않으므로 /shopping만 다시 그린다. 저장됐을 때만 다시 그린다.
 *   거절(past_week 등)은 DB를 바꾸지 않는다. 그때 다시 그리면, 날짜가 바뀐 뒤 누른 경우 화면이 오늘의 주로
 *   넘어가 버려 카드 안 거절 문구(docs/design.md 3.7)를 보일 자리가 사라진다.
 * - 예상 못 한 오류는 잡아서 서버 로그에 남기고 `unexpected`로 바꿔 돌려준다 (V5, docs/stack.md 12.2).
 */
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { saveShoppingCheck } from "@/data/shopping-list";
import type {
  SaveShoppingCheckInput,
  SaveShoppingCheckResult,
} from "@/domain/shopping-check";
import type { UnexpectedFailure } from "@/domain/write-result";

/** "집에 있음" 체크와 해제. haveAtHome에는 바뀐 뒤의 값을 보낸다 */
export async function saveShoppingCheckAction(
  input: SaveShoppingCheckInput,
): Promise<SaveShoppingCheckResult | UnexpectedFailure> {
  try {
    const result = await saveShoppingCheck(input);
    if (result.ok) revalidatePath("/shopping");
    return result;
  } catch (error) {
    // Next.js의 내부 신호는 삼키지 않는다 (docs/stack.md 12.2의 2번)
    unstable_rethrow(error);
    console.error("[장보기] 집에 있음 체크를 저장하지 못했습니다", error);
    return { ok: false, reason: "unexpected" };
  }
}

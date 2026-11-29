"use server";

/**
 * 식단 화면의 서버 액션 (docs/stack.md 10.6). 얇게 둔다: be의 data/ 함수 하나를 부르고, 화면을 갱신하고, 결과를 돌려준다.
 * 판단(해도 되는 일인지, 값이 맞는지)은 전부 data/ 함수가 한다.
 *
 * - 규칙에 따른 거절은 data/ 함수가 값으로 돌려준다. 그대로 화면에 넘긴다.
 * - 예상 못 한 오류(DB 연결 실패 등)는 예외로 온다. 잡아서 서버 로그에 남기고 `unexpected`로 바꿔 돌려준다.
 *   화면은 오류 화면으로 바뀌지 않고 그 자리에 저장 실패 문구를 보인다 (V5, docs/stack.md 12.2).
 * - 식단이 바뀌면 장보기 목록도 달라지므로 장보기 화면도 다시 그리게 한다 (docs/api.md 14장).
 */
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { releaseMealOut, saveMealOut, saveMealSwap } from "@/data/meal-change";
import { confirmWeekPlan, regenerateWeekPlan } from "@/data/week-plan";
import type { MealRef } from "@/domain/plan";
import type {
  ConfirmWeekPlanResult,
  RegenerateWeekPlanResult,
  ReleaseMealOutResult,
  SaveMealOutResult,
  SaveMealSwapResult,
} from "@/domain/plan-change";
import type { UnexpectedFailure } from "@/domain/write-result";

const UNEXPECTED_FAILURE: UnexpectedFailure = {
  ok: false,
  reason: "unexpected",
};

function refreshPlanScreens() {
  revalidatePath("/");
  revalidatePath("/shopping");
}

/** 새로 짜기 (docs/api.md 13장) */
export async function regenerateWeekPlanAction(
  weekStart: string,
): Promise<RegenerateWeekPlanResult | UnexpectedFailure> {
  try {
    const result = await regenerateWeekPlan(weekStart);
    refreshPlanScreens();
    return result;
  } catch (error) {
    // Next.js가 화면 이동 같은 내부 신호로 쓰는 예외는 삼키지 않고 다시 던진다 (docs/stack.md 12.2의 2번)
    unstable_rethrow(error);
    console.error("[식단] 새로 짜기를 저장하지 못했습니다", error);
    return UNEXPECTED_FAILURE;
  }
}

/** 확정 (docs/api.md 13장) */
export async function confirmWeekPlanAction(
  weekStart: string,
): Promise<ConfirmWeekPlanResult | UnexpectedFailure> {
  try {
    const result = await confirmWeekPlan(weekStart);
    refreshPlanScreens();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[식단] 확정을 저장하지 못했습니다", error);
    return UNEXPECTED_FAILURE;
  }
}

/** 끼니 교체 (docs/api.md 14장). recipeId는 그 칸의 교체 후보 가운데 하나다 */
export async function swapMealAction(
  input: MealRef & { recipeId: number },
): Promise<SaveMealSwapResult | UnexpectedFailure> {
  try {
    const result = await saveMealSwap(input);
    refreshPlanScreens();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[식단] 교체를 저장하지 못했습니다", error);
    return UNEXPECTED_FAILURE;
  }
}

/** 외식·스킵 표시 (docs/api.md 14장) */
export async function markMealOutAction(
  input: MealRef & { kind: "eat_out" | "skip" },
): Promise<SaveMealOutResult | UnexpectedFailure> {
  try {
    const result = await saveMealOut(input);
    refreshPlanScreens();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[식단] 외식·스킵 표시를 저장하지 못했습니다", error);
    return UNEXPECTED_FAILURE;
  }
}

/** 외식·스킵 해제. 넣을 메뉴는 서버가 고른다 (docs/api.md 14장) */
export async function releaseMealOutAction(
  input: MealRef,
): Promise<ReleaseMealOutResult | UnexpectedFailure> {
  try {
    const result = await releaseMealOut(input);
    refreshPlanScreens();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[식단] 외식·스킵 해제를 저장하지 못했습니다", error);
    return UNEXPECTED_FAILURE;
  }
}

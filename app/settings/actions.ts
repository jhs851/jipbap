"use server";

/**
 * 설정 화면의 서버 액션 (docs/api.md 7장, 19장). 얇게 둔다: data/ 함수 하나를 부르고, 바뀐 값을 보이는 화면을
 * 다시 그리게 하고, 결과를 돌려준다. 검증은 전부 data/ 함수가 한다.
 * 예상 못 한 오류는 잡아서 서버 로그에 남기고 `unexpected`로 바꿔 돌려준다 (V5, docs/stack.md 12.2).
 */
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { saveSettings } from "@/data/settings";
import { setStapleIngredient } from "@/data/staples";
import type { SaveSettingsResult } from "@/domain/settings-input";
import type {
  SetStapleIngredientInput,
  SetStapleIngredientResult,
} from "@/domain/staple-settings";
import type { UnexpectedFailure } from "@/domain/write-result";
import type { SettingsFormValues } from "./settings-form-values";

/**
 * 영양 기준과 치팅밀 저장 (5.3). 저장됐을 때만 다시 그린다.
 * 식단 화면(/)도 다시 그린다: 하루 합계의 상태 표시가 바뀐 기준으로 바로 다시 판정돼 보여야 한다 (Q11, 1.8).
 * 장보기는 설정 값을 쓰지 않는다.
 */
export async function saveSettingsAction(
  input: SettingsFormValues,
): Promise<SaveSettingsResult | UnexpectedFailure> {
  try {
    const result = await saveSettings(input);
    if (result.ok) {
      revalidatePath("/settings");
      revalidatePath("/");
    }
    return result;
  } catch (error) {
    // Next.js의 내부 신호는 삼키지 않는다 (docs/stack.md 12.2의 2번)
    unstable_rethrow(error);
    console.error("[설정] 영양 기준과 치팅밀을 저장하지 못했습니다", error);
    return { ok: false, reason: "unexpected" };
  }
}

/**
 * 상시 재고 품목 추가·해제 (5.5). isStaple에는 바뀐 뒤의 값을 보낸다.
 * 다시 그리는 곳은 /settings(품목 줄과 선택 칸)와 /shopping("재고 확인" ↔ 수량) 둘이다 (docs/api.md 19장).
 * 거절은 아무것도 바꾸지 않으므로 저장됐을 때만 다시 그린다.
 */
export async function setStapleIngredientAction(
  input: SetStapleIngredientInput,
): Promise<SetStapleIngredientResult | UnexpectedFailure> {
  try {
    const result = await setStapleIngredient(input);
    if (result.ok) {
      revalidatePath("/settings");
      revalidatePath("/shopping");
    }
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[설정] 상시 재고를 저장하지 못했습니다", error);
    return { ok: false, reason: "unexpected" };
  }
}

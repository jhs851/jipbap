"use server";

/**
 * 레시피 화면의 서버 액션 (docs/api.md 18장). 얇게 둔다: be의 data/ 함수 하나를 부르고, 화면을 다시 그리게 하고,
 * 결과를 돌려준다. 입력 검사와 거절 판단은 전부 data/ 함수가 한다.
 *
 * - 저장됐을 때만 다시 그린다. 거절(ok: false)은 DB를 바꾸지 않는다 (17장의 saveShoppingCheckAction과 같다).
 * - 다시 그리는 곳은 셋이다: 레시피 목록과 그 아래 폼 주소 전부(layout), 식단 화면(칸의 칼로리·이름, 하루 합계,
 *   교체 후보), 장보기(재료·분량, 쿠팡 검색어).
 * - 예상 못 한 오류는 잡아서 서버 로그에 남기고 `unexpected`로 바꿔 돌려준다 (V5, docs/stack.md 12.2).
 * - 저장 뒤 목록으로 돌아가는 이동은 화면이 한다. 뒤로 가기 기록을 화면이 알아야 해서다 (leave-to-list.ts).
 */
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { addRecipe, setRecipeActive, updateRecipe } from "@/data/recipes";
import type {
  AddRecipeResult,
  RecipeFormInput,
  SetRecipeActiveInput,
  SetRecipeActiveResult,
  UpdateRecipeResult,
} from "@/domain/recipe-input";
import type { UnexpectedFailure } from "@/domain/write-result";

function refreshRecipeScreens() {
  revalidatePath("/recipes", "layout");
  revalidatePath("/");
  revalidatePath("/shopping");
}

/** 레시피 추가 */
export async function addRecipeAction(
  input: RecipeFormInput,
): Promise<AddRecipeResult | UnexpectedFailure> {
  try {
    const result = await addRecipe(input);
    if (result.ok) refreshRecipeScreens();
    return result;
  } catch (error) {
    // Next.js의 내부 신호는 삼키지 않는다 (docs/stack.md 12.2의 2번)
    unstable_rethrow(error);
    console.error("[레시피] 추가를 저장하지 못했습니다", error);
    return { ok: false, reason: "unexpected" };
  }
}

/** 레시피 수정. 재료 줄은 바뀐 뒤의 전체 줄을 보낸다 */
export async function updateRecipeAction(
  input: RecipeFormInput & { recipeId: number },
): Promise<UpdateRecipeResult | UnexpectedFailure> {
  try {
    const result = await updateRecipe(input);
    if (result.ok) refreshRecipeScreens();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[레시피] 수정을 저장하지 못했습니다", error);
    return { ok: false, reason: "unexpected" };
  }
}

/** 비활성화·다시 활성화. isActive에는 바뀐 뒤의 값을 보낸다 */
export async function setRecipeActiveAction(
  input: SetRecipeActiveInput,
): Promise<SetRecipeActiveResult | UnexpectedFailure> {
  try {
    const result = await setRecipeActive(input);
    if (result.ok) refreshRecipeScreens();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("[레시피] 활성 상태를 저장하지 못했습니다", error);
    return { ok: false, reason: "unexpected" };
  }
}

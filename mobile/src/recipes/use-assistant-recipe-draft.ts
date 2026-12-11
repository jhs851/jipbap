import { useEffect, useState } from "react";
import type { RecipeDraft as AssistantRecipeDraft } from "../../../domain/recipe-draft.ts";
import {
  clearRecipeDraft,
  peekRecipeDraft,
} from "../assistant/recipe-draft-request";
import { draftFromAssistant, type RecipeDraft } from "./recipe-draft";
import { type AiNutritionPills, NO_AI_PILLS } from "./recipe-nutrition-group";

const NO_PILLS = { mainProtein: false, nutrition: NO_AI_PILLS, steps: false };
const ALL_AI_PILLS: AiNutritionPills = {
  kcal: true,
  proteinG: true,
  carbG: true,
  fatG: true,
};

/**
 * 말로 시키기가 준 레시피 초안으로 연 추가 폼 (docs/design-v2.md 19.2·19.3, F2-26).
 * - 폼이 처음 그려질 때 들어온 초안을 받고, 그린 뒤 저장소에서 치운다.
 * - AI 추정 알약: 주 단백질과 영양 네 칸은 초안 값 그대로일 때만 보인다 (값을 바꾸면 사라진다).
 *   사람이 재료로 계산을 다시 하면 네 칸의 알약은 모두 사라진다 (그때부터는 사람이 고른 재료의 계산).
 *   되돌리기를 누르면 계산 직전에 적어 둔 칸마다의 알약 상태로 돌아간다 (값으로 정하지 않는다, 19.3 "되돌리기 뒤의 알약").
 * - 만드는 법의 AI 초안 알약: 초안이 채운 글 그대로일 때만 (글을 고치면 사라진다, 22.2).
 */
export function useAssistantRecipeDraft(enabled: boolean) {
  const [source] = useState<AssistantRecipeDraft | null>(() =>
    enabled ? peekRecipeDraft() : null,
  );
  const [original] = useState<RecipeDraft | null>(() =>
    source === null ? null : draftFromAssistant(source.input),
  );
  // 네 칸 알약을 둘 수 있는지 (값이 초안 그대로인지와 함께 본다). 처음엔 모두, 계산하면 모두 아님, 되돌리면 계산 직전 상태
  const [allowed, setAllowed] = useState<AiNutritionPills>(ALL_AI_PILLS);
  const [beforeCalc, setBeforeCalc] = useState<AiNutritionPills>(NO_AI_PILLS);

  useEffect(() => {
    if (source !== null) clearRecipeDraft(source);
  }, [source]);

  function pillsOf(draft: RecipeDraft | null): {
    mainProtein: boolean;
    nutrition: AiNutritionPills;
    steps: boolean;
  } {
    if (original === null || draft === null) return NO_PILLS;
    const same = (field: keyof AiNutritionPills) =>
      allowed[field] && draft[field] === original[field];
    return {
      mainProtein:
        draft.meal !== "snack" && draft.mainProtein === original.mainProtein,
      nutrition: {
        kcal: same("kcal"),
        proteinG: same("proteinG"),
        carbG: same("carbG"),
        fatG: same("fatG"),
      },
      steps: original.steps !== "" && draft.steps === original.steps,
    };
  }

  /**
   * 영양 결과 줄 1''번의 칼로리 (design-v3 58.7-8 4번): 서버가 largeForOneMeal을 주었고, 칼로리 칸이 초안 값 그대로이고,
   * 두 끼 분량이 꺼져 있을 때(간식은 늘 꺼짐)만. 화면 값으로만 정한다 (따로 기억하는 닫힘 없음). 아니면 null
   */
  function largeForOneMealKcal(draft: RecipeDraft | null): number | null {
    if (source === null || original === null || draft === null) return null;
    if (source.notes.largeForOneMeal !== true) return null;
    if (draft.kcal !== original.kcal) return null;
    if (draft.twoMeals && draft.meal !== "snack") return null;
    return source.input.kcal;
  }

  return {
    /** 초안의 안내 (알림 줄, 빠진 재료). 초안이 아니면 null */
    notes: source?.notes ?? null,
    /** 초안으로 채운 폼 값. 초안이 아니면 null */
    original,
    pillsOf,
    largeForOneMealKcal,
    /** 재료로 계산이 네 칸을 채웠을 때: 계산 직전 폼의 알약 상태를 적어 두고 알약을 없앤다 */
    onRecalculated: (before: RecipeDraft) => {
      setBeforeCalc(pillsOf(before).nutrition);
      setAllowed(NO_AI_PILLS);
    },
    /** 되돌리기: 적어 둔 계산 직전 상태로 */
    onUndone: () => setAllowed(beforeCalc),
  };
}

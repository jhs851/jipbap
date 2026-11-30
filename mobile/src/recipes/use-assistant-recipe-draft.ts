import { useEffect, useState } from "react";
import type { RecipeDraft as AssistantRecipeDraft } from "../../../domain/recipe-draft.ts";
import {
  clearRecipeDraft,
  peekRecipeDraft,
} from "../assistant/recipe-draft-request";
import { draftFromAssistant, type RecipeDraft } from "./recipe-draft";
import { type AiNutritionPills, NO_AI_PILLS } from "./recipe-nutrition-group";

const NO_PILLS = { mainProtein: false, nutrition: NO_AI_PILLS };

/**
 * 말로 시키기가 준 레시피 초안으로 연 추가 폼 (docs/design-v2.md 19.2·19.3, F2-26).
 * - 폼이 처음 그려질 때 들어온 초안을 받고, 그린 뒤 저장소에서 치운다.
 * - AI 추정 알약: 주 단백질과 영양 네 칸은 초안 값 그대로일 때만 보인다 (값을 바꾸면 사라진다).
 *   사람이 재료로 계산을 다시 하면 네 칸의 알약은 모두 사라진다 (그때부터는 사람이 고른 재료의 계산).
 */
export function useAssistantRecipeDraft(enabled: boolean) {
  const [source] = useState<AssistantRecipeDraft | null>(() =>
    enabled ? peekRecipeDraft() : null,
  );
  const [original] = useState<RecipeDraft | null>(() =>
    source === null ? null : draftFromAssistant(source.input),
  );
  const [recalculated, setRecalculated] = useState(false);

  useEffect(() => {
    if (source !== null) clearRecipeDraft(source);
  }, [source]);

  function pillsOf(draft: RecipeDraft | null): {
    mainProtein: boolean;
    nutrition: AiNutritionPills;
  } {
    if (original === null || draft === null) return NO_PILLS;
    const same = (field: keyof AiNutritionPills) =>
      !recalculated && draft[field] === original[field];
    return {
      mainProtein:
        draft.slot !== "snack" && draft.mainProtein === original.mainProtein,
      nutrition: {
        kcal: same("kcal"),
        proteinG: same("proteinG"),
        carbG: same("carbG"),
        fatG: same("fatG"),
      },
    };
  }

  return {
    /** 초안의 안내 (알림 줄, 빠진 재료). 초안이 아니면 null */
    notes: source?.notes ?? null,
    /** 초안으로 채운 폼 값. 초안이 아니면 null */
    original,
    pillsOf,
    onRecalculated: () => setRecalculated(true),
  };
}

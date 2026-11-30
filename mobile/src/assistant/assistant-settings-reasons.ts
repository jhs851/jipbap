/**
 * 설정·레시피 줄의 사유 문구 (docs/design-v2.md 18.1 "설정·레시피 줄의 사유", api-v2 10.12).
 * 설정 값이 범위 밖이면 설정 화면의 항목 문구를, 레시피 값이 잘못됐으면 레시피 폼의 항목 문구를 그대로 쓴다.
 */
import type { AssistantProposalNote } from "../../../domain/assistant-action.ts";
import { SLOT_LABELS } from "../plan/plan-format";
import { recipeFieldErrorText } from "../recipes/recipe-errors";
import type { SettingsErrorField } from "../settings/settings-draft";
import { fieldErrorText } from "../settings/settings-messages";
import {
  ALREADY_SET,
  ingredientNotFound,
  NOT_REMOVABLE_STAPLE,
  NUTRITION_LOCKED,
  REMINDER_DINNER_RANGE,
  REMINDER_INVALID_TIME,
  REMINDER_LUNCH_RANGE,
  REMINDER_NOT_ON_STEP,
  recipeAmbiguous,
  recipeNotFound,
  SLOT_LOCKED,
} from "./assistant-messages";

const SETTINGS_FIELDS = new Set<string>([
  "dailyKcal",
  "dailyProteinG",
  "cheatWeekday",
  "cheatSlot",
  "dailyCarbG",
  "dailyFatG",
]);

/** 항목 오류 하나의 문구 */
function fieldErrorMessage(field: string, code: string): string | null {
  if (SETTINGS_FIELDS.has(field)) {
    return fieldErrorText(field as SettingsErrorField, code);
  }
  // 싫어하는 재료 문장 (saveDislikedIngredients의 항목 이름은 text)
  if (field === "text") return fieldErrorText("dislikedIngredients", code);
  if (field === "lunch.time" || field === "dinner.time") {
    if (code === "out_of_range") {
      return field === "lunch.time"
        ? REMINDER_LUNCH_RANGE
        : REMINDER_DINNER_RANGE;
    }
    if (code === "not_on_step") return REMINDER_NOT_ON_STEP;
    return REMINDER_INVALID_TIME;
  }
  return recipeFieldErrorText(field, code);
}

type SettingsSubject = Pick<
  AssistantProposalNote,
  "quote" | "candidates" | "fieldErrors"
>;

/** 설정·레시피 사유이면 그 문구, 아니면 null (16.6의 표로 넘어간다) */
export function settingsReasonMessage(
  reason: string,
  subject: Partial<SettingsSubject>,
): string | null {
  const quote = subject.quote ?? null;
  switch (reason) {
    case "invalid_input": {
      const texts = (subject.fieldErrors ?? [])
        .map((error) => fieldErrorMessage(error.field, error.code))
        .filter((text): text is string => text !== null);
      return texts.length === 0 ? null : [...new Set(texts)].join(" ");
    }
    case "not_removable":
      return NOT_REMOVABLE_STAPLE;
    case "recipe_ambiguous": {
      const candidates = (subject.candidates ?? [])
        .map((item) => `${item.name} (${SLOT_LABELS[item.slot]})`)
        .join(", ");
      return recipeAmbiguous(quote ?? "", candidates);
    }
    case "recipe_not_found":
      return recipeNotFound(quote ?? "");
    case "ingredient_not_found":
      return ingredientNotFound(quote);
    case "slot_locked":
      return SLOT_LOCKED;
    case "ingredient_nutrition_locked":
      return NUTRITION_LOCKED;
    // 18.1은 "{하루 칼로리 기준}은 이미 {1,800 kcal}입니다."인데 사유에 항목·지금 값이 오지 않는다 (be에 보고).
    // 그때까지 항목 없이 쓴다
    case "already_set":
      return ALREADY_SET;
    default:
      return null;
  }
}

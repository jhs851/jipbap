/**
 * 대화로 새 재료 만들기의 사유 문구 (design-v3 57.3, api-v3 14.3). 자리는 할 수 없는 것 묶음(v2 16.4).
 * invalid_input은 설정·레시피 줄과 같은 코드라 할 일 종류로 가른다 (재료 이름 문구는 설정 새 재료 40.1 그대로).
 */
import { nameErrorText } from "../settings/new-staple-messages";
import { ingredientExists, unsupportedUnit } from "./assistant-messages";
import type { ReasonSubject } from "./assistant-reasons";

/** 새 재료 도구의 할 일 종류 (목록 사유는 도구가 만든 new_ingredient, 정해진 줄은 create_ingredient) */
const NEW_INGREDIENT_TYPES = new Set(["new_ingredient", "create_ingredient"]);

/** 새 재료 사유이면 그 문구, 아니면 null (다음 표로 넘어간다) */
export function ingredientChatReasonMessage(
  reason: string,
  subject: ReasonSubject,
): string | null {
  switch (reason) {
    case "unsupported_unit": {
      const unit =
        (subject.currentValues ?? []).find((value) => value.field === "unit")
          ?.value ?? null;
      return unsupportedUnit(
        subject.quote,
        typeof unit === "string" ? unit : null,
      );
    }
    case "ingredient_exists":
      return ingredientExists(subject.quote);
    case "invalid_input": {
      if (!NEW_INGREDIENT_TYPES.has(subject.actionType ?? "")) return null;
      const texts = (subject.fieldErrors ?? [])
        .filter((error) => error.field === "name")
        .map((error) => nameErrorText(error.code));
      return texts.length === 0 ? null : [...new Set(texts)].join(" ");
    }
    default:
      return null;
  }
}

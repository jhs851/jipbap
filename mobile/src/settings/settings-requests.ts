/**
 * 설정 화면의 API (docs/api-v2.md 5.4): 설정 읽기·저장(v1 네 항목), 상시 재고 읽기·추가·해제.
 */
import { useQuery } from "@tanstack/react-query";
import type {
  SettingsSuccess,
  StapleSettingsSuccess,
} from "../../../domain/api-responses.ts";
import type { SaveCarbFatStandardResult } from "../../../domain/carb-fat-standard.ts";
import type { SaveDislikedIngredientsResult } from "../../../domain/disliked-ingredients.ts";
import type { IngredientCategory } from "../../../domain/ingredient.ts";
import type {
  RatingReminders,
  SaveRatingRemindersResult,
} from "../../../domain/rating-reminder.ts";
import type { Settings, SettingsView } from "../../../domain/settings.ts";
import type { SaveSettingsResult } from "../../../domain/settings-input.ts";
import type {
  CreateStapleIngredientResult,
  SetStapleIngredientResult,
  StapleSettingsView,
} from "../../../domain/staple-settings.ts";
import { type ApiResult, requestApi } from "../api/request-api";

type Success<T> = Extract<T, { ok: true }>;
type Refusal<T> = Extract<T, { ok: false }>;

export const SETTINGS_QUERY_KEY = ["settings"] as const;
export const STAPLES_QUERY_KEY = ["staples"] as const;

export function useSettings() {
  return useQuery({
    queryKey: SETTINGS_QUERY_KEY,
    queryFn: async (): Promise<SettingsView> => {
      const result = await requestApi<SettingsSuccess>("/api/settings");
      if (result.kind !== "success") throw new Error("설정을 불러오지 못했다");
      return result.body.view;
    },
  });
}

export function useStaples() {
  return useQuery({
    queryKey: STAPLES_QUERY_KEY,
    queryFn: async (): Promise<StapleSettingsView> => {
      const result = await requestApi<StapleSettingsSuccess>("/api/staples");
      if (result.kind !== "success") {
        throw new Error("상시 재고를 불러오지 못했다");
      }
      return result.body.view;
    },
  });
}

/** v1 네 항목 저장 (`PUT /api/settings`). 숫자 칸은 입력한 글자 그대로 보낸다 (서버가 검사한다) */
export function saveSettings(input: {
  dailyKcal: string;
  dailyProteinG: string;
  cheatWeekday: Settings["cheatWeekday"];
  cheatSlot: Settings["cheatSlot"];
}): Promise<
  ApiResult<Success<SaveSettingsResult>, Refusal<SaveSettingsResult>>
> {
  return requestApi("/api/settings", {
    method: "PUT",
    body: input,
    rejectionReasons: ["invalid_input"],
  });
}

/** 탄수화물·지방 참고값 저장 (`PUT /api/settings/nutrition-extra`, 13.5). 입력한 글자 그대로 보낸다 */
export function saveCarbFatStandard(input: {
  dailyCarbG: string;
  dailyFatG: string;
}): Promise<
  ApiResult<
    Success<SaveCarbFatStandardResult>,
    Refusal<SaveCarbFatStandardResult>
  >
> {
  return requestApi("/api/settings/nutrition-extra", {
    method: "PUT",
    body: input,
    rejectionReasons: ["invalid_input"],
  });
}

/** 싫어하는 재료 문장 저장 (`PUT /api/settings/disliked-ingredients`, 13.6). 앞뒤 빈칸은 서버가 뗀다 */
export function saveDislikedIngredients(
  text: string,
): Promise<
  ApiResult<
    Success<SaveDislikedIngredientsResult>,
    Refusal<SaveDislikedIngredientsResult>
  >
> {
  return requestApi("/api/settings/disliked-ingredients", {
    method: "PUT",
    body: { text },
    rejectionReasons: ["invalid_input"],
  });
}

/** 평가 요청 알림의 켜짐·시각 저장 (`PUT /api/settings/rating-reminders`, 11.5). 두 끼니 값 전체를 보낸다 */
export function saveRatingReminders(
  value: RatingReminders,
): Promise<
  ApiResult<
    Success<SaveRatingRemindersResult>,
    Refusal<SaveRatingRemindersResult>
  >
> {
  return requestApi("/api/settings/rating-reminders", {
    method: "PUT",
    body: value,
    rejectionReasons: ["invalid_input"],
  });
}

/** 상시 재고 추가(true)·해제(false). 바로 저장된다 */
export function setStaple(
  ingredientId: number,
  isStaple: boolean,
): Promise<
  ApiResult<
    Success<SetStapleIngredientResult>,
    Refusal<SetStapleIngredientResult>
  >
> {
  return requestApi(`/api/staples/${ingredientId}`, {
    method: "PUT",
    body: { isStaple },
    rejectionReasons: ["invalid_input", "unknown_ingredient", "not_removable"],
  });
}

/** 새 재료 만들기 (`POST /api/staples`, api-v3 6.4): 분량 없는 재료로 생기고 상시 재고에 들어간다 */
export function createStapleIngredient(
  name: string,
  category: IngredientCategory,
): Promise<
  ApiResult<
    Success<CreateStapleIngredientResult>,
    Refusal<CreateStapleIngredientResult>
  >
> {
  return requestApi("/api/staples", {
    method: "POST",
    body: { name, category },
    rejectionReasons: ["invalid_input", "name_taken"],
  });
}

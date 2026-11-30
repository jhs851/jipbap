/**
 * 설정 화면의 입력 중인 값과, 저장 단추 하나가 맡는 묶음들 (docs/design-v2.md 5.1, 13.7).
 * 숫자 칸은 입력한 글자 그대로 담는다. 서버가 글자를 받아 검사한다 (docs/api-v2.md 5.4).
 */
import type { CarbFatStandardField } from "../../../domain/carb-fat-standard.ts";
import type {
  CheatSlot,
  SettingsView,
  Weekday,
} from "../../../domain/settings.ts";
import type { SettingsField } from "../../../domain/settings-input.ts";

export type SettingsDraft = {
  dailyKcal: string;
  dailyProteinG: string;
  cheatWeekday: Weekday;
  cheatSlot: CheatSlot;
  /** 탄수화물·지방 참고값 g (13.5) */
  dailyCarbG: string;
  dailyFatG: string;
  /** 싫어하는 재료 문장 (13.6). 비워도 저장된다 */
  dislikedIngredients: string;
};

/** 오류 문구가 붙는 칸 */
export type SettingsErrorField =
  | SettingsField
  | CarbFatStandardField
  | "dislikedIngredients";

/** 칸마다 거절 코드 하나 (없으면 그 칸은 문제없음). 코드는 묶음마다 다르다 (api-v2 5.4) */
export type SettingsErrors = Partial<Record<SettingsErrorField, string>>;

/**
 * 저장 단추 하나가 맡는 묶음 (13.7). 서버 API는 묶음마다 따로이고, 앱은 바뀐 묶음의 API만 부른다.
 * standard: 하루 영양 기준 + 치팅밀 (`PUT /api/settings`), carbFat: 탄수화물·지방 참고값 (`PUT /api/settings/nutrition-extra`),
 * disliked: 싫어하는 재료 (`PUT /api/settings/disliked-ingredients`)
 */
export type SaveGroup = "standard" | "carbFat" | "disliked";

export const GROUP_FIELDS: Record<SaveGroup, readonly (keyof SettingsDraft)[]> =
  {
    standard: ["dailyKcal", "dailyProteinG", "cheatWeekday", "cheatSlot"],
    carbFat: ["dailyCarbG", "dailyFatG"],
    disliked: ["dislikedIngredients"],
  };

/** 화면 위에서 아래 순서의 칸 (맨 위 오류 칸 찾기) */
export const FIELD_ORDER: readonly SettingsErrorField[] = [
  "dailyKcal",
  "dailyProteinG",
  "dailyCarbG",
  "dailyFatG",
  "cheatWeekday",
  "cheatSlot",
  "dislikedIngredients",
];

/** 저장된 설정을 입력 값으로. 칸 안에서는 쉼표 없이 보인다 (docs/design-v2.md 5.1) */
export function draftFromSettings(settings: SettingsView): SettingsDraft {
  return {
    dailyKcal: String(settings.dailyKcal),
    dailyProteinG: String(settings.dailyProteinG),
    cheatWeekday: settings.cheatWeekday,
    cheatSlot: settings.cheatSlot,
    dailyCarbG: String(settings.dailyCarbG),
    dailyFatG: String(settings.dailyFatG),
    dislikedIngredients: settings.dislikedIngredients,
  };
}

export function groupChanged(
  group: SaveGroup,
  a: SettingsDraft,
  b: SettingsDraft,
): boolean {
  return GROUP_FIELDS[group].some((field) => a[field] !== b[field]);
}

export function sameDraft(a: SettingsDraft, b: SettingsDraft): boolean {
  return (
    !groupChanged("standard", a, b) &&
    !groupChanged("carbFat", a, b) &&
    !groupChanged("disliked", a, b)
  );
}

/** to의 그 묶음 칸만 from 값으로 바꾼 입력값 */
export function withGroup(
  to: SettingsDraft,
  from: SettingsDraft,
  group: SaveGroup,
): SettingsDraft {
  const next = { ...to };
  for (const field of GROUP_FIELDS[group]) {
    Object.assign(next, { [field]: from[field] });
  }
  return next;
}

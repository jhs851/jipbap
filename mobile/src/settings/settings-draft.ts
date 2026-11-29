/**
 * 설정 화면의 입력 중인 값 (웹 app/settings/settings-form-values.ts를 옮겼다).
 * 숫자 칸은 입력한 글자 그대로 담는다. 서버(saveSettings)가 글자를 받아 검사한다 (docs/api-v2.md 5.4).
 */
import type { CheatSlot, Settings, Weekday } from "../../../domain/settings.ts";
import type {
  SettingsErrorCode,
  SettingsField,
} from "../../../domain/settings-input.ts";

export type SettingsDraft = {
  dailyKcal: string;
  dailyProteinG: string;
  cheatWeekday: Weekday;
  cheatSlot: CheatSlot;
};

/** 항목마다 거절 코드 하나 (없으면 그 항목은 문제없음) */
export type SettingsErrors = Partial<Record<SettingsField, SettingsErrorCode>>;

/** 저장된 설정을 입력 값으로. 칸 안에서는 쉼표 없이 보인다 (docs/design-v2.md 5.1) */
export function draftFromSettings(settings: Settings): SettingsDraft {
  return {
    dailyKcal: String(settings.dailyKcal),
    dailyProteinG: String(settings.dailyProteinG),
    cheatWeekday: settings.cheatWeekday,
    cheatSlot: settings.cheatSlot,
  };
}

export function sameDraft(a: SettingsDraft, b: SettingsDraft): boolean {
  return (
    a.dailyKcal === b.dailyKcal &&
    a.dailyProteinG === b.dailyProteinG &&
    a.cheatWeekday === b.cheatWeekday &&
    a.cheatSlot === b.cheatSlot
  );
}

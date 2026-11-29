import type { CheatSlot, Settings, Weekday } from "@/domain/settings";

/**
 * 설정 폼에 입력 중인 값. 숫자 항목은 입력 칸의 글자 그대로다 ("1800.5", "abc"도 담긴다).
 * 서버(saveSettings)가 글자를 받아 검사하므로 그대로 보낸다 (docs/api.md 7장).
 */
export type SettingsFormValues = {
  dailyKcal: string;
  dailyProteinG: string;
  cheatWeekday: Weekday;
  cheatSlot: CheatSlot;
};

/** 저장된 설정을 폼 값으로. 입력 칸 안에서는 쉼표 없이 보인다 (docs/design.md 5.1) */
export function toFormValues(settings: Settings): SettingsFormValues {
  return {
    dailyKcal: String(settings.dailyKcal),
    dailyProteinG: String(settings.dailyProteinG),
    cheatWeekday: settings.cheatWeekday,
    cheatSlot: settings.cheatSlot,
  };
}

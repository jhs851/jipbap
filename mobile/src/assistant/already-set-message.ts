/**
 * 이미 그 값 (`already_set`)의 문구 (docs/design-v2.md 18.1): "{하루 칼로리 기준}은 이미 {1,800 kcal}입니다."
 * 사유의 currentValues(바꾸려던 항목과 지금 값, api-v2 10.12)를 글로 옮긴다. 항목이 여럿이면 문장을 잇는다.
 * 항목 이름은 18.1 줄의 제목과 같은 말을 쓴다. 레시피·재료 항목은 사유의 quote(이름)를 앞에 붙인다.
 */
import type { CurrentValue } from "../../../domain/assistant-settings-action.ts";
import type { MainProtein, Slot } from "../../../domain/recipe.ts";
import type { Weekday } from "../../../domain/settings.ts";
import { formatNumber, SLOT_LABELS, WEEKDAY_SHORT } from "../plan/plan-format";
import { MAIN_PROTEIN_LABELS } from "../recipes/recipe-format";
import { formatReminderTime } from "../settings/reminder-time";
import { ALREADY_SET, VALUE_EMPTY, VALUE_NONE } from "./assistant-messages";

type Value = CurrentValue["value"];

const number = (unit: string) => (value: Value) =>
  typeof value === "number" ? `${formatNumber(value)} ${unit}` : VALUE_NONE;
const onOff = (value: Value) => (value === true ? "켜짐" : "꺼짐");

/** 항목 → [이름, 값 글자]. named면 이름 앞에 quote(레시피·재료 이름)를 붙인다 */
const ITEMS: Record<
  string,
  { label: string; show: (value: Value) => string; named?: boolean }
> = {
  dailyKcal: { label: "하루 칼로리 기준", show: number("kcal") },
  dailyProteinG: { label: "하루 단백질 기준", show: number("g") },
  dailyCarbG: { label: "탄수화물 참고값", show: number("g") },
  dailyFatG: { label: "지방 참고값", show: number("g") },
  cheatWeekday: {
    label: "치팅밀 요일",
    show: (value) => `${WEEKDAY_SHORT[value as Weekday]}요일`,
  },
  cheatSlot: {
    label: "치팅밀 끼니",
    show: (value) => SLOT_LABELS[value as Slot],
  },
  dislikedIngredients: {
    label: "싫어하는 재료",
    show: (value) =>
      value === "" || value === null ? VALUE_EMPTY : `"${value}"`,
  },
  "lunch.enabled": { label: "점심 평가 요청", show: onOff },
  "dinner.enabled": { label: "저녁 평가 요청", show: onOff },
  "lunch.time": {
    label: "점심 평가 요청 시각",
    show: (value) => formatReminderTime(String(value)),
  },
  "dinner.time": {
    label: "저녁 평가 요청 시각",
    show: (value) => formatReminderTime(String(value)),
  },
  isStaple: {
    label: "상시 재고",
    show: (value) => (value === true ? "넣어 둔 품목" : "넣지 않은 품목"),
    named: true,
  },
  coupangQuery: {
    label: "쿠팡 검색어",
    show: (value) => `"${String(value ?? "")}"`,
    named: true,
  },
  isActive: {
    label: "레시피",
    show: (value) => (value === true ? "활성" : "비활성"),
    named: true,
  },
  name: {
    label: "이름",
    show: (value) => `"${String(value ?? "")}"`,
    named: true,
  },
  mainProtein: {
    label: "주 단백질",
    show: (value) =>
      value === null ? VALUE_NONE : MAIN_PROTEIN_LABELS[value as MainProtein],
    named: true,
  },
  kcal: { label: "칼로리", show: number("kcal"), named: true },
  proteinG: { label: "단백질", show: number("g"), named: true },
  carbG: { label: "탄수화물", show: number("g"), named: true },
  fatG: { label: "지방", show: number("g"), named: true },
};

/** 받침이 있으면 "은", 없으면 "는" (18.1 예의 "은"은 "기준"에 맞춘 조사) */
function topic(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return `${word}${hasFinal ? "은" : "는"}`;
}

export function alreadySetMessage(
  values: readonly CurrentValue[] | null | undefined,
  quote: string | null,
): string {
  const sentences = (values ?? []).flatMap(({ field, value }) => {
    const item = ITEMS[field];
    if (item === undefined) return [];
    const label =
      item.named && quote !== null ? `${quote} ${item.label}` : item.label;
    return [`${topic(label)} 이미 ${item.show(value)}입니다.`];
  });
  return sentences.length === 0 ? ALREADY_SET : sentences.join(" ");
}

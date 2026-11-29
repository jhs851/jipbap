/**
 * 설정 저장의 입력 검증 (B-05 3·4번, L3). 서버(data/settings.ts)가 저장 전에 이 함수로 검사한다.
 * 순수 함수라 화면에서 미리 검사하는 데 써도 된다. 저장 여부는 서버가 정한다.
 *
 * 폼에서 온 값은 글자일 수 있으므로 숫자 항목은 숫자와 "숫자 모양의 글자"를 둘 다 받는다.
 */
import { z } from "zod";
import { CHEAT_SLOTS, type Settings, WEEKDAYS } from "./settings.ts";

/** 영양 기준의 허용 범위 (L3). 경계값은 포함한다. 오타(1800을 180이나 18000으로 적는 것)를 막는 범위다. */
export const SETTINGS_LIMITS = {
  dailyKcal: { min: 1000, max: 5000 },
  dailyProteinG: { min: 30, max: 400 },
} as const;

/**
 * 항목별 오류 코드. 화면은 이 코드로 docs/design.md 5.3의 문구를 고른다.
 * - required: 비어 있음
 * - not_integer: 숫자가 아니거나 정수가 아님
 * - out_of_range: 허용 범위 밖
 * - invalid_choice: 고를 수 없는 값 (치팅 요일, 치팅 끼니)
 */
export const SETTINGS_ERROR_CODES = [
  "required",
  "not_integer",
  "out_of_range",
  "invalid_choice",
] as const;
export type SettingsErrorCode = (typeof SETTINGS_ERROR_CODES)[number];

export type SettingsField = keyof Settings;

export type SettingsFieldError = {
  field: SettingsField;
  code: SettingsErrorCode;
};

/** 설정 저장(data/settings.ts의 saveSettings)의 결과. */
export type SaveSettingsResult =
  | { ok: true; settings: Settings }
  /** invalid_input: 입력이 잘못돼 저장하지 않았다. errors에 항목마다 오류 코드가 하나씩 들어 있다. */
  | { ok: false; reason: "invalid_input"; errors: SettingsFieldError[] };

export type ParseSettingsResult =
  | { ok: true; settings: Settings }
  | { ok: false; errors: SettingsFieldError[] };

/** 비어 있는 값은 undefined로, 글자는 숫자로 바꾼다. 숫자로 읽을 수 없는 글자는 NaN이 되어 뒤에서 걸린다. */
function toNumberInput(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : Number(trimmed);
}

// Zod의 오류 문구 자리에 우리 오류 코드를 넣는다. Zod의 영어 문구는 밖으로 내보내지 않는다 (R4).
// v2 탄수·지방 기준(domain/carb-fat-standard.ts)도 같은 규칙으로 검사한다.
export function integerBetween(limits: { min: number; max: number }) {
  return z.preprocess(
    toNumberInput,
    z
      .number({
        error: (issue) =>
          issue.input === undefined ? "required" : "not_integer",
      })
      .int({ error: "not_integer" })
      .min(limits.min, { error: "out_of_range" })
      .max(limits.max, { error: "out_of_range" }),
  );
}

const settingsSchema = z.object({
  dailyKcal: integerBetween(SETTINGS_LIMITS.dailyKcal),
  dailyProteinG: integerBetween(SETTINGS_LIMITS.dailyProteinG),
  cheatWeekday: z.enum(WEEKDAYS, { error: "invalid_choice" }),
  cheatSlot: z.enum(CHEAT_SLOTS, { error: "invalid_choice" }),
});

function isField(value: unknown): value is SettingsField {
  return typeof value === "string" && value in settingsSchema.shape;
}

function isErrorCode(value: string): value is SettingsErrorCode {
  return SETTINGS_ERROR_CODES.some((code) => code === value);
}

/**
 * 입력을 검사한다. 통과하면 저장할 설정을, 아니면 항목별 오류를 돌려준다.
 * 한 항목에 오류는 하나만 나온다. 객체가 아닌 입력은 네 항목이 모두 빈 것으로 본다.
 */
export function parseSettingsInput(input: unknown): ParseSettingsResult {
  const candidate = typeof input === "object" && input !== null ? input : {};
  const parsed = settingsSchema.safeParse(candidate);
  if (parsed.success) return { ok: true, settings: parsed.data };

  const errors: SettingsFieldError[] = [];
  for (const issue of parsed.error.issues) {
    const [field] = issue.path;
    if (!isField(field) || !isErrorCode(issue.message)) {
      throw new Error(`설정 검증이 모르는 오류를 냈다: ${issue.message}`);
    }
    if (errors.some((error) => error.field === field)) continue;
    errors.push({ field, code: issue.message });
  }
  return { ok: false, errors };
}

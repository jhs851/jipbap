/**
 * v2 A4 하루 탄수화물·지방 기준 (B2-10 3번, v2 Q40). 설정의 칸 두 개다. 값과 검사만 둔다.
 *
 * - 기본값은 SPEC 2장의 150 g / 50 g (db/seed/settings.ts, DB 칸의 기본값).
 * - 보여 주기만 한다. 식단 생성·하루 판정(규칙 5)에는 쓰지 않는다 (v2 Q10).
 * - 저장은 v1 설정(칼로리·단백질·치팅)과 따로 한다. 웹 설정 화면은 v1 네 항목만 저장하므로 이 값을 지우지 않는다.
 * - 검사는 v1 칼로리·단백질(L3)과 같은 방법이다: 정수, 오타(한 자리 더 쓰거나 덜 쓰기)를 막는 범위.
 */
import { z } from "zod";
import { integerBetween, type SettingsErrorCode } from "./settings-input.ts";

/**
 * 허용 범위 (경계 포함). L3의 칼로리·단백질처럼 오타를 막는 범위다. 기본값의 1/5 아래와,
 * 끝자리 0을 하나 더 친 값(1500 g, 500 g)을 막는다. 2026-11-29 be가 정한 값이다 (SPEC·티켓에 범위가 없다).
 */
export const CARB_FAT_LIMITS = {
  dailyCarbG: { min: 30, max: 800 },
  dailyFatG: { min: 10, max: 300 },
} as const;

/** 하루 탄수화물·지방 기준 (g). */
export type CarbFatStandard = {
  dailyCarbG: number;
  dailyFatG: number;
};

export type CarbFatStandardField = keyof CarbFatStandard;

export type CarbFatStandardFieldError = {
  field: CarbFatStandardField;
  /** required, not_integer, out_of_range 중 하나 (v1 설정과 같은 코드). */
  code: SettingsErrorCode;
};

/** 탄수·지방 기준 저장(data/settings.ts의 saveCarbFatStandard)의 결과. */
export type SaveCarbFatStandardResult =
  | ({ ok: true } & CarbFatStandard)
  | {
      ok: false;
      reason: "invalid_input";
      errors: CarbFatStandardFieldError[];
    };

const schema = z.object({
  dailyCarbG: integerBetween(CARB_FAT_LIMITS.dailyCarbG),
  dailyFatG: integerBetween(CARB_FAT_LIMITS.dailyFatG),
});

function isField(value: unknown): value is CarbFatStandardField {
  return typeof value === "string" && value in schema.shape;
}

const CODES: readonly SettingsErrorCode[] = [
  "required",
  "not_integer",
  "out_of_range",
];

function isCode(value: string): value is SettingsErrorCode {
  return CODES.some((code) => code === value);
}

/** 입력을 검사한다. 한 항목에 오류는 하나만 나온다. 객체가 아닌 입력은 두 항목이 모두 빈 것으로 본다. */
export function parseCarbFatStandardInput(
  input: unknown,
):
  | { ok: true; standard: CarbFatStandard }
  | { ok: false; errors: CarbFatStandardFieldError[] } {
  const candidate = typeof input === "object" && input !== null ? input : {};
  const parsed = schema.safeParse(candidate);
  if (parsed.success) return { ok: true, standard: parsed.data };

  const errors: CarbFatStandardFieldError[] = [];
  for (const issue of parsed.error.issues) {
    const [field] = issue.path;
    if (!isField(field) || !isCode(issue.message)) {
      throw new Error(
        `탄수·지방 기준 검증이 모르는 오류를 냈다: ${issue.message}`,
      );
    }
    if (errors.some((error) => error.field === field)) continue;
    errors.push({ field, code: issue.message });
  }
  return { ok: false, errors };
}

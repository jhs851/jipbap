/**
 * v2 끼니 뒤 평가 요청 알림의 점심·저녁 시각과 켜짐 (B2-35, v2 Q39 B, decisions.md 192행). 값과 검사만 둔다.
 *
 * - 알림 자체는 앱이 기기 안에서 로컬로 예약한다 (138행). 서버는 값을 저장하고 돌려줄 뿐이다.
 *   서버에 두는 이유: 대화 입력으로도 바꾼다 (B2-29 4번, "점심 평가 알림 1시로"). 2026-11-30 리더십 결정 A.
 * - 처음 값은 가정이다: 점심 켜짐·14:00, 저녁 켜짐·21:00 (192행).
 * - 시각은 한국 시간의 "HH:MM"이다. 30분 단위, 점심 11:00 ~ 16:00, 저녁 18:00 ~ 23:30 (docs/design-v2.md 11.5,
 *   2026-11-30 리더십 결정 A). 그래서 점심은 늘 간식(17:00) 앞, 저녁은 뒤라 위젯의 끼니 순서가 깨지지 않는다.
 * - 꺼도 시각은 남는다. 다시 켜면 끄기 전 시각이다 (11.5, 위젯은 꺼져 있어도 그 시각을 쓴다).
 * - 저장은 v1 설정(칼로리·단백질·치팅), 싫어하는 재료, 탄수·지방 기준과 따로 한다 (서로 지우지 않는다, B2-35 5번).
 */

export const RATING_REMINDER_SLOTS = ["lunch", "dinner"] as const;
export type RatingReminderSlot = (typeof RATING_REMINDER_SLOTS)[number];

/** 고를 수 있는 시각의 간격 (분). */
export const RATING_REMINDER_STEP_MINUTES = 30;

/** 끼니마다 고를 수 있는 범위 (양 끝 포함, 한국 시간). */
export const RATING_REMINDER_RANGES: Record<
  RatingReminderSlot,
  { from: string; to: string }
> = {
  lunch: { from: "11:00", to: "16:00" },
  dinner: { from: "18:00", to: "23:30" },
};

export type RatingReminder = {
  enabled: boolean;
  /** "HH:MM" (한국 시간). 꺼져 있어도 값이 있다. */
  time: string;
};

export type RatingReminders = Record<RatingReminderSlot, RatingReminder>;

/** 처음 값 (가정, 192행). DB 칸의 기본값과 같다. */
export const RATING_REMINDER_DEFAULTS: RatingReminders = {
  lunch: { enabled: true, time: "14:00" },
  dinner: { enabled: true, time: "21:00" },
};

export type RatingReminderField =
  `${RatingReminderSlot}.${keyof RatingReminder}`;

/**
 * 항목 오류 코드.
 * - required: 빠졌거나 빈 값
 * - not_boolean: 켜짐이 참/거짓이 아님
 * - invalid_time: "HH:MM" 모양의 있는 시각이 아님 ("24:00", "13:60", "-1:00", "9:00", 숫자)
 * - not_on_step: 30분 단위가 아님 ("13:15")
 * - out_of_range: 그 끼니의 범위 밖 ("10:30", "16:30", "17:30")
 */
export type RatingReminderErrorCode =
  | "required"
  | "not_boolean"
  | "invalid_time"
  | "not_on_step"
  | "out_of_range";

export type RatingReminderFieldError = {
  field: RatingReminderField;
  code: RatingReminderErrorCode;
};

export type SaveRatingRemindersResult =
  | { ok: true; ratingReminders: RatingReminders }
  | {
      ok: false;
      reason: "invalid_input";
      errors: RatingReminderFieldError[];
    };

/** 두 자리 시(00~23)와 두 자리 분(00~59). */
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function readTime(
  slot: RatingReminderSlot,
  value: unknown,
): { ok: true; time: string } | { ok: false; code: RatingReminderErrorCode } {
  if (value === undefined || value === null || value === "") {
    return { ok: false, code: "required" };
  }
  if (typeof value !== "string" || !TIME_PATTERN.test(value)) {
    return { ok: false, code: "invalid_time" };
  }
  const minutes = minutesOf(value);
  if (minutes % RATING_REMINDER_STEP_MINUTES !== 0) {
    return { ok: false, code: "not_on_step" };
  }
  const range = RATING_REMINDER_RANGES[slot];
  if (minutes < minutesOf(range.from) || minutes > minutesOf(range.to)) {
    return { ok: false, code: "out_of_range" };
  }
  return { ok: true, time: value };
}

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * 입력 { lunch: { enabled, time }, dinner: { enabled, time } }을 검사한다. 두 끼니 모두 늘 보낸다 (PUT, 바뀐 뒤의 값 전체).
 * 꺼져 있어도 시각을 검사한다 (꺼도 시각은 남으므로). 한 항목에 오류는 하나다.
 */
export function parseRatingRemindersInput(
  input: unknown,
):
  | { ok: true; ratingReminders: RatingReminders }
  | { ok: false; errors: RatingReminderFieldError[] } {
  const raw = recordOf(input);
  const errors: RatingReminderFieldError[] = [];
  const result: Partial<RatingReminders> = {};
  for (const slot of RATING_REMINDER_SLOTS) {
    const fields = recordOf(raw[slot]);
    const { enabled } = fields;
    if (enabled === undefined || enabled === null) {
      errors.push({ field: `${slot}.enabled`, code: "required" });
    } else if (typeof enabled !== "boolean") {
      errors.push({ field: `${slot}.enabled`, code: "not_boolean" });
    }
    const time = readTime(slot, fields.time);
    if (!time.ok) errors.push({ field: `${slot}.time`, code: time.code });
    if (typeof enabled === "boolean" && time.ok) {
      result[slot] = { enabled, time: time.time };
    }
  }
  if (
    errors.length > 0 ||
    result.lunch === undefined ||
    result.dinner === undefined
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    ratingReminders: { lunch: result.lunch, dinner: result.dinner },
  };
}

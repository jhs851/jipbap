import { describe, expect, it } from "vitest";
import {
  parseRatingRemindersInput,
  RATING_REMINDER_DEFAULTS,
} from "./rating-reminder.ts";

// B2-35 3번 (경계): 평가 요청 알림 시각의 검사. 30분 단위, 점심 11:00 ~ 16:00, 저녁 18:00 ~ 23:30 (2026-11-30 리더십 결정 A).

function input(lunchTime: unknown, dinnerTime: unknown = "21:00") {
  return {
    lunch: { enabled: true, time: lunchTime },
    dinner: { enabled: true, time: dinnerTime },
  };
}

describe("parseRatingRemindersInput", () => {
  it("처음 값(14:00·21:00, 켜짐)을 받는다", () => {
    expect(parseRatingRemindersInput(RATING_REMINDER_DEFAULTS)).toEqual({
      ok: true,
      ratingReminders: RATING_REMINDER_DEFAULTS,
    });
  });

  it.each([
    ["점심 하한", "11:00", "21:00"],
    ["점심 상한", "16:00", "21:00"],
    ["점심 30분", "13:30", "21:00"],
    ["저녁 하한", "14:00", "18:00"],
    ["저녁 상한", "14:00", "23:30"],
  ])("%s는 저장된다 (%s, %s)", (_label, lunch, dinner) => {
    expect(parseRatingRemindersInput(input(lunch, dinner)).ok).toBe(true);
  });

  it.each([
    ["점심 하한 바로 아래", "10:30", "lunch.time", "out_of_range"],
    ["점심 상한 바로 위", "16:30", "lunch.time", "out_of_range"],
    ["자정", "00:00", "lunch.time", "out_of_range"],
    ["30분 단위가 아님", "13:15", "lunch.time", "not_on_step"],
    ["1분", "13:01", "lunch.time", "not_on_step"],
    ["24:00", "24:00", "lunch.time", "invalid_time"],
    ["13:60", "13:60", "lunch.time", "invalid_time"],
    ["-1:00", "-1:00", "lunch.time", "invalid_time"],
    ["한 자리 시", "9:00", "lunch.time", "invalid_time"],
    ["초까지", "13:00:00", "lunch.time", "invalid_time"],
    ["숫자", 1300, "lunch.time", "invalid_time"],
    ["빈 값", "", "lunch.time", "required"],
    ["null", null, "lunch.time", "required"],
  ])("점심 %s(%s)는 %s %s", (_label, time, field, code) => {
    expect(parseRatingRemindersInput(input(time))).toEqual({
      ok: false,
      errors: [{ field, code }],
    });
  });

  it.each([
    ["저녁 하한 바로 아래", "17:30", "out_of_range"],
    ["저녁 23:59", "23:59", "not_on_step"],
    ["저녁 범위의 점심 시각", "14:00", "out_of_range"],
  ])("저녁 %s(%s)는 %s", (_label, time, code) => {
    expect(parseRatingRemindersInput(input("14:00", time))).toEqual({
      ok: false,
      errors: [{ field: "dinner.time", code }],
    });
  });

  it("꺼져 있어도 시각을 검사하고 남긴다 (다시 켜면 그 시각)", () => {
    expect(
      parseRatingRemindersInput({
        lunch: { enabled: true, time: "13:00" },
        dinner: { enabled: false, time: "21:00" },
      }),
    ).toEqual({
      ok: true,
      ratingReminders: {
        lunch: { enabled: true, time: "13:00" },
        dinner: { enabled: false, time: "21:00" },
      },
    });
    expect(
      parseRatingRemindersInput({
        lunch: { enabled: false, time: "25:00" },
        dinner: { enabled: false, time: "21:00" },
      }),
    ).toEqual({
      ok: false,
      errors: [{ field: "lunch.time", code: "invalid_time" }],
    });
  });

  it("켜짐이 빠지거나 참/거짓이 아니면 그 항목의 오류다. 두 끼니의 오류가 함께 온다", () => {
    expect(
      parseRatingRemindersInput({
        lunch: { time: "14:00" },
        dinner: { enabled: "true", time: "17:00" },
      }),
    ).toEqual({
      ok: false,
      errors: [
        { field: "lunch.enabled", code: "required" },
        { field: "dinner.enabled", code: "not_boolean" },
        { field: "dinner.time", code: "out_of_range" },
      ],
    });
  });

  it("끼니가 통째로 빠지거나 객체가 아니면 그 끼니의 두 항목이 required다", () => {
    expect(
      parseRatingRemindersInput({ lunch: RATING_REMINDER_DEFAULTS.lunch }),
    ).toEqual({
      ok: false,
      errors: [
        { field: "dinner.enabled", code: "required" },
        { field: "dinner.time", code: "required" },
      ],
    });
    expect(parseRatingRemindersInput(null)).toMatchObject({ ok: false });
    expect(parseRatingRemindersInput([1, 2])).toMatchObject({ ok: false });
  });
});

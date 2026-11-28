import { describe, expect, it } from "vitest";
import { parseSettingsInput, SETTINGS_LIMITS } from "./settings-input.ts";

// B-05 3·4번: 설정 저장의 입력 검증. 허용 범위는 L3(칼로리 1,000~5,000, 단백질 30~400, 정수만)이다.

const VALID = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
};

function errorsOf(input: unknown) {
  const result = parseSettingsInput(input);
  return result.ok ? [] : result.errors;
}

describe("B-05 3번: 영양 기준의 허용 범위 (L3)", () => {
  it("맞는 입력은 통과하고 저장할 설정이 나온다", () => {
    expect(parseSettingsInput(VALID)).toEqual({ ok: true, settings: VALID });
  });

  it("경계값 1,000과 5,000, 30과 400은 통과한다", () => {
    for (const dailyKcal of [1000, 5000]) {
      expect(parseSettingsInput({ ...VALID, dailyKcal }).ok).toBe(true);
    }
    for (const dailyProteinG of [30, 400]) {
      expect(parseSettingsInput({ ...VALID, dailyProteinG }).ok).toBe(true);
    }
  });

  it("허용 범위가 L3의 값이다", () => {
    expect(SETTINGS_LIMITS).toEqual({
      dailyKcal: { min: 1000, max: 5000 },
      dailyProteinG: { min: 30, max: 400 },
    });
  });

  it("칼로리가 범위 밖(0, 음수, 999, 5,001)이면 dailyKcal에 out_of_range가 나온다", () => {
    for (const dailyKcal of [0, -1, 999, 5001]) {
      expect(errorsOf({ ...VALID, dailyKcal }), String(dailyKcal)).toEqual([
        { field: "dailyKcal", code: "out_of_range" },
      ]);
    }
  });

  it("단백질이 범위 밖(음수, 29, 401)이면 dailyProteinG에 out_of_range가 나온다", () => {
    for (const dailyProteinG of [-1, 0, 29, 401]) {
      expect(
        errorsOf({ ...VALID, dailyProteinG }),
        String(dailyProteinG),
      ).toEqual([{ field: "dailyProteinG", code: "out_of_range" }]);
    }
  });

  it("정수가 아닌 값(1800.5)이면 not_integer가 나온다", () => {
    expect(errorsOf({ ...VALID, dailyKcal: 1800.5 })).toEqual([
      { field: "dailyKcal", code: "not_integer" },
    ]);
    expect(errorsOf({ ...VALID, dailyProteinG: "165.5" })).toEqual([
      { field: "dailyProteinG", code: "not_integer" },
    ]);
  });

  it("숫자가 아닌 값이면 not_integer가 나온다", () => {
    for (const value of [
      "abc",
      "1,800",
      "18 00",
      Number.NaN,
      true,
      [1800],
      {},
    ]) {
      expect(errorsOf({ ...VALID, dailyKcal: value }), String(value)).toEqual([
        { field: "dailyKcal", code: "not_integer" },
      ]);
    }
    expect(
      errorsOf({ ...VALID, dailyKcal: Number.POSITIVE_INFINITY }),
    ).toHaveLength(1);
  });

  it("빈 값(빈 글자, 공백, null, 항목 없음)이면 required가 나온다", () => {
    for (const value of ["", "   ", null, undefined]) {
      expect(errorsOf({ ...VALID, dailyKcal: value }), String(value)).toEqual([
        { field: "dailyKcal", code: "required" },
      ]);
      expect(
        errorsOf({ ...VALID, dailyProteinG: value }),
        String(value),
      ).toEqual([{ field: "dailyProteinG", code: "required" }]);
    }
  });

  it("폼에서 온 숫자 모양의 글자는 숫자로 받는다", () => {
    expect(
      parseSettingsInput({
        ...VALID,
        dailyKcal: "2000",
        dailyProteinG: " 180 ",
      }),
    ).toEqual({
      ok: true,
      settings: { ...VALID, dailyKcal: 2000, dailyProteinG: 180 },
    });
  });

  it("여러 항목이 잘못되면 항목마다 하나씩 알려준다 (어느 항목이 잘못됐는지)", () => {
    expect(
      errorsOf({
        dailyKcal: "",
        dailyProteinG: 1000,
        cheatWeekday: "sun",
        cheatSlot: "snack",
      }),
    ).toEqual([
      { field: "dailyKcal", code: "required" },
      { field: "dailyProteinG", code: "out_of_range" },
      { field: "cheatSlot", code: "invalid_choice" },
    ]);
  });

  it("알려주는 값은 항목 이름과 코드뿐이고 문구는 없다 (R4)", () => {
    for (const error of errorsOf({ dailyKcal: "x", dailyProteinG: -5 })) {
      expect(Object.keys(error).sort()).toEqual(["code", "field"]);
      expect(error.code).toMatch(/^[a-z_]+$/);
    }
  });

  it("객체가 아닌 입력은 네 항목이 모두 잘못된 것으로 본다", () => {
    for (const input of [null, undefined, "1800", 1800]) {
      expect(errorsOf(input).map((error) => error.field)).toEqual([
        "dailyKcal",
        "dailyProteinG",
        "cheatWeekday",
        "cheatSlot",
      ]);
    }
  });
});

describe("B-05 4번: 치팅 끼니는 점심·저녁만 (Q11)", () => {
  it("cheat_slot이 간식이면 거절된다", () => {
    expect(errorsOf({ ...VALID, cheatSlot: "snack" })).toEqual([
      { field: "cheatSlot", code: "invalid_choice" },
    ]);
  });

  it("점심과 저녁은 통과한다", () => {
    for (const cheatSlot of ["lunch", "dinner"]) {
      expect(parseSettingsInput({ ...VALID, cheatSlot }).ok).toBe(true);
    }
  });

  it("치팅 요일은 월~일 7개만 통과한다", () => {
    for (const cheatWeekday of [
      "mon",
      "tue",
      "wed",
      "thu",
      "fri",
      "sat",
      "sun",
    ]) {
      expect(parseSettingsInput({ ...VALID, cheatWeekday }).ok).toBe(true);
    }
    for (const cheatWeekday of ["sunday", "일", 0, null, ""]) {
      expect(errorsOf({ ...VALID, cheatWeekday })).toEqual([
        { field: "cheatWeekday", code: "invalid_choice" },
      ]);
    }
  });
});

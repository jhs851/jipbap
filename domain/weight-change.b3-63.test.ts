import { describe, expect, it } from "vitest";
import {
  formatWeightChangeAnswer,
  isWeightChangeAnswer,
  type WeightChangeRecord,
  weightChangeOf,
  weightChangePeriodOf,
} from "./weight-change.ts";

// B3-63 몸무게 변화 계산과 답 글 (docs/api-v3.md 18장). 순수 함수.

const TODAY = "2026-12-31";

const manual = (date: string, weightKg: number): WeightChangeRecord => ({
  date,
  weightKg,
  source: "manual",
});
const health = (date: string, weightKg: number | null): WeightChangeRecord => ({
  date,
  weightKg,
  source: "health",
});

describe("기간 (weightChangePeriodOf)", () => {
  it("그대로", () => {
    expect(weightChangePeriodOf("2026-12-01", TODAY, TODAY)).toEqual({
      ok: true,
      from: "2026-12-01",
      to: TODAY,
    });
  });

  it("to가 오늘 뒤면 오늘로 줄인다", () => {
    expect(
      weightChangePeriodOf("2026-12-01", "2027-01-31", "2026-12-11"),
    ).toEqual({ ok: true, from: "2026-12-01", to: "2026-12-11" });
  });

  it("from과 to가 같은 날도 된다", () => {
    expect(weightChangePeriodOf(TODAY, TODAY, TODAY)).toMatchObject({
      ok: true,
    });
  });

  it("from이 to 뒤 (줄인 to 포함) → after_to", () => {
    const after = {
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "from", code: "after_to" }],
    };
    expect(weightChangePeriodOf("2026-12-02", "2026-12-01", TODAY)).toEqual(
      after,
    );
    expect(weightChangePeriodOf("2027-01-02", "2027-01-31", TODAY)).toEqual(
      after,
    );
  });

  it("날짜가 아니면 칸마다 invalid", () => {
    expect(weightChangePeriodOf("이번 달", "2026-02-30", TODAY)).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [
        { field: "from", code: "invalid" },
        { field: "to", code: "invalid" },
      ],
    });
    expect(weightChangePeriodOf(null, 20261231, TODAY)).toMatchObject({
      ok: false,
    });
  });
});

describe("시작·끝 규칙 (weightChangeOf, 인수 조건 1·2번)", () => {
  const december = [
    manual("2026-12-31", 73.4),
    manual("2026-12-01", 75.0),
    manual("2026-12-15", 74.2),
  ];

  it("인수 조건 1번: 12-01 75.0 → 12-31 73.4 = −1.6 (순서와 상관없음)", () => {
    expect(weightChangeOf(december, "2026-12-01", TODAY)).toEqual({
      ok: true,
      from: "2026-12-01",
      to: TODAY,
      start: { date: "2026-12-01", weightKg: 75, source: "manual" },
      end: { date: TODAY, weightKg: 73.4, source: "manual" },
      changeKg: -1.6,
    });
  });

  it("기간 안의 가장 이른 날·가장 늦은 날만 쓴다. 기간 밖은 쓰지 않는다", () => {
    const result = weightChangeOf(
      [...december, manual("2026-11-30", 80), manual("2027-01-01", 60)],
      "2026-12-02",
      "2026-12-31",
    );
    expect(result).toMatchObject({
      ok: true,
      start: { date: "2026-12-15" },
      end: { date: TODAY },
      changeKg: -0.8,
    });
  });

  it("경계 날짜는 넣는다 (from·to 그날)", () => {
    expect(weightChangeOf(december, "2026-12-15", "2026-12-31")).toMatchObject({
      ok: true,
      changeKg: -0.8,
    });
  });

  it("부동소수 오차 없이 0.1 단위 (74.2 → 74.3 = +0.1, 70.1 → 70.3 = +0.2)", () => {
    expect(
      weightChangeOf(
        [manual("2026-12-01", 74.2), manual("2026-12-02", 74.3)],
        "2026-12-01",
        TODAY,
      ),
    ).toMatchObject({ changeKg: 0.1 });
    expect(
      weightChangeOf(
        [manual("2026-12-01", 70.1), manual("2026-12-02", 70.3)],
        "2026-12-01",
        TODAY,
      ),
    ).toMatchObject({ changeKg: 0.2 });
  });

  it("2번: 기간 안 기록이 하나 → not_enough_records, dates 하나", () => {
    expect(weightChangeOf(december, "2026-12-16", TODAY)).toEqual({
      ok: false,
      reason: "not_enough_records",
      from: "2026-12-16",
      to: TODAY,
      dates: [TODAY],
    });
  });

  it("2번: 기간 안 기록이 없음 → dates 빈 목록", () => {
    expect(weightChangeOf(december, "2026-11-01", "2026-11-30")).toMatchObject({
      ok: false,
      dates: [],
    });
  });

  it("체지방률만 있는 건강 앱 줄(몸무게 null)은 쓰지 않는다", () => {
    expect(
      weightChangeOf(
        [health("2026-12-01", null), manual("2026-12-10", 74)],
        "2026-12-01",
        TODAY,
      ),
    ).toMatchObject({ ok: false, dates: ["2026-12-10"] });
  });

  it("3번: 건강 앱 값도 쓴다 (출처를 함께 돌려준다)", () => {
    expect(
      weightChangeOf(
        [health("2026-12-01", 76.3), manual("2026-12-31", 74.9)],
        "2026-12-01",
        TODAY,
      ),
    ).toMatchObject({
      ok: true,
      start: { source: "health" },
      end: { source: "manual" },
      changeKg: -1.4,
    });
  });
});

describe("답 글 (formatWeightChangeAnswer)", () => {
  const answerOf = (
    records: readonly WeightChangeRecord[],
    from: string,
    to = TODAY,
    today = TODAY,
  ) => formatWeightChangeAnswer(weightChangeOf(records, from, to), today);

  it("줄었음", () => {
    expect(
      answerOf(
        [manual("2026-12-01", 75), manual("2026-12-31", 73.4)],
        "2026-12-01",
      ),
    ).toBe(
      "몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.4 kg, 1.6 kg 줄었습니다.",
    );
  });

  it("늘었음", () => {
    expect(
      answerOf(
        [manual("2026-12-01", 70), manual("2026-12-08", 70.5)],
        "2026-12-01",
      ),
    ).toBe(
      "몸무게 변화: 12.1(화) 70.0 kg → 12.8(화) 70.5 kg, 0.5 kg 늘었습니다.",
    );
  });

  it("같음", () => {
    expect(
      answerOf(
        [manual("2026-12-01", 70), manual("2026-12-08", 70)],
        "2026-12-01",
      ),
    ).toBe(
      "몸무게 변화: 12.1(화) 70.0 kg → 12.8(화) 70.0 kg, 변화가 없습니다.",
    );
  });

  it("건강 앱 값: 끝만이면 그 날을 말한다", () => {
    expect(
      answerOf(
        [manual("2026-12-01", 75), health("2026-12-31", 73.7)],
        "2026-12-01",
      ),
    ).toBe(
      "몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.7 kg, 1.3 kg 줄었습니다. 12.31(목) 값은 건강 앱에서 가져왔습니다.",
    );
  });

  it("건강 앱 값: 시작만이면 그 날을 말한다", () => {
    expect(
      answerOf(
        [health("2026-12-01", 75), manual("2026-12-31", 73.7)],
        "2026-12-01",
      ),
    ).toBe(
      "몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.7 kg, 1.3 kg 줄었습니다. 12.1(화) 값은 건강 앱에서 가져왔습니다.",
    );
  });

  it("건강 앱 값: 둘 다면 두 값 모두라고 말한다", () => {
    expect(
      answerOf(
        [health("2026-12-01", 75), health("2026-12-31", 73.7)],
        "2026-12-01",
      ),
    ).toBe(
      "몸무게 변화: 12.1(화) 75.0 kg → 12.31(목) 73.7 kg, 1.3 kg 줄었습니다. 두 값 모두 건강 앱에서 가져왔습니다.",
    );
  });

  it("두 날 가운데 하나라도 올해가 아니면 둘 다 연도를 붙인다 (건강 앱 문장의 날짜도 같은 글)", () => {
    expect(
      answerOf(
        [manual("2026-12-29", 75), health("2027-01-04", 74.6)],
        "2026-12-28",
        "2027-01-04",
        "2027-01-05",
      ),
    ).toBe(
      "몸무게 변화: 2026.12.29(화) 75.0 kg → 2027.1.4(월) 74.6 kg, 0.4 kg 줄었습니다. 2027.1.4(월) 값은 건강 앱에서 가져왔습니다.",
    );
  });

  it("두 날 모두 올해가 아니면 둘 다 연도를 붙인다", () => {
    expect(
      answerOf(
        [manual("2026-12-01", 75), manual("2026-12-31", 73.4)],
        "2026-12-01",
        "2026-12-31",
        "2027-01-05",
      ),
    ).toBe(
      "몸무게 변화: 2026.12.1(화) 75.0 kg → 2026.12.31(목) 73.4 kg, 1.6 kg 줄었습니다.",
    );
  });

  it("비교할 수 없음: 기간이 해를 넘으면 기간과 하루뿐인 날 모두 연도를 붙인다", () => {
    expect(
      answerOf(
        [manual("2027-01-04", 74.6)],
        "2026-12-28",
        "2027-01-04",
        "2027-01-05",
      ),
    ).toBe(
      "몸무게 변화: 2026.12.28(월) ~ 2027.1.4(월)에는 몸무게 기록이 2027.1.4(월) 하루뿐이라 비교할 수 없습니다.",
    );
  });

  it("비교할 수 없음: 숫자(kg)가 없다", () => {
    const one = answerOf([manual("2026-12-31", 73.4)], "2026-12-25");
    expect(one).toBe(
      "몸무게 변화: 12.25(금) ~ 12.31(목)에는 몸무게 기록이 12.31(목) 하루뿐이라 비교할 수 없습니다.",
    );
    const none = answerOf([], "2026-11-01", "2026-11-30");
    expect(none).toBe(
      "몸무게 변화: 11.1(일) ~ 11.30(월)에는 몸무게 기록이 없어 비교할 수 없습니다.",
    );
    for (const text of [one, none]) expect(text).not.toMatch(/kg/);
  });

  it("isWeightChangeAnswer: 서버 답만 알아본다", () => {
    expect(isWeightChangeAnswer(answerOf([], "2026-12-01"))).toBe(true);
    expect(isWeightChangeAnswer("하루 평균 단백질은 153 g입니다.")).toBe(false);
  });
});

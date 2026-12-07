import { describe, expect, it } from "vitest";
import { HEALTH_ROWS_MAX, parseHealthRows } from "./health-records-input.ts";

// B3-46 건강 앱 값 받기의 줄 검사 (순수 함수). 저장·동의·두 사용자는 data/health-records.b3-46.test.ts와 주소 테스트.

const TODAY = "2026-12-07";

describe("B3-46 3번: 틀린 줄만 건너뛰고, 소수 둘째 자리는 첫째 자리로 반올림한다", () => {
  it("범위 밖(25.0 kg)이 섞인 묶음: 그 줄만 건너뛰고 나머지는 남는다", () => {
    expect(
      parseHealthRows(
        [
          { date: "2026-12-05", weightKg: 74.8 },
          { date: "2026-12-06", weightKg: 25 },
          { date: "2026-12-07", bodyFatPct: 21.7 },
        ],
        TODAY,
      ),
    ).toEqual({
      ok: true,
      rows: [
        { date: "2026-12-05", weightKg: 74.8, bodyFatPct: null },
        { date: "2026-12-07", weightKg: null, bodyFatPct: 21.7 },
      ],
      skipped: 1,
    });
  });

  it("74.84 → 74.8, 85.84 → 85.8 (F3-25 실기기 값), 74.85 → 74.9 (부동소수 오차 없이), 18.25 → 18.3", () => {
    const parsed = parseHealthRows(
      [
        { date: "2026-12-01", weightKg: 74.84 },
        { date: "2026-12-02", weightKg: 85.84 },
        { date: "2026-12-03", weightKg: 74.85 },
        { date: "2026-12-04", bodyFatPct: 18.25 },
      ],
      TODAY,
    );
    expect(parsed).toEqual({
      ok: true,
      rows: [
        { date: "2026-12-01", weightKg: 74.8, bodyFatPct: null },
        { date: "2026-12-02", weightKg: 85.8, bodyFatPct: null },
        { date: "2026-12-03", weightKg: 74.9, bodyFatPct: null },
        { date: "2026-12-04", weightKg: null, bodyFatPct: 18.3 },
      ],
      skipped: 0,
    });
  });

  it("범위는 반올림한 뒤 본다: 29.95 → 30.0 받음, 29.94 → 29.9 건너뜀, 300.04 받음, 300.05 건너뜀", () => {
    const parsed = parseHealthRows(
      [
        { date: "2026-12-01", weightKg: 29.95 },
        { date: "2026-12-02", weightKg: 29.94 },
        { date: "2026-12-03", weightKg: 300.04 },
        { date: "2026-12-04", weightKg: 300.05 },
      ],
      TODAY,
    );
    expect(parsed).toEqual({
      ok: true,
      rows: [
        { date: "2026-12-01", weightKg: 30, bodyFatPct: null },
        { date: "2026-12-03", weightKg: 300, bodyFatPct: null },
      ],
      skipped: 2,
    });
  });

  it("체지방률 1.0~80.0: 경계는 받고, 0.95 미만·80.05 이상과 비율(0.182)은 건너뛴다", () => {
    const parsed = parseHealthRows(
      [
        { date: "2026-12-01", bodyFatPct: 1 },
        { date: "2026-12-02", bodyFatPct: 80 },
        { date: "2026-12-03", bodyFatPct: 0.182 },
        { date: "2026-12-04", bodyFatPct: 80.05 },
      ],
      TODAY,
    );
    expect(parsed).toEqual({
      ok: true,
      rows: [
        { date: "2026-12-01", weightKg: null, bodyFatPct: 1 },
        { date: "2026-12-02", weightKg: null, bodyFatPct: 80 },
      ],
      skipped: 2,
    });
  });

  it("몸무게가 범위 밖이면 같은 줄의 체지방률도 저장하지 않는다 (줄 단위로 건너뜀)", () => {
    expect(
      parseHealthRows(
        [{ date: "2026-12-01", weightKg: 25, bodyFatPct: 20 }],
        TODAY,
      ),
    ).toEqual({ ok: true, rows: [], skipped: 1 });
  });

  it("모양이 틀린 줄도 건너뛴다: 객체 아님, 날짜 없음·틀림·미래, 값 둘 다 없음, 글자 숫자, 같은 묶음의 겹친 날짜(앞 줄을 씀)", () => {
    const parsed = parseHealthRows(
      [
        null,
        "2026-12-01",
        [],
        { weightKg: 70 },
        { date: "2026-13-01", weightKg: 70 },
        { date: "2026-12-08", weightKg: 70 },
        { date: "2026-12-01" },
        { date: "2026-12-01", weightKg: null, bodyFatPct: null },
        { date: "2026-12-01", weightKg: "70.0" },
        { date: "2026-12-01", weightKg: Number.NaN },
        { date: "2026-12-02", weightKg: 70 },
        { date: "2026-12-02", weightKg: 71 },
      ],
      TODAY,
    );
    expect(parsed).toEqual({
      ok: true,
      rows: [{ date: "2026-12-02", weightKg: 70, bodyFatPct: null }],
      skipped: 11,
    });
  });

  it("오늘(한국 날짜)은 받는다", () => {
    expect(
      parseHealthRows([{ date: TODAY, weightKg: 70 }], TODAY),
    ).toMatchObject({ ok: true, skipped: 0 });
  });
});

describe("B3-46 5번: 키는 받지 않는다 (팀 기본값 8)", () => {
  it("줄에 heightCm이 와도 읽지 않는다. 키만 있는 줄은 값이 없어 건너뛴다", () => {
    expect(
      parseHealthRows(
        [
          { date: "2026-12-01", weightKg: 70, heightCm: 175.3 },
          { date: "2026-12-02", heightCm: 175.3 },
        ],
        TODAY,
      ),
    ).toEqual({
      ok: true,
      rows: [{ date: "2026-12-01", weightKg: 70, bodyFatPct: null }],
      skipped: 1,
    });
  });
});

describe("B3-46 4번: 한 번에 400줄까지", () => {
  it(`${HEALTH_ROWS_MAX}줄은 받고, ${HEALTH_ROWS_MAX + 1}줄은 줄을 보지 않고 too_many_rows`, () => {
    const rows = (count: number) =>
      Array.from({ length: count }, () => ({ date: TODAY, weightKg: 70 }));
    expect(parseHealthRows(rows(400), TODAY)).toMatchObject({ ok: true });
    expect(parseHealthRows(rows(401), TODAY)).toEqual({
      ok: false,
      reason: "too_many_rows",
    });
  });
});

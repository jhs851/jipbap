import { applyTargetOf } from "./assistant-apply-target";
import {
  applyRequestOf,
  initialChoices,
  isLockedOut,
  toggleLine,
  unchosenCount,
} from "./assistant-selection";
import {
  DINNER_PARTY_PROPOSAL,
  line,
  REGENERATE_REST,
  SAT_LUNCH_OUT,
  WED_DINNER_CHOOSE,
} from "./testing/proposal-fixtures";

const LINES = DINNER_PARTY_PROPOSAL.proposal.lines;

describe("16.5 함께 빠짐 (B2-21 7번)", () => {
  it("같은 주의 앞 줄을 빼면 새로 짜기가 빠지고 잠긴다. 다른 주의 줄은 상관없다", () => {
    const otherWeek = line(
      "line-9",
      {
        type: "mark_meal_out",
        date: "2026-12-16",
        slot: "dinner",
        kind: "skip",
      },
      [],
    );
    const lines = [otherWeek, ...LINES];
    let choices = initialChoices(lines);
    choices = toggleLine(lines, choices, "line-9");
    expect(choices["line-3"]?.included).toBe(true);
    expect(isLockedOut(lines, choices, "line-3")).toBe(false);

    choices = toggleLine(lines, choices, "line-1");
    expect(choices["line-3"]?.included).toBe(false);
    expect(isLockedOut(lines, choices, "line-3")).toBe(true);
    // 잠긴 줄은 눌러도 그대로
    expect(toggleLine(lines, choices, "line-3")).toBe(choices);
  });

  it("고르지 않은 줄 수는 넣은 줄만 센다", () => {
    let choices = initialChoices(LINES);
    expect(unchosenCount(LINES, choices)).toBe(1);
    choices = toggleLine(LINES, choices, "line-1");
    expect(unchosenCount(LINES, choices)).toBe(0);
  });

  it("보낼 줄과 화면 줄 id의 짝", () => {
    let choices = initialChoices(LINES);
    choices = toggleLine(LINES, choices, "line-1");
    const request = applyRequestOf(LINES, choices);
    expect(request.lineIds).toEqual(["line-2"]);
    expect(request.lines[0]?.action).toEqual(SAT_LUNCH_OUT.preview.action);
  });
});

describe("16.8 적용 뒤 가는 곳", () => {
  it("식단 칸 줄이면 그 주의 바뀐 가장 이른 날", () => {
    const target = applyTargetOf(
      [SAT_LUNCH_OUT, WED_DINNER_CHOOSE, REGENERATE_REST],
      3,
    );
    expect(target).toMatchObject({
      tab: "plan",
      weekStart: "2026-12-07",
      day: "2026-12-09",
      notice: { kind: "done", text: "적용했습니다. 3줄이 바뀌었습니다." },
    });
  });

  it("새로 짜기·확정만이면 요일은 그대로(null)", () => {
    expect(applyTargetOf([REGENERATE_REST], 1)).toMatchObject({
      tab: "plan",
      day: null,
    });
  });
});

import { anchorKept, revealDelta } from "./use-calc-anchor";

// 보이는 영역: 위 100 ~ 아래 600 (높이 500)
const TOP = 100;
const BOTTOM = 600;

describe("15.3 계산 뒤 화면 자리 2단계: 결과 줄 묶음이 보이게 하는 스크롤 양", () => {
  it("1. 묶음이 다 보이면 움직이지 않는다", () => {
    expect(revealDelta({ top: 200, bottom: 400 }, null, TOP, BOTTOM)).toBe(0);
  });

  it("2. 보이는 높이 안이면 아래 끝을 보이는 아래 끝에 닿을 만큼만 올린다", () => {
    expect(
      revealDelta(
        { top: 500, bottom: 700 },
        { top: 500, bottom: 560 },
        TOP,
        BOTTOM,
      ),
    ).toBe(100);
  });

  it("2. 묶음 위가 가려졌으면 위 끝을 보이는 위 끝에 맞춘다", () => {
    expect(revealDelta({ top: 40, bottom: 240 }, null, TOP, BOTTOM)).toBe(-60);
  });

  it("3. 묶음이 보이는 높이보다 길면 첫 결과 줄 위 끝을 보이는 위 끝에", () => {
    expect(
      revealDelta(
        { top: 500, bottom: 1300 },
        { top: 500, bottom: 800 },
        TOP,
        BOTTOM,
      ),
    ).toBe(400);
  });

  it("4. 첫 결과 줄 혼자도 길면 그 줄 아래 끝(되돌리기)을 보이는 아래 끝에", () => {
    expect(
      revealDelta(
        { top: 500, bottom: 1400 },
        { top: 500, bottom: 1150 },
        TOP,
        BOTTOM,
      ),
    ).toBe(550);
  });
});

describe("15.3 1단계 기준 칸 (2026-12-12 고침)", () => {
  it("보이면, 화면 위로 나가 있어도 붙든다", () => {
    expect(anchorKept({ top: 300, bottom: 350 }, BOTTOM)).toBe(true);
    expect(anchorKept({ top: -200, bottom: -150 }, BOTTOM)).toBe(true);
  });

  it("화면 아래로 나가 있으면 붙들지 않는다 (1단계 없음)", () => {
    expect(anchorKept({ top: 650, bottom: 700 }, BOTTOM)).toBe(false);
  });
});

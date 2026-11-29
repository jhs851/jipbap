import { describe, expect, it } from "vitest";
import { sumCarbFat } from "./carb-fat-totals.ts";

// B2-11 3번 (Q41)·4번: 하루 탄수·지방 합계. 레시피 칸만 넘긴다 (치팅·외식·스킵은 부르는 쪽이 뺀다, week-plan-view.ts).

describe("sumCarbFat", () => {
  it("값이 모두 있으면 더한다", () => {
    expect(
      sumCarbFat([
        { carbG: 39, fatG: 33, estimated: false },
        { carbG: 31, fatG: 1, estimated: false },
        { carbG: 52, fatG: 33, estimated: false },
      ]),
    ).toEqual({ carbG: 122, fatG: 67, estimated: false });
  });

  it("3번 (Q41): 한 레시피의 탄수가 비면 탄수 합계는 null(값 없음)이고 아는 값만 더한 숫자가 아니다. 지방은 따로 더한다", () => {
    expect(
      sumCarbFat([
        { carbG: 39, fatG: 33, estimated: false },
        { carbG: null, fatG: 1, estimated: false },
        { carbG: 52, fatG: 33, estimated: false },
      ]),
    ).toEqual({ carbG: null, fatG: 67, estimated: false });
  });

  it("하나라도 추정치면 합계도 추정이다", () => {
    expect(
      sumCarbFat([
        { carbG: 39, fatG: 33, estimated: true },
        { carbG: 31, fatG: 1, estimated: false },
      ]),
    ).toEqual({ carbG: 70, fatG: 34, estimated: true });
  });

  it("레시피 칸이 없으면 0이고 추정이 아니다 (하루 칼로리 합계와 같다)", () => {
    expect(sumCarbFat([])).toEqual({ carbG: 0, fatG: 0, estimated: false });
  });
});

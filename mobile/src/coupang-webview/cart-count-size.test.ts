import { cartCountSizeOf } from "./cart-count-size";
import { rowScrollDeltaOf } from "./use-fit-row-above-keyboard";

// design-v3 54.5 "글자 크기에 따라 커지는 칸"·"키보드 위에 맞추는 것은 칸이 아니라 줄의 아래 끝이다" (F3-73, D3-40 7번 확정)
describe("cartCountSizeOf — −·+·개수 칸 (최소값, 배율 한도 없음)", () => {
  it.each([
    ["기본", 1, 44, 52, 148],
    ["가장 큰 일반(xxxLarge)", 1.35, 44, 52, 148],
    ["AX5", 3.12, 78, 80, 244],
  ])("%s (배율 %s): H %s, W %s, 묶음 %s", (_, scale, side, width, group) => {
    const box = cartCountSizeOf(scale);
    expect(box).toEqual({ side, width });
    expect(box.side * 2 + box.width + 4 * 2).toBe(group);
  });
});

describe("rowScrollDeltaOf — 줄 아래 끝을 완료 막대 위 8에", () => {
  it("이미 그보다 위면 움직이지 않는다", () => {
    expect(rowScrollDeltaOf(500, 520)).toBe(0);
    expect(rowScrollDeltaOf(512, 520)).toBe(0);
  });
  it("아래면 그만큼 올린다 (오류 줄이 생겨 줄이 길어진 때도 같은 셈)", () => {
    expect(rowScrollDeltaOf(560, 520)).toBe(48);
  });
});

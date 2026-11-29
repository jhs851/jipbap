import { describe, expect, it } from "vitest";
import { createRemountGuard } from "./remount-guard.ts";

describe("F2-28 6번: 쿠팡이 우리 요소를 자꾸 지우면 그만 붙인다", () => {
  it("10초 안에 5번까지는 다시 붙이고, 6번째에 멈춘다", () => {
    let t = 0;
    const guard = createRemountGuard(() => t);
    const results = [0, 1, 2, 3, 4, 5].map(() => {
      t += 1000;
      return guard.allow();
    });
    expect(results).toEqual([true, true, true, true, true, false]);
  });

  it("띄엄띄엄 지우면 계속 다시 붙인다", () => {
    let t = 0;
    const guard = createRemountGuard(() => t);
    const results = [0, 1, 2, 3, 4, 5, 6, 7].map(() => {
      t += 3000;
      return guard.allow();
    });
    expect(results.every(Boolean)).toBe(true);
  });
});

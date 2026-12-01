import { describe, expect, it } from "vitest";
import type { UserId } from "../domain/account.ts";
import { planLockKeyOf } from "./week-store.ts";

// B3-09: 식단 쓰기 잠금은 사용자마다다 (pg_advisory_xact_lock(7001, 사용자 해시)). 잠금을 실제로 잡는 길은
// 식단 쓰기 테스트 전부가 지난다. 여기서는 둘째 번호가 Postgres int4에 들어가고 사람마다 갈리는지만 본다.

const ids = ["test-owner", "a", "b", "Wg3fQ0J2kD9xN5rT7pYc"] as UserId[];

describe("planLockKeyOf", () => {
  it("같은 id는 늘 같은 번호이고 부호 있는 32비트 정수다", () => {
    for (const id of ids) {
      const key = planLockKeyOf(id);
      expect(planLockKeyOf(id)).toBe(key);
      expect(Number.isInteger(key)).toBe(true);
      expect(key).toBeGreaterThanOrEqual(-(2 ** 31));
      expect(key).toBeLessThan(2 ** 31);
    }
  });

  it("다른 id는 다른 번호다 (이 예에서)", () => {
    expect(new Set(ids.map(planLockKeyOf)).size).toBe(ids.length);
  });
});

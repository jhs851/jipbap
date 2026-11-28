import { describe, expect, it } from "vitest";
import { createRandom, pickOne, pickWeighted, shuffled } from "./random.ts";

function take(seed: number, count: number): number[] {
  const random = createRandom(seed);
  return Array.from({ length: count }, () => random());
}

describe("createRandom (시드를 받는 난수, docs/stack.md 3.9)", () => {
  it("같은 시드면 같은 수열이 나온다", () => {
    expect(take(42, 20)).toEqual(take(42, 20));
  });

  it("시드가 다르면 수열이 다르다", () => {
    expect(take(1, 5)).not.toEqual(take(2, 5));
  });

  it("값은 0 이상 1 미만이다", () => {
    for (const value of take(7, 1000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("값이 한쪽으로 몰리지 않는다 (1,000개 가운데 절반 근처가 0.5 미만)", () => {
    const low = take(3, 1000).filter((value) => value < 0.5).length;
    expect(low).toBeGreaterThan(430);
    expect(low).toBeLessThan(570);
  });
});

describe("shuffled", () => {
  it("원소는 그대로이고 받은 배열은 바꾸지 않는다", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const result = shuffled(items, createRandom(5));
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...result].sort((a, b) => a - b)).toEqual(items);
  });

  it("같은 시드면 같은 순서, 시드를 바꾸면 다른 순서가 나온다", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(shuffled(items, createRandom(5))).toEqual(
      shuffled(items, createRandom(5)),
    );
    const orders = new Set(
      [1, 2, 3, 4, 5].map((seed) => shuffled(items, createRandom(seed)).join()),
    );
    expect(orders.size).toBeGreaterThan(1);
  });
});

describe("pickOne", () => {
  it("목록 안의 값을 고른다", () => {
    const random = createRandom(9);
    for (let turn = 0; turn < 50; turn++) {
      expect(["a", "b", "c"]).toContain(pickOne(["a", "b", "c"], random));
    }
  });

  it("빈 목록이면 오류다", () => {
    expect(() => pickOne([], createRandom(1))).toThrow();
  });
});

describe("pickWeighted", () => {
  it("무게가 0인 것은 뽑히지 않는다", () => {
    const random = createRandom(11);
    for (let turn = 0; turn < 200; turn++) {
      expect(pickWeighted(["a", "b", "c"], [0, 3, 0], random)).toBe("b");
    }
  });

  it("무게에 비례해 뽑힌다 (1:3이면 약 25%:75%)", () => {
    const random = createRandom(13);
    let light = 0;
    for (let turn = 0; turn < 2000; turn++) {
      if (pickWeighted(["light", "heavy"], [1, 3], random) === "light") {
        light += 1;
      }
    }
    expect(light).toBeGreaterThan(420);
    expect(light).toBeLessThan(580);
  });

  it("무게의 합이 0이면 오류다", () => {
    expect(() => pickWeighted(["a"], [0], createRandom(1))).toThrow();
  });
});

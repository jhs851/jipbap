import { describe, expect, it } from "vitest";
import { createRandom, type Random } from "./random.ts";
import { planSizes, type SizeCount } from "./size-plan.ts";

// B3-51 크기 고르기 규칙 (docs/tickets-v3.md "묶음 라" B3-51, 계산 예, docs/v3-plan.md 8장 라 ⑪·⑫, decisions 372·378행).

describe("B3-51 1번: 계산 예 가~차와 같다", () => {
  it.each<[string, number[], number, number, SizeCount[]]>([
    // [#, 탭 크기(품목 단위), 1개의 양, 담을 개수, 담는 것]
    ["가", [200, 500, 1000], 200, 5, [{ size: 1000, count: 1 }]],
    [
      "나 (섞기 1kg + 200g)",
      [200, 500, 1000],
      200,
      6,
      [
        { size: 1000, count: 1 },
        { size: 200, count: 1 },
      ],
    ],
    [
      "다 (500g부터면 300이 남음)",
      [200, 500],
      200,
      4,
      [{ size: 200, count: 4 }],
    ],
    [
      "라",
      [200, 500],
      200,
      7,
      [
        { size: 500, count: 2 },
        { size: 200, count: 2 },
      ],
    ],
    [
      "마 (C-21로 3으로 바꿈)",
      [200, 500, 1000],
      200,
      3,
      [{ size: 200, count: 3 }],
    ],
    [
      "바",
      [100, 200, 300, 500],
      100,
      11,
      [
        { size: 500, count: 2 },
        { size: 100, count: 1 },
      ],
    ],
    [
      "사",
      [300, 500],
      300,
      7,
      [
        { size: 500, count: 3 },
        { size: 300, count: 2 },
      ],
    ],
    [
      "아 (ml, 1.8L = 1800)",
      [500, 1000, 1800],
      500,
      2,
      [{ size: 1000, count: 1 }],
    ],
    ["자 (계란 15구 × 2)", [10, 15, 30], 15, 2, [{ size: 30, count: 1 }]],
    [
      "차 (계란 45 → 30구 + 15구)",
      [10, 15, 30],
      15,
      3,
      [
        { size: 30, count: 1 },
        { size: 15, count: 1 },
      ],
    ],
  ])("%s", (_name, sizes, unitAmount, count, expected) => {
    expect(planSizes({ sizes, unitAmount, count })).toEqual(expected);
  });

  it("탭 순서가 섞여 있어도 같고, 결과는 큰 크기부터다", () => {
    expect(
      planSizes({ sizes: [1000, 200, 500], unitAmount: 200, count: 6 }),
    ).toEqual([
      { size: 1000, count: 1 },
      { size: 200, count: 1 },
    ]);
  });

  it("타: 1개의 양 190에 탭 200g·1kg → 결과 없음 (지금 동작 + 크기를 고르지 못함)", () => {
    expect(
      planSizes({ sizes: [200, 1000], unitAmount: 190, count: 5 }),
    ).toBeNull();
  });

  it("저장한 크기 하나뿐이면 그 크기 × 담을 개수", () => {
    expect(planSizes({ sizes: [200], unitAmount: 200, count: 5 })).toEqual([
      { size: 200, count: 5 },
    ]);
  });
});

/** 오라클: 큰 크기부터 개수를 줄여 가며 모두 시도해 처음 딱 맞는 조합 (= 큰 크기를 가장 많이). 작은 입력에만 쓴다 */
function bruteForce(sizes: number[], total: number): SizeCount[] | null {
  const sorted = [...sizes].sort((a, b) => b - a);
  const walk = (i: number, rest: number): SizeCount[] | null => {
    if (rest === 0) return [];
    if (i === sorted.length) return null;
    for (let times = Math.floor(rest / sorted[i]); times >= 0; times--) {
      const tail = walk(i + 1, rest - times * sorted[i]);
      if (tail !== null) {
        return times > 0 ? [{ size: sorted[i], count: times }, ...tail] : tail;
      }
    }
    return null;
  };
  return walk(0, total);
}

function randomInt(random: Random, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

describe("B3-51 2·3번: 무작위 입력 (시드 고정)", () => {
  it("합은 언제나 T와 같고, T보다 큰 조합은 나오지 않으며, 큰 크기를 가장 많이 쓴다 (2,000개)", () => {
    const random = createRandom(51);
    let checked = 0;
    for (let n = 0; n < 2000; n++) {
      const kinds = randomInt(random, 1, 6);
      const unique = new Set<number>();
      while (unique.size < kinds) unique.add(randomInt(random, 1, 40) * 5);
      const sizes = [...unique];
      const unitAmount = sizes[randomInt(random, 0, sizes.length - 1)];
      const count = randomInt(random, 1, 99);
      const total = unitAmount * count;

      const plan = planSizes({ sizes, unitAmount, count });
      expect(plan).not.toBeNull(); // 저장한 크기가 하나 있으면 늘 결과가 있다 (⑫)
      if (plan === null) continue;
      const sum = plan.reduce((acc, p) => acc + p.size * p.count, 0);
      expect(sum).toBe(total);
      for (const p of plan) {
        expect(sizes).toContain(p.size);
        expect(Number.isSafeInteger(p.count) && p.count > 0).toBe(true);
      }
      const order = plan.map((p) => p.size);
      expect(order).toEqual([...order].sort((a, b) => b - a));
      if (total <= 2000) {
        expect(plan).toEqual(bruteForce(sizes, total));
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(300);
  });
});

describe("B3-51 3번: 같은 합이 되는 조합이 여럿이면 큰 크기를 가장 많이, 같으면 그다음 큰 크기를 가장 많이", () => {
  it("1,000 = 500 × 2 = 300 × 2 + 200 × 2 = 200 × 5 → 500 × 2", () => {
    expect(
      planSizes({ sizes: [200, 300, 500], unitAmount: 200, count: 5 }),
    ).toEqual([{ size: 500, count: 2 }]);
  });

  it("가장 큰 크기 개수가 같으면 그다음 큰 크기: 1,300 = 700 + 600 = 700 + 300 × 2 → 700 + 600", () => {
    expect(
      planSizes({ sizes: [100, 300, 600, 700], unitAmount: 100, count: 13 }),
    ).toEqual([
      { size: 700, count: 1 },
      { size: 600, count: 1 },
    ]);
  });

  it("가장 큰 크기를 쓸 수 없으면 0개 (500g·700g·200g, T 600 → 200 × 3)", () => {
    expect(
      planSizes({ sizes: [200, 500, 700], unitAmount: 200, count: 3 }),
    ).toEqual([{ size: 200, count: 3 }]);
  });
});

describe("B3-51 4번: 저장한 크기를 쓸 수 없으면 결과 없음, 같은 크기 둘은 쓰지 않음", () => {
  it("저장한 크기가 목록에 없음", () => {
    expect(
      planSizes({ sizes: [500, 1000], unitAmount: 200, count: 5 }),
    ).toBeNull();
  });

  it("저장한 크기가 둘 이상", () => {
    expect(
      planSizes({ sizes: [200, 200, 1000], unitAmount: 200, count: 5 }),
    ).toBeNull();
  });

  it("저장한 크기가 아닌 크기가 둘이면 그 크기만 쓰지 않는다 (1kg 둘 → 200g × 5)", () => {
    expect(
      planSizes({ sizes: [200, 1000, 1000], unitAmount: 200, count: 5 }),
    ).toEqual([{ size: 200, count: 5 }]);
  });

  it("계란: 30구가 둘이면 15구 × 3", () => {
    expect(
      planSizes({ sizes: [10, 15, 30, 30], unitAmount: 15, count: 3 }),
    ).toEqual([{ size: 15, count: 3 }]);
  });

  it("빈 탭 목록", () => {
    expect(planSizes({ sizes: [], unitAmount: 200, count: 5 })).toBeNull();
  });

  it("크기로 쓸 수 없는 값(0, 음수, NaN, Infinity, 소수 셋째 자리)은 없는 것으로 본다", () => {
    expect(
      planSizes({
        sizes: [0, -1000, Number.NaN, Number.POSITIVE_INFINITY, 1000.001, 200],
        unitAmount: 200,
        count: 6,
      }),
    ).toEqual([{ size: 200, count: 6 }]);
  });

  it("1개의 양이 맞지 않는 값이면 결과 없음", () => {
    for (const unitAmount of [0, -200, Number.NaN, 200.001]) {
      expect(
        planSizes({ sizes: [200, 1000], unitAmount, count: 5 }),
      ).toBeNull();
    }
  });

  it("T보다 큰 크기만 더 있으면 저장한 크기만 쓴다 (200g × 2, 1kg)", () => {
    expect(
      planSizes({ sizes: [200, 1000], unitAmount: 200, count: 2 }),
    ).toEqual([{ size: 200, count: 2 }]);
  });
});

describe("B3-51 5번: 소수·바꾼 단위에서 생긴 오차로 합이 어긋나지 않는다", () => {
  it("0.5kg·1.8L를 품목 단위로 바꾼 값(500, 1800)", () => {
    expect(
      planSizes({
        sizes: [0.5 * 1000, 1.8 * 1000, 1000],
        unitAmount: 500,
        count: 5,
      }),
    ).toEqual([
      { size: 1000, count: 2 },
      { size: 500, count: 1 },
    ]);
  });

  it("2.3 × 100(= 229.99999999999997)도 230으로 센다", () => {
    const odd = 2.3 * 100;
    expect(odd).not.toBe(230);
    expect(planSizes({ sizes: [odd, 10], unitAmount: 10, count: 24 })).toEqual([
      { size: odd, count: 1 },
      { size: 10, count: 1 },
    ]);
  });

  it("230과 2.3 × 100은 같은 크기라 둘 다 쓰지 않는다", () => {
    expect(
      planSizes({ sizes: [230, 2.3 * 100, 10], unitAmount: 10, count: 24 }),
    ).toEqual([{ size: 10, count: 24 }]);
  });

  it("소수 1개의 양 (0.1 × 3 = 0.30000000000000004 같은 오차가 없다)", () => {
    expect(planSizes({ sizes: [0.1, 0.2], unitAmount: 0.1, count: 3 })).toEqual(
      [
        { size: 0.2, count: 1 },
        { size: 0.1, count: 1 },
      ],
    );
  });

  it("두부 0.5모 상품 × 3, 탭 0.5모·1모 → 1모 + 0.5모", () => {
    expect(planSizes({ sizes: [0.5, 1], unitAmount: 0.5, count: 3 })).toEqual([
      { size: 1, count: 1 },
      { size: 0.5, count: 1 },
    ]);
  });
});

describe("B3-51 6번: 크기 10개, 담을 개수 99에서 1초 안", () => {
  it("흔한 g 탭 10개", () => {
    const started = performance.now();
    const plan = planSizes({
      sizes: [100, 150, 200, 250, 300, 400, 500, 700, 1000, 2000],
      unitAmount: 150,
      count: 99,
    });
    expect(performance.now() - started).toBeLessThan(1000);
    expect(plan?.reduce((acc, p) => acc + p.size * p.count, 0)).toBe(150 * 99);
  });

  it("서로소 크기 10개, 10kg 가까운 1개의 양 (표가 가장 큰 경우)", () => {
    const sizes = [9973, 9967, 9949, 9941, 9931, 9929, 9923, 9907, 9901, 9887];
    const started = performance.now();
    const plan = planSizes({ sizes, unitAmount: 9973, count: 99 });
    expect(performance.now() - started).toBeLessThan(1000);
    expect(plan).not.toBeNull();
    expect(plan?.reduce((acc, p) => acc + p.size * p.count, 0)).toBe(9973 * 99);
  });

  it("표가 상한을 넘으면 오래 세지 않고 결과 없음 (1개의 양 99,999.99 × 99)", () => {
    const started = performance.now();
    expect(
      planSizes({
        sizes: [99999.99, 12345.67],
        unitAmount: 99999.99,
        count: 99,
      }),
    ).toBeNull();
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("B3-51 7번: 담을 개수가 1 이상 정수가 아니면 결과 없음 (0은 부르는 쪽이 부르지 않는다)", () => {
  it.each([0, -1, 1.5, Number.NaN])("담을 개수 %s", (count) => {
    expect(
      planSizes({ sizes: [200, 1000], unitAmount: 200, count }),
    ).toBeNull();
  });
});

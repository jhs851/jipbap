import { describe, expect, it } from "vitest";
import type { DayOption, Rule5Cost } from "./day-options.ts";
import type { PoolRecipe } from "./recipe.ts";
import { NO_BOUNDARY } from "./testing/generation-fixtures.ts";
import { buildWeekGraph } from "./week-graph.ts";

// 요일별 조합을 손으로 만들어 "어느 길이 남는지"를 직접 본다 (B-07 규칙 2, B-10 Q4의 가장 가까운 조합).

function lunch(name: string): PoolRecipe {
  return {
    id: name.charCodeAt(0),
    name,
    slot: "lunch",
    mainProtein: "beef",
    kcal: 700,
    proteinG: 50,
    isActive: true,
  };
}

function option(name: string, cost: Rule5Cost): DayOption {
  return { lunch: lunch(name), dinner: null, snacks: [], cost };
}

const MET: Rule5Cost = { missedDays: 0, distance: 0 };

describe("buildWeekGraph: 규칙 2 (이웃한 날에 같은 메뉴 이름을 잇지 않는다)", () => {
  it("이름이 같은 조합끼리는 이어지지 않고, 다른 조합끼리만 이어진다", () => {
    const graph = buildWeekGraph(
      [
        [option("가", MET), option("나", MET)],
        [option("가", MET), option("나", MET)],
      ],
      NO_BOUNDARY,
    );

    expect(graph?.starts).toEqual([0, 1]);
    expect(graph?.nextOptions[0]).toEqual([[1], [0]]);
  });

  it("이을 수 있는 길이 하나도 없으면 null이다", () => {
    const graph = buildWeekGraph(
      [[option("가", MET)], [option("가", MET)]],
      NO_BOUNDARY,
    );
    expect(graph).toBeNull();
  });

  it("어느 날에 놓을 조합이 없으면 null이다", () => {
    expect(buildWeekGraph([[option("가", MET)], []], NO_BOUNDARY)).toBeNull();
  });

  it("앞 주 일요일의 메뉴는 첫날에서, 뒤 주 월요일의 메뉴는 마지막 날에서만 빠진다", () => {
    const days = [
      [option("가", MET), option("나", MET), option("다", MET)],
      [option("가", MET), option("나", MET), option("다", MET)],
    ];
    const graph = buildWeekGraph(days, {
      previousSundayMenuNames: ["가"],
      nextMondayMenuNames: ["나"],
    });

    expect(graph?.days[0].map((day) => day.lunch?.name)).toEqual(["나", "다"]);
    expect(graph?.days[1].map((day) => day.lunch?.name)).toEqual(["가", "다"]);
  });
});

describe("buildWeekGraph: 규칙 5를 가장 잘 지키는 길만 남긴다 (Q4)", () => {
  it("기준을 맞추는 길이 있으면 못 맞추는 길은 남기지 않는다", () => {
    const graph = buildWeekGraph(
      [
        [option("가", MET), option("나", { missedDays: 1, distance: 5 })],
        [option("다", MET), option("라", { missedDays: 1, distance: 5 })],
      ],
      NO_BOUNDARY,
    );

    expect(graph?.starts).toEqual([0]);
    expect(graph?.nextOptions[0][0]).toEqual([0]);
  });

  it("못 맞추는 날의 수가 적은 길을 먼저 고른다 (벗어난 정도의 합이 더 커도)", () => {
    // 길 1: 가 → 나(이름이 달라 이어짐). 못 맞춘 날 1, 벗어난 정도 10.
    // 길 2: 다 → 라. 못 맞춘 날 2, 벗어난 정도 4 + 4 = 8.
    // "가"와 "라", "다"와 "나"는 이어지지 않게 같은 이름을 준다.
    const graph = buildWeekGraph(
      [
        [
          option("가", { missedDays: 1, distance: 10 }),
          option("다", { missedDays: 1, distance: 4 }),
        ],
        [option("다", MET), option("가", { missedDays: 1, distance: 4 })],
      ],
      NO_BOUNDARY,
    );

    expect(graph?.starts).toEqual([0]);
    expect(graph?.nextOptions[0][0]).toEqual([0]);
  });

  it("못 맞추는 날의 수가 같으면 벗어난 정도의 합이 작은 길을 고른다", () => {
    const graph = buildWeekGraph(
      [
        [
          option("가", { missedDays: 1, distance: 10 }),
          option("나", { missedDays: 1, distance: 4 }),
        ],
        [option("다", { missedDays: 1, distance: 3 })],
      ],
      NO_BOUNDARY,
    );

    expect(graph?.starts).toEqual([1]);
  });

  it("비용이 같은 길은 모두 남긴다 (그 가운데서 무작위로 고를 수 있게)", () => {
    const graph = buildWeekGraph(
      [
        [option("가", MET), option("나", MET)],
        [option("다", MET), option("라", MET)],
      ],
      NO_BOUNDARY,
    );

    expect(graph?.starts).toEqual([0, 1]);
    expect(graph?.nextOptions[0]).toEqual([
      [0, 1],
      [0, 1],
    ]);
  });
});

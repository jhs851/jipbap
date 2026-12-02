import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes } from "../../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import {
  type ApplyLine,
  type AssistantAction,
  type AssistantProposal,
  basisPartOf,
  isResolvedAction,
} from "../../domain/assistant-action.ts";
import { servesSlot } from "../../domain/recipe.ts";
import type { Weekday } from "../../domain/settings.ts";
import { saveMealSwap } from "../meal-change.ts";
import { getRememberedMeals } from "../remembered-meals.ts";
import { getShoppingListViewForApp } from "../shopping-list.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { menuOf } from "../testing/week-cells.ts";
import { getWeekPlanView, regenerateWeekPlan } from "../week-plan.ts";
import { loadRecipePool } from "../week-store.ts";
import { applyAssistantActions } from "./apply.ts";
import {
  type AskAssistantModel,
  createAssistantProposal,
  type ModelReply,
} from "./proposal.ts";
import { loadWeekSnapshot } from "./week-snapshot.ts";

// B2-21 T1 할 일 목록 적용. 목록은 B2-19·20의 흐름(AI 응답은 대본)으로 만들고, 적용은 실제 data/ 함수로 저장한다.

const TODAY = "2026-12-06"; // 일요일
const NEXT_WEEK = "2026-12-07";
const WED = "2026-12-09";
const THU = "2026-12-10";
const SAT = "2026-12-12";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

/** 수요일 저녁 대구(그 주에 한 번), 금요일 저녁 외식. */
const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "eat_out"],
  sat: ["오징어볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

type Call = { name: string; input: Record<string, unknown> };

function model(...turns: readonly (readonly Call[])[]): AskAssistantModel {
  let count = 0;
  return async () => {
    const calls = turns[count] ?? [];
    count += 1;
    const toolUses = calls.map((call, index) => ({
      id: `t${count}-${index}`,
      name: call.name,
      input: call.input,
    }));
    const reply: ModelReply = {
      stopReason: calls.length === 0 ? "end_turn" : "tool_use",
      content: toolUses.map((use) => ({ type: "tool_use" as const, ...use })),
      toolUses,
    };
    return reply;
  };
}

const markOut = (date: string, slot: string, kind: string | null): Call => ({
  name: "propose_mark_meal_out",
  input: { date, slot, kind },
});

/** B2-19 1번 문장의 목록: 수요일 저녁 회식(고르기), 토요일 점심 외식 (+ 초안이면 새로 짜기). */
async function wednesdayAndSaturday(): Promise<AssistantProposal> {
  const result = await createAssistantProposal(
    {
      text: "수요일 저녁 회식, 토요일 점심 외식",
      viewedWeek: NEXT_WEEK,
      selectedDay: null,
    },
    {
      userId: TEST_OWNER,
      db: test.db,
      today: TODAY,
      askModel: model([
        markOut(WED, "dinner", null),
        markOut(SAT, "lunch", "eat_out"),
      ]),
    },
  );
  if (!result.ok || !("proposal" in result)) {
    throw new Error(result.ok ? "레시피 초안이 왔다" : result.reason);
  }
  return result.proposal;
}

/** 확인 화면이 돌려보내는 줄. 고르기 줄은 고른 값을 넣는다. */
function chosen(
  proposal: AssistantProposal,
  choice: "eat_out" | "skip" = "eat_out",
  keep: (action: AssistantAction) => boolean = () => true,
): ApplyLine[] {
  return proposal.lines.flatMap((line) => {
    const { action, basis } = line.preview;
    if (!isResolvedAction(action) || basis === null) {
      throw new Error("적용할 수 없는 줄");
    }
    const picked =
      (action.type === "mark_meal_out" ||
        action.type === "remember_meal_out") &&
      action.kind === null
        ? { ...action, kind: choice }
        : action;
    return keep(picked) ? [{ action: picked, basis }] : [];
  });
}

async function view() {
  return getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, { today: TODAY });
}

async function apply(lines: ApplyLine[]) {
  return applyAssistantActions(
    lines,
    { userId: TEST_OWNER, today: TODAY },
    test.db,
  );
}

describe("B2-21 1·2번: 확정된 주의 두 줄", () => {
  it("1번: 두 줄을 모두 적용하면(수요일 저녁은 외식으로 고름) 두 칸이 외식이고, 수요일 저녁에만 쓰이던 대구가 장보기에서 빠진다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const lines = chosen(await wednesdayAndSaturday());
    expect(lines.map((line) => line.action.type)).toEqual([
      "mark_meal_out",
      "mark_meal_out",
    ]);

    expect(await apply(lines)).toEqual({ ok: true, applied: 2 });

    const menu = menuOf(await view());
    expect(menu[`${WED} dinner`]).toBe("eat_out");
    expect(menu[`${SAT} lunch`]).toBe("eat_out");
    const list = await getShoppingListViewForApp(
      TEST_OWNER,
      NEXT_WEEK,
      test.db,
      {
        today: TODAY,
      },
    );
    const names = (list.list?.categories ?? []).flatMap((group) =>
      group.items.map((item) => item.name),
    );
    expect(names).not.toContain("대구(또는 광어)");
    expect(names).not.toContain("손질 오징어");
  });

  it("2번 (Q35 A): 토요일 줄을 빼고 적용하면 수요일 저녁만 외식이고 토요일 점심은 그대로다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const lines = chosen(
      await wednesdayAndSaturday(),
      "eat_out",
      (action) => !(action.type === "mark_meal_out" && action.date === SAT),
    );

    expect(await apply(lines)).toEqual({ ok: true, applied: 1 });
    const menu = menuOf(await view());
    expect(menu[`${WED} dinner`]).toBe("eat_out");
    expect(menu[`${SAT} lunch`]).toBe("오징어볶음 + 밥");
  });
});

describe("B2-21 3번: 목록을 만든 뒤 바뀜 (함께 취소)", () => {
  it("목록을 받은 뒤 수요일 저녁을 손으로 교체하면 그 줄은 changed_since_proposal이고 어느 줄도 저장되지 않는다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const lines = chosen(await wednesdayAndSaturday());
    const wednesday = (await view()).plan?.days[2]?.meals[2];
    if (wednesday?.kind !== "recipe") throw new Error("레시피 칸이 아니다");
    const candidate = wednesday.swapCandidates[0];
    if (candidate === undefined) throw new Error("후보가 없다");
    await saveMealSwap(
      TEST_OWNER,
      { date: WED, slot: "dinner", recipeId: candidate.recipe.id },
      test.db,
      { today: TODAY },
    );
    const before = menuOf(await view());

    expect(await apply(lines)).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "changed_since_proposal" }],
    });
    // 손으로 바꾼 것을 덮어쓰지 않고, 토요일 줄도 저장되지 않았다 (함께 취소)
    expect(menuOf(await view())).toEqual(before);
  });

  it("새로 짜기 줄은 그 주의 어느 칸이든 목록을 만든 뒤 바뀌었으면 같은 사유로 거절된다 (예외와 상관없는 목요일 점심)", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const proposal = await wednesdayAndSaturday();
    const lines = chosen(proposal, "skip");
    expect(lines.map((line) => line.action.type)).toEqual([
      "mark_meal_out",
      "mark_meal_out",
      "regenerate_week",
    ]);
    const thursday = (await view()).plan?.days[3]?.meals[0];
    if (thursday?.kind !== "recipe") throw new Error("레시피 칸이 아니다");
    const candidate = thursday.swapCandidates[0];
    if (candidate === undefined) throw new Error("후보가 없다");
    await saveMealSwap(
      TEST_OWNER,
      { date: THU, slot: "lunch", recipeId: candidate.recipe.id },
      test.db,
      { today: TODAY },
    );
    const before = menuOf(await view());

    expect(await apply(lines)).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 2, reason: "changed_since_proposal" }],
    });
    expect(menuOf(await view())).toEqual(before);
  });
});

describe("B2-21 4번: 적용 중 예상 못 한 오류", () => {
  it("뒤 줄에서 DB 오류가 나면 앞 줄도 저장되지 않는다 (한 번의 적용 = 트랜잭션 하나)", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const list = await getShoppingListViewForApp(
      TEST_OWNER,
      NEXT_WEEK,
      test.db,
      {
        today: TODAY,
      },
    );
    const egg = (list.list?.categories ?? [])
      .flatMap((group) => group.items)
      .find((item) => item.name === "계란");
    if (egg === undefined) throw new Error("계란이 없다");
    const result = await createAssistantProposal(
      {
        text: "수요일 저녁 외식, 계란 있어",
        viewedWeek: NEXT_WEEK,
        selectedDay: null,
      },
      {
        userId: TEST_OWNER,
        db: test.db,
        today: TODAY,
        askModel: model([
          markOut(WED, "dinner", "eat_out"),
          {
            name: "propose_shopping_check",
            input: {
              weekStart: NEXT_WEEK,
              ingredientId: egg.ingredientId,
              haveAtHome: true,
            },
          },
        ]),
      },
    );
    if (!result.ok || !("proposal" in result)) {
      throw new Error(result.ok ? "레시피 초안이 왔다" : result.reason);
    }
    const lines = chosen(result.proposal);
    expect(lines).toHaveLength(2);

    // 장보기 체크를 저장할 때 DB가 오류를 내게 한다 (테스트 동안만)
    await test.db.execute(sql`
      create function test_fail() returns trigger language plpgsql as $$
      begin raise exception 'test failure'; end $$`);
    await test.db.execute(sql`
      create trigger test_fail before insert on shopping_checks
      for each row execute function test_fail()`);
    try {
      await expect(apply(lines)).rejects.toThrow();
    } finally {
      await test.db.execute(sql`drop trigger test_fail on shopping_checks`);
      await test.db.execute(sql`drop function test_fail()`);
    }

    expect(menuOf(await view())[`${WED} dinner`]).toBe("대구 구이 + 밥");
  });
});

describe("B2-21 6·7번 (Q9 B): 초안 주의 예외 두 줄 + 새로 짜기", () => {
  async function givenDraftWithThursdaySwapped() {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const thursday = (await view()).plan?.days[3]?.meals[0];
    if (thursday?.kind !== "recipe") throw new Error("레시피 칸이 아니다");
    const candidate = thursday.swapCandidates[0];
    if (candidate === undefined) throw new Error("후보가 없다");
    await saveMealSwap(
      TEST_OWNER,
      { date: THU, slot: "lunch", recipeId: candidate.recipe.id },
      test.db,
      { today: TODAY },
    );
    return candidate.recipe.name;
  }

  it("6번: 모두 적용하면(수요일 저녁 스킵) 수·토 두 칸, 원래 외식·치팅 칸은 그대로이고, 나머지 칸(교체해 둔 목요일 점심 포함)은 새로 짜기 줄의 메뉴와 칸마다 같다. 주는 초안 그대로", async () => {
    await givenDraftWithThursdaySwapped();
    const proposal = await wednesdayAndSaturday();
    const rest = proposal.lines[2]?.preview.change?.[0];
    const shown = { ...menuOf(await view()) };
    shown[`${WED} dinner`] = "skip";
    shown[`${SAT} lunch`] = "eat_out";
    for (const cell of rest?.cells ?? []) {
      shown[`${cell.date} ${cell.slot}`] =
        cell.after?.recipe?.name ?? cell.after?.kind ?? "";
    }

    expect(await apply(chosen(proposal, "skip"))).toEqual({
      ok: true,
      applied: 3,
    });

    const after = await view();
    expect(menuOf(after)).toEqual(shown);
    expect(menuOf(after)[`2026-12-11 dinner`]).toBe("eat_out");
    expect(menuOf(after)[`2026-12-13 lunch`]).toBe("cheat");
    expect(after.plan?.status).toBe("draft");
  });

  it("7번 앞: 새로 짜기 줄만 빼고 적용하면 두 칸만 바뀌고 교체해 둔 목요일 점심은 그대로다", async () => {
    const swapped = await givenDraftWithThursdaySwapped();
    const before = menuOf(await view());
    const lines = chosen(
      await wednesdayAndSaturday(),
      "eat_out",
      (action) => action.type !== "regenerate_week",
    );

    expect(await apply(lines)).toEqual({ ok: true, applied: 2 });
    expect(menuOf(await view())).toEqual({
      ...before,
      [`${WED} dinner`]: "eat_out",
      [`${SAT} lunch`]: "eat_out",
    });
    expect(menuOf(await view())[`${THU} lunch`]).toBe(swapped);
  });

  it("7번 뒤 (함께 빠짐, 디자인 16.5): 예외 줄 하나를 빼고 새로 짜기 줄은 남기면 새로 짜기가 changed_since_proposal로 거절되고 아무것도 저장되지 않는다", async () => {
    await givenDraftWithThursdaySwapped();
    const before = menuOf(await view());
    const lines = chosen(
      await wednesdayAndSaturday(),
      "eat_out",
      (action) => !(action.type === "mark_meal_out" && action.date === SAT),
    );

    expect(await apply(lines)).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 1, reason: "changed_since_proposal" }],
    });
    expect(menuOf(await view())).toEqual(before);
  });
});

describe("B2-21 8번 (Q43 B): 고르지 않은 고르기 줄", () => {
  it("외식·스킵을 고르지 않고 적용하면 out_kind_not_chosen이고 어느 줄도 저장되지 않는다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const proposal = await wednesdayAndSaturday();
    const lines = proposal.lines.map((line) => {
      const { action, basis } = line.preview;
      if (!isResolvedAction(action) || basis === null) throw new Error("줄");
      return { action, basis };
    });
    const before = menuOf(await view());

    expect(await apply(lines)).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "out_kind_not_chosen" }],
    });
    expect(menuOf(await view())).toEqual(before);
  });
});

describe("B2-21 9·10번 (Q30 B): 기억해 두기 줄", () => {
  async function rememberProposal(): Promise<AssistantProposal> {
    const result = await createAssistantProposal(
      {
        text: "다음 주 수요일 회식, 금요일 점심 외식",
        viewedWeek: NEXT_WEEK,
        selectedDay: null,
      },
      {
        userId: TEST_OWNER,
        db: test.db,
        today: TODAY,
        askModel: model([
          markOut(WED, "dinner", null),
          markOut("2026-12-11", "lunch", "eat_out"),
        ]),
      },
    );
    if (!result.ok || !("proposal" in result)) {
      throw new Error(result.ok ? "레시피 초안이 왔다" : result.reason);
    }
    return result.proposal;
  }

  it("9번: 적용하면(수요일 저녁은 외식으로 고름) 그 주 식단은 여전히 없고 기억해 둔 일정에 두 끼니가 있다", async () => {
    const lines = chosen(await rememberProposal());
    expect(lines.map((line) => line.action.type)).toEqual([
      "remember_meal_out",
      "remember_meal_out",
    ]);

    expect(await apply(lines)).toEqual({ ok: true, applied: 2 });
    expect((await view()).plan).toBeNull();
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual([
      { date: WED, slot: "dinner", kind: "eat_out", unappliedReason: null },
      {
        date: "2026-12-11",
        slot: "lunch",
        kind: "eat_out",
        unappliedReason: null,
      },
    ]);
  });

  it("10번: 목록을 받은 뒤 그 주 식단이 만들어지면 기억해 두기 줄은 changed_since_proposal이고 아무것도 기억되지 않는다", async () => {
    const lines = chosen(await rememberProposal());
    await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
      today: TODAY,
      seed: 1,
    });

    expect(await apply(lines)).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [
        { index: 0, reason: "changed_since_proposal" },
        { index: 1, reason: "changed_since_proposal" },
      ],
    });
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual(
      [],
    );
  });
});

describe("B2-21 11번의 원칙: 같은 줄이라도 결과가 미리 본 것과 다르면 저장하지 않는다", () => {
  it("해제 줄을 받은 뒤 들어갈 메뉴가 비활성화되면 다른 메뉴가 들어가므로 changed_since_proposal이고 칸은 외식 그대로다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const result = await createAssistantProposal(
      {
        text: "금요일 저녁 집에서 먹을래",
        viewedWeek: NEXT_WEEK,
        selectedDay: null,
      },
      {
        userId: TEST_OWNER,
        db: test.db,
        today: TODAY,
        askModel: model([
          {
            name: "propose_release_meal_out",
            input: { date: "2026-12-11", slot: "dinner" },
          },
        ]),
      },
    );
    if (!result.ok || !("proposal" in result)) {
      throw new Error(result.ok ? "레시피 초안이 왔다" : result.reason);
    }
    const outcome = result.proposal.lines[0]?.preview.outcome;
    if (outcome === undefined || !outcome.ok || !("recipe" in outcome)) {
      throw new Error("해제 줄이 아니다");
    }
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(and(eq(recipes.id, outcome.recipe.id)));

    expect(await apply(chosen(result.proposal))).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "changed_since_proposal" }],
    });
    expect(menuOf(await view())["2026-12-11 dinner"]).toBe("eat_out");
  });

  it("같은 목록을 두 번 적용하면 두 번째는 changed_since_proposal이다 (이미 바뀜)", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const lines = chosen(await wednesdayAndSaturday());
    expect(await apply(lines)).toEqual({ ok: true, applied: 2 });

    expect(await apply(lines)).toMatchObject({
      ok: false,
      reason: "rejected",
    });
  });

  it("레시피 id가 풀에 있어도 교체 후보가 아니면 기존 함수의 거절(not_a_candidate)이 그 줄의 사유다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const anshim = (await loadRecipePool(test.db, TEST_OWNER)).find(
      (recipe) =>
        servesSlot(recipe.meal, "lunch") && recipe.name === "소고기 안심 + 밥",
    );
    const action: AssistantAction = {
      type: "swap_meal",
      date: "2026-12-08",
      slot: "lunch",
      recipeId: anshim?.id ?? 0,
    };
    const now = basisPartOf(
      action,
      await loadWeekSnapshot(test.db, TEST_OWNER, NEXT_WEEK),
    );

    expect(
      await apply([{ action, basis: { before: now, after: now } }]),
    ).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "not_a_candidate" }],
    });
  });
});

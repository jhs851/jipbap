import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import { servesSlot } from "../domain/recipe.ts";
import { createSundayDraft } from "./sunday-draft.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";
import { loadRecipePool, loadSavedWeek } from "./week-store.ts";

// B3-24 8번: 일요일 초안(B3-17)도 끼니 여러 개를 따른다 (B3-24 1~3번이 그대로).
// 오늘은 2026-12-06(일), 초안을 만드는 주는 2026-12-07. 시드는 B3-23으로 옮긴 기본 레시피다.

const SUNDAY = "2026-12-06";
const NEXT_WEEK = "2026-12-07";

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

describe("B3-24 8번: 일요일 초안", () => {
  it("난수 시드 1~20: 규칙 1(그 칸에 쓰는 끼니의 레시피)·2·3을 지키고, 둘 다인 레시피가 같은 날 두 끼에 오지 않는다", async () => {
    const pool = await loadRecipePool(test.db, TEST_OWNER);
    const recipeOf = (id: number) => {
      const recipe = pool.find((item) => item.id === id);
      if (recipe === undefined) throw new Error(`풀에 없는 레시피 ${id}`);
      return recipe;
    };
    let bothUsedAtLunch = 0;
    for (let seed = 1; seed <= 20; seed++) {
      await restoreSeededState(test);
      const result = await createSundayDraft(TEST_OWNER, {}, test.db, {
        today: SUNDAY,
        seed,
      });
      expect(result).toMatchObject({ ok: true, created: true });
      const saved = await loadSavedWeek(test.db, TEST_OWNER, NEXT_WEEK);
      if (saved === null) throw new Error("초안이 없다");
      const dates = [...new Set(saved.plan.items.map((item) => item.date))];
      const namesOn = (date: string) =>
        saved.plan.items
          .filter(
            (item) =>
              item.date === date &&
              item.slot !== "snack" &&
              item.kind === "recipe",
          )
          .map((item) =>
            item.kind === "recipe" ? recipeOf(item.recipeId).name : "",
          );
      for (const [index, date] of dates.entries()) {
        const cell = (slot: "lunch" | "dinner" | "snack") =>
          saved.plan.items.find(
            (item) => item.date === date && item.slot === slot,
          );
        for (const slot of ["lunch", "dinner", "snack"] as const) {
          const item = cell(slot);
          if (item?.kind !== "recipe") continue;
          expect(servesSlot(recipeOf(item.recipeId).meal, slot)).toBe(true);
          if (
            slot === "lunch" &&
            recipeOf(item.recipeId).meal === "lunch_dinner"
          ) {
            bothUsedAtLunch += 1;
          }
        }
        const lunch = cell("lunch");
        const dinner = cell("dinner");
        if (lunch?.kind === "recipe" && dinner?.kind === "recipe") {
          expect(lunch.recipeId).not.toBe(dinner.recipeId);
          expect(recipeOf(lunch.recipeId).mainProtein).not.toBe(
            recipeOf(dinner.recipeId).mainProtein,
          );
        }
        if (index > 0) {
          const yesterday = namesOn(dates[index - 1]);
          for (const name of namesOn(date)) {
            expect(yesterday, `${date} ${name}`).not.toContain(name);
          }
        }
      }
      expect(cell0Kind(saved.plan.items, "2026-12-13")).toBe("cheat");
    }
    expect(bothUsedAtLunch).toBeGreaterThan(0);
  });
});

function cell0Kind(
  items: readonly { date: string; slot: string; kind: string }[],
  date: string,
): string | undefined {
  return items.find((item) => item.date === date && item.slot === "lunch")
    ?.kind;
}

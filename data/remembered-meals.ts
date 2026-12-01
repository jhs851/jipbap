import "server-only";

/**
 * v2 4-B 기억해 둔 일정: 저장·읽기·지우기와, 식단을 처음 만들 때 반영하기 (B2-31·B2-32, domain/remembered-meal.ts).
 * 서버 전용이다. 테스트는 db에 메모리 DB를, overrides에 오늘을 넘긴다.
 *
 * - 기억해 두기(rememberMealOut)는 대화 입력의 적용(B2-21)이 부른다. 앱용 API로는 열지 않는다 (po 판단: 앱은 보고 지우기만).
 * - 읽기와 지우기는 앱용 API로 연다 (docs/api-v2.md 4.8).
 * - 반영(applyRememberedMeals)은 식단을 처음 만드는 두 길(새로 짜기 data/week-plan.ts, 일요일 초안 data/sunday-draft.ts)이
 *   같은 트랜잭션 안에서 부른다.
 * - 첫 인자(또는 tx 다음)는 요청의 주인이다 (v3 B3-09). 그 사람의 기억만 읽고 지우고 반영한다.
 *   표의 기본 키는 아직 (date, slot)이다 (C, B3-08에서 (user_id, date, slot)). 그 전에는 두 사람이 같은 끼니를 기억할 수 없고,
 *   다른 사람의 기억을 덮어쓰지 않도록 기억해 두기가 오류로 멈춘다 (아래 rememberMealOut).
 */
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { rememberedMeals } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import { isDateString, weekStartOf } from "../domain/date.ts";
import type { FixedMeal, MealRef } from "../domain/plan.ts";
import { SLOTS, type Slot } from "../domain/recipe.ts";
import {
  type ForgetRememberedMealResult,
  type RememberedMeal,
  type RememberMealOutResult,
  rememberLockOf,
  splitRememberedForPlan,
} from "../domain/remembered-meal.ts";
import type { Settings } from "../domain/settings.ts";
import { getSettings } from "./settings.ts";
import { getToday } from "./today.ts";
import { loadSavedWeek, lockPlanWrites } from "./week-store.ts";

export type RememberedMealOverrides = {
  /** 오늘 (YYYY-MM-DD). 생략하면 서버의 오늘이다. */
  today?: string;
};

function readTarget(input: unknown): MealRef | null {
  if (typeof input !== "object" || input === null) return null;
  const { date, slot } = input as Record<string, unknown>;
  if (!isDateString(date)) return null;
  if (!SLOTS.some((known) => known === slot)) return null;
  return { date, slot: slot as Slot };
}

/**
 * 외식·스킵을 기억해 둔다 (B2-31 1·2·4·5번). input은 { date, slot, kind: "eat_out" | "skip" }이다.
 * 같은 끼니를 다시 기억하면 바뀐다 (한 끼니에 한 줄). 식단 만들기와 줄을 세우려고 식단 쓰기 잠금을 잡는다.
 * 지난 날짜의 기억(이제 쓸 일이 없는 것)은 이때 함께 치운다.
 */
export async function rememberMealOut(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: RememberedMealOverrides = {},
): Promise<RememberMealOutResult> {
  const target = readTarget(input);
  const kind = (input as { kind?: unknown } | null)?.kind;
  if (target === null || (kind !== "eat_out" && kind !== "skip")) {
    return { ok: false, reason: "invalid_input" };
  }
  const today = overrides.today ?? (await getToday());

  return db.transaction(async (tx): Promise<RememberMealOutResult> => {
    await lockPlanWrites(tx, userId);
    const lock = rememberLockOf(target, today, await getSettings(tx));
    if (lock !== null) return { ok: false, reason: lock };
    const weekStart = weekStartOf(target.date);
    if ((await loadSavedWeek(tx, userId, weekStart)) !== null) {
      return { ok: false, reason: "plan_exists" };
    }
    await tx
      .delete(rememberedMeals)
      .where(
        and(
          eq(rememberedMeals.userId, userId),
          lt(rememberedMeals.date, today),
        ),
      );
    const saved = await tx
      .insert(rememberedMeals)
      .values({ ...target, userId, weekStart, kind, unappliedReason: null })
      .onConflictDoUpdate({
        target: [rememberedMeals.date, rememberedMeals.slot],
        set: { kind, unappliedReason: null, createdAt: sql`now()` },
        // 같은 끼니의 줄이 다른 사람의 것이면 바꾸지 않는다 (기본 키가 아직 (date, slot)이라 생기는 C 전의 한계)
        setWhere: eq(rememberedMeals.userId, userId),
      })
      .returning({ date: rememberedMeals.date });
    if (saved.length !== 1) {
      throw new Error(
        "기억해 둔 일정의 같은 끼니를 다른 계정이 이미 쓰고 있다 (마이그레이션 C 전의 한계)",
      );
    }
    return { ok: true };
  });
}

/** 기억 하나를 지운다 (B2-31 3번). 반영하지 못한 것(unappliedReason)도 지운다. 없던 끼니도 ok다. */
export async function forgetRememberedMeal(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<ForgetRememberedMealResult> {
  const target = readTarget(input);
  if (target === null) return { ok: false, reason: "invalid_input" };
  await db.delete(rememberedMeals).where(atMeal(userId, target));
  return { ok: true };
}

/** 그 주의 기억 전부. 날짜순, 같은 날은 점심·간식·저녁 순서다. */
export async function getRememberedMeals(
  userId: UserId,
  weekStart: string,
  db: Database = getDb(),
): Promise<RememberedMeal[]> {
  const rows = await db
    .select({
      date: rememberedMeals.date,
      slot: rememberedMeals.slot,
      kind: rememberedMeals.kind,
      unappliedReason: rememberedMeals.unappliedReason,
    })
    .from(rememberedMeals)
    .where(
      and(
        eq(rememberedMeals.userId, userId),
        eq(rememberedMeals.weekStart, weekStart),
      ),
    )
    .orderBy(asc(rememberedMeals.date));
  return rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot),
  );
}

const SLOT_ORDER: readonly Slot[] = ["lunch", "snack", "dinner"];

/** 한 주의 기억 묶음 (B-7). */
export type RememberedWeek = { weekStart: string; meals: RememberedMeal[] };

/**
 * 오늘이 든 주부터 뒤의 기억 전부를 주마다 묶는다 (B-7, 4주 뒤의 주까지 기억하므로 앱이 "다른 주에도 기억해 둔 일정"을 알리는 데 쓴다,
 * 화면 명세(v2) 22.5). 주 순서, 주 안은 getRememberedMeals와 같은 순서. 기억이 없는 주는 넣지 않는다.
 */
export async function getUpcomingRememberedMeals(
  userId: UserId,
  db: Database = getDb(),
  overrides: RememberedMealOverrides = {},
): Promise<RememberedWeek[]> {
  const today = overrides.today ?? (await getToday());
  const rows = await db
    .select({
      weekStart: rememberedMeals.weekStart,
      date: rememberedMeals.date,
      slot: rememberedMeals.slot,
      kind: rememberedMeals.kind,
      unappliedReason: rememberedMeals.unappliedReason,
    })
    .from(rememberedMeals)
    .where(
      and(
        eq(rememberedMeals.userId, userId),
        gte(rememberedMeals.weekStart, weekStartOf(today)),
      ),
    );
  const weeks = new Map<string, RememberedMeal[]>();
  for (const { weekStart, ...meal } of rows) {
    weeks.set(weekStart, [...(weeks.get(weekStart) ?? []), meal]);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, meals]) => ({
      weekStart,
      meals: meals.sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot),
      ),
    }));
}

function atMeal(userId: UserId, meal: MealRef) {
  return and(
    eq(rememberedMeals.userId, userId),
    eq(rememberedMeals.date, meal.date),
    eq(rememberedMeals.slot, meal.slot),
  );
}

/**
 * 그 주 식단을 처음 만들 때의 기억 (B2-32). 아직 반영 전인 기억을 고정 끼니로 돌려주고,
 * 저장이 끝난 뒤 settle()을 부르면 반영한 기억은 지우고 반영하지 못한 기억에는 이유를 단다.
 * 같은 트랜잭션 안에서 부른다. 생성이 거절돼 settle()을 부르지 않으면 기억은 그대로 남는다 (B2-32 4번).
 */
export async function loadRememberedForNewPlan(
  tx: Database,
  userId: UserId,
  weekStart: string,
  settings: Pick<Settings, "cheatWeekday" | "cheatSlot">,
): Promise<{
  fixedMeals: FixedMeal[];
  unapplied: MealRef[];
  settle: () => Promise<void>;
}> {
  const pending = (await getRememberedMeals(userId, weekStart, tx)).filter(
    (meal) => meal.unappliedReason === null,
  );
  const { fixedMeals, unapplied } = splitRememberedForPlan(pending, settings);
  const settle = async () => {
    for (const meal of fixedMeals) {
      await tx.delete(rememberedMeals).where(atMeal(userId, meal));
    }
    for (const meal of unapplied) {
      await tx
        .update(rememberedMeals)
        .set({ unappliedReason: "cheat_cell" })
        .where(atMeal(userId, meal));
    }
  };
  return { fixedMeals, unapplied, settle };
}

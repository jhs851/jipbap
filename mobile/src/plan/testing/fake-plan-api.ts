/**
 * 식단 화면의 가짜 API (docs/api-v2.md 4장): 주 식단 읽기, 새로 짜기·확정·교체·외식/스킵·평가, 앞으로의 기억해 둔 일정(빈 목록).
 * testing/fake-server.ts의 installFakeServer가 부른다. 기억이 있는 시험은 plan/testing/remembered-fake가 먼저 받는다.
 */
import { weekDates, weekStartOf } from "../../../../domain/date.ts";
import type { Slot } from "../../../../domain/recipe.ts";
import { json } from "../../testing/fake-response";
import type { FakeServer } from "../../testing/fake-server";
import {
  type DaySpec,
  DEFAULT_MEALS,
  makeWeekPlanView,
  recipeIdOf,
} from "./plan-fixtures";

const DEFAULT_SNACK = {
  name: "셰이크 2스쿱 + 바나나",
  kcal: 340,
  proteinG: 50,
};

/** 읽기. 이 화면의 주소가 아니면 null */
export function readPlanApi(server: FakeServer, url: URL): Response | null {
  const match = /^\/api\/weeks\/([\d-]+)\/plan$/.exec(url.pathname);
  if (match !== null) {
    if (server.failPlan) return json(500, { ok: false, reason: "unexpected" });
    const weekStart = match[1] ?? "";
    return json(200, {
      ok: true,
      view: makeWeekPlanView(
        weekStart,
        server.today,
        server.weeks[weekStart] ?? null,
        {
          dailyKcal: server.settings.dailyKcal,
          dailyProteinG: server.settings.dailyProteinG,
        },
        {
          dailyCarbG: server.settings.dailyCarbG,
          dailyFatG: server.settings.dailyFatG,
        },
      ),
    });
  }
  // 앞으로의 기억해 둔 일정 (api-v2 4.8 B-7). 기억이 있는 시험은 plan/testing/remembered-fake가 먼저 받는다
  if (url.pathname === "/api/remembered-meals") {
    return json(200, { ok: true, view: [] });
  }
  return null;
}

/** 쓰기: 새로 짜기, 확정, 교체, 외식·스킵, 평가 (4.2~4.7). 이 화면의 주소가 아니면 undefined */
export function writePlanApi(
  server: FakeServer,
  method: string,
  path: string,
  body: BodyInit | null | undefined,
): unknown {
  const regenerate = /^\/api\/weeks\/([\d-]+)\/plan\/regenerate$/.exec(path);
  if (method === "POST" && regenerate !== null) {
    const weekStart = regenerate[1] ?? "";
    const previous = server.weeks[weekStart];
    server.weeks[weekStart] = { status: "draft", days: previous?.days };
    return server.missedDayCount === null
      ? { ok: true }
      : { ok: true, missedDayCount: server.missedDayCount };
  }
  const confirm = /^\/api\/weeks\/([\d-]+)\/plan\/confirm$/.exec(path);
  if (method === "POST" && confirm !== null) {
    const weekStart = confirm[1] ?? "";
    const previous = server.weeks[weekStart];
    if (previous === null || previous === undefined) {
      return { ok: false, reason: "no_plan" };
    }
    server.weeks[weekStart] = { ...previous, status: "confirmed" };
    return { ok: true };
  }
  const swap = /^\/api\/meals\/([\d-]+)\/(lunch|snack|dinner)\/recipe$/.exec(
    path,
  );
  if (method === "PUT" && swap !== null) {
    const date = swap[1] ?? "";
    const slot = (swap[2] ?? "lunch") as Slot;
    const { recipeId } = JSON.parse(String(body)) as { recipeId: number };
    const weekStart = weekStartOf(date);
    const week = server.weeks[weekStart];
    const index = weekDates(weekStart).indexOf(date);
    const day = week?.days?.[index] ?? {};
    const candidate = day.candidates?.[slot]?.find(
      (option) => recipeIdOf(option.name) === recipeId,
    );
    if (week === null || week === undefined || candidate === undefined) {
      return { ok: false, reason: "not_a_candidate" };
    }
    const oldSnack = typeof day.snack === "object" ? day.snack : DEFAULT_SNACK;
    const nextDay: DaySpec = {
      ...day,
      [slot]: {
        name: candidate.name,
        kcal: candidate.kcal,
        proteinG: candidate.proteinG,
      },
      ...(candidate.snackTo === undefined
        ? {}
        : { snack: { name: candidate.snackTo, kcal: 340, proteinG: 50 } }),
    };
    server.weeks[weekStart] = {
      ...week,
      days: { ...week.days, [index]: nextDay },
    };
    return {
      ok: true,
      ...(server.leftoverRefill === null
        ? {}
        : { leftoverRefill: server.leftoverRefill }),
      snackChange:
        candidate.snackTo === undefined
          ? null
          : {
              from: { id: recipeIdOf(oldSnack.name), ...oldSnack },
              to: {
                id: recipeIdOf(candidate.snackTo),
                name: candidate.snackTo,
                kcal: 340,
                proteinG: 50,
              },
            },
    };
  }
  const leftover = /^\/api\/meals\/([\d-]+)\/(lunch|dinner)\/leftover$/.exec(
    path,
  );
  if (method === "PUT" && leftover !== null && server.placeLeftover !== null) {
    const parsed: unknown = JSON.parse(String(body));
    server.leftoverBodies.push(parsed);
    return server.placeLeftover(
      { date: leftover[1] ?? "", slot: leftover[2] ?? "" },
      parsed,
    );
  }
  const rating = /^\/api\/meals\/([\d-]+)\/(lunch|dinner)\/rating$/.exec(path);
  if (rating !== null) {
    return writeRating(server, method, rating[1] ?? "", rating[2] ?? "", body);
  }
  const out = /^\/api\/meals\/([\d-]+)\/(lunch|snack|dinner)\/out$/.exec(path);
  if (out !== null) {
    const date = out[1] ?? "";
    const slot = (out[2] ?? "lunch") as Slot;
    const weekStart = weekStartOf(date);
    const week = server.weeks[weekStart];
    if (week === null || week === undefined)
      return { ok: false, reason: "no_plan" };
    const index = weekDates(weekStart).indexOf(date);
    const day = week.days?.[index] ?? {};
    const setDay = (next: DaySpec) => {
      server.weeks[weekStart] = {
        ...week,
        days: { ...week.days, [index]: next },
      };
    };
    if (method === "PUT") {
      const { kind } = JSON.parse(String(body)) as { kind: "eat_out" | "skip" };
      setDay({ ...day, [slot]: kind });
      return server.leftoverRefill === null
        ? { ok: true }
        : { ok: true, leftoverRefill: server.leftoverRefill };
    }
    const release = server.releaseWith;
    if (release === null) return { ok: false, reason: "no_recipe_fits" };
    const oldSnack = typeof day.snack === "object" ? day.snack : DEFAULT_SNACK;
    setDay({
      ...day,
      [slot]: {
        name: release.name,
        kcal: release.kcal,
        proteinG: release.proteinG,
      },
      ...(release.snackTo === undefined
        ? {}
        : { snack: { name: release.snackTo, kcal: 340, proteinG: 50 } }),
      verdict: release.missed
        ? { status: "missed", reasons: ["protein_low"] }
        : undefined,
    });
    return {
      ok: true,
      recipe: {
        id: recipeIdOf(release.name),
        name: release.name,
        kcal: release.kcal,
        proteinG: release.proteinG,
      },
      snackChange:
        release.snackTo === undefined
          ? null
          : {
              from: { id: recipeIdOf(oldSnack.name), ...oldSnack },
              to: {
                id: recipeIdOf(release.snackTo),
                name: release.snackTo,
                kcal: 340,
                proteinG: 50,
              },
            },
      verdict: {
        kcal: 0,
        proteinG: 0,
        status: release.missed ? "missed" : "met",
        reasons: release.missed ? ["protein_low"] : [],
      },
    };
  }
  return undefined;
}

/**
 * 평가 저장·지우기 흉내 (docs/api-v2.md 4.7). 거절 판단은 화면이 막는 칸이라 refuseWith로 정한다.
 * 평가는 그 칸의 지금 메뉴에 붙인다 (교체·해제로 메뉴가 바뀌면 평가가 없어진다).
 */
function writeRating(
  server: FakeServer,
  method: string,
  date: string,
  slot: string,
  body: BodyInit | null | undefined,
): unknown {
  const weekStart = weekStartOf(date);
  const week = server.weeks[weekStart];
  if (week === null || week === undefined) {
    return { ok: false, reason: "no_plan" };
  }
  const index = weekDates(weekStart).indexOf(date);
  const day = week.days?.[index] ?? {};
  const mealSlot = slot as "lunch" | "dinner";
  const meal = day[mealSlot] ?? DEFAULT_MEALS[mealSlot];
  if (typeof meal !== "object") return { ok: false, reason: "not_recipe_cell" };
  const rating =
    method === "PUT"
      ? (JSON.parse(String(body)) as { rating: "again" | "meh" }).rating
      : undefined;
  const { rating: _old, ...menu } = meal;
  server.weeks[weekStart] = {
    ...week,
    days: {
      ...week.days,
      [index]: {
        ...day,
        [mealSlot]: rating === undefined ? menu : { ...menu, rating },
      },
    },
  };
  return rating === undefined ? { ok: true } : { ok: true, rating };
}

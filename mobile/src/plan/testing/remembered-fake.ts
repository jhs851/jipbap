/**
 * 기억해 둔 일정 API의 가짜 (docs/api-v2.md 4.8). installFakeServer 뒤에 설치하면 이 주소들과 새로 짜기만 여기서 먼저 보고
 * 나머지는 원래 가짜 서버로 넘긴다. 새로 짜기는 원래 가짜 서버가 식단을 만든 뒤 그 주의 기억을 외식·스킵 칸으로 넣고 지운다 (B2-32).
 */
import { weekDates, weekStartOf } from "../../../../domain/date.ts";
import type { RememberedMeal } from "../../../../domain/remembered-meal.ts";
import type { FakeServer } from "../../testing/fake-server";

export type RememberedFake = {
  meals: RememberedMeal[];
  /** true면 읽기가 500 */
  failRead: boolean;
  /** true면 지우기가 500 */
  failDelete: boolean;
  /** 있으면 지우기를 이 약속이 풀릴 때까지 미룬다 */
  holdDelete: Promise<void> | null;
  deleted: string[];
};

export function createRememberedFake(meals: RememberedMeal[]): RememberedFake {
  return {
    meals,
    failRead: false,
    failDelete: false,
    holdDelete: null,
    deleted: [],
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function installRememberedFake(
  fake: RememberedFake,
  server: FakeServer,
): void {
  const previous = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      const read = /^\/api\/weeks\/([\d-]+)\/remembered-meals$/.exec(
        url.pathname,
      );
      if (read !== null) {
        server.calls.push(`GET ${url.pathname}`);
        if (fake.failRead)
          return json(500, { ok: false, reason: "unexpected" });
        return json(200, {
          ok: true,
          view: fake.meals.filter((meal) => weekStartOf(meal.date) === read[1]),
        });
      }
      if (url.pathname === "/api/remembered-meals" && method === "GET") {
        server.calls.push("GET /api/remembered-meals");
        if (fake.failRead)
          return json(500, { ok: false, reason: "unexpected" });
        // 오늘이 든 주부터 뒤의 기억을 주 순서로, 기억이 없는 주는 빼고 (B-7)
        const weeks = [
          ...new Set(fake.meals.map((meal) => weekStartOf(meal.date))),
        ]
          .filter((weekStart) => weekStart >= weekStartOf(server.today))
          .sort();
        return json(200, {
          ok: true,
          view: weeks.map((weekStart) => ({
            weekStart,
            meals: fake.meals.filter(
              (meal) => weekStartOf(meal.date) === weekStart,
            ),
          })),
        });
      }
      const forget =
        /^\/api\/remembered-meals\/([\d-]+)\/(lunch|snack|dinner)$/.exec(
          url.pathname,
        );
      if (forget !== null && method === "DELETE") {
        server.calls.push(`DELETE ${url.pathname}`);
        if (fake.holdDelete !== null) await fake.holdDelete;
        if (fake.failDelete) {
          return json(500, { ok: false, reason: "unexpected" });
        }
        fake.deleted.push(`${forget[1]}/${forget[2]}`);
        fake.meals = fake.meals.filter(
          (meal) => !(meal.date === forget[1] && meal.slot === forget[2]),
        );
        return json(200, { ok: true });
      }
      const regenerate = /^\/api\/weeks\/([\d-]+)\/plan\/regenerate$/.exec(
        url.pathname,
      );
      const hadPlan =
        regenerate !== null && server.weeks[regenerate[1] ?? ""] != null;
      const response = await previous(input, init);
      if (regenerate !== null && method === "POST" && !hadPlan) {
        const weekStart = regenerate[1] ?? "";
        const week = server.weeks[weekStart];
        if (week !== null && week !== undefined) {
          const dates = weekDates(weekStart);
          const days = { ...week.days };
          for (const meal of fake.meals) {
            const index = dates.indexOf(meal.date);
            if (index < 0) continue;
            days[index] = { ...days[index], [meal.slot]: meal.kind };
          }
          server.weeks[weekStart] = { ...week, days };
          fake.meals = fake.meals.filter(
            (meal) => weekStartOf(meal.date) !== weekStart,
          );
        }
      }
      return response;
    },
  ) as typeof fetch;
}

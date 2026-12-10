/**
 * 장보기 화면의 가짜 API (docs/api-v2.md 5.1·5.2): 장보기 목록 읽기, "집에 있음" 체크.
 * testing/fake-server.ts의 installFakeServer가 부른다.
 */

import { makeWeekPlanView } from "../../plan/testing/plan-fixtures";
import { json } from "../../testing/fake-response";
import type { FakeServer } from "../../testing/fake-server";

/** 읽기. 이 화면의 주소가 아니면 null */
export function readShoppingApi(server: FakeServer, url: URL): Response | null {
  const shopping = /^\/api\/weeks\/([\d-]+)\/shopping-list$/.exec(url.pathname);
  if (shopping !== null) {
    if (server.failShopping) {
      return json(500, { ok: false, reason: "unexpected" });
    }
    const weekStart = shopping[1] ?? "";
    const plan = makeWeekPlanView(weekStart, server.today, null);
    return json(200, {
      ok: true,
      view: {
        weekStart,
        today: server.today,
        period: plan.period,
        weeksFromToday: plan.weeksFromToday,
        list: server.shopping[weekStart] ?? null,
      },
      ...(server.autoCart === null ? {} : { autoCart: server.autoCart }),
    });
  }
  return null;
}

/** 쓰기: 집에 있음 체크. 이 화면의 주소가 아니면 undefined */
export function writeShoppingApi(
  server: FakeServer,
  method: string,
  path: string,
  body: BodyInit | null | undefined,
): unknown {
  const check = /^\/api\/weeks\/([\d-]+)\/shopping-checks\/(\d+)$/.exec(path);
  if (method === "PUT" && check !== null) {
    const weekStart = check[1] ?? "";
    const ingredientId = Number(check[2]);
    const { haveAtHome } = JSON.parse(String(body)) as { haveAtHome: boolean };
    const list = server.shopping[weekStart];
    if (list === null || list === undefined) {
      return { ok: false, reason: "no_confirmed_plan" };
    }
    server.shopping[weekStart] = {
      categories: list.categories.map((category) => ({
        ...category,
        items: category.items.map((item) =>
          item.ingredientId === ingredientId ? { ...item, haveAtHome } : item,
        ),
      })),
    };
    return { ok: true };
  }
  return undefined;
}

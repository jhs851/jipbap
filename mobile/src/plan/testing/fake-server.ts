/**
 * 식단 화면 테스트의 가짜 서버. 앱이 부르는 두 API만 흉내 낸다:
 * `GET /api/week-to-show` (docs/api-v2.md 3장, 판단은 v1 domain 함수 그대로)와 `GET /api/weeks/{weekStart}/plan` (4.1).
 */
import { weekStartOf } from "../../../../domain/date.ts";
import {
  resolveDayToShow,
  resolveWeekToShow,
} from "../../../../domain/week-to-show.ts";
import { makeWeekPlanView, type WeekSpec } from "./plan-fixtures";

export const BASE_URL = "http://plan-test.local";

export type FakeServer = {
  today: string;
  weeks: Record<string, WeekSpec>;
  /** true면 식단 읽기가 500 */
  failPlan: boolean;
  /** true면 보여줄 주 묻기가 500 */
  failWeekToShow: boolean;
  /** 있으면 응답을 이 약속이 풀릴 때까지 미룬다 (로딩 상태를 보기 위해) */
  hold: Promise<void> | null;
  calls: string[];
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function createFakeServer(today: string): FakeServer {
  return {
    today,
    weeks: {},
    failPlan: false,
    failWeekToShow: false,
    hold: null,
    calls: [],
  };
}

export function installFakeServer(server: FakeServer): void {
  process.env.EXPO_PUBLIC_API_BASE_URL = BASE_URL;
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    server.calls.push(`${url.pathname}${url.search}`);
    if (server.hold !== null) await server.hold;
    if (url.pathname === "/api/week-to-show") {
      if (server.failWeekToShow)
        return json(500, { ok: false, reason: "unexpected" });
      const params = url.searchParams;
      const weekStart = resolveWeekToShow({
        weekInUrl: params.get("week"),
        pickedOn: params.get("pickedOn"),
        today: server.today,
      });
      const day = resolveDayToShow({
        weekStart,
        dayInUrl: params.get("day"),
        pickedOn: params.get("pickedOn"),
        today: server.today,
      });
      return json(200, { ok: true, today: server.today, weekStart, day });
    }
    const match = /^\/api\/weeks\/([\d-]+)\/plan$/.exec(url.pathname);
    if (match !== null) {
      if (server.failPlan)
        return json(500, { ok: false, reason: "unexpected" });
      const weekStart = match[1] ?? "";
      return json(200, {
        ok: true,
        view: makeWeekPlanView(
          weekStart,
          server.today,
          server.weeks[weekStart] ?? null,
        ),
      });
    }
    return json(404, { ok: false, reason: "unknown_endpoint" });
  }) as typeof fetch;
}

export function thisWeekOf(server: FakeServer): string {
  return weekStartOf(server.today);
}

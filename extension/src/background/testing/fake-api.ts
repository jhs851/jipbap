/**
 * 단위 테스트용 가짜 서버. 주소마다 돌려줄 본문(또는 실패)을 정해 두고, 불린 주소와 머리글을 기록한다.
 */
import type { ShoppingListView } from "../../../../domain/shopping-list-view.ts";
import type { RequestApiDeps } from "../request-api.ts";

export type FakeReply = { status: number; body: string } | "network-error";

export type FakeCall = { path: string; headers: Record<string, string> };

export function fakeApi(replies: Record<string, FakeReply>): {
  deps: RequestApiDeps;
  calls: FakeCall[];
} {
  const calls: FakeCall[] = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    calls.push({
      path,
      headers: { ...(init?.headers as Record<string, string>) },
    });
    const reply = replies[path];
    if (reply === undefined) return new Response("", { status: 404 });
    if (reply === "network-error") throw new TypeError("Failed to fetch");
    return new Response(reply.body, {
      status: reply.status,
      headers: { "Content-Type": "application/json" },
    });
  };
  return {
    deps: {
      baseUrl: "https://jipbap.test",
      extensionVersion: "0.1.0",
      fetch: fakeFetch,
    },
    calls,
  };
}

export function json(body: unknown, status = 200): FakeReply {
  return { status, body: JSON.stringify(body) };
}

export function shoppingView(
  weekStart: string,
  weeksFromToday: number,
  confirmed: boolean,
): ShoppingListView {
  return {
    weekStart,
    today: "2026-12-06",
    period: weeksFromToday === 0 ? "current" : "future",
    weeksFromToday,
    list: confirmed ? { categories: [] } : null,
  };
}

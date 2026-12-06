import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  listConversations,
  startConversation,
} from "../../../data/conversations.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import type { UserId } from "../../../domain/account.ts";
import { apiRequest, routeParams } from "../_shared/testing/route-request.ts";

// B3-37 대화 기록 API (docs/api-v3.md 8.5): 목록·한 대화 읽기·한 대화 지우기·모두 지우기.
// 실제 route.ts를 부르고 DB만 메모리 DB로 바꾼다. AI 서비스는 가짜로 바꿔 불리지 않았는지 본다(실제 Claude 호출 없음).
// 대화는 저장 함수(data/conversations.ts)로 직접 만든다 — 대화 입력에서 대화를 만드는 길은 B3-38이 잇는다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const listRoute = await import("./route.ts");
const oneRoute = await import("./[conversationId]/route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-06" });

/** 로그에 찍히면 안 되는 대화 글 (B3-37 7번). */
const SECRET_TEXT = "75킬로인데 다음 주 식단 가볍게";
const SECRET_REPLY = "몇 끼를 가볍게 할까요?";

async function conversationOf(userId: UserId, text = SECRET_TEXT) {
  const { id } = await startConversation(userId, {
    userText: text,
    reply: { kind: "clarification", text: SECRET_REPLY, lines: null },
  });
  return id;
}

type Sent = { status: number; body: Record<string, unknown> };

async function send(response: Promise<Response>): Promise<Sent> {
  const done = await response;
  return { status: done.status, body: await done.json() };
}

const list = (cookie?: string) =>
  send(
    listRoute.GET(
      apiRequest(
        "GET",
        "/api/conversations",
        cookie === undefined ? {} : { cookie },
      ),
    ),
  );
const removeAll = (cookie?: string) =>
  send(
    listRoute.DELETE(
      apiRequest(
        "DELETE",
        "/api/conversations",
        cookie === undefined ? {} : { cookie },
      ),
    ),
  );
const read = (id: string | number, cookie?: string) =>
  send(
    oneRoute.GET(
      apiRequest(
        "GET",
        `/api/conversations/${id}`,
        cookie === undefined ? {} : { cookie },
      ),
      routeParams({ conversationId: String(id) }),
    ),
  );
const remove = (id: string | number, cookie?: string) =>
  send(
    oneRoute.DELETE(
      apiRequest(
        "DELETE",
        `/api/conversations/${id}`,
        cookie === undefined ? {} : { cookie },
      ),
      routeParams({ conversationId: String(id) }),
    ),
  );

beforeEach(() => {
  askModel.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("B3-37 2번: 목록·읽기·한 대화 지우기·모두 지우기", () => {
  it("목록은 그 사람의 대화를 최신순으로, 읽기는 턴을 순서대로 돌려준다", async () => {
    const first = await conversationOf(test.userId, "첫 대화");
    const second = await conversationOf(test.userId, "둘째 대화");

    const listed = await list();
    expect(listed.status).toBe(200);
    expect(listed.body).toMatchObject({
      ok: true,
      view: [
        { id: second, firstText: "둘째 대화", turnCount: 1, state: "open" },
        { id: first, firstText: "첫 대화", turnCount: 1, state: "superseded" },
      ],
    });

    const one = await read(second);
    expect(one).toMatchObject({
      status: 200,
      body: {
        ok: true,
        view: {
          id: second,
          state: "open",
          turns: [
            {
              turnNo: 1,
              userText: "둘째 대화",
              replyKind: "clarification",
              replyText: SECRET_REPLY,
              replyLines: null,
              appliedLines: null,
            },
          ],
        },
      },
    });
  });

  it("한 대화를 지우면 목록·읽기에 다시 나오지 않는다. 없는 번호도 ok", async () => {
    const keep = await conversationOf(test.userId, "남길 대화");
    const gone = await conversationOf(test.userId, "지울 대화");
    expect(await remove(gone)).toEqual({ status: 200, body: { ok: true } });
    expect(await read(gone)).toEqual({
      status: 200,
      body: { ok: false, reason: "not_found" },
    });
    expect(
      ((await list()).body.view as { id: number }[]).map((item) => item.id),
    ).toEqual([keep]);
    expect(await remove(999_999)).toEqual({ status: 200, body: { ok: true } });
  });

  it("모두 지우면 빈 목록이다", async () => {
    await conversationOf(test.userId, "하나");
    await conversationOf(test.userId, "둘");
    expect(await removeAll()).toEqual({ status: 200, body: { ok: true } });
    expect(await list()).toEqual({ status: 200, body: { ok: true, view: [] } });
    expect(await removeAll()).toEqual({ status: 200, body: { ok: true } });
  });

  it("번호 모양이 틀리면 400 invalid_input이고 아무것도 지우지 않는다", async () => {
    const id = await conversationOf(test.userId);
    for (const bad of ["abc", "0", "-1", "1.5", "1e3"]) {
      expect(await read(bad)).toEqual({
        status: 400,
        body: { ok: false, reason: "invalid_input" },
      });
      expect(await remove(bad)).toEqual({
        status: 400,
        body: { ok: false, reason: "invalid_input" },
      });
    }
    expect(await listConversations(test.userId)).toHaveLength(1);
    expect((await read(id)).body.ok).toBe(true);
  });

  it("세션이 없으면 401이다", async () => {
    expect((await list("")).status).toBe(401);
    expect((await removeAll("")).status).toBe(401);
    expect((await read(1, "")).status).toBe(401);
    expect((await remove(1, "")).status).toBe(401);
  });
});

describe("B3-37 5번: AI가 꺼진 사람도 기록을 보고 지운다. AI 서비스는 불리지 않는다", () => {
  it("AI 꺼짐·동의 없음(새로 승인된 사람과 같은 시작 상태)", async () => {
    // setUpRouteTestDatabase는 테스트마다 AI 꺼짐·동의 없음에서 시작한다(enableAi를 부르지 않음)
    const id = await conversationOf(test.userId, "AI 끄기 전 대화");
    expect((await list()).body.ok).toBe(true);
    expect((await read(id)).body.ok).toBe(true);
    expect(await remove(id)).toEqual({ status: 200, body: { ok: true } });
    expect(await removeAll()).toEqual({ status: 200, body: { ok: true } });
    expect(askModel).not.toHaveBeenCalled();
  });
});

describe("B3-37 6번: Y의 세션으로 X의 대화 번호에 읽기·지우기 → 거절되고 아무것도 바뀌지 않는다", () => {
  it("읽기는 not_found, 지우기는 X의 대화를 지우지 않음, Y의 목록에 X의 대화가 없음, Y의 모두 지우기도 X에 닿지 않음", async () => {
    const xId = await conversationOf(test.userId, "엑스의 대화");
    const y = await test.signUpApprovedUser("conversation-y@example.com");
    const yId = await conversationOf(y.userId, "와이의 대화");
    const xBefore = await read(xId);

    expect(await read(xId, y.cookie)).toEqual({
      status: 200,
      body: { ok: false, reason: "not_found" },
    });
    // 없는 번호와 같은 응답이다
    expect(await read(999_999, y.cookie)).toEqual(await read(xId, y.cookie));
    expect(await remove(xId, y.cookie)).toEqual({
      status: 200,
      body: { ok: true },
    });
    expect(
      ((await list(y.cookie)).body.view as { id: number }[]).map(
        (item) => item.id,
      ),
    ).toEqual([yId]);
    expect(await removeAll(y.cookie)).toEqual({
      status: 200,
      body: { ok: true },
    });

    expect(await read(xId)).toEqual(xBefore);
    expect(
      ((await list()).body.view as { id: number }[]).map((item) => item.id),
    ).toEqual([xId]);
    expect(await list(y.cookie)).toEqual({
      status: 200,
      body: { ok: true, view: [] },
    });
  });
});

describe("B3-37 7번: 서버 작동 기록에 대화 내용이 찍히지 않는다", () => {
  it("목록·읽기·지우기·예상 못 한 오류(500)까지 모든 로그에 대화 글이 없다", async () => {
    const logged: string[] = [];
    for (const level of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logged.push(
          args
            .map((arg) =>
              arg instanceof Error
                ? `${arg.message} ${arg.stack ?? ""}`
                : typeof arg === "string"
                  ? arg
                  : JSON.stringify(arg),
            )
            .join(" "),
        );
      });
    }
    const id = await conversationOf(test.userId);
    await list();
    await read(id);
    await remove(id);
    await conversationOf(test.userId);
    await removeAll();
    test.disconnect();
    const failed = await list();
    expect(failed.status).toBe(500);
    expect(logged.length).toBeGreaterThan(0); // 500의 로그는 찍혔다
    for (const line of logged) {
      expect(line).not.toContain(SECRET_TEXT);
      expect(line).not.toContain(SECRET_REPLY);
      expect(line).not.toContain("75킬로");
    }
  });
});

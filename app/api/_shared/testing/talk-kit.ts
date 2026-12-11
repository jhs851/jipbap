import { expect, type Mock } from "vitest";
import type { RouteTestUser } from "../../../../data/testing/route-test-database.ts";
import { jsonRequest } from "./route-request.ts";

/*
 * 대화 route 테스트의 가짜 AI와 요청 묶음 (묶음 바 B3-62·B3-64·B3-66·B3-69 테스트가 함께 쓴다).
 * 실제 route.ts를 부르고, AI는 테스트 파일이 vi.mock으로 바꿔 끼운 askClaudeAssistant(vi.fn)를 넘겨받는다.
 * 테스트 파일에서 db/client·assistant-model을 먼저 vi.mock 한 뒤 이 묶음을 만든다(vi.mock은 맨 위로 끌어올려진다).
 */

export type Call = { name: string; input: Record<string, unknown> };

export type SentRequest = {
  tools: { name: string; description?: string }[];
  messages: { role: string; content: unknown }[];
  usageKind?: string;
};

export type Sent = { status: number; body: Record<string, unknown> };

export type Line = {
  id: string;
  dependsOnLineId?: string;
  preview: {
    action: Record<string, unknown> & { type: string };
    outcome: Record<string, unknown>;
    basis: { before: string; after: string } | null;
    fields: { field: string; before: unknown; after: unknown }[] | null;
  };
};

export type Note = {
  reason: string;
  quote: string | null;
  screen: string | null;
  fieldErrors: { field: string; code: string }[] | null;
  currentValues?: unknown;
  actionType?: string | null;
};

type Routes = {
  propose: (request: Request) => Promise<Response>;
  message: (
    request: Request,
    context: { params: Promise<{ conversationId: string }> },
  ) => Promise<Response>;
  apply: (request: Request) => Promise<Response>;
};

export function createTalkKit(options: {
  askModel: Mock;
  routes: Routes;
  today: string;
  features: readonly string[];
}) {
  const { askModel, routes, today, features } = options;
  const headers = { "X-E2E-Today": today };
  /** 가짜 AI가 받은 요청들 (받은 순서). replies()를 부를 때 비운다. */
  const sent: SentRequest[] = [];

  /** AI 호출마다 차례로 돌려줄 도구들 (빈 배열이면 도구 없이 끝냄). 여러 요청·턴에 걸쳐 이어진다. */
  function replies(...calls: readonly (readonly Call[])[]) {
    let count = 0;
    sent.length = 0;
    askModel.mockImplementation(async (request: unknown) => {
      sent.push(structuredClone(request) as SentRequest);
      const uses = (calls[count] ?? []).map((call, index) => ({
        id: `tool-${count}-${index}`,
        name: call.name,
        input: call.input,
      }));
      count += 1;
      return {
        stopReason: uses.length === 0 ? "end_turn" : "tool_use",
        content: uses.map((use) => ({ type: "tool_use" as const, ...use })),
        toolUses: uses,
      };
    });
  }

  /** n번째 AI 호출이 받은 마지막 도구 결과들 (앞 호출에서 부른 도구의 결과, 부른 순서). */
  function toolResultsIn(index: number): unknown[] {
    const request = sent[index];
    if (request === undefined) throw new Error(`AI 호출 ${index}이 없다`);
    const last = request.messages.at(-1);
    return Array.isArray(last?.content)
      ? (last.content as { content: string }[]).map((block) =>
          JSON.parse(block.content),
        )
      : [];
  }

  async function send(response: Promise<Response>): Promise<Sent> {
    const done = await response;
    return { status: done.status, body: await done.json() };
  }

  function first(
    text: string,
    more: { features?: readonly string[]; user?: RouteTestUser } = {},
  ) {
    return send(
      routes.propose(
        jsonRequest(
          "POST",
          "/api/assistant/proposals",
          {
            text,
            viewedWeek: today,
            selectedDay: null,
            features: more.features ?? features,
          },
          more.user === undefined
            ? headers
            : { ...headers, cookie: more.user.cookie },
        ),
      ),
    );
  }

  function say(conversationId: number, text: string) {
    return send(
      routes.message(
        jsonRequest(
          "POST",
          `/api/conversations/${conversationId}/messages`,
          { text, viewedWeek: today, selectedDay: null, features },
          headers,
        ),
        { params: Promise.resolve({ conversationId: String(conversationId) }) },
      ),
    );
  }

  function proposalOf(result: Sent): {
    lines: Line[];
    notes: Note[];
    answer: string | null;
  } {
    const proposal = result.body.proposal as
      | { lines: Line[]; notes: Note[]; answer: string | null }
      | undefined;
    if (proposal === undefined) {
      throw new Error(`할 일 목록이 아니다: ${JSON.stringify(result.body)}`);
    }
    return proposal;
  }

  /** 되묻기 응답의 글과 대화 번호. */
  function clarificationOf(result: Sent): {
    question: string;
    conversationId: number;
  } {
    expect(result.status).toBe(200);
    const clarification = result.body.clarification as
      | { question: string }
      | undefined;
    const conversation = result.body.conversation as { id: number } | undefined;
    if (clarification === undefined || conversation === undefined) {
      throw new Error(`되묻기가 아니다: ${JSON.stringify(result.body)}`);
    }
    return {
      question: clarification.question,
      conversationId: conversation.id,
    };
  }

  function apply(lines: readonly Line[], conversationId?: number) {
    return send(
      routes.apply(
        jsonRequest(
          "POST",
          "/api/assistant/proposals/apply",
          {
            lines: lines.map((line) => ({
              action: line.preview.action,
              basis: line.preview.basis,
            })),
            ...(conversationId === undefined ? {} : { conversationId }),
          },
          headers,
        ),
      ),
    );
  }

  return {
    sent,
    headers,
    replies,
    toolResultsIn,
    send,
    first,
    say,
    proposalOf,
    clarificationOf,
    apply,
  };
}

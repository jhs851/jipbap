/**
 * 말로 시키기 API의 가짜 (docs/api-v2.md 10.7, 10.9, api-v3 2장 AI 입구). installFakeServer 뒤에 설치하면
 * 이 주소들만 여기서 받고 나머지는 원래 가짜 서버로 넘긴다. AI는 부르지 않는다: 목록은 테스트가 정해 둔다.
 */
import type {
  ApplyLine,
  ApplyRejection,
  AssistantProposal,
} from "../../../../domain/assistant-action.ts";
import { weekDates, weekStartOf } from "../../../../domain/date.ts";
import type { RecipeDraft } from "../../../../domain/recipe-draft.ts";
import type { FakeServer } from "../../testing/fake-server";

export type AssistantFake = {
  /** AI 입구 (api-v3 2장): 켜짐이면 통과, 아니면 두 AI 주소가 403 그 사유 */
  access: "enabled" | "ai_disabled" | "ai_consent_required";
  /** 목록 만들기의 답. 함수면 받은 본문으로 정한다 */
  proposal:
    | { ok: true; proposal: AssistantProposal }
    | { ok: true; recipeDraft: RecipeDraft }
    | { ok: false; reason: string; status?: number }
    | ((body: ProposalBody) => unknown);
  /** 있으면 목록 만들기를 이 약속이 풀릴 때까지 미룬다 */
  holdProposal: Promise<void> | null;
  proposalBodies: ProposalBody[];
  /** 적용의 답. 없으면 칸 줄을 가짜 서버의 식단에 반영하고 성공 */
  applyResult:
    | { ok: false; reason: "rejected"; rejected: ApplyRejection[] }
    | { status: 500 }
    /** 서버에 닿지 못함 (fetch가 던진다) */
    | { network: true }
    | null;
  /** 새로 짜기 줄을 적용하면 바뀔 칸 (날짜 → 끼니 → 메뉴 이름) */
  regenerated: Record<string, { lunch?: string; dinner?: string }>;
  /** requestKey: 한 문장 일 목록의 적용이 싣는 그 문장의 Idempotency-Key (api-v3 19.4, F3-70 7번) */
  applyBodies: {
    lines: ApplyLine[];
    conversationId?: number;
    requestKey?: string;
  }[];
  /** 대화의 적용이 돌려줄 거절 (v3 B3-38, conversationId를 실었을 때). null이면 위 applyResult대로 */
  conversationApplyRejection: "conversation_ended" | "not_found" | null;
  /** 이어 말하기의 답 (v3 B3-38, api-v3 8.5). 받은 말·키로 정한다 */
  message: (body: MessageBody, key: string | undefined) => unknown;
  /** 받은 이어 말하기 (대화 번호, 본문, Idempotency-Key) */
  messages: { conversationId: number; body: MessageBody; key?: string }[];
  /** 받은 첫 문장의 Idempotency-Key */
  proposalKeys: (string | undefined)[];
  /** 그만두기를 받은 대화 번호 */
  ended: number[];
};

export type MessageBody = {
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
  features: string[];
};

export type ProposalBody = {
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
};

export function createAssistantFake(): AssistantFake {
  return {
    access: "enabled",
    proposal: { ok: true, proposal: { lines: [], notes: [], answer: null } },
    holdProposal: null,
    proposalBodies: [],
    applyResult: null,
    regenerated: {},
    applyBodies: [],
    conversationApplyRejection: null,
    message: () => ({ ok: false, reason: "ai_failed" }),
    messages: [],
    proposalKeys: [],
    ended: [],
  };
}

function keyOf(init?: RequestInit): string | undefined {
  return (init?.headers as Record<string, string> | undefined)?.[
    "Idempotency-Key"
  ];
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function installAssistantFake(
  fake: AssistantFake,
  server: FakeServer,
): void {
  const previous = globalThis.fetch;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const path = url.pathname;
      if (
        !path.startsWith("/api/assistant") &&
        !path.startsWith("/api/conversations")
      ) {
        return previous(input, init);
      }
      server.calls.push(`${init?.method ?? "GET"} ${path}`);
      // 그만두기는 AI 검사가 없다 (api-v3 8.5)
      const end = path.match(/^\/api\/conversations\/(\d+)\/end$/);
      if (end !== null) {
        fake.ended.push(Number(end[1]));
        return json(200, { ok: true });
      }
      if (fake.access !== "enabled") {
        return json(403, { ok: false, reason: fake.access });
      }
      if (path === "/api/assistant/proposals") {
        const body = JSON.parse(String(init?.body)) as ProposalBody;
        fake.proposalBodies.push(body);
        fake.proposalKeys.push(keyOf(init));
        if (fake.holdProposal !== null) await fake.holdProposal;
        const answer =
          typeof fake.proposal === "function"
            ? fake.proposal(body)
            : fake.proposal;
        const status =
          typeof answer === "object" &&
          answer !== null &&
          "status" in answer &&
          typeof answer.status === "number"
            ? answer.status
            : 200;
        return json(status, answer);
      }
      const message = path.match(/^\/api\/conversations\/(\d+)\/messages$/);
      if (message !== null) {
        const body = JSON.parse(String(init?.body)) as MessageBody;
        const key = keyOf(init);
        fake.messages.push({ conversationId: Number(message[1]), body, key });
        if (fake.holdProposal !== null) await fake.holdProposal;
        return json(200, fake.message(body, key));
      }
      if (path === "/api/assistant/proposals/apply") {
        const body = JSON.parse(String(init?.body)) as {
          lines: ApplyLine[];
          conversationId?: number;
          requestKey?: string;
        };
        fake.applyBodies.push(body);
        if (
          body.conversationId !== undefined &&
          fake.conversationApplyRejection !== null
        ) {
          return json(200, {
            ok: false,
            reason: fake.conversationApplyRejection,
          });
        }
        const result = fake.applyResult;
        if (result !== null && "status" in result) {
          return json(500, { ok: false, reason: "unexpected" });
        }
        if (result !== null && "network" in result) {
          throw new TypeError("Network request failed");
        }
        if (result !== null) return json(200, result);
        applyToPlan(body.lines, fake, server);
        return json(200, { ok: true, applied: body.lines.length });
      }
      return json(404, { ok: false, reason: "unknown_endpoint" });
    },
  ) as typeof fetch;
}

/** 줄을 가짜 서버에 반영한다 (외식·스킵 표시, 새로 짜기, 설정·레시피) */
function applyToPlan(
  lines: ApplyLine[],
  fake: AssistantFake,
  server: FakeServer,
): void {
  for (const { action } of lines) {
    // 설정·레시피 줄 (B2-29): 설정 화면·레시피 목록이 다시 읽을 서버 값을 바꾼다
    if (action.type === "save_settings") {
      server.settings = {
        ...server.settings,
        dailyKcal: action.dailyKcal,
        dailyProteinG: action.dailyProteinG,
        cheatWeekday: action.cheatWeekday,
        cheatSlot: action.cheatSlot === "snack" ? "lunch" : action.cheatSlot,
      };
    }
    // 대화로 새 재료 (B3-64): 상시 재고가 아닌 재료로 생기고, 기대는 줄이 상시 재고에 넣는다
    if (action.type === "create_ingredient") {
      const id = Math.max(0, ...server.stapleRows.map((row) => row.id)) + 1;
      server.stapleRows = [
        ...server.stapleRows,
        {
          id,
          name: action.name,
          unit: action.unit,
          isStaple: false,
          isFixedStaple: false,
        },
      ];
    }
    if (action.type === "set_new_ingredient_staple") {
      server.stapleRows = server.stapleRows.map((row) =>
        row.name === action.ingredientName
          ? { ...row, isStaple: action.isStaple }
          : row,
      );
    }
    if (action.type === "set_recipe_active") {
      server.recipes = server.recipes.map((recipe) =>
        recipe.id === action.recipeId
          ? { ...recipe, isActive: action.isActive }
          : recipe,
      );
    }
    if (action.type === "update_recipe") {
      server.recipes = server.recipes.map((recipe) =>
        recipe.id === action.recipeId
          ? { ...recipe, kcal: action.input.kcal }
          : recipe,
      );
    }
    if (action.type === "mark_meal_out" && action.kind !== null) {
      const weekStart = weekStartOf(action.date);
      const week = server.weeks[weekStart];
      if (week === null || week === undefined) continue;
      const index = weekDates(weekStart).indexOf(action.date);
      const day = week.days?.[index] ?? {};
      server.weeks[weekStart] = {
        ...week,
        days: { ...week.days, [index]: { ...day, [action.slot]: action.kind } },
      };
    }
    if (action.type === "regenerate_week") {
      const week = server.weeks[action.weekStart];
      if (week === null || week === undefined) continue;
      const days = { ...week.days };
      weekDates(action.weekStart).forEach((date, index) => {
        const menus = fake.regenerated[date];
        if (menus === undefined) return;
        const day = days[index] ?? {};
        days[index] = {
          ...day,
          ...(menus.lunch === undefined
            ? {}
            : { lunch: { name: menus.lunch, kcal: 600, proteinG: 50 } }),
          ...(menus.dinner === undefined
            ? {}
            : { dinner: { name: menus.dinner, kcal: 650, proteinG: 55 } }),
        };
      });
      server.weeks[action.weekStart] = { ...week, days };
    }
  }
}

/**
 * AI 잠금·말로 시키기 API의 가짜 (docs/api-v2.md 9장, 10.7, 10.9). installFakeServer 뒤에 설치하면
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

export const UNLOCK_CODE = "correct-horse-battery-staple";
export const UNLOCK_KEY = "a".repeat(64);

export type AssistantFake = {
  /** 서버의 잠금 코드. null이면 not_configured */
  code: string | null;
  /** 이 아이폰의 값이 지금 코드와 맞는가 (false면 상태 읽기 unlocked: false, AI API 403) */
  keyValid: boolean;
  /** 틀린 시도가 많아 멈춤 (429) */
  tooManyAttempts: boolean;
  /** 잠금 풀기·상태가 500 */
  failLock: boolean;
  /** 있으면 잠금 풀기를 이 약속이 풀릴 때까지 미룬다 */
  holdUnlock: Promise<void> | null;
  /** 받은 잠금 풀기 코드 */
  unlockCodes: string[];
  /** 목록 만들기의 답. 함수면 받은 본문으로 정한다 */
  proposal:
    | { ok: true; proposal: AssistantProposal }
    | { ok: true; recipeDraft: RecipeDraft }
    | { ok: false; reason: string; status?: number }
    | ((body: ProposalBody) => unknown);
  /** 있으면 목록 만들기를 이 약속이 풀릴 때까지 미룬다 */
  holdProposal: Promise<void> | null;
  proposalBodies: ProposalBody[];
  proposalAuth: (string | null)[];
  /** 적용의 답. 없으면 칸 줄을 가짜 서버의 식단에 반영하고 성공 */
  applyResult:
    | { ok: false; reason: "rejected"; rejected: ApplyRejection[] }
    | { status: 500 }
    | null;
  /** 새로 짜기 줄을 적용하면 바뀔 칸 (날짜 → 끼니 → 메뉴 이름) */
  regenerated: Record<string, { lunch?: string; dinner?: string }>;
  applyBodies: { lines: ApplyLine[] }[];
};

export type ProposalBody = {
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
};

export function createAssistantFake(): AssistantFake {
  return {
    code: UNLOCK_CODE,
    keyValid: true,
    tooManyAttempts: false,
    failLock: false,
    holdUnlock: null,
    unlockCodes: [],
    proposal: { ok: true, proposal: { lines: [], notes: [], answer: null } },
    holdProposal: null,
    proposalBodies: [],
    proposalAuth: [],
    applyResult: null,
    regenerated: {},
    applyBodies: [],
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function authOf(init?: RequestInit): string | null {
  const headers = (init?.headers ?? {}) as Record<string, string>;
  return headers.Authorization ?? null;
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
        !path.startsWith("/api/ai-lock") &&
        !path.startsWith("/api/assistant")
      ) {
        return previous(input, init);
      }
      server.calls.push(`${init?.method ?? "GET"} ${path}`);
      const auth = authOf(init);
      const keyOk = fake.keyValid && auth === `Bearer ${UNLOCK_KEY}`;
      if (path === "/api/ai-lock/unlock") {
        if (fake.failLock)
          return json(500, { ok: false, reason: "unexpected" });
        const { code } = JSON.parse(String(init?.body)) as { code: string };
        fake.unlockCodes.push(code);
        if (fake.holdUnlock !== null) await fake.holdUnlock;
        if (fake.tooManyAttempts) {
          return json(429, { ok: false, reason: "too_many_attempts" });
        }
        if (fake.code === null) {
          return json(200, { ok: false, reason: "not_configured" });
        }
        // 서버는 앞뒤 공백을 떼고 비교한다 (api-v2 9장 B2-16 8번)
        return code.trim() === fake.code
          ? json(200, { ok: true, unlockKey: UNLOCK_KEY })
          : json(200, { ok: false, reason: "wrong_code" });
      }
      if (path === "/api/ai-lock/status") {
        if (fake.failLock)
          return json(500, { ok: false, reason: "unexpected" });
        return json(200, { ok: true, unlocked: keyOk });
      }
      if (!keyOk) return json(403, { ok: false, reason: "ai_locked" });
      if (path === "/api/assistant/proposals") {
        const body = JSON.parse(String(init?.body)) as ProposalBody;
        fake.proposalBodies.push(body);
        fake.proposalAuth.push(auth);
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
      if (path === "/api/assistant/proposals/apply") {
        const body = JSON.parse(String(init?.body)) as { lines: ApplyLine[] };
        fake.applyBodies.push(body);
        const result = fake.applyResult;
        if (result !== null && "status" in result) {
          return json(500, { ok: false, reason: "unexpected" });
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

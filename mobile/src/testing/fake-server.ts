/**
 * 앱 화면 테스트의 가짜 서버. fetch를 바꿔 끼워 앱이 부르는 API를 흉내 낸다.
 * 여기에는 상태(FakeServer), 공통 동작(보여 줄 주, 미루기·실패·거절 스위치), 주소 나누기만 두고
 * 화면별 흉내는 각 화면의 testing 폴더에 있다: plan/testing/fake-plan-api.ts, shopping/testing/fake-shopping-api.ts,
 * recipes/testing/fake-recipe-api.ts, settings/testing/fake-settings-api.ts.
 */

import { isAcceptedAiConsentVersion } from "../../../domain/ai-consent.ts";
import type { MeView } from "../../../domain/api-responses.ts";
import type { ExtensionAutoCartView } from "../../../domain/auto-cart-consent.ts";
import { weekStartOf } from "../../../domain/date.ts";
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import {
  MEAL_TARGET_RANGES,
  type MealTargetRanges,
} from "../../../domain/meal-target-range.ts";
import { RATING_REMINDER_DEFAULTS } from "../../../domain/rating-reminder.ts";
import type {
  RecipeDetail,
  RecipeFormIngredient,
} from "../../../domain/recipe-pool-view.ts";
import type { SettingsView } from "../../../domain/settings.ts";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import {
  resolveDayToShow,
  resolveWeekToShow,
} from "../../../domain/week-to-show.ts";
import { readPlanApi, writePlanApi } from "../plan/testing/fake-plan-api";
import type { WeekSpec } from "../plan/testing/plan-fixtures";
import {
  readRecipeApi,
  writeRecipeApi,
} from "../recipes/testing/fake-recipe-api";
import {
  readSettingsApi,
  writeSettingsApi,
} from "../settings/testing/fake-settings-api";
import {
  readShoppingApi,
  writeShoppingApi,
} from "../shopping/testing/fake-shopping-api";
import { json } from "./fake-response";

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
  /** 쓰기 API가 500을 낸다 */
  failWrites: boolean;
  /** 쓰기 API가 이 사유로 거절한다 */
  refuseWith: string | null;
  /** 새로 짜기가 돌려줄 기준을 못 맞춘 날 수. null이면 응답에 칸이 없다 (값이 빠진 서버) */
  missedDayCount: number | null;
  /** 주마다 장보기 목록 (없으면 확정된 식단 없음) */
  shopping: Record<string, ShoppingListView["list"]>;
  /** true면 장보기 읽기가 500 */
  failShopping: boolean;
  /** 레시피 풀과 폼용 재료 (레시피 화면) */
  recipes: RecipeDetail[];
  ingredients: RecipeFormIngredient[];
  /** true면 레시피 목록 읽기가 500 */
  failRecipes: boolean;
  /** true면 휴지통 읽기가 500 (v3 B3-21) */
  failTrash: boolean;
  /** 삭제 전 기준 조합 수 (v3 B3-22 hide-preview). null이면 500 */
  hidePreview: { current: number; afterHide: number } | null;
  /** 식단 칸·평가가 가리키는 레시피 (완전 삭제할 수 없음, v3 B3-22) */
  usedRecipeIds: number[];
  /** 숨기기가 적는 시각 (ISO) */
  hideAt: string;
  /** 레시피 저장(추가·수정)이 돌려줄 거절 본문 (없으면 저장된다) */
  recipeRefusal: Record<string, unknown> | null;
  /** 받은 레시피 저장 본문 */
  savedRecipeBodies: unknown[];
  /** GET /api/recipes의 끼니별 목표 범위 (B2-40). 기본은 SPEC 2장 값 */
  targetRanges: MealTargetRanges;
  /**
   * 남은 끼니 넣기 (PUT /api/meals/{date}/{slot}/leftover, v3 B3-26): 받은 본문을 남기고, 이 함수가 돌려준 결과를 답한다.
   * 함수 안에서 server.weeks를 바꿔 저장된 모습을 만든다. 없으면 unknown_endpoint
   */
  placeLeftover:
    | ((first: { date: string; slot: string }, body: unknown) => unknown)
    | null;
  leftoverBodies: unknown[];
  /** 교체·외식/스킵 표시가 함께 돌려줄 남은 끼니 칸 다시 채움 (v3 B3-26 8번). null이면 항목 없음 */
  leftoverRefill: Record<string, unknown> | null;
  /** 외식·스킵 해제 때 들어갈 메뉴와 결과 (없으면 no_recipe_fits) */
  releaseWith: {
    name: string;
    kcal: number;
    proteinG: number;
    missed?: boolean;
    snackTo?: string;
  } | null;
  /** 설정 (설정 화면). 저장하면 바뀐다 */
  settings: SettingsView;
  /** 상시 재고 판단에 쓰는 재료 (unit이 null이면 해제할 수 없다) */
  stapleRows: {
    id: number;
    name: string;
    unit: IngredientUnit | null;
    isStaple: boolean;
    /** 기본 품목 (v3 B3-29). 빠지면 v2 규칙(단위가 없으면 기본 품목) */
    isFixedStaple?: boolean;
  }[];
  /** 싫어하는 재료 검사의 답 (POST /api/recipes/disliked-check, v3 B3-28) */
  dislikedCheck: {
    status: "found" | "clean" | "not_checked" | "failed";
    ingredients: string[];
  };
  dislikedCheckBodies: unknown[];
  /** 받은 새 재료 만들기 본문 (POST /api/staples, v3 B3-29) */
  createdStapleBodies: unknown[];
  /** true면 설정 읽기가 500 */
  failSettings: boolean;
  /** true면 상시 재고 읽기가 500 */
  failStaples: boolean;
  /** 받은 설정 저장 본문 */
  savedSettingsBodies: unknown[];
  /** 받은 탄수·지방 참고값 저장 본문 */
  savedCarbFatBodies: unknown[];
  /** 재료로 계산이 받은 재료 줄 */
  estimateBodies: unknown[];
  /** true면 재료로 계산이 예상 못 한 오류 */
  failEstimate: boolean;
  /** true면 재료로 계산 응답에 blankAmountIngredients가 없다 (B3-73 전 서버, design-v3 58.7-7 9번) */
  estimateWithoutBlank: boolean;
  /** 받은 Idempotency-Key 머리글 (레시피 추가) */
  idempotencyKeys: string[];
  /** 받은 평가 요청 알림 저장 본문 */
  savedReminderBodies: unknown[];
  /** true면 평가 요청 알림 저장이 예상 못 한 오류 */
  failReminderWrite: boolean;
  /** 받은 싫어하는 재료 저장 본문 */
  savedDislikedBodies: unknown[];
  /** true면 탄수·지방 참고값 저장만 500 (일부만 성공, 13.7) */
  failCarbFatWrite: boolean;
  calls: string[];
  /** 받은 이름 기억 (POST /api/ingredients/{id}/coupang-product/name, api-v3 12.4). 답은 늘 remembered: true */
  rememberedNames: { ingredientId: number; body: unknown }[];
  /** 받은 상품 저장·지우기 (PUT·DELETE /api/ingredients/{id}/coupang-product, api-v3 12장, F3-51) */
  coupangProductCalls: {
    ingredientId: number;
    method: "PUT" | "DELETE";
    body: unknown;
  }[];
  /** ok: 성공, 거절 사유: 200 `{ ok: false, reason }`, network: 닿지 못함, fail: 500 */
  coupangProductReply:
    | "ok"
    | "invalid_input"
    | "invalid_product_url"
    | "invalid_unit_amount"
    | "invalid_product_name"
    | "unknown_ingredient"
    | "network"
    | "fail";
  /** GET /api/me (api-v3 3.2). 기본은 승인된 관리자, AI 켜짐·동의함 */
  me: MeView;
  /** 받은 AI 동의 (POST /api/me/ai-consent의 version)와 거두기 수 */
  aiConsentVersions: string[];
  aiConsentWithdrawals: number;
  /**
   * 기록 동의 (api-v3 19.5, F3-70): 받은 켜기 버전과 끄기 수. logConsentReplies는 켜기의 차례 답(비면 성공,
   * "network"는 서버에 닿지 못함). 성공하면 me.assistantLogConsent.status가 agreed, 끄면 none
   */
  logConsentVersions: string[];
  logConsentWithdrawals: number;
  logConsentReplies: (
    | { status: number; body: { ok: false; reason: string } }
    | "network"
  )[];
  logWithdrawReplies: (
    | { status: number; body: { ok: false; reason: string } }
    | "network"
  )[];
  /** 참이면 모든 앱 요청이 401 unauthenticated (세션 끝남·삭제, design-v3 31.7) */
  unauthenticated: boolean;
  /** 받은 신청서 본문 (POST /api/me/application) */
  applicationBodies: unknown[];
  /** 받은 Apple authorization code (POST /api/me/apple-authorization, api-v3 3.2, B3-20) */
  appleAuthorizationCodes: string[];
  /** stored: { ok: true, stored: true }, network: 서버에 닿지 못함, fail: 500 */
  appleAuthorizationReply: "stored" | "network" | "fail";
  /** 장보기 응답의 자동 담기 상태 (B3-54가 앱 세션에 줄 모양, api-v3 10.3). null이면 칸이 없다(지금 서버) */
  autoCart: ExtensionAutoCartView | null;
  /** 받은 쿠팡 위험 안내 동의 버전 (POST /api/extension/auto-cart-consent, api-v3 10.4) */
  autoCartConsentVersions: string[];
  /**
   * 사진 판독 (POST /api/ingredients/nutrition-photo, api-v3 15.3)의 답. 차례로 꺼내 쓰고 마지막 것은 남긴다.
   * network: 서버에 닿지 못함. 받은 본문은 photoBodies
   */
  photoReplies: ({ status: number; body: unknown } | "network")[];
  photoBodies: { unit: string; photo: { mediaType: string; base64: string } }[];
  /** ok: 동의 남김(상태 on), auto_cart_disabled: 403(상태 off), invalid_input: 400, network: 닿지 못함, fail: 500 */
  autoCartConsentReply:
    | "ok"
    | "auto_cart_disabled"
    | "invalid_input"
    | "network"
    | "fail";
};

/** v1 기본 설정 (docs/design-v2.md 5.1) */
export const DEFAULT_SETTINGS: SettingsView = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
  dislikedIngredients: "",
  dailyCarbG: 150,
  dailyFatG: 50,
  ratingReminders: RATING_REMINDER_DEFAULTS,
};

export function createFakeServer(today: string): FakeServer {
  return {
    today,
    weeks: {},
    failPlan: false,
    failWeekToShow: false,
    hold: null,
    failWrites: false,
    refuseWith: null,
    missedDayCount: 0,
    releaseWith: null,
    placeLeftover: null,
    leftoverBodies: [],
    leftoverRefill: null,
    shopping: {},
    recipes: [],
    failTrash: false,
    createdStapleBodies: [],
    dislikedCheck: { status: "not_checked", ingredients: [] },
    dislikedCheckBodies: [],
    hidePreview: { current: 141, afterHide: 120 },
    usedRecipeIds: [],
    hideAt: "2026-12-02T05:12:00.000Z",
    ingredients: [],
    failRecipes: false,
    recipeRefusal: null,
    savedRecipeBodies: [],
    targetRanges: MEAL_TARGET_RANGES,
    failShopping: false,
    settings: DEFAULT_SETTINGS,
    stapleRows: [],
    failSettings: false,
    failStaples: false,
    savedSettingsBodies: [],
    savedCarbFatBodies: [],
    savedDislikedBodies: [],
    savedReminderBodies: [],
    idempotencyKeys: [],
    failReminderWrite: false,
    estimateBodies: [],
    failEstimate: false,
    estimateWithoutBlank: false,
    failCarbFatWrite: false,
    calls: [],
    rememberedNames: [],
    coupangProductCalls: [],
    coupangProductReply: "ok",
    me: {
      name: "심바",
      email: "simba@example.com",
      providers: ["email"],
      status: "approved",
      role: "admin",
      aiEnabled: true,
      aiConsent: { required: false, version: "2026-12-01" },
      // 몸 정보 동의 둘 (B3-40). 첫 문구 버전은 B3-47에서 정해진다(그 전에는 null)
      bodyConsent: {
        storage: { status: "none", version: null },
        ai: { status: "none", version: null },
      },
      autoCartEnabled: true,
      mustChangePassword: false,
    },
    unauthenticated: false,
    applicationBodies: [],
    appleAuthorizationCodes: [],
    appleAuthorizationReply: "stored",
    aiConsentVersions: [],
    aiConsentWithdrawals: 0,
    logConsentVersions: [],
    logConsentWithdrawals: 0,
    logConsentReplies: [],
    logWithdrawReplies: [],
    autoCart: null,
    autoCartConsentVersions: [],
    autoCartConsentReply: "ok",
    photoReplies: [],
    photoBodies: [],
  };
}

export function installFakeServer(server: FakeServer): void {
  process.env.EXPO_PUBLIC_API_BASE_URL = BASE_URL;
  globalThis.fetch = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      server.calls.push(`${method} ${url.pathname}${url.search}`);
      const key = (init?.headers as Record<string, string> | undefined)?.[
        "Idempotency-Key"
      ];
      if (key !== undefined) server.idempotencyKeys.push(key);
      if (server.hold !== null) await server.hold;
      if (server.unauthenticated) {
        return json(401, { ok: false, reason: "unauthenticated" });
      }
      // AI 첫 사용 동의 (api-v3 3.2, B3-13): 받는 버전은 서버와 같은 목록 (domain AI_CONSENT_VERSIONS)
      if (url.pathname === "/api/me/ai-consent" && method === "POST") {
        const { version } = JSON.parse(String(init?.body)) as {
          version: string;
        };
        server.aiConsentVersions.push(version);
        if (!isAcceptedAiConsentVersion(version)) {
          return json(400, { ok: false, reason: "invalid_input" });
        }
        server.me = {
          ...server.me,
          // 동의한 버전 (B3-71 agreedVersion, api-v3 15.2): 거두지 않은 동의 가운데 가장 새 버전
          aiConsent: {
            ...server.me.aiConsent,
            required: false,
            agreedVersion:
              (server.me.aiConsent.agreedVersion ?? "") > version
                ? server.me.aiConsent.agreedVersion
                : version,
          },
        };
        return json(200, { ok: true });
      }
      // 사진 판독 (api-v3 15.3, B3-70): 차례로 정해 둔 답
      if (
        url.pathname === "/api/ingredients/nutrition-photo" &&
        method === "POST"
      ) {
        server.photoBodies.push(JSON.parse(String(init?.body)));
        const reply =
          server.photoReplies.length > 1
            ? server.photoReplies.shift()
            : server.photoReplies[0];
        if (reply === undefined)
          return json(500, { ok: false, reason: "unexpected" });
        if (reply === "network") throw new TypeError("Network request failed");
        return json(reply.status, reply.body);
      }
      if (url.pathname === "/api/me/ai-consent" && method === "DELETE") {
        server.aiConsentWithdrawals += 1;
        server.me = {
          ...server.me,
          aiConsent: {
            ...server.me.aiConsent,
            required: true,
            agreedVersion: null,
          },
        };
        return json(200, { ok: true });
      }
      if (url.pathname === "/api/me/assistant-log-consent") {
        if (method === "POST") {
          const { version } = JSON.parse(String(init?.body)) as {
            version: string;
          };
          server.logConsentVersions.push(version);
        } else {
          server.logConsentWithdrawals += 1;
        }
        const reply = (
          method === "POST"
            ? server.logConsentReplies
            : server.logWithdrawReplies
        ).shift();
        if (reply === "network") throw new TypeError("Network request failed");
        if (reply !== undefined) return json(reply.status, reply.body);
        const current = server.me.assistantLogConsent ?? {
          status: "none" as const,
          version: "2026-12-11",
        };
        server.me = {
          ...server.me,
          assistantLogConsent: {
            ...current,
            status: method === "POST" ? "agreed" : "none",
          },
        };
        return json(200, { ok: true });
      }
      if (url.pathname === "/api/me") {
        return json(200, { ok: true, me: server.me });
      }
      // 신청서 (api-v3 3.2, B3-03): 신청서 전이면 대기로, 이미 낸 사람은 already_applied
      if (url.pathname === "/api/me/application" && method === "POST") {
        server.applicationBodies.push(JSON.parse(String(init?.body)));
        if (server.me.status !== "incomplete") {
          return json(200, { ok: false, reason: "already_applied" });
        }
        server.me = { ...server.me, status: "pending" };
        return json(200, { ok: true, status: "pending" });
      }
      if (url.pathname === "/api/me/apple-authorization" && method === "POST") {
        const { code } = JSON.parse(String(init?.body)) as { code: string };
        server.appleAuthorizationCodes.push(code);
        if (server.appleAuthorizationReply === "network") {
          throw new TypeError("Network request failed");
        }
        if (server.appleAuthorizationReply === "fail") {
          return json(500, { ok: false, reason: "unexpected" });
        }
        return json(200, { ok: true, stored: true });
      }
      if (
        url.pathname === "/api/extension/auto-cart-consent" &&
        method === "POST"
      ) {
        return autoCartConsentReply(server, init?.body);
      }
      const rememberName =
        /^\/api\/ingredients\/(\d+)\/coupang-product\/name$/.exec(url.pathname);
      if (rememberName !== null && method === "POST") {
        server.rememberedNames.push({
          ingredientId: Number(rememberName[1]),
          body: JSON.parse(String(init?.body)),
        });
        return json(200, { ok: true, remembered: true });
      }
      const coupangProduct =
        /^\/api\/ingredients\/(\d+)\/coupang-product$/.exec(url.pathname);
      if (
        coupangProduct !== null &&
        (method === "PUT" || method === "DELETE")
      ) {
        const body =
          method === "PUT" ? (JSON.parse(String(init?.body)) as unknown) : null;
        server.coupangProductCalls.push({
          ingredientId: Number(coupangProduct[1]),
          method,
          body,
        });
        const reply = server.coupangProductReply;
        if (reply === "network") throw new TypeError("Network request failed");
        if (reply === "fail")
          return json(500, { ok: false, reason: "unexpected" });
        if (reply !== "ok") return json(200, { ok: false, reason: reply });
        return json(
          200,
          method === "PUT" ? { ok: true, product: body } : { ok: true },
        );
      }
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
      if (method !== "GET") {
        if (server.failWrites)
          return json(500, { ok: false, reason: "unexpected" });
        if (server.refuseWith !== null) {
          return json(200, { ok: false, reason: server.refuseWith });
        }
        return json(200, writeApi(server, method, url.pathname, init?.body));
      }
      return (
        readSettingsApi(server, url) ??
        readRecipeApi(server, url) ??
        readShoppingApi(server, url) ??
        readPlanApi(server, url) ??
        json(404, { ok: false, reason: "unknown_endpoint" })
      );
    },
  ) as typeof fetch;
}

/** 쿠팡 위험 안내 동의 (B3-50, api-v3 10.4) */
function autoCartConsentReply(
  server: FakeServer,
  body: BodyInit | null | undefined,
): Response {
  const { version } = JSON.parse(String(body)) as { version: string };
  switch (server.autoCartConsentReply) {
    case "network":
      throw new TypeError("Network request failed");
    case "fail":
      return json(500, { ok: false, reason: "unexpected" });
    case "invalid_input":
      return json(400, { ok: false, reason: "invalid_input" });
    case "auto_cart_disabled":
      server.autoCart = {
        state: "off",
        consentVersion: server.autoCart?.consentVersion ?? null,
      };
      return json(403, { ok: false, reason: "auto_cart_disabled" });
    case "ok":
      server.autoCartConsentVersions.push(version);
      if (server.autoCart?.state === "consent_required") {
        server.autoCart = { ...server.autoCart, state: "on" };
      }
      return json(200, { ok: true });
  }
}

/** 쓰기는 화면별 흉내에 차례로 묻는다. 아무도 받지 않으면 unknown_endpoint */
function writeApi(
  server: FakeServer,
  method: string,
  path: string,
  body: BodyInit | null | undefined,
): unknown {
  for (const handle of [
    writePlanApi,
    writeRecipeApi,
    writeSettingsApi,
    writeShoppingApi,
  ]) {
    const result = handle(server, method, path, body);
    if (result !== undefined) return result;
  }
  return { ok: false, reason: "unknown_endpoint" };
}

export function thisWeekOf(server: FakeServer): string {
  return weekStartOf(server.today);
}

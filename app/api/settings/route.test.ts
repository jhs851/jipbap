import { describe, expect, it, vi } from "vitest";
import { getSettings } from "../../../data/settings.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import type { SettingsSuccess } from "../../../domain/api-responses.ts";
import {
  apiRequest,
  jsonRequest,
  withTestSession,
} from "../_shared/testing/route-request.ts";

// B2-08 앱용 API: 설정 읽기와 저장. 실제 route.ts의 GET·PUT을 부른다. 앱의 DB만 메모리 DB로 바꿔 끼운다 (docs/api-v2.md 7.1).
// 상시 재고 품목(1번의 나머지)과 4번은 app/api/staples의 테스트가 본다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { GET, PUT } = await import("./route.ts");

const test = setUpRouteTestDatabase({ today: "2026-12-02" });

const DEFAULTS = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
} as const;

async function read(): Promise<SettingsSuccess> {
  const response = await GET(apiRequest("GET", "/api/settings"));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return response.json();
}

/** 읽은 설정에서 v1 네 항목만 고른다 (B2-12가 더한 싫어하는 재료 문장은 disliked-ingredients/route.test.ts가 본다). */
function v1Of(view: SettingsSuccess["view"]) {
  const { dailyKcal, dailyProteinG, cheatWeekday, cheatSlot } = view;
  return { dailyKcal, dailyProteinG, cheatWeekday, cheatSlot };
}

function save(body: unknown) {
  return PUT(jsonRequest("PUT", "/api/settings", body));
}

describe("B2-08 1번: 기본 설정", () => {
  it("1,800 kcal, 165 g, 치팅 일요일 점심이 온다", async () => {
    const body = await read();

    expect(body.ok).toBe(true);
    expect(v1Of(body.view)).toEqual(DEFAULTS);
  });
});

describe("B2-08 2번: 칼로리·단백질의 허용 범위 (v1 L3)", () => {
  it.each([
    ["dailyKcal", 999, "out_of_range"],
    ["dailyKcal", 5001, "out_of_range"],
    ["dailyKcal", 1800.5, "not_integer"],
    ["dailyProteinG", 29, "out_of_range"],
    ["dailyProteinG", 401, "out_of_range"],
  ] as const)(
    "%s %d는 저장되지 않고 그 항목의 거절 사유 %s가 온다",
    async (field, value, code) => {
      const response = await save({ ...DEFAULTS, [field]: value });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [{ field, code }],
      });
      expect(v1Of((await read()).view)).toEqual(DEFAULTS);
    },
  );

  it.each([
    ["dailyKcal", 1000],
    ["dailyKcal", 5000],
    ["dailyProteinG", 30],
    ["dailyProteinG", 400],
  ] as const)("%s %d는 저장된다 (경계 포함)", async (field, value) => {
    const expected = { ...DEFAULTS, [field]: value };

    const response = await save(expected);

    expect(await response.json()).toEqual({ ok: true, settings: expected });
    expect(v1Of((await read()).view)).toEqual(expected);
  });
});

describe("B2-08 3번: 치팅 끼니 (v1 Q11)", () => {
  it("간식은 거절된다 (점심·저녁만)", async () => {
    const response = await save({ ...DEFAULTS, cheatSlot: "snack" });

    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "cheatSlot", code: "invalid_choice" }],
    });
    expect(v1Of((await read()).view)).toEqual(DEFAULTS);
  });

  it("저녁으로 바꾸면 저장된다", async () => {
    const expected = { ...DEFAULTS, cheatWeekday: "sat", cheatSlot: "dinner" };

    expect(await (await save(expected)).json()).toEqual({
      ok: true,
      settings: expected,
    });
  });
});

describe("저장은 v1 네 항목만 쓴다 (docs/api-v2.md 5.4)", () => {
  it("본문의 다른 항목은 저장에 쓰이지 않고 결과에도 없다", async () => {
    const response = await save({ ...DEFAULTS, dailyKcal: 2000, extra: "x" });

    expect(await response.json()).toEqual({
      ok: true,
      settings: { ...DEFAULTS, dailyKcal: 2000 },
    });
    expect(await getSettings(test.userId, test.db)).toEqual({
      ...DEFAULTS,
      dailyKcal: 2000,
    });
  });

  it("빠진 항목이 있으면 required로 거절된다", async () => {
    const { dailyKcal: _omitted, ...rest } = DEFAULTS;

    expect(await (await save(rest)).json()).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "dailyKcal", code: "required" }],
    });
  });

  it("Content-Type이 JSON이 아니면 415이고 저장하지 않는다", async () => {
    const response = await PUT(
      new Request("http://localhost/api/settings", {
        method: "PUT",
        body: JSON.stringify({ ...DEFAULTS, dailyKcal: 2000 }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
    );

    expect(response.status).toBe(415);
    expect(v1Of((await read()).view)).toEqual(DEFAULTS);
  });

  it("DB에 닿지 못하면 500 unexpected다", async () => {
    test.disconnect();
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET(apiRequest("GET", "/api/settings"));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
  });
});

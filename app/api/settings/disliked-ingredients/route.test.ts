import { describe, expect, it, vi } from "vitest";
import { saveSettings } from "../../../../data/settings.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import {
  getWeekPlanView,
  regenerateWeekPlan,
} from "../../../../data/week-plan.ts";
import type { SettingsSuccess } from "../../../../domain/api-responses.ts";
import { RATING_REMINDER_DEFAULTS } from "../../../../domain/rating-reminder.ts";
import {
  apiRequest,
  jsonRequest,
  withTestSession,
} from "../../_shared/testing/route-request.ts";

// B2-12 D1 싫어하는 재료 문장. 실제 route.ts의 PUT과 GET /api/settings를 부른다 (docs/api-v2.md 7.1).
// 데이터 반영(마이그레이션 0002)이 이미 시드가 든 DB에 문장을 넣는 것은 db/disliked-ingredients-migration.test.ts가 본다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const { PUT } = await import("./route.ts");
const { GET, PUT: PUT_SETTINGS } = await import("../route.ts");

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";

/** SPEC 3장 "싫어하는 재료:" 줄의 취향 부분 (글자 그대로. 앱 동작 설명은 뺀다, 2026-11-29 심바 결정). */
const SPEC_SENTENCE =
  "김치·양파·마늘·김을 제외한 대부분의 채소. (숙주는 기존 플랜에서 차돌박이 볶음용으로 써 왔으므로 예외)";

const V1_DEFAULTS = {
  dailyKcal: 1800,
  dailyProteinG: 165,
  cheatWeekday: "sun",
  cheatSlot: "lunch",
} as const;

const test = setUpRouteTestDatabase({ today: TODAY });

async function readSettings(): Promise<SettingsSuccess> {
  return (await GET(apiRequest("GET", "/api/settings"))).json();
}

function saveText(body: unknown) {
  return PUT(jsonRequest("PUT", "/api/settings/disliked-ingredients", body));
}

describe("B2-12 1번: 데이터 반영 직후의 문장", () => {
  it("앱용 API로 설정을 읽으면 싫어하는 재료 문장이 SPEC 3장 문장의 취향 부분과 글자 그대로 같다", async () => {
    expect(await readSettings()).toEqual({
      ok: true,
      view: {
        ...V1_DEFAULTS,
        dislikedIngredients: SPEC_SENTENCE,
        dailyCarbG: 150,
        dailyFatG: 50,
        ratingReminders: RATING_REMINDER_DEFAULTS,
      },
    });
  });

  it("SPEC.md 3장의 줄에서 앱 동작 설명을 뺀 문장이다 (SPEC을 고치면 이 테스트가 알린다)", async () => {
    const { readFileSync } = await import("node:fs");
    const line = readFileSync("SPEC.md", "utf8")
      .split("\n")
      .find((text) => text.startsWith("싫어하는 재료: "));

    expect(
      line
        ?.slice("싫어하는 재료: ".length)
        .replace(" 풀에 새 레시피를 추가할 때 이 조건을 지킨다.", "")
        .replace(" 앱이 막지는 않고, 레시피 폼에 안내 문구만 둔다.", ""),
    ).toBe(SPEC_SENTENCE);
  });
});

describe("B2-12 2번: 문장을 바꿔 저장한다", () => {
  it('"오이, 가지"로 저장하고 읽으면 "오이, 가지"가 온다', async () => {
    const response = await saveText({ text: "오이, 가지" });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      ok: true,
      dislikedIngredients: "오이, 가지",
    });
    expect((await readSettings()).view.dislikedIngredients).toBe("오이, 가지");
  });

  it("빈 문장도 저장된다", async () => {
    expect(await (await saveText({ text: "" })).json()).toEqual({
      ok: true,
      dislikedIngredients: "",
    });
    expect((await readSettings()).view.dislikedIngredients).toBe("");
  });

  it("앞뒤 공백은 떼고 저장한다", async () => {
    await saveText({ text: "  오이, 가지\n" });

    expect((await readSettings()).view.dislikedIngredients).toBe("오이, 가지");
  });

  it("500자는 저장되고, 501자는 저장되지 않고 거절 사유 too_long이 온다 (길이 상한, docs/api-v2.md 5.4)", async () => {
    const max = "가".repeat(500);
    expect(await (await saveText({ text: max })).json()).toEqual({
      ok: true,
      dislikedIngredients: max,
    });

    const response = await saveText({ text: "가".repeat(501) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "text", code: "too_long" }],
    });
    expect((await readSettings()).view.dislikedIngredients).toBe(max);
  });

  describe("5번 (구현 뒤 추가된 조건, 경계)", () => {
    const FIVE_HUNDRED = "가".repeat(500);

    it("앞뒤 공백을 뗀 뒤 500자면 저장되고(공백 포함 504자), 501자면 too_long이다", async () => {
      expect(
        await (await saveText({ text: `  ${FIVE_HUNDRED}\n\t` })).json(),
      ).toEqual({ ok: true, dislikedIngredients: FIVE_HUNDRED });

      expect(
        await (await saveText({ text: ` ${FIVE_HUNDRED}나 ` })).json(),
      ).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [{ field: "text", code: "too_long" }],
      });
      expect((await readSettings()).view.dislikedIngredients).toBe(
        FIVE_HUNDRED,
      );
    });

    it("이모지가 섞인 500자(이모지를 한 글자로 셈)는 DB 검사까지 통과해 그대로 저장된다. 501자는 too_long", async () => {
      // 🥒(4바이트, UTF-16 두 칸)와 한글을 섞은 500글자. DB의 char_length와 서버의 글자 셈이 같아야 저장된다.
      const mixed = "오🥒".repeat(250);
      expect([...mixed]).toHaveLength(500);
      expect(mixed.length).toBe(750);

      expect(await (await saveText({ text: mixed })).json()).toEqual({
        ok: true,
        dislikedIngredients: mixed,
      });
      expect((await readSettings()).view.dislikedIngredients).toBe(mixed);

      expect(await (await saveText({ text: `${mixed}🥒` })).json()).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [{ field: "text", code: "too_long" }],
      });
    });

    it.each([["   "], ["\n\t  \n"], ["\u3000"]])(
      "공백만 있는 문장(%j)은 빈 문장으로 저장된다",
      async (text) => {
        expect(await (await saveText({ text })).json()).toEqual({
          ok: true,
          dislikedIngredients: "",
        });
        expect((await readSettings()).view.dislikedIngredients).toBe("");
      },
    );
  });

  it.each([[{}], [{ text: null }], [{ text: 3 }]])(
    "문장이 글자가 아니면(%j) 거절 사유 not_text가 오고 저장되지 않는다",
    async (body) => {
      expect(await (await saveText(body)).json()).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [{ field: "text", code: "not_text" }],
      });
      expect((await readSettings()).view.dislikedIngredients).toBe(
        SPEC_SENTENCE,
      );
    },
  );

  it("문장 저장은 v1 네 항목을 바꾸지 않는다", async () => {
    await saveText({ text: "오이, 가지" });

    expect((await readSettings()).view).toMatchObject(V1_DEFAULTS);
  });

  it("Content-Type이 JSON이 아니면 415다", async () => {
    const response = await PUT(
      new Request("http://localhost/api/settings/disliked-ingredients", {
        method: "PUT",
        body: JSON.stringify({ text: "오이" }),
        headers: withTestSession({ "Content-Type": "text/plain" }),
      }),
    );

    expect(response.status).toBe(415);
  });
});

describe("B2-12 3번: v1 설정 저장은 문장을 지우지 않는다", () => {
  it("웹 설정 화면의 저장(saveSettings, 서버 액션이 부르는 data/ 함수)으로 칼로리를 바꿔도 문장은 그대로다", async () => {
    await saveText({ text: "오이, 가지" });

    const saved = await saveSettings(
      test.userId,
      { ...V1_DEFAULTS, dailyKcal: 2000 },
      test.db,
    );

    expect(saved.ok).toBe(true);
    expect((await readSettings()).view).toEqual({
      ...V1_DEFAULTS,
      dailyKcal: 2000,
      dislikedIngredients: "오이, 가지",
      dailyCarbG: 150,
      dailyFatG: 50,
      ratingReminders: RATING_REMINDER_DEFAULTS,
    });
  });

  it("앱용 API의 v1 설정 저장(PUT /api/settings)도 문장을 지우지 않는다", async () => {
    await saveText({ text: "오이, 가지" });

    await PUT_SETTINGS(
      jsonRequest("PUT", "/api/settings", {
        ...V1_DEFAULTS,
        dailyKcal: 2000,
        dislikedIngredients: "",
      }),
    );

    expect((await readSettings()).view.dislikedIngredients).toBe("오이, 가지");
  });
});

describe("B2-12 4번: 문장은 식단 생성에 쓰이지 않는다 (v2 Q21, Q32 추천안)", () => {
  it("같은 입력·같은 난수 시드면 문장을 바꾸기 전과 뒤의 식단이 같다", async () => {
    const generate = async () => {
      await regenerateWeekPlan(test.userId, THIS_WEEK, test.db, {
        today: TODAY,
        seed: 42,
      });
      const view = await getWeekPlanView(test.userId, THIS_WEEK, test.db, {
        today: TODAY,
      });
      return view.plan?.days.map((day) =>
        day.meals.map((meal) => meal.recipe?.name ?? meal.kind),
      );
    };
    const before = await generate();

    // 시드 문장이 "제외한 대부분의 채소"라 문장을 해석한다면 결과가 달라질 만한 값으로 바꾼다
    await saveText({ text: "돼지고기, 소고기, 연어, 바나나" });
    const after = await generate();

    expect(before).toHaveLength(7);
    expect(after).toEqual(before);
  });
});

describe("B2-12 4번: 이미 저장된 식단", () => {
  it("문장을 바꿔도 이미 저장된 식단은 그대로다", async () => {
    const day = [
      "소고기 안심 + 밥",
      "셰이크 2스쿱 + 바나나",
      "연어 구이 + 밥",
    ] as const;
    const days: WeekDays = {
      mon: day,
      tue: day,
      wed: day,
      thu: day,
      fri: day,
      sat: day,
      sun: ["cheat", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    };
    await test.insertWeekPlan({ weekStart: THIS_WEEK, days });
    const before = await getWeekPlanView(test.userId, THIS_WEEK, test.db, {
      today: TODAY,
    });

    await saveText({ text: "연어" });

    expect(
      await getWeekPlanView(test.userId, THIS_WEEK, test.db, { today: TODAY }),
    ).toEqual(before);
  });
});

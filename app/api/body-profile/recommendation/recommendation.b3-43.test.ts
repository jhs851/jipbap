import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSundayDraft } from "../../../../data/sunday-draft.ts";
import {
  countBodyRows,
  insertBodyInfo,
} from "../../../../data/testing/body-rows.ts";
import {
  type RouteTestUser,
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import { BODY_RECOMMENDATION_DISCLAIMER } from "../../../../domain/body-recommendation.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../../_shared/testing/route-request.ts";

// B3-43 공식 추천·다시 계산 API (docs/api-v3.md 8.5·8.6·8.13). 숫자는 묶음 나 머리의 "계산 예"(docs/tickets-v3.md)와 같다.
// 계산식 자체의 경계는 domain/daily-standard.b3-42.test.ts. 여기서는 저장된 몸 정보·지금 몸무게·오늘을 읽어 그 함수에 넘기는 일,
// 저장(하루 기준), 거절 사유, 두 사용자, AI가 불리지 않음을 본다. 버전 모듈은 B3-41 주소 테스트처럼 바꿔 끼운다.

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const versions = vi.hoisted(() => ({ storage: ["v1"] as string[] }));
vi.mock("../../../../domain/body-consent-versions.ts", () => ({
  BODY_STORAGE_CONSENT_VERSIONS: versions.storage,
  BODY_AI_CONSENT_VERSIONS: ["v1"],
  BODY_CONSENT_E2E_VERSION: "e2e-test",
  BODY_STORAGE_CONSENT_VERSION: "v1",
  BODY_AI_CONSENT_VERSION: "v1",
}));

// AI 서비스가 불리지 않는지 본다 (B3-43 8번). 이 주소들이 Claude 클라이언트를 만들면 이 함수가 불린다
const claude = vi.hoisted(() => ({ getClaudeClient: vi.fn() }));
vi.mock("../../../../data/ai/claude.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getClaudeClient: claude.getClaudeClient,
}));

const recommendationRoute = await import("./route.ts");
const applyRoute = await import("./apply/route.ts");
const profileRoute = await import("../route.ts");
const recordRoute = await import("../../weight-records/[date]/route.ts");
const storageRoute = await import("../../me/body-storage-consent/route.ts");
const settingsRoute = await import("../../settings/route.ts");
const meRoute = await import("../../me/route.ts");
const planRoute = await import("../../weeks/[weekStart]/plan/route.ts");

const TODAY = "2026-12-07"; // 월
const NEXT_WEEK = "2026-12-14";
const test = setUpRouteTestDatabase({ today: TODAY });

type Call = { user?: RouteTestUser; today?: string };
const headersOf = ({ user, today }: Call = {}): Record<string, string> => ({
  ...(user === undefined ? {} : { cookie: user.cookie }),
  ...(today === undefined ? {} : { "X-E2E-Today": today }),
});

/** 계산 예 가: 남, 1991년, 175 cm, 75.0 kg, 앉아서 지냄, 근력 운동 함, 감량 5 kg / 13주 */
const EXAMPLE_GA = {
  birthYear: 1991,
  sex: "male",
  heightCm: 175,
  weightKg: 75,
  activity: "sedentary",
  strengthTraining: true,
  goalKind: "lose",
  goalAmountKg: 5,
  goalWeeks: 13,
};

const agree = (call?: Call) =>
  storageRoute.POST(
    jsonRequest(
      "POST",
      "/api/me/body-storage-consent",
      { version: "v1" },
      headersOf(call),
    ),
  );
const putProfile = async (body: unknown, call?: Call) => {
  const response = await profileRoute.PUT(
    jsonRequest("PUT", "/api/body-profile", body, headersOf(call)),
  );
  expect(await response.json()).toEqual({ ok: true });
};
const putRecord = async (date: string, weightKg: number, call?: Call) => {
  const response = await recordRoute.PUT(
    jsonRequest(
      "PUT",
      `/api/weight-records/${date}`,
      { weightKg },
      headersOf(call),
    ),
    routeParams({ date }),
  );
  expect(await response.json()).toEqual({ ok: true });
};
const deleteRecord = (date: string) =>
  recordRoute.DELETE(
    apiRequest("DELETE", `/api/weight-records/${date}`),
    routeParams({ date }),
  );
const recommend = async (call?: Call) => {
  const response = await recommendationRoute.GET(
    apiRequest("GET", "/api/body-profile/recommendation", headersOf(call)),
  );
  expect(response.status).toBe(200);
  return response.json();
};
const applyRaw = (body: unknown, call?: Call) =>
  applyRoute.POST(
    jsonRequest(
      "POST",
      "/api/body-profile/recommendation/apply",
      body,
      headersOf(call),
    ),
  );
const apply = async (body: unknown, call?: Call) => {
  const response = await applyRaw(body, call);
  expect(response.status).toBe(200);
  return response.json();
};
const standardOf = async (call?: Call) => {
  const { view } = await (
    await settingsRoute.GET(apiRequest("GET", "/api/settings", headersOf(call)))
  ).json();
  return {
    dailyKcal: view.dailyKcal,
    dailyProteinG: view.dailyProteinG,
    cheatWeekday: view.cheatWeekday,
    cheatSlot: view.cheatSlot,
  };
};

/** 시드의 설정 기본값과 다른 값으로 하루 기준을 둔다 (저장으로 바뀌었는지 알아보게). */
async function setStandard(dailyKcal: number, dailyProteinG: number) {
  const response = await settingsRoute.PUT(
    jsonRequest("PUT", "/api/settings", {
      dailyKcal,
      dailyProteinG,
      cheatWeekday: "sat",
      cheatSlot: "dinner",
    }),
  );
  expect((await response.json()).ok).toBe(true);
}

const GA_VIEW = {
  kcal: 2140,
  proteinG: 150,
  bmr: { kcal: 1673.75, source: "calculated" },
  warnings: [],
  savable: true,
  remeasureBmr: false,
  goalReached: false,
  currentWeight: { date: TODAY, weightKg: 75, source: "manual" },
  staleWeight: null,
  disclaimer: BODY_RECOMMENDATION_DISCLAIMER,
};

let other: RouteTestUser;

beforeEach(async () => {
  versions.storage.splice(0, versions.storage.length, "v1");
  claude.getClaudeClient.mockReset();
  claude.getClaudeClient.mockImplementation(() => {
    throw new Error("B3-43 주소가 AI를 불렀다");
  });
  other = await test.signUpApprovedUser("recommendation-other@example.com");
  await setStandard(1800, 120);
});

describe("B3-43 1번: 저장된 몸 정보로 추천, 아무것도 저장하지 않는다", () => {
  it("계산 예 가 → 2,140 kcal·150 g, 쓴 기초대사량 계산값, 의학 조언 문구", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    const before = {
      standard: await standardOf(),
      rows: await countBodyRows(test.db, test.userId),
    };
    expect(await recommend()).toEqual({ ok: true, view: GA_VIEW });
    expect({
      standard: await standardOf(),
      rows: await countBodyRows(test.db, test.userId),
    }).toEqual(before);
  });

  it("계산 예 차 → 넣은 기초대사량 1,450으로 2,220 kcal·55 g, 출처 entered", async () => {
    await agree();
    await putProfile({
      birthYear: 1996,
      sex: "female",
      heightCm: 160,
      weightKg: 60,
      bmrKcal: 1450,
      bmrMeasuredOn: "2026-12-01",
      activity: "sedentary",
      strengthTraining: false,
      goalKind: "maintain",
    });
    const { view } = await recommend();
    expect(view).toMatchObject({
      kcal: 2220,
      proteinG: 55,
      bmr: { kcal: 1450, source: "entered" },
      warnings: [],
      savable: true,
      remeasureBmr: false,
      goalReached: false,
    });
  });

  it("계산 예 타: 넣은 날 몸무게 60.0에서 65.0이면 권함 없음, 65.1이면 다시 재기 권함", async () => {
    await agree();
    await putProfile({
      birthYear: 1996,
      weightKg: 60,
      bmrKcal: 1450,
      bmrMeasuredOn: "2026-12-01",
      activity: "sedentary",
      strengthTraining: false,
      goalKind: "maintain",
    });
    await putRecord(TODAY, 65);
    expect((await recommend()).view.remeasureBmr).toBe(false);
    await putRecord(TODAY, 65.1);
    expect((await recommend()).view.remeasureBmr).toBe(true);
  });
});

describe("B3-43 2·4번: 추천 저장은 하루 기준을 바꾸고 식단은 그대로", () => {
  it("계산 예 가 저장 → 하루 기준 2,140·150, 치팅 칸 그대로, 이번 주·다음 주 식단 칸 그대로", async () => {
    const days: WeekDays = {
      mon: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
      tue: ["eat_out", "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
      wed: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
      thu: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
      fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 바나나", "소고기 등심 + 밥"],
      sat: [
        "오징어볶음 + 밥",
        "셰이크 2스쿱 + 바나나",
        "닭가슴살 스테이크 + 밥",
      ],
      sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
    };
    await test.insertWeekPlan({ weekStart: TODAY, days });
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days });
    const mealsOf = async (week: string) => {
      const { view } = await (
        await planRoute.GET(
          apiRequest("GET", `/api/weeks/${week}/plan`),
          routeParams({ weekStart: week }),
        )
      ).json();
      // 칸(종류·레시피)과 하루 합계. 판정·교체 후보는 설정의 지금 기준으로 다시 계산되는 값이라 보지 않는다 (Q11)
      return view.plan.days.map(
        (day: {
          meals: { kind: string; recipe: { id: number } | null }[];
          verdict: { kcal: number; proteinG: number };
        }) => [
          day.meals.map((meal) => [meal.kind, meal.recipe?.id ?? null]),
          day.verdict.kcal,
          day.verdict.proteinG,
        ],
      );
    };
    const mealsBefore = [await mealsOf(TODAY), await mealsOf(NEXT_WEEK)];

    await agree();
    await putProfile(EXAMPLE_GA);
    expect(await apply({ kcal: 2140, proteinG: 150 })).toEqual({ ok: true });
    expect(await standardOf()).toEqual({
      dailyKcal: 2140,
      dailyProteinG: 150,
      cheatWeekday: "sat",
      cheatSlot: "dinner",
    });
    expect([await mealsOf(TODAY), await mealsOf(NEXT_WEEK)]).toEqual(
      mealsBefore,
    );
  });

  it("계산 예 마(경고 둘) → 저장된다 (막지 않음)", async () => {
    await agree();
    await putProfile({ ...EXAMPLE_GA, goalWeeks: 4 });
    const { view } = await recommend();
    expect(view).toMatchObject({
      kcal: 1190,
      proteinG: 150,
      warnings: ["weekly_loss_over_1kg", "below_bmr"],
      savable: true,
    });
    expect(await apply({ kcal: 1190, proteinG: 150 })).toEqual({ ok: true });
    expect(await standardOf()).toMatchObject({
      dailyKcal: 1190,
      dailyProteinG: 150,
    });
  });

  it("보낸 값이 지금 계산과 다르면 recommendation_changed + 새 추천, 저장하지 않음", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    // 화면이 2,140·150을 보인 뒤 다른 기기에서 오늘 몸무게를 74.0으로 고침
    await putRecord(TODAY, 74);
    const result = await apply({ kcal: 2140, proteinG: 150 });
    expect(result).toMatchObject({
      ok: false,
      reason: "recommendation_changed",
      view: { proteinG: 148, currentWeight: { weightKg: 74 } },
    });
    expect(result.view).toEqual((await recommend()).view);
    expect(await standardOf()).toMatchObject({
      dailyKcal: 1800,
      dailyProteinG: 120,
    });
  });

  it("본문 모양이 틀리면 400 invalid_input", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    for (const body of [
      {},
      { kcal: 2140 },
      { kcal: "2140", proteinG: 150 },
      { kcal: 2140.5, proteinG: 150 },
      { kcal: 2140, proteinG: null },
      [2140, 150],
    ]) {
      const response = await applyRaw(body);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "invalid_input",
      });
    }
    expect((await standardOf()).dailyKcal).toBe(1800);
  });
});

describe("B3-43 3번: 저장 불가와 나이 밖", () => {
  it("계산 예 사(5 kg / 2주) → 저장 불가, 저장을 부르면 recommendation_out_of_range이고 하루 기준 그대로", async () => {
    await agree();
    await putProfile({ ...EXAMPLE_GA, goalWeeks: 2 });
    const { view } = await recommend();
    expect(view).toMatchObject({ kcal: -190, proteinG: 150, savable: false });
    expect(await apply({ kcal: -190, proteinG: 150 })).toEqual({
      ok: false,
      reason: "recommendation_out_of_range",
    });
    expect(await standardOf()).toMatchObject({
      dailyKcal: 1800,
      dailyProteinG: 120,
    });
  });

  it("계산 예 아(5,160 kcal) → 저장 불가", async () => {
    await agree();
    await putProfile({
      birthYear: 2006,
      sex: "male",
      heightCm: 190,
      weightKg: 120,
      activity: "very_active",
      strengthTraining: true,
      goalKind: "maintain",
    });
    const { view } = await recommend();
    expect(view).toMatchObject({ kcal: 5160, proteinG: 192, savable: false });
    expect(await apply({ kcal: 5160, proteinG: 192 })).toEqual({
      ok: false,
      reason: "recommendation_out_of_range",
    });
    expect((await standardOf()).dailyKcal).toBe(1800);
  });

  it("계산 예 카: 2007·1948년생은 추천, 2008·1947년생은 age_out_of_range (넣은 기초대사량이어도)", async () => {
    await agree();
    for (const [birthYear, age] of [
      [2007, 19],
      [1948, 78],
    ]) {
      await putProfile({ ...EXAMPLE_GA, birthYear });
      expect((await recommend()).ok, `${birthYear}년생 ${age}세`).toBe(true);
    }
    for (const [birthYear, age] of [
      [2008, 18],
      [1947, 79],
    ]) {
      await putProfile({ ...EXAMPLE_GA, birthYear });
      const rejected = { ok: false, reason: "age_out_of_range", age };
      expect(await recommend()).toEqual(rejected);
      expect(await apply({ kcal: 2140, proteinG: 150 })).toEqual(rejected);
      await putProfile({
        ...EXAMPLE_GA,
        birthYear,
        bmrKcal: 1600,
        bmrMeasuredOn: TODAY,
      });
      expect(await recommend()).toEqual(rejected);
    }
    expect((await standardOf()).dailyKcal).toBe(1800);
  });
});

describe("B3-43 5번: 다시 계산은 지금 몸무게로, 오래된 몸무게면 날짜와 함께 (계산은 됨)", () => {
  it("오늘 2026-12-21: 지금 몸무게 12-07(14일 전)은 오래됨 없음, 12-06(15일 전)은 오래됨", async () => {
    await agree({ today: "2026-12-06" });
    await putProfile(EXAMPLE_GA, { today: "2026-12-06" });
    const stale = await recommend({ today: "2026-12-21" });
    expect(stale.ok).toBe(true);
    expect(stale.view.staleWeight).toEqual({ since: "2026-12-06" });
    expect(stale.view.currentWeight.date).toBe("2026-12-06");
    expect(stale.view.kcal).toBeGreaterThan(0);

    await putRecord("2026-12-07", 75, { today: "2026-12-21" });
    const fresh = await recommend({ today: "2026-12-21" });
    expect(fresh.view.staleWeight).toBeNull();
    expect(fresh.view.currentWeight.date).toBe("2026-12-07");
  });

  it("오래돼도 저장은 된다 (권함만, 막지 않음)", async () => {
    await agree({ today: "2026-12-06" });
    await putProfile(EXAMPLE_GA, { today: "2026-12-06" });
    const { view } = await recommend({ today: "2026-12-21" });
    expect(view.staleWeight).not.toBeNull();
    expect(
      await apply(
        { kcal: view.kcal, proteinG: view.proteinG },
        { today: "2026-12-21" },
      ),
    ).toEqual({ ok: true });
  });
});

describe("B3-43 6번 (Q-T3-6 A): 남은 양 ÷ 남은 날, 목표 끝이면 유지로 계산하고 goalReached", () => {
  it("계산 예 파: 2027-01-04 지금 몸무게 73.0 → 2,160 kcal·146 g", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    await putRecord("2027-01-04", 73, { today: "2027-01-04" });
    const { view } = await recommend({ today: "2027-01-04" });
    expect(view).toMatchObject({
      kcal: 2160,
      proteinG: 146,
      bmr: { kcal: 1648.75, source: "calculated" },
      warnings: [],
      goalReached: false,
      currentWeight: { date: "2027-01-04", weightKg: 73 },
    });
    expect(
      await apply({ kcal: 2160, proteinG: 146 }, { today: "2027-01-04" }),
    ).toEqual({ ok: true });
  });

  it("목표 몸무게 70.0에 닿음 → 유지로 계산(단백질도 유지 기준 1.6), goalReached", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    await putRecord("2027-01-05", 70, { today: "2027-01-05" });
    // 36세, 70 kg: 기초대사량 1,618.75 × 1.53 = 2,476.69 → 2,480, 단백질 1.6 × 70 = 112
    expect((await recommend({ today: "2027-01-05" })).view).toMatchObject({
      kcal: 2480,
      proteinG: 112,
      warnings: [],
      goalReached: true,
    });
  });

  it("목표 날짜(2027-03-08) 당일 → 유지로 계산, goalReached. 하루 전은 아님", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    await putRecord("2027-03-07", 73, { today: "2027-03-07" });
    expect((await recommend({ today: "2027-03-07" })).view.goalReached).toBe(
      false,
    );
    // 36세, 73 kg 유지: 1,648.75 × 1.53 = 2,522.59 → 2,520, 1.6 × 73 = 116.8 → 117
    expect((await recommend({ today: "2027-03-08" })).view).toMatchObject({
      kcal: 2520,
      proteinG: 117,
      warnings: [],
      goalReached: true,
    });
  });
});

describe("B3-43 7번: 건강 앱 출처의 지금 몸무게도 화면 계산에 쓴다", () => {
  it("지금 몸무게가 건강 앱 73.6 kg → 그 값으로 계산, currentWeight.source health", async () => {
    await agree();
    // 1991년생 남, 키 175.3, 감량 목표 70.0 / 2027-03-08, 12-05 직접 75.4, 12-07 건강 앱 73.6
    await insertBodyInfo(test.db, test.userId, { latest: "health" });
    const { view } = await recommend();
    // 기초대사량 736 + 1,095.625 − 175 + 5 = 1,661.625, × 1.53 − 3.6 × 7,700 ÷ 91 = 2,237.67 → 2,240, 2.0 × 73.6 = 147.2 → 147
    expect(view).toMatchObject({
      kcal: 2240,
      proteinG: 147,
      bmr: { kcal: 1661.625, source: "calculated" },
      currentWeight: { date: TODAY, weightKg: 73.6, source: "health" },
    });
    expect(await apply({ kcal: 2240, proteinG: 147 })).toEqual({ ok: true });
  });
});

describe("B3-43 8번: AI가 꺼진 사람도 되고 AI 서비스는 불리지 않는다", () => {
  it("AI 꺼짐·동의 없음에서 추천·다시 계산·저장·바뀜 거절", async () => {
    const me = await (await meRoute.GET(apiRequest("GET", "/api/me"))).json();
    expect(me.me.aiEnabled).toBe(false);
    await agree();
    await putProfile(EXAMPLE_GA);
    expect((await recommend()).ok).toBe(true);
    await putRecord("2027-01-04", 73, { today: "2027-01-04" });
    expect((await recommend({ today: "2027-01-04" })).view.kcal).toBe(2160);
    expect(
      (await apply({ kcal: 1, proteinG: 1 }, { today: "2027-01-04" })).reason,
    ).toBe("recommendation_changed");
    expect(
      await apply({ kcal: 2160, proteinG: 146 }, { today: "2027-01-04" }),
    ).toEqual({ ok: true });
    expect(claude.getClaudeClient).not.toHaveBeenCalled();
  });
});

describe("B3-43 9번 (322행): 먼저 다시 계산을 제안하는 값이 어디에도 없다", () => {
  /** 다시 계산을 제안하는 값의 흔적: 추천 view의 칸 이름과 계산 함수 결과의 칸 이름 */
  const SUGGESTION_KEYS =
    /recommend|recalc|goalReached|staleWeight|remeasure|savable|disclaimer/i;

  it("목표가 끝나고 몸무게가 오래된 사람의 /api/me·식단(위젯이 쓰는 값)·일요일 초안 결과에 없다", async () => {
    await agree({ today: "2026-12-06" });
    await putProfile(EXAMPLE_GA, { today: "2026-12-06" });
    const late = { today: "2027-03-13" }; // 토, 목표 날짜 지남, 몸무게 97일 전
    expect((await recommend(late)).view).toMatchObject({
      goalReached: true,
      staleWeight: { since: "2026-12-06" },
    });
    const standardBefore = await standardOf();

    const me = await (
      await meRoute.GET(apiRequest("GET", "/api/me", headersOf(late)))
    ).text();
    expect(me).not.toMatch(SUGGESTION_KEYS);

    const draft = await createSundayDraft(test.userId, {}, test.db, {
      today: "2027-03-14",
      seed: 1,
    });
    expect(draft).toMatchObject({ ok: true, created: true });
    expect(JSON.stringify(draft)).not.toMatch(SUGGESTION_KEYS);

    const plan = await (
      await planRoute.GET(
        apiRequest("GET", "/api/weeks/2027-03-15/plan", headersOf(late)),
        routeParams({ weekStart: "2027-03-15" }),
      )
    ).text();
    expect(JSON.parse(plan).view.plan).not.toBeNull();
    expect(plan).not.toMatch(SUGGESTION_KEYS);
    expect(await standardOf()).toEqual(standardBefore);
  });

  it("일요일 초안·예약 작업·/api/me·식단 주소의 코드는 추천·계산 모듈을 부르지 않는다", () => {
    const files = [
      "data/sunday-draft.ts",
      "app/api/cron/sunday-draft/route.ts",
      "app/api/cron/wake-db/route.ts",
      "data/me.ts",
      "app/api/me/route.ts",
      "data/week-plan.ts",
      "app/api/weeks/[weekStart]/plan/route.ts",
    ];
    for (const file of files) {
      const source = readFileSync(
        new URL(`../../../../${file}`, import.meta.url),
        "utf8",
      );
      expect(source, file).not.toMatch(
        /body-recommendation|daily-standard|body-profile/,
      );
    }
  });
});

describe("B3-43 10번: Y의 세션으로 X의 추천·저장", () => {
  it("Y는 X의 몸 정보로 계산하지 못하고, Y의 저장은 X의 하루 기준을 바꾸지 않는다", async () => {
    // X = 기본 계정, Y = other (승인 때처럼 설정·레시피를 넣어 둔다)
    await test.copyRecipesTo(other.userId, " (Y)");
    await agree();
    await putProfile(EXAMPLE_GA);
    const xStandard = await standardOf();

    const y = { user: other };
    expect(await recommend(y)).toEqual({
      ok: false,
      reason: "no_body_profile",
    });
    expect(await apply({ kcal: 2140, proteinG: 150 }, y)).toEqual({
      ok: false,
      reason: "no_body_profile",
    });

    // Y가 ①에 동의하고 자기 몸 정보(1985년 여, 160 cm, 60.0 kg, 활동적, 유지)를 넣음 → 2,170·55
    await agree(y);
    await putProfile(
      {
        birthYear: 1985,
        sex: "female",
        heightCm: 160,
        weightKg: 60,
        activity: "active",
        strengthTraining: false,
        goalKind: "maintain",
      },
      y,
    );
    expect((await recommend(y)).view).toMatchObject({
      kcal: 2170,
      proteinG: 55,
    });
    expect(await apply({ kcal: 2140, proteinG: 150 }, y)).toMatchObject({
      ok: false,
      reason: "recommendation_changed",
      view: { kcal: 2170, proteinG: 55 },
    });
    expect(await apply({ kcal: 2170, proteinG: 55 }, y)).toEqual({ ok: true });

    expect(await standardOf(y)).toMatchObject({
      dailyKcal: 2170,
      dailyProteinG: 55,
    });
    expect(await standardOf()).toEqual(xStandard);
    expect((await recommend()).view).toEqual(GA_VIEW);
  });
});

describe("B3-41 5번·①: 몸무게 없음, 몸 정보 없음, ① 거둠·다시 동의 전", () => {
  it("몸무게 기록을 모두 지우면 추천·저장이 no_current_weight (서버 오류 아님)", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    await deleteRecord(TODAY);
    const rejected = { ok: false, reason: "no_current_weight" };
    expect(await recommend()).toEqual(rejected);
    expect(await apply({ kcal: 2140, proteinG: 150 })).toEqual(rejected);
    expect((await standardOf()).dailyKcal).toBe(1800);
  });

  it("① 없음·① 거둠이면 no_body_profile", async () => {
    const rejected = { ok: false, reason: "no_body_profile" };
    expect(await recommend()).toEqual(rejected);
    await agree();
    expect(await recommend()).toEqual(rejected);
    await putProfile(EXAMPLE_GA);
    await storageRoute.DELETE(
      apiRequest("DELETE", "/api/me/body-storage-consent"),
    );
    expect(await recommend()).toEqual(rejected);
    expect(await apply({ kcal: 2140, proteinG: 150 })).toEqual(rejected);
  });

  it("① 다시 동의 전(버전이 받는 목록 밖)이면 저장된 몸 정보로 계산·저장한다 (몸 정보 읽기와 같은 규칙)", async () => {
    await agree();
    await putProfile(EXAMPLE_GA);
    versions.storage.splice(0, versions.storage.length, "v2");
    expect(await recommend()).toEqual({ ok: true, view: GA_VIEW });
    expect(await apply({ kcal: 2140, proteinG: 150 })).toEqual({ ok: true });
  });
});

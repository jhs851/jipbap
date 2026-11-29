import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { saveSettings } from "../../../../../data/settings.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../../../../../data/testing/seeded-database.ts";
import {
  getWeekPlanView,
  regenerateWeekPlan,
} from "../../../../../data/week-plan.ts";
// biome-ignore-start lint/style/noRestrictedImports: 테스트의 시작 상태(메뉴 이름으로 적은 한 주)를 넣는 준비물이다. 화면 코드는 db/를 쓰지 않는다.
import {
  type DaySpec,
  insertWeekPlan,
} from "../../../../../db/testing/insert-week-plan.ts";
// biome-ignore-end lint/style/noRestrictedImports: 위와 같다
import type { WeekPlanSuccess } from "../../../../../domain/api-responses.ts";
import type { Weekday } from "../../../../../domain/settings.ts";

// B2-02 앱용 API: 한 주 식단 읽기. 실제 route.ts의 GET을 부른다 (서버를 띄우지 않는다, docs/api-v2.md 7.1).
// 앱의 DB(getDb)만 메모리 DB(PGlite, 마이그레이션 + 시드)로 바꿔 끼운다. 오늘은 E2E와 같은 방법(E2E_TODAY)으로 고정한다.
// 날짜와 기대값은 docs/tickets-v2.md B2-02에서 옮겨 적었다. 오늘은 2026-12-02(수)다.

const app = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("../../../../../db/client.ts", () => ({
  getDb: () => {
    if (app.db === undefined) throw new Error("DB에 닿지 못했다 (테스트)");
    return app.db;
  },
}));

const { GET } = await import("./route.ts");

const TODAY = "2026-12-02";
const LAST_WEEK = "2026-11-23";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";

const ANSIM = "소고기 안심 + 밥";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const MOKSAL = "돼지 목살 구이 + 밥";

/**
 * 월요일은 티켓 1번의 세 끼 (저녁 목살은 저녁 레시피라 695 kcal / 58 g).
 * 화요일 점심 외식, 수요일 저녁 스킵, 일요일 점심 치팅(설정 기본값).
 */
const DAYS: Record<Weekday, DaySpec> = {
  mon: [ANSIM, BANANA_2, MOKSAL],
  tue: ["eat_out", "셰이크 2스쿱 + 사과", "닭가슴살 스테이크 + 밥"],
  wed: ["오징어볶음 + 밥", BANANA_2, "skip"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
  sat: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

let test: Awaited<ReturnType<typeof createSeededDatabase>>;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
  app.db = test.db;
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("VERCEL_URL", undefined);
  vi.stubEnv("E2E_TODAY", TODAY);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await test.close();
});

function request(
  weekStart: string,
  headers: Record<string, string> = {},
): [Request, { params: Promise<{ weekStart: string }> }] {
  return [
    new Request(`http://localhost/api/weeks/${weekStart}/plan`, { headers }),
    { params: Promise.resolve({ weekStart }) },
  ];
}

/** 200이고 저장 금지인 성공 본문을 읽는다. */
async function read(
  weekStart: string,
  headers: Record<string, string> = {},
): Promise<WeekPlanSuccess> {
  const response = await GET(...request(weekStart, headers));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const body: WeekPlanSuccess = await response.json();
  expect(body.ok).toBe(true);
  return body;
}

function daysOf(body: WeekPlanSuccess) {
  if (body.view.plan === null) throw new Error("식단이 있어야 한다");
  return body.view.plan.days;
}

/** 웹 식단 화면(app/(plan)/week-plan.tsx)이 같은 주에 받는 값. JSON을 거친 모양으로 맞춘다. */
async function webView(weekStart: string, today = TODAY) {
  return JSON.parse(
    JSON.stringify(await getWeekPlanView(weekStart, test.db, { today })),
  );
}

describe("B2-02 1번: 월요일 안심·2스쿱 바나나·목살", () => {
  it("월요일 합계 1,685 kcal / 161 g, 상태 기준 충족(met)이 온다", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });

    const monday = daysOf(await read(THIS_WEEK))[0];

    expect(monday.date).toBe(THIS_WEEK);
    expect(monday.verdict).toEqual({
      kcal: 1685,
      proteinG: 161,
      status: "met",
      reasons: [],
    });
  });

  it("view 전체가 웹 식단 화면이 같은 주에 받는 값(getWeekPlanView)과 같다", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });

    const body = await read(THIS_WEEK);

    expect(body).toEqual({ ok: true, view: await webView(THIS_WEEK) });
  });
});

describe("B2-02 2번: 21칸의 kind, 레시피 칸의 값, 7일 상태, 주 상태, 과거 주 여부", () => {
  it("21칸 각각의 kind와 레시피 칸의 메뉴 이름·칼로리·단백질이 온다", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });

    const days = daysOf(await read(THIS_WEEK));
    const cells = days.flatMap((day) => day.meals);

    expect(cells).toHaveLength(21);
    expect(
      cells.map((meal) =>
        meal.kind === "recipe" ? meal.recipe.name : meal.kind,
      ),
    ).toEqual(Object.values(DAYS).flat());
    expect(days[0].meals.map((meal) => meal.recipe)).toEqual([
      { id: expect.any(Number), name: ANSIM, kcal: 650, proteinG: 53 },
      { id: expect.any(Number), name: BANANA_2, kcal: 340, proteinG: 50 },
      { id: expect.any(Number), name: MOKSAL, kcal: 695, proteinG: 58 },
    ]);
    // 레시피가 아닌 칸은 recipe가 null이다
    expect(days[1].meals[0]).toMatchObject({ kind: "eat_out", recipe: null });
    expect(days[2].meals[2]).toMatchObject({ kind: "skip", recipe: null });
    expect(days[6].meals[0]).toMatchObject({
      kind: "cheat",
      recipe: null,
      locked: "cheat_cell",
    });
  });

  it("7일의 상태가 온다: 외식·스킵·치팅이 있는 날은 판정 제외(excluded)", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });

    const days = daysOf(await read(THIS_WEEK));

    expect(days.map((day) => [day.weekday, day.verdict.status])).toEqual([
      ["mon", "met"],
      ["tue", "excluded"],
      ["wed", "excluded"],
      ["thu", expect.stringMatching(/^(met|missed)$/)],
      ["fri", expect.stringMatching(/^(met|missed)$/)],
      ["sat", expect.stringMatching(/^(met|missed)$/)],
      ["sun", "excluded"],
    ]);
  });

  it.each([
    ["draft", undefined],
    ["confirmed", "confirmed"],
  ] as const)("주 상태 %s가 온다", async (expected, status) => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, status, days: DAYS });

    expect((await read(THIS_WEEK)).view.plan?.status).toBe(expected);
  });

  it.each([
    [LAST_WEEK, "past", -1],
    [THIS_WEEK, "current", 0],
    [NEXT_WEEK, "future", 1],
  ])(
    "%s 주는 period %s, weeksFromToday %i다",
    async (weekStart, period, weeks) => {
      await insertWeekPlan(test.db, { weekStart, days: DAYS });

      const { view } = await read(weekStart);

      expect(view.period).toBe(period);
      expect(view.weeksFromToday).toBe(weeks);
    },
  );

  it("과거 주의 칸은 모두 past_week로 잠기고 교체 후보가 없다 (보기 전용)", async () => {
    await insertWeekPlan(test.db, { weekStart: LAST_WEEK, days: DAYS });

    const cells = daysOf(await read(LAST_WEEK)).flatMap((day) => day.meals);

    expect(cells.every((meal) => meal.locked === "past_week")).toBe(true);
    expect(
      cells.every(
        (meal) => meal.kind !== "recipe" || meal.swapCandidates.length === 0,
      ),
    ).toBe(true);
  });

  it("오늘은 앱용 API의 오늘이다: 머리글 X-E2E-Today로 날짜를 넘기면 이번 주가 과거 주가 된다 (B2-01 4번)", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });

    const { view } = await read(THIS_WEEK, { "X-E2E-Today": "2026-12-08" });

    expect(view.today).toBe("2026-12-08");
    expect(view.period).toBe("past");
    expect(view).toEqual(await webView(THIS_WEEK, "2026-12-08"));
  });
});

describe("B2-02 3번: 식단이 없는 주", () => {
  it("오류가 아니라 200이고 view.plan이 null이다", async () => {
    const { view } = await read(NEXT_WEEK);

    expect(view).toEqual({
      weekStart: NEXT_WEEK,
      today: TODAY,
      period: "future",
      weeksFromToday: 1,
      standard: { dailyKcal: 1800, dailyProteinG: 165 },
      plan: null,
    });
  });
});

describe("B2-02 4번: 기준을 못 맞춘 날", () => {
  it("기준 단백질 200 g으로 새로 짠 주는 월~토가 기준 벗어남(missed)이고 사유에 단백질 부족(protein_low)이 온다", async () => {
    await saveSettings(
      {
        dailyKcal: 1800,
        dailyProteinG: 200,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      },
      test.db,
    );
    expect(
      await regenerateWeekPlan(THIS_WEEK, test.db, { today: TODAY, seed: 1 }),
    ).toEqual({ ok: true, missedDayCount: 6 });

    const body = await read(THIS_WEEK);
    const days = daysOf(body);

    expect(body.view.standard).toEqual({ dailyKcal: 1800, dailyProteinG: 200 });
    for (const day of days.slice(0, 6)) {
      expect(day.verdict.status, day.date).toBe("missed");
      expect(day.verdict.reasons, day.date).toContain("protein_low");
    }
    expect(days[6].verdict).toMatchObject({ status: "excluded", reasons: [] });
    expect(body.view).toEqual(await webView(THIS_WEEK));
  });
});

describe("주 값의 모양이 틀림 (B2-01 3번, docs/api-v2.md 2.3)", () => {
  it.each([
    ["abc"],
    ["2026-12-01"], // 화요일
    ["2026-02-30"], // 없는 날짜
    ["2026-11-30T00:00"],
  ])("%s는 서버 오류가 아니라 400 invalid_input이다", async (weekStart) => {
    const response = await GET(...request(weekStart));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("예상 못 한 오류 (docs/api-v2.md 2.2)", () => {
  it("DB에 닿지 못하면 500 unexpected다", async () => {
    app.db = undefined;
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET(...request(THIS_WEEK));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false, reason: "unexpected" });
  });
});

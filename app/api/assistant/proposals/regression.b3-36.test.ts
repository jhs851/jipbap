import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import { BUNDLE_GA_CHAT_FEATURE } from "../../../../domain/assistant-action.ts";
import type { RecipeDraftModelOutput } from "../../../../domain/recipe-draft.ts";
import { jsonRequest } from "../../_shared/testing/route-request.ts";

/*
 * B3-36 v2·v3 대화 흐름 회귀 기준 (가짜 AI). 목록과 쓰는 법: docs/api-v3.md 9장.
 *
 * 이 파일은 묶음 나 되묻기(B3-38) **전의 main 동작을 고정**한다. 길마다 실제 route.ts(문장 → 할 일 목록, 적용)를 부르고
 * (1) 응답 모양 (2) 할 일 목록 (3) 적용 뒤 DB를 이름 기준으로 적어 스냅숏(__snapshots__/regression.b3-36.test.ts.snap)과 비교한다.
 * - 스냅숏은 B3-38·B3-44 뒤에도 **하나도 바꾸지 않고** 통과해야 한다 (B3-36 2번). `-u`로 고치지 않는다.
 *   바꿔야 하면 그 이유를 보고에 적고 리더십이 받은 뒤에 고친다.
 * - 실제 Claude는 부르지 않는다: 대화 AI(askClaudeAssistant)와 레시피 초안 AI(askClaudeRecipeDraft)를 가짜로 바꾼다.
 * - 새로 짜기 시드는 4242로 고정한다(newRegenerateSeed). 레시피·재료 번호는 테스트마다 바뀌므로 스냅숏에는 "<id>"로 적는다.
 */

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const askRecipeModel = vi.hoisted(() => vi.fn());
vi.mock(
  "../../../../data/ai/recipe-draft-model.ts",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    askClaudeRecipeDraft: askRecipeModel,
  }),
);

vi.mock("../../../../data/assistant/actions.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  newRegenerateSeed: () => 4242,
}));

const { POST: proposeRoute } = await import("./route.ts");
const { POST: applyRoute } = await import("./apply/route.ts");

const TODAY = "2026-12-06"; // 일요일. 이번 주 2026-11-30, 다음 주 2026-12-07
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const STEW = "두부 김치찌개 + 밥";

const DAYS: WeekDays = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: [STEW, "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  fri: [STEW, "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

/** 외식 칸이 있는 주 (해제 길). */
const DAYS_WITH_OUT: WeekDays = {
  ...DAYS,
  thu: ["eat_out", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

beforeEach(async () => {
  askModel.mockReset();
  askRecipeModel.mockReset();
  await test.enableAi();
});

// ── 가짜 AI ─────────────────────────────────────────────────────────────

type Call = { name: string; input: Record<string, unknown> };

/** turns[n]은 n번째 AI 호출이 부르는 도구들. 모자라면 도구 없이 끝낸다 (e2e 대본과 같은 규칙). */
function script(...turns: readonly (readonly Call[])[]) {
  let count = 0;
  askModel.mockImplementation(async () => {
    const calls = turns[count] ?? [];
    count += 1;
    const toolUses = calls.map((call, index) => ({
      id: `tool-${count}-${index}`,
      name: call.name,
      input: call.input,
    }));
    return {
      stopReason: calls.length === 0 ? "end_turn" : "tool_use",
      content: toolUses.map((use) => ({ type: "tool_use" as const, ...use })),
      toolUses,
    };
  });
}

/** 가짜 AI가 받은 첫 요청의 도구 이름들 (캐시 앞부분과 옛 앱 빌드에 주는 도구가 그대로인지). */
function toolNamesSent(): string[] {
  const request = askModel.mock.calls[0]?.[0] as
    | { tools: { name: string }[] }
    | undefined;
  return request?.tools.map((tool) => tool.name) ?? [];
}

// ── 요청 ────────────────────────────────────────────────────────────────

type Sent = { status: number; body: Record<string, unknown> };

async function propose(
  text: string,
  options: {
    today?: string;
    viewedWeek?: string;
    selectedDay?: string | null;
    features?: string[];
  } = {},
): Promise<Sent> {
  const response = await proposeRoute(
    jsonRequest(
      "POST",
      "/api/assistant/proposals",
      {
        text,
        viewedWeek: options.viewedWeek ?? NEXT_WEEK,
        selectedDay: options.selectedDay ?? null,
        ...(options.features === undefined
          ? {}
          : { features: options.features }),
      },
      { "X-E2E-Today": options.today ?? TODAY },
    ),
  );
  return { status: response.status, body: await response.json() };
}

type ProposalLine = {
  preview: { action: Record<string, unknown>; basis: unknown };
};

/** 확인 화면이 하는 대로 줄을 모두 보낸다. 외식·스킵을 고르지 않은 줄(kind null)은 외식을 고른다 (v2 Q43 B). */
async function applyAll(
  proposed: Sent,
  options: { today?: string } = {},
): Promise<Sent> {
  const proposal = proposed.body.proposal as { lines: ProposalLine[] };
  const lines = proposal.lines.map(({ preview }) => ({
    action:
      "kind" in preview.action && preview.action.kind === null
        ? { ...preview.action, kind: "eat_out" }
        : preview.action,
    basis: preview.basis,
  }));
  const response = await applyRoute(
    jsonRequest(
      "POST",
      "/api/assistant/proposals/apply",
      { lines },
      { "X-E2E-Today": options.today ?? TODAY },
    ),
  );
  return { status: response.status, body: await response.json() };
}

// ── 스냅숏용 정리 ───────────────────────────────────────────────────────

/** 테스트마다 바뀌는 번호를 지운다: 숫자인 `id`·`…Id` 칸은 "<id>", 적용 기준(basis)은 있는지만. */
function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => {
      if ((key === "id" || key.endsWith("Id")) && typeof inner === "number") {
        return [key, "<id>"];
      }
      if (key === "basis" && inner !== null && typeof inner === "object") {
        return [key, "<basis>"];
      }
      return [key, normalize(inner)];
    }),
  );
}

/**
 * SQL 글자 하나를 돌린다. app/에서는 drizzle-orm을 import하지 않으므로(lint) 다른 앱 테스트처럼 글자로 보낸다.
 * 값은 lit()로 따옴표를 붙여 넣는다 (테스트가 만든 계정 id와 고정 이름뿐).
 */
async function rows(query: string): Promise<unknown[]> {
  const result = await test.db.execute(query);
  return result.rows as unknown[];
}

function lit(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/** 적용 뒤 DB: 그 사람의 식단·장보기 체크·평가·기억·설정·레시피·재료를 번호 없이 이름으로. */
async function digest(): Promise<Record<string, unknown>> {
  const user = test.userId;
  return {
    plans: await rows(`
      select wp.week_start::text as week, wp.status, pi.date::text as date, pi.slot, pi.kind, r.name as recipe,
             pi.leftover_of_date::text as leftover_of_date, pi.leftover_of_slot
      from weekly_plans wp join plan_items pi on pi.plan_id = wp.id left join recipes r on r.id = pi.recipe_id
      where wp.user_id = ${lit(user)}
      order by wp.week_start, pi.date, pi.slot`),
    shoppingChecks: await rows(`
      select wp.week_start::text as week, i.name as ingredient, sc.have_at_home
      from shopping_checks sc join weekly_plans wp on wp.id = sc.plan_id join ingredients i on i.id = sc.ingredient_id
      where wp.user_id = ${lit(user)} order by 1, 2`),
    ratings: await rows(`
      select mr.date::text as date, mr.slot, mr.rating, r.name as recipe
      from meal_ratings mr join weekly_plans wp on wp.id = mr.plan_id left join recipes r on r.id = mr.recipe_id
      where wp.user_id = ${lit(user)} order by 1, 2`),
    remembered: await rows(`
      select date::text as date, slot, week_start::text as week, kind, unapplied_reason
      from remembered_meals where user_id = ${lit(user)} order by 1, 2`),
    settings: await rows(`
      select to_jsonb(s) - 'user_id' - 'updated_at' - 'created_at' as row
      from settings s where s.user_id = ${lit(user)}`),
    recipes: await rows(`
      select r.name, r.meal, r.main_protein, r.kcal, r.protein_g, r.carb_g, r.fat_g, r.is_active,
             r.hidden_at is not null as hidden, r.two_meals
      from recipes r where r.user_id = ${lit(user)} order by r.name, r.meal`),
    ingredients: await rows(`
      select i.name, i.unit, i.is_staple, i.is_fixed_staple, i.coupang_query
      from ingredients i where i.user_id = ${lit(user)} order by i.name`),
  };
}

async function ingredientId(name: string): Promise<number> {
  const [found] = (await rows(
    `select id from ingredients where user_id = ${lit(test.userId)} and name = ${lit(name)}`,
  )) as { id: number }[];
  if (found === undefined) throw new Error(`없는 재료: ${name}`);
  return found.id;
}

/** 문장 하나의 응답·목록과, 줄이 있으면 적용 결과·적용 뒤 DB를 한 스냅숏으로. */
async function proposeAndApply(
  text: string,
  options: Parameters<typeof propose>[1] = {},
) {
  const proposed = await propose(text, options);
  const lines =
    (proposed.body.proposal as { lines?: unknown[] } | undefined)?.lines ?? [];
  const applied =
    lines.length > 0
      ? await applyAll(proposed, { today: options.today })
      : null;
  return normalize({
    proposed,
    applied,
    db: applied === null ? null : await digest(),
  });
}

// ── 1. 식단 칸 동작 (B2-19) ────────────────────────────────────────────

describe("B2-19 식단 칸: 외식·스킵·교체·해제·치팅", () => {
  beforeEach(async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
  });

  it("회식(고르기)과 외식 두 끼 → 두 줄 + 나머지 새로 짜기 줄, 적용 뒤 두 칸 외식", async () => {
    script(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-09", slot: "dinner", kind: null },
        },
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-12", slot: "lunch", kind: "eat_out" },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("수요일 저녁 회식, 토요일 점심 외식"),
    ).toMatchSnapshot();
  });

  it("스킵 한 끼", async () => {
    script(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-10", slot: "lunch", kind: "skip" },
        },
      ],
      [],
    );
    expect(await proposeAndApply("목요일 점심 굶을게")).toMatchSnapshot();
  });

  it("다른 걸로 교체 (recipeId null → 첫 교체 후보)", async () => {
    script(
      [
        {
          name: "propose_swap_meal",
          input: { date: "2026-12-09", slot: "lunch", recipeId: null },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("수요일 점심 다른 걸로 바꿔 줘"),
    ).toMatchSnapshot();
  });

  it("말한 메뉴로 교체 (후보가 아니면 not_a_candidate)", async () => {
    const jeyuk = await test.recipeId("lunch", "제육볶음 + 밥");
    script(
      [
        {
          name: "propose_swap_meal",
          input: { date: "2026-12-08", slot: "lunch", recipeId: jeyuk },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("화요일 점심 제육볶음으로 바꿔 줘"),
    ).toMatchSnapshot();
  });

  it("치팅 칸에 외식 → cheat_cell 사유, 줄 없음", async () => {
    script(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-13", slot: "lunch", kind: "eat_out" },
        },
      ],
      [],
    );
    expect(await proposeAndApply("일요일 점심 외식")).toMatchSnapshot();
  });

  it("날을 정할 수 없음(report_unhandled) → not_understood 사유", async () => {
    script([
      {
        name: "report_unhandled",
        input: {
          reason: "not_understood",
          quote: "외식 하나 넣어 줘",
          screen: null,
        },
      },
    ]);
    expect(
      await proposeAndApply("다음 주에 외식 하나 넣어 줘"),
    ).toMatchSnapshot();
  });

  it("도구 없이 끝남 → not_understood 사유", async () => {
    script([]);
    expect(await proposeAndApply("음")).toMatchSnapshot();
  });
});

describe("B2-19 해제: 외식 칸을 레시피로 되돌림", () => {
  it("목요일 점심 외식 해제 → 줄 하나, 적용 뒤 레시피 칸", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS_WITH_OUT });
    script(
      [
        {
          name: "propose_release_meal_out",
          input: { date: "2026-12-10", slot: "lunch" },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("목요일 점심 외식 취소할게"),
    ).toMatchSnapshot();
  });
});

// ── 2. 새로 짜기·확정·장보기 체크·평가 (B2-20) ────────────────────────

describe("B2-20 새로 짜기·확정·장보기 체크·평가", () => {
  it("초안인 다음 주 새로 짜기 (시드 4242)", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    script(
      [
        {
          name: "propose_regenerate_week",
          input: { weekStart: NEXT_WEEK },
        },
      ],
      [],
    );
    expect(await proposeAndApply("다음 주 식단 새로 짜 줘")).toMatchSnapshot();
  });

  it("식단 없는 다음 주 새로 짜기 (시드 4242)", async () => {
    script(
      [
        {
          name: "propose_regenerate_week",
          input: { weekStart: NEXT_WEEK },
        },
      ],
      [],
    );
    expect(await proposeAndApply("다음 주 식단 짜 줘")).toMatchSnapshot();
  });

  it("다음 주 확정", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    script(
      [{ name: "propose_confirm_week", input: { weekStart: NEXT_WEEK } }],
      [],
    );
    expect(await proposeAndApply("다음 주 확정해 줘")).toMatchSnapshot();
  });

  it("확정된 주 장보기 집에 있음 체크", async () => {
    await test.insertWeekPlan({
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    script(
      [
        {
          name: "propose_shopping_check",
          input: {
            weekStart: NEXT_WEEK,
            ingredientId: await ingredientId("목살"),
            haveAtHome: true,
          },
        },
      ],
      [],
    );
    expect(await proposeAndApply("목살은 집에 있어")).toMatchSnapshot();
  });

  it("확정된 식단이 없는 주 장보기 체크 → no_confirmed_plan 사유", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    script(
      [
        {
          name: "propose_shopping_check",
          input: {
            weekStart: NEXT_WEEK,
            ingredientId: await ingredientId("목살"),
            haveAtHome: true,
          },
        },
      ],
      [],
    );
    expect(await proposeAndApply("목살은 집에 있어")).toMatchSnapshot();
  });

  it("이번 주 지난 끼니 평가(또 먹을래)", async () => {
    await test.insertWeekPlan({
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    script(
      [
        {
          name: "propose_rate_meal",
          input: { date: "2026-12-02", slot: "lunch", rating: "again" },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("수요일 점심 제육 또 먹고 싶어", {
        viewedWeek: THIS_WEEK,
      }),
    ).toMatchSnapshot();
  });

  it("미래 끼니 평가 → future_meal 사유", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    script(
      [
        {
          name: "propose_rate_meal",
          input: { date: "2026-12-09", slot: "lunch", rating: "meh" },
        },
      ],
      [],
    );
    expect(await proposeAndApply("수요일 점심 별로야")).toMatchSnapshot();
  });
});

// ── 3. 할 일 목록 적용 (B2-21) ─────────────────────────────────────────

describe("B2-21 적용: 목록을 만든 뒤 바뀐 줄은 함께 거절", () => {
  it("같은 목록을 두 번 적용하면 두 번째는 rejected(changed_since_proposal)이고 DB는 첫 적용 그대로", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    script(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-09", slot: "dinner", kind: "eat_out" },
        },
      ],
      [],
    );
    const proposed = await propose("수요일 저녁 외식");
    const first = await applyAll(proposed);
    const afterFirst = await digest();
    const second = await applyAll(proposed);
    expect(await digest()).toEqual(afterFirst);
    expect(normalize({ first, second })).toMatchSnapshot();
  });
});

// ── 4. 설정·레시피·상시 재고 (B2-29) ───────────────────────────────────

describe("B2-29 설정 바꾸기·레시피 수정·비활성화·상시 재고", () => {
  it.each<[string, Call]>([
    [
      "칼로리 기준 2000",
      {
        name: "propose_update_settings",
        input: {
          dailyKcal: 2000,
          dailyProteinG: null,
          cheatWeekday: null,
          cheatSlot: null,
        },
      },
    ],
    [
      "칼로리 기준 999 (범위 밖)",
      {
        name: "propose_update_settings",
        input: {
          dailyKcal: 999,
          dailyProteinG: null,
          cheatWeekday: null,
          cheatSlot: null,
        },
      },
    ],
    [
      "치팅 토요일 저녁",
      {
        name: "propose_update_settings",
        input: {
          dailyKcal: null,
          dailyProteinG: null,
          cheatWeekday: "sat",
          cheatSlot: "dinner",
        },
      },
    ],
    [
      "탄수 기준 200",
      {
        name: "propose_update_carb_fat_standard",
        input: { dailyCarbG: 200, dailyFatG: null },
      },
    ],
    [
      "싫어하는 재료 오이",
      { name: "propose_set_disliked_ingredients", input: { text: "오이" } },
    ],
    [
      "점심 평가 알림 끔",
      {
        name: "propose_update_rating_reminders",
        input: {
          lunchEnabled: false,
          lunchTime: null,
          dinnerEnabled: null,
          dinnerTime: null,
        },
      },
    ],
    [
      "제육볶음 비활성화",
      {
        name: "propose_set_recipe_active",
        input: { recipeName: "제육볶음", slot: null, isActive: false },
      },
    ],
    [
      "제육볶음 칼로리 650",
      {
        name: "propose_update_recipe",
        input: {
          recipeName: "제육볶음",
          slot: null,
          newSlot: null,
          name: null,
          mainProtein: null,
          kcal: 650,
          proteinG: null,
          carbG: null,
          fatG: null,
        },
      },
    ],
    [
      "없는 레시피 수정 (recipe_not_found)",
      {
        name: "propose_update_recipe",
        input: {
          recipeName: "마라탕",
          slot: null,
          newSlot: null,
          name: null,
          mainProtein: null,
          kcal: 700,
          proteinG: null,
          carbG: null,
          fatG: null,
        },
      },
    ],
    [
      "양파 상시 재고",
      {
        name: "propose_set_staple",
        input: { ingredientName: "양파", isStaple: true },
      },
    ],
    [
      "김치 상시 재고 빼기 (not_removable)",
      {
        name: "propose_set_staple",
        input: { ingredientName: "김치", isStaple: false },
      },
    ],
    [
      "목살 쿠팡 검색어",
      {
        name: "propose_update_ingredient",
        input: {
          ingredientName: "목살",
          coupangQuery: "목살 구이용 500g",
          changesNutrition: false,
        },
      },
    ],
  ])("%s", async (text, call) => {
    script([call], []);
    expect(await proposeAndApply(text)).toMatchSnapshot();
  });
});

// ── 5. 묻는 말에 답하기와 숫자 검사 (B2-30) ────────────────────────────

describe("B2-30 묻는 말: 답과 숫자 검사", () => {
  it("읽은 값의 숫자로 답함", async () => {
    script(
      [
        {
          name: "read_ingredient_nutrition",
          input: { ingredientName: "두부", amount: null },
        },
      ],
      [
        {
          name: "answer_question",
          input: {
            text: "두부는 1모당 295 kcal, 단백질 25 g, 탄수화물 9.8 g, 지방 17 g이에요.",
          },
        },
      ],
    );
    expect(await proposeAndApply("두부 영양 알려줘")).toMatchSnapshot();
  });

  it("읽은 값에 없는 숫자 → answer_unverified 사유, 답 없음", async () => {
    script(
      [
        {
          name: "read_ingredient_nutrition",
          input: { ingredientName: "두부", amount: null },
        },
      ],
      [
        {
          name: "answer_question",
          input: { text: "두부는 1모당 999 kcal이에요." },
        },
      ],
    );
    expect(await proposeAndApply("두부 칼로리 알려줘")).toMatchSnapshot();
  });

  it("다음 주 식단을 읽고 답함", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    script(
      [{ name: "read_week_plan", input: { weekStart: NEXT_WEEK } }],
      [
        {
          name: "answer_question",
          input: { text: "다음 주 수요일 점심은 제육볶음 + 밥이에요." },
        },
      ],
    );
    expect(
      await proposeAndApply("다음 주 수요일 점심 뭐야?"),
    ).toMatchSnapshot();
  });

  it("만드는 법이 적힌 레시피 (answer_recipe_steps, 서버가 적힌 글 그대로 답)", async () => {
    await test.db.execute(
      `update recipes set steps = ${lit("고기를 재운다.\n센 불에 볶는다.")} where user_id = ${lit(test.userId)} and name = ${lit("제육볶음 + 밥")}`,
    );
    script([
      {
        name: "answer_recipe_steps",
        input: { recipeName: "제육볶음" },
      },
    ]);
    expect(await proposeAndApply("제육볶음 어떻게 만들어?")).toMatchSnapshot();
  });

  it("만드는 법이 없는 레시피 (answer_recipe_steps → no_recipe_steps)", async () => {
    script([
      {
        name: "answer_recipe_steps",
        input: { recipeName: "제육볶음" },
      },
    ]);
    expect(await proposeAndApply("제육볶음 어떻게 만들어?")).toMatchSnapshot();
  });

  it("답할 수 없는 질문 → unanswerable_question 사유", async () => {
    script([
      {
        name: "report_unhandled",
        input: {
          reason: "unanswerable_question",
          quote: "내일 비 와?",
          screen: null,
        },
      },
    ]);
    expect(await proposeAndApply("내일 비 와?")).toMatchSnapshot();
  });
});

// ── 6. 기억해 둔 일정 (B2-31·B2-32) ───────────────────────────────────

describe("B2-31·32 기억해 둔 일정", () => {
  it("식단 없는 다음 주의 외식·스킵 → 기억해 두기 줄, 적용 뒤 기억에 두 끼", async () => {
    script(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-09", slot: "dinner", kind: "eat_out" },
        },
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-11", slot: "lunch", kind: "skip" },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("다음 주 수요일 회식, 금요일 점심 스킵"),
    ).toMatchSnapshot();
  });

  it("기억해 둔 끼니는 그 주를 대화로 처음 짤 때 외식으로 들어간다", async () => {
    script(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-09", slot: "dinner", kind: "eat_out" },
        },
      ],
      [],
    );
    await applyAll(await propose("다음 주 수요일 저녁 외식"));
    askModel.mockReset();
    script(
      [
        {
          name: "propose_regenerate_week",
          input: { weekStart: NEXT_WEEK },
        },
      ],
      [],
    );
    expect(await proposeAndApply("다음 주 식단 짜 줘")).toMatchSnapshot();
  });

  it("이번 주에 식단이 없으면 no_plan 사유", async () => {
    script(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-06", slot: "dinner", kind: "eat_out" },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("오늘 저녁 외식", { viewedWeek: THIS_WEEK }),
    ).toMatchSnapshot();
  });
});

// ── 7. 레시피 초안: 메뉴·글·링크 (B2-22·B2-33, B3-31) ──────────────────

const DAKGALBI: RecipeDraftModelOutput = {
  isRecipe: true,
  slot: "dinner",
  name: "닭갈비 + 밥",
  mainProtein: "chicken",
  servings: 1,
  ingredients: [
    {
      name: "닭다리살",
      amount: 200,
      unit: "g",
      category: "protein",
      coupangQuery: "닭다리살 정육",
      nutrition: { kcal: 160, proteinG: 18, carbG: 0, fatG: 9 },
    },
    {
      name: "현미밥",
      amount: 1,
      unit: "개",
      category: "carb",
      coupangQuery: "현미밥",
      nutrition: null,
    },
    {
      name: "간장",
      amount: 15,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "진간장",
      nutrition: null,
    },
    {
      name: "고추장",
      amount: null,
      unit: null,
      category: "veg_seasoning",
      coupangQuery: "고추장",
      nutrition: null,
    },
  ],
  excludedIngredients: ["양배추"],
  otherRequests: false,
  steps: "닭을 볶는다.\n양념을 넣는다.",
} as RecipeDraftModelOutput;

describe("B2-22·33, B3-31 레시피 초안", () => {
  it("메뉴 이름 → 초안 (ml 재료 포함)", async () => {
    script([
      {
        name: "propose_recipe_draft",
        input: { source: "menu", menu: "닭갈비", otherRequests: false },
      },
    ]);
    askRecipeModel.mockResolvedValue(DAKGALBI);
    const result = await proposeAndApply("닭갈비 추가해 줘");
    expect(askRecipeModel).toHaveBeenCalledTimes(1);
    expect(result).toMatchSnapshot();
  });

  it("붙여 넣은 글(분량이 적힌 재료) → 글 그대로 초안", async () => {
    script([
      {
        name: "propose_recipe_draft",
        input: { source: "menu", menu: "닭갈비", otherRequests: false },
      },
    ]);
    askRecipeModel.mockResolvedValue(DAKGALBI);
    const result = await proposeAndApply(
      "닭갈비\n닭다리살 200g\n간장 1큰술\n고추장 약간",
    );
    const [request] = askRecipeModel.mock.calls[0] ?? [];
    const prompt = (request as { prompt: string } | undefined)?.prompt;
    expect(prompt).toContain("닭다리살 200g");
    expect(result).toMatchSnapshot();
  });

  it("초안 AI가 형식이 틀린 답 → 200 ai_failed", async () => {
    script([
      {
        name: "propose_recipe_draft",
        input: { source: "menu", menu: "닭갈비", otherRequests: false },
      },
    ]);
    askRecipeModel.mockResolvedValue(null);
    expect(await proposeAndApply("닭갈비 추가해 줘")).toMatchSnapshot();
  });

  it("막힌 주소의 링크 → 대화 AI 없이 사유(quote에 주소)", async () => {
    const result = await proposeAndApply(
      "http://127.0.0.1/recipe 이거 추가해 줘",
    );
    expect(askModel).not.toHaveBeenCalled();
    expect(askRecipeModel).not.toHaveBeenCalled();
    expect(result).toMatchSnapshot();
  });
});

// ── 8. 묶음 가 대화 (B3-33) ────────────────────────────────────────────

describe("B3-33 묶음 가 대화: 숨기기, 남은 끼니와 경고, 거절 이유", () => {
  const FEATURES = [BUNDLE_GA_CHAT_FEATURE];
  const GA_TODAY = "2026-12-08";

  beforeEach(async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    await test.db.execute(
      `update recipes set two_meals = true where user_id = ${lit(test.userId)} and name = ${lit(STEW)}`,
    );
  });

  it("레시피 숨기기 (기능을 알린 앱)", async () => {
    script(
      [
        {
          name: "propose_hide_recipe",
          input: { recipeName: "오징어볶음", slot: null },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("오징어볶음 지워 줘", {
        features: FEATURES,
        today: GA_TODAY,
      }),
    ).toMatchSnapshot();
  });

  it("남은 끼니 다음 날 저녁 → consecutive_days 경고와 함께 줄", async () => {
    script(
      [
        {
          name: "propose_place_leftover",
          input: {
            date: "2026-12-08",
            slot: "lunch",
            targetDate: "2026-12-09",
            targetSlot: "dinner",
          },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("김치찌개 남은 거 수요일 저녁에 먹을게", {
        features: FEATURES,
        today: GA_TODAY,
      }),
    ).toMatchSnapshot();
  });

  it("남은 끼니를 치팅 칸에 → not_recipe_cell 사유(칸 정보 포함)", async () => {
    script(
      [
        {
          name: "propose_place_leftover",
          input: {
            date: "2026-12-08",
            slot: "lunch",
            targetDate: "2026-12-13",
            targetSlot: "lunch",
          },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("김치찌개 남은 거 일요일 점심에 먹을게", {
        features: FEATURES,
        today: GA_TODAY,
      }),
    ).toMatchSnapshot();
  });

  it("남은 끼니를 다른 주에 → other_week 사유", async () => {
    script(
      [
        {
          name: "propose_place_leftover",
          input: {
            date: "2026-12-11",
            slot: "lunch",
            targetDate: "2026-12-14",
            targetSlot: "lunch",
          },
        },
      ],
      [],
    );
    expect(
      await proposeAndApply("금요일 김치찌개 남은 거 다음 주 월요일에", {
        features: FEATURES,
        today: GA_TODAY,
      }),
    ).toMatchSnapshot();
  });
});

describe("AI에게 주는 도구 (캐시 앞부분과 옛 앱 빌드)", () => {
  it("기능을 알리지 않은 요청(옛 TestFlight 빌드)과 묶음 가 기능을 알린 요청의 도구 목록", async () => {
    script([]);
    await propose("음");
    const plain = toolNamesSent();
    askModel.mockClear();
    await propose("음", { features: [BUNDLE_GA_CHAT_FEATURE] });
    const bundleGa = toolNamesSent();
    expect({ plain, bundleGa }).toMatchSnapshot();
  });
});

// ── 9. AI 꺼짐·동의 전 거절 (B3-13·14) ─────────────────────────────────

describe("B3-13·14 AI 꺼짐·동의 전: 거절하고 AI는 부르지 않는다", () => {
  async function bothRoutes() {
    const proposed = await propose("수요일 저녁 외식");
    const applied = await applyRoute(
      jsonRequest("POST", "/api/assistant/proposals/apply", {
        lines: [
          {
            action: {
              type: "mark_meal_out",
              date: "2026-12-09",
              slot: "dinner",
              kind: "eat_out",
            },
            basis: { before: "x", after: "y" },
          },
        ],
      }),
    );
    return {
      proposed,
      applied: { status: applied.status, body: await applied.json() },
    };
  }

  beforeEach(async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
  });

  it("AI 꺼짐 → 둘 다 403 ai_disabled", async () => {
    await test.db.execute(
      `update "user" set ai_enabled = false where id = ${lit(test.userId)}`,
    );
    const before = await digest();
    expect(await bothRoutes()).toMatchSnapshot();
    expect(askModel).not.toHaveBeenCalled();
    expect(await digest()).toEqual(before);
  });

  it("AI 켜짐·동의 거둠 → 둘 다 403 ai_consent_required", async () => {
    await test.db.execute(
      `update consent_records set withdrawn_at = now() where user_id = ${lit(test.userId)}`,
    );
    const before = await digest();
    expect(await bothRoutes()).toMatchSnapshot();
    expect(askModel).not.toHaveBeenCalled();
    expect(await digest()).toEqual(before);
  });

  it("AI 실패 → 200 ai_failed", async () => {
    const { AssistantModelError } = await import(
      "../../../../data/assistant/proposal.ts"
    );
    askModel.mockRejectedValue(new AssistantModelError("연결 실패"));
    expect(await propose("수요일 저녁 외식")).toMatchSnapshot();
  });

  it("4번 안에 못 끝냄 → 200 too_many_steps", async () => {
    const read = { name: "read_settings", input: {} };
    script([read], [read], [read], [read]);
    expect(await propose("설정 알려줘")).toMatchSnapshot();
  });
});

// ── 10. 대화 기록 (B3-37에서 켬) ──────────────────────────────────────

describe("B3-36 4번: 한 문장 일은 대화 기록에 남지 않는다", () => {
  /** 그 사람의 대화·턴 줄 수 (대화 기록 표, B3-37). */
  async function conversationRows(): Promise<{
    conversations: number;
    turns: number;
  }> {
    const user = lit(test.userId);
    const [counted] = (await rows(`
      select (select count(*)::int from conversations where user_id = ${user}) as conversations,
             (select count(*)::int from conversation_turns t join conversations c on c.id = t.conversation_id
               where c.user_id = ${user}) as turns`)) as {
      conversations: number;
      turns: number;
    }[];
    if (counted === undefined) throw new Error("줄 수를 읽지 못했다");
    return counted;
  }

  it("B3-37에서 켬: 할 일 목록 → 적용, 답, 답 검사 사유, 레시피 초안, 알아듣지 못함, AI 실패를 지난 뒤 대화 기록 줄이 0개다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    script(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: "2026-12-12", slot: "lunch", kind: "eat_out" },
        },
      ],
      [],
    );
    const applied = await proposeAndApply("토요일 점심 외식");
    expect(applied).toMatchObject({ applied: { status: 200 } });

    script([{ name: "answer_question", input: { text: "네, 있어요." } }]);
    expect((await propose("다음 주 식단 있어?")).status).toBe(200);

    script([
      {
        name: "answer_question",
        input: { text: "두부는 1모당 999 kcal이에요." },
      },
    ]);
    expect((await propose("두부 칼로리 알려줘")).status).toBe(200);

    script([
      {
        name: "propose_recipe_draft",
        input: { source: "menu", menu: "닭갈비", otherRequests: false },
      },
    ]);
    askRecipeModel.mockResolvedValue(DAKGALBI);
    expect((await propose("닭갈비 추가해 줘")).body).toHaveProperty(
      "recipeDraft",
    );

    script([]);
    expect(
      (
        await propose("다음 주에 외식 하나 넣어 줘", {
          features: [BUNDLE_GA_CHAT_FEATURE],
        })
      ).status,
    ).toBe(200);

    const { AssistantModelError } = await import(
      "../../../../data/assistant/proposal.ts"
    );
    askModel.mockRejectedValue(new AssistantModelError("연결 실패"));
    expect((await propose("수요일 저녁 외식")).body).toEqual({
      ok: false,
      reason: "ai_failed",
    });

    expect(askModel).toHaveBeenCalled();
    expect(await conversationRows()).toEqual({ conversations: 0, turns: 0 });
  });
});

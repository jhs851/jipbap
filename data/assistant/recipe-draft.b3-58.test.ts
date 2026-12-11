import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import type { RecipeDraftModelOutput } from "../../domain/recipe-draft.ts";
import { DRAFT_ONE_MEAL_KCAL_LIMIT } from "../../domain/recipe-draft.ts";
import {
  type AskRecipeDraftModel,
  RECIPE_DRAFT_SYSTEM,
} from "../ai/recipe-draft-model.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { createRecipeDraft } from "./recipe-draft.ts";

// B3-58 레시피 AI 초안의 영양이 낮게 나옴 (C-13, OBS-GA-3). AI는 가짜 응답으로 바꿔 끼운다 (실제 AI 호출 없음).
// 원인과 메뉴 5개의 공공 기준값은 docs/api-v3.md 16.2.

type Line = RecipeDraftModelOutput["ingredients"][number];

function existing(
  name: string,
  amount: number | null,
  unit: Line["unit"],
): Line {
  return {
    name,
    amount,
    unit,
    category: "protein",
    coupangQuery: name,
    nutrition: null,
  };
}

function draftOutput(
  name: string,
  lines: Line[],
  servings: number | null = 1,
): RecipeDraftModelOutput {
  return {
    isRecipe: true,
    slot: "dinner",
    name,
    mainProtein: "chicken",
    servings,
    ingredients: lines,
    excludedIngredients: [],
    steps: null,
    otherRequests: false,
  };
}

/** 고치기 전 실제 초안(api-v2 10.15 1번): 닭가슴살 150 g·양파 0.5개, 양념은 기존 재료의 "분량 없음" 줄. */
const DAKGALBI_BEFORE = draftOutput("닭갈비 + 밥", [
  existing("닭가슴살", 150, "g"),
  existing("양파", 0.5, "개"),
  existing("고추장", null, null),
  existing("다진마늘", null, null),
  existing("올리브유", null, null),
]);

/** OBS-GA-3 (qa-report-v3 6.7 3번): 글에 분량이 없는 기존 재료 닭가슴살을 AI가 비워 둠. */
const BRAISED_BLANK = draftOutput(
  "닭조림 + 밥",
  [
    existing("닭가슴살", null, null),
    {
      name: "올리고당",
      amount: 100,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "올리고당",
      nutrition: { kcal: 300, proteinG: 0, carbG: 75, fatG: 0 },
    },
    {
      name: "진간장",
      amount: 45,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "진간장",
      nutrition: { kcal: 57, proteinG: 8.8, carbG: 7.4, fatG: 0 },
    },
  ],
  null,
);

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

async function draftOf(output: RecipeDraftModelOutput, text = "닭갈비") {
  const askModel: AskRecipeDraftModel = async () => structuredClone(output);
  const result = await createRecipeDraft(
    { kind: "menu", text },
    { userId: TEST_OWNER, db: test.db, askModel },
  );
  if (!result.ok) throw new Error(result.reason);
  return result.draft;
}

describe("B3-58 1번: 원인 재현 (계산은 맞고, 들어간 재료·분량이 적다)", () => {
  it("고치기 전 닭갈비 초안: 서버 계산은 시드 값 그대로이고 지방이 3 g대다. 고추장·다진마늘·올리브유는 '분량 없음'이라 더하지 않는다", async () => {
    const draft = await draftOf(DAKGALBI_BEFORE);
    // 닭가슴살 150 g(106 kcal·0.97 g/100 g) + 양파 0.5개(15.95 kcal) + 현미밥 1개(175 kcal) = 349.95 (api-v2 10.15 1번의 350 kcal)
    expect(draft.input.kcal).toBe(350);
    expect(draft.input.fatG).toBe(3);
    expect(draft.notes.noAmountIngredients).toEqual([
      "고추장",
      "다진마늘",
      "올리브유",
    ]);
  });

  it("OBS-GA-3: 기존 재료(단위 g)의 분량이 비면 그 줄은 0으로 더해지지 않고 noAmountIngredients에 이름이 오며 줄의 분량은 빈 채로 온다", async () => {
    const draft = await draftOf(BRAISED_BLANK, "닭조림");
    const chicken = draft.input.ingredients[0];
    expect(chicken).toMatchObject({ kind: "existing", amount: null });
    expect(draft.notes.noAmountIngredients).toContain("닭가슴살");
    // 단백질은 진간장 45 ml(3.96 g) + 현미밥(3 g)뿐이다 — 저장 전 폼에 "빠짐" 줄로 보인다
    expect(draft.input.proteinG).toBe(7);
  });

  it("같은 초안에서 AI가 닭가슴살 분량을 적으면(고친 지시문) 그만큼 영양에 들어간다", async () => {
    const filled = structuredClone(BRAISED_BLANK);
    const first = filled.ingredients[0];
    if (first === undefined) throw new Error("no line");
    filled.ingredients[0] = { ...first, amount: 200, unit: "g" };
    const draft = await draftOf(filled, "닭조림");
    expect(draft.notes.noAmountIngredients).not.toContain("닭가슴살");
    // 닭가슴살 200 g = 단백질 45.94 g 더
    expect(draft.input.proteinG).toBe(53);
  });
});

describe("B3-58 3번: 지시문이 분량을 비우지 않게 한다", () => {
  it("단위가 있는 재료의 분량을 null로 두지 않고, 원문에 없으면 인분에 맞게 추정한다", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "원문의 인분에 맞는 보통 분량을 추정해 적는다(주재료인 고기·생선·두부·계란은 꼭)",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "단위가 있는 재료의 amount를 null로 두지 않는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "null은 기존 재료 목록에서 '분량 없음'인 재료와, 소금·후추처럼 분량을 정하지 않는 새 양념(unit도 null)뿐이다",
    );
  });

  it("메뉴 이름만이면 보통 집밥 1인분으로, 양념·기름을 빼지 않는다", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "그 음식의 보통 집밥 1인분 재료와 분량으로 고른다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "영양을 낮추려고 분량을 줄이거나 양념·기름을 빼지 않고",
    );
  });

  it("앞선 규칙(적힌 분량은 숫자 그대로, 칼로리 합계는 서버)은 그대로다", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "단위만 바꾸고 숫자를 고치지 않는다(식초 2큰술 → 30 ml, 참기름 1작은술 → 5 ml)",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "칼로리·단백질 합계는 적지 않는다(서버가 재료로 계산한다)",
    );
  });
});

describe("B3-58 4번 실제 AI 확인 뒤 고침 (리더십 결정, 2026-12-11, api-v3 16.5)", () => {
  it("닭갈비처럼 메뉴가 뜻하는 고기 부위가 기존 재료에 없으면 닭가슴살로 바꾸지 않고 새 재료로 넣는다", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "메뉴가 뜻하는 고기·생선의 종류와 부위가 기존 재료에 없으면 비슷한 기존 재료로 바꾸지 않고 새 재료로 넣는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "닭갈비·닭볶음탕의 고기는 닭다리살(정육)이라 기존 재료 닭가슴살로 바꾸지 않는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "메뉴 이름이나 원문이 그 재료를 말했으면(닭가슴살 카레) 그대로 쓴다",
    );
  });

  it("현미밥 등 단위가 있는 재료의 분량을 null로 두지 않게 한 번 더 본다 (오징어볶음 1번째의 현미밥 null)", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "현미밥을 넣으면 amount는 1이다(1개 = 130 g)",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "단위가 있는데 amount가 null인 줄이 없는지 한 번 더 본다",
    );
  });
});

/** B3-58 재확인 (실제 AI, a2a1e25): 닭조림 글에 닭다리살 500 g을 넣고 인분은 null로 둠 → 한 끼 1,102 kcal. */
function braisedThigh(servings: number | null): RecipeDraftModelOutput {
  return draftOutput(
    "닭조림 + 밥",
    [
      {
        name: "닭다리살",
        amount: 500,
        unit: "g",
        category: "protein",
        coupangQuery: "닭다리살",
        nutrition: { kcal: 120, proteinG: 19, carbG: 0, fatG: 5 },
      },
      {
        name: "올리고당",
        amount: 100,
        unit: "ml",
        category: "veg_seasoning",
        coupangQuery: "올리고당",
        nutrition: { kcal: 300, proteinG: 0, carbG: 75, fatG: 0 },
      },
      {
        name: "진간장",
        amount: 45,
        unit: "ml",
        category: "veg_seasoning",
        coupangQuery: "진간장",
        nutrition: { kcal: 60, proteinG: 6, carbG: 9, fatG: 0 },
      },
    ],
    servings,
  );
}

describe("B3-58 재확인 뒤 고침: 여러 인분 글의 인분 (리더십 결정 2026-12-11, api-v3 16.5)", () => {
  it("지시문: 원문에 인분이 없어도 여러 인분이면 servings를 추정해 적고, 분량을 늘렸으면 반드시 적는다. null은 1인분", () => {
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "원문에 인분이 적혀 있지 않아도 적힌 분량이 여러 인분이면(올리고당 1/2컵·진간장 3큰술처럼 한 사람 한 끼보다 많은 양) 몇 인분인지 추정해 servings에 적는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "적히지 않은 재료의 분량을 원문 분량에 맞춰 늘렸으면 servings도 반드시 적는다",
    );
    expect(RECIPE_DRAFT_SYSTEM).toContain(
      "servings가 null이면 서버는 1인분으로 본다",
    );
    expect(RECIPE_DRAFT_SYSTEM).not.toContain("(원문에 없으면 null)");
  });

  it("인분 null(서버는 1인분으로 봄)인데 한 끼가 1,000 kcal을 넘으면 값은 그대로 두고 notes.largeForOneMeal", async () => {
    const draft = await draftOf(
      braisedThigh(null),
      "올리고당 1/2컵, 진간장 3큰술 닭조림",
    );
    // 닭다리살 500 g(600) + 올리고당 100 ml(300) + 진간장 45 ml(27) + 현미밥 1개(175) = 1,102 (실제 AI 재확인 값과 같다)
    expect(draft.input.kcal).toBe(1102);
    expect(draft.input.kcal).toBeGreaterThan(DRAFT_ONE_MEAL_KCAL_LIMIT);
    expect(draft.notes.servings).toEqual({ source: null, dividedToOne: false });
    expect(draft.notes.largeForOneMeal).toBe(true);
  });

  it("AI가 인분(3)을 적으면 1인분으로 나눠 표시가 없다", async () => {
    const draft = await draftOf(
      braisedThigh(3),
      "올리고당 1/2컵, 진간장 3큰술 닭조림",
    );
    expect(draft.notes.servings).toEqual({ source: 3, dividedToOne: true });
    expect(draft.input.kcal).toBeLessThanOrEqual(DRAFT_ONE_MEAL_KCAL_LIMIT);
    expect(draft.notes.largeForOneMeal).toBe(false);
  });

  it("보통 한 끼(닭갈비 350 kcal)는 표시가 없다. 경계: 1,000 kcal 그대로는 표시 안 함(넘을 때만)", async () => {
    expect((await draftOf(DAKGALBI_BEFORE)).notes.largeForOneMeal).toBe(false);
    expect(DRAFT_ONE_MEAL_KCAL_LIMIT).toBe(1000);
  });
});

describe("B3-58 5번: 초안 응답 모양은 그대로다 (빌드 8)", () => {
  it("input과 notes의 칸이 고치기 전과 같다", async () => {
    const draft = await draftOf(DAKGALBI_BEFORE);
    expect(Object.keys(draft.input).sort()).toEqual(
      [
        "fatG",
        "carbG",
        "ingredients",
        "kcal",
        "mainProtein",
        "meals",
        "name",
        "proteinG",
        "slot",
        "steps",
      ].sort(),
    );
    expect(Object.keys(draft.notes).sort()).toEqual(
      [
        // B3-73: 새 칸 하나만 더했다 (빌드 8은 모르는 칸을 읽지 않는다)
        "blankAmountIngredients",
        "estimated",
        "excludedIngredients",
        // B3-58 재확인: 새 칸 하나만 더했다 (한 끼 값이 비정상으로 큼)
        "largeForOneMeal",
        "newIngredientNames",
        "noAmountIngredients",
        "noNutritionIngredients",
        "sameNameRecipe",
        "servings",
        "skippedOtherRequests",
        "stepsTruncated",
        "unitMismatchIngredients",
      ].sort(),
    );
  });
});

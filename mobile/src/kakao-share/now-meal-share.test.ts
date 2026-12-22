import type { MainProtein } from "../../../domain/recipe.ts";
import type { MealView, WeekPlanView } from "../../../domain/week-plan-view.ts";
import { type DaySpec, makeWeekPlanView } from "../plan/testing/plan-fixtures";
import { feedTemplateOf } from "./feed-template";
import { nowMealShareOf } from "./now-meal-share";
import { shareImageUrlOf } from "./share-image";
import { nextShareBoundaryAfter, shareMealTimeOf } from "./share-meal-time";

// tickets-v3 F3-75 1·2·3·4·11번, design-v3 62.1~62.6. 메뉴 이름은 지어낸 것이다
const WEEK = "2026-12-21"; // 월
const WED = "2026-12-23";

/** 한국 시각 문자열 → 순간 */
function korea(dateTime: string): Date {
  return new Date(`${dateTime}+09:00`);
}

function weekWith(
  wed: DaySpec,
  options: { status?: "draft" | "confirmed"; weekStart?: string } = {},
): WeekPlanView {
  return makeWeekPlanView(options.weekStart ?? WEEK, WED, {
    status: options.status ?? "draft",
    days: { 2: wed },
  });
}

const LUNCH_A = { name: "가지 덮밥 시험메뉴", kcal: 600, proteinG: 40 };
const DINNER_B = { name: "버섯 전골 시험메뉴", kcal: 650, proteinG: 45 };

describe("F3-75 1번 시간 규칙 (62.1, 한국 시각)", () => {
  const view = weekWith({ lunch: LUNCH_A, dinner: DINNER_B });

  it.each([
    ["00:00", "lunch", "오늘 점심 카카오톡 공유", LUNCH_A.name],
    ["13:59", "lunch", "오늘 점심 카카오톡 공유", LUNCH_A.name],
    ["14:00", "dinner", "오늘 저녁 카카오톡 공유", DINNER_B.name],
    ["23:59", "dinner", "오늘 저녁 카카오톡 공유", DINNER_B.name],
  ])("%s → %s, 항목 %s, 카드 메뉴 %s", (time, slot, label, menu) => {
    const share = nowMealShareOf(view, korea(`${WED}T${time}:00`));
    expect(share).toEqual({
      slot,
      label,
      card: expect.objectContaining({ description: menu }),
    });
  });

  it("아이폰 시간대가 아니라 한국 시각으로 정한다: UTC 04:59는 한국 13:59(점심), 05:00은 14:00(저녁)", () => {
    expect(shareMealTimeOf(new Date("2026-12-23T04:59:00Z"))).toEqual({
      date: WED,
      slot: "lunch",
    });
    expect(shareMealTimeOf(new Date("2026-12-23T05:00:00Z"))).toEqual({
      date: WED,
      slot: "dinner",
    });
    // UTC로는 아직 22일이지만 한국은 23일 00:00
    expect(shareMealTimeOf(new Date("2026-12-22T15:00:00Z"))).toEqual({
      date: WED,
      slot: "lunch",
    });
  });

  it("다음 경계는 한국 14:00, 그다음은 한국 00:00이다 (그때 항목을 다시 그린다)", () => {
    expect(nextShareBoundaryAfter(korea(`${WED}T09:30:00`))).toEqual(
      korea(`${WED}T14:00:00`),
    );
    expect(nextShareBoundaryAfter(korea(`${WED}T13:59:59`))).toEqual(
      korea(`${WED}T14:00:00`),
    );
    expect(nextShareBoundaryAfter(korea(`${WED}T14:00:00`))).toEqual(
      korea("2026-12-24T00:00:00"),
    );
    expect(nextShareBoundaryAfter(korea(`${WED}T23:59:00`))).toEqual(
      korea("2026-12-24T00:00:00"),
    );
  });
});

describe("F3-75 3번 칸 종류 (62.2)", () => {
  const noon = korea(`${WED}T12:00:00`);

  it.each([
    ["외식", "eat_out", "외식"],
    ["스킵", "skip", "안 먹어요"],
    ["치팅", "cheat", "자유 메뉴"],
  ] as const)("%s 칸은 설명 %s", (_, kind, description) => {
    const share = nowMealShareOf(weekWith({ lunch: kind }), noon);
    expect(share?.card?.description).toBe(description);
  });

  it("레시피 칸·처음 끼니·남은 끼니는 메뉴 이름 그대로다 (남은 끼니라는 말을 붙이지 않는다)", () => {
    const first = nowMealShareOf(
      weekWith({
        lunch: {
          ...LUNCH_A,
          twoMeals: true,
          leftover: { role: "first", at: { date: WED, slot: "dinner" } },
        },
      }),
      noon,
    );
    expect(first?.card?.description).toBe(LUNCH_A.name);
    const leftover = nowMealShareOf(
      weekWith({
        dinner: {
          ...LUNCH_A,
          twoMeals: true,
          leftover: { role: "leftover", of: { date: WED, slot: "lunch" } },
        },
      }),
      korea(`${WED}T20:00:00`),
    );
    expect(leftover?.card?.description).toBe(LUNCH_A.name);
  });

  it("휴지통 레시피 칸도 메뉴 이름 그대로다 (휴지통을 붙이지 않는다)", () => {
    const view = withLunch(weekWith({ lunch: LUNCH_A }), (meal) =>
      meal.kind === "recipe"
        ? { ...meal, recipe: { ...meal.recipe, inTrash: true } }
        : meal,
    );
    expect(nowMealShareOf(view, noon)?.card?.description).toBe(LUNCH_A.name);
  });

  it("이름이 빈 레시피 칸은 항목이 보이되 누를 수 없다 (card null, 부제는 툴바가 '보낼 메뉴가 없습니다')", () => {
    const share = nowMealShareOf(
      weekWith({ lunch: { name: " ", kcal: 1, proteinG: 1 } }),
      noon,
    );
    expect(share).toEqual({
      slot: "lunch",
      label: "오늘 점심 카카오톡 공유",
      card: null,
    });
  });

  it("초안도 확정된 주도 보낼 수 있고, 카드에 확정 여부를 적지 않는다", () => {
    const draft = nowMealShareOf(weekWith({ lunch: LUNCH_A }), noon);
    const confirmed = nowMealShareOf(
      weekWith({ lunch: LUNCH_A }, { status: "confirmed" }),
      noon,
    );
    expect(confirmed).toEqual(draft);
  });
});

describe("F3-75 4번 보이는 조건 (62.6)", () => {
  const noon = korea(`${WED}T12:00:00`);

  it("이번 주에 식단이 있으면 보인다", () => {
    expect(nowMealShareOf(weekWith({ lunch: LUNCH_A }), noon)).not.toBeNull();
  });

  it("미래 주·과거 주·식단 없음·로딩 중에는 없다", () => {
    const future = makeWeekPlanView("2026-12-28", WED, { status: "draft" });
    const past = makeWeekPlanView("2026-12-14", WED, { status: "confirmed" });
    const empty = makeWeekPlanView(WEEK, WED, null);
    expect(nowMealShareOf(future, noon)).toBeNull();
    expect(nowMealShareOf(past, noon)).toBeNull();
    expect(nowMealShareOf(empty, noon)).toBeNull();
    expect(nowMealShareOf(undefined, noon)).toBeNull();
  });

  it("앱을 띄운 채 자정이 지나 한국 날짜가 그 주 밖이면 없다 (보던 주를 바꾸지 않는다)", () => {
    const view = weekWith({ lunch: LUNCH_A });
    expect(nowMealShareOf(view, korea("2026-12-27T23:59:00"))).not.toBeNull();
    expect(nowMealShareOf(view, korea("2026-12-28T00:00:00"))).toBeNull();
  });
});

describe("F3-75 11번 그림 고르기 (62.4 대응표)", () => {
  const base = "https://jipbap.vercel.app/share/kakao-feed-";

  it.each(["beef", "pork", "chicken", "seafood", "tofu"] as const)(
    "주 단백질 %s 레시피 칸은 같은 이름의 그림",
    (protein) => {
      const meal = lunchOf(
        weekWith({ lunch: { ...LUNCH_A, mainProtein: protein } }),
      );
      expect(shareImageUrlOf(meal)).toBe(`${base}${protein}-v1.png`);
    },
  );

  it("주 단백질이 없거나(null·빠짐) 다섯이 아닌 값이면 기본 그림", () => {
    expect(
      shareImageUrlOf(
        lunchOf(weekWith({ lunch: { ...LUNCH_A, mainProtein: null } })),
      ),
    ).toBe(`${base}default-v1.png`);
    expect(shareImageUrlOf(lunchOf(weekWith({ lunch: LUNCH_A })))).toBe(
      `${base}default-v1.png`,
    );
    const unknown = withLunch(weekWith({ lunch: LUNCH_A }), (meal) =>
      meal.kind === "recipe"
        ? {
            ...meal,
            recipe: {
              ...meal.recipe,
              mainProtein: "lamb" as unknown as MainProtein,
            },
          }
        : meal,
    );
    expect(shareImageUrlOf(lunchOf(unknown))).toBe(`${base}default-v1.png`);
  });

  it("처음 끼니·남은 끼니·휴지통 레시피 칸도 주 단백질 그림", () => {
    const first = weekWith({
      lunch: {
        ...LUNCH_A,
        mainProtein: "chicken",
        twoMeals: true,
        leftover: { role: "first", at: null },
      },
    });
    expect(shareImageUrlOf(lunchOf(first))).toBe(`${base}chicken-v1.png`);
    const leftover = weekWith({
      lunch: {
        ...LUNCH_A,
        mainProtein: "seafood",
        twoMeals: true,
        leftover: { role: "leftover", of: { date: WEEK, slot: "dinner" } },
      },
    });
    expect(shareImageUrlOf(lunchOf(leftover))).toBe(`${base}seafood-v1.png`);
    const trash = withLunch(
      weekWith({ lunch: { ...LUNCH_A, mainProtein: "tofu" } }),
      (meal) =>
        meal.kind === "recipe"
          ? { ...meal, recipe: { ...meal.recipe, inTrash: true } }
          : meal,
    );
    expect(shareImageUrlOf(lunchOf(trash))).toBe(`${base}tofu-v1.png`);
  });

  it.each(["eat_out", "skip", "cheat"] as const)(
    "%s 칸은 기본 그림",
    (kind) => {
      expect(shareImageUrlOf(lunchOf(weekWith({ lunch: kind })))).toBe(
        `${base}default-v1.png`,
      );
    },
  );

  it("예: 주 단백질 pork 칸은 pork 그림, 같은 때 외식 칸은 default 그림", () => {
    const pork = nowMealShareOf(
      weekWith({ lunch: { ...LUNCH_A, mainProtein: "pork" } }),
      korea(`${WED}T12:00:00`),
    );
    const out = nowMealShareOf(
      weekWith({ lunch: "eat_out" }),
      korea(`${WED}T12:00:00`),
    );
    expect(pork?.card?.imageUrl).toBe(`${base}pork-v1.png`);
    expect(out?.card?.imageUrl).toBe(`${base}default-v1.png`);
  });
});

describe("F3-75 2번 SDK로 넘기는 값 전체 (62.3)", () => {
  it("메뉴 이름·끼니 이름·그림 주소와 크기·웹 첫 화면 링크·버튼 글자 말고는 없다", () => {
    const share = nowMealShareOf(
      weekWith(
        {
          dinner: {
            ...DINNER_B,
            mainProtein: "pork",
            rating: "again",
          },
        },
        { status: "confirmed" },
      ),
      korea(`${WED}T19:00:00`),
    );
    if (share?.card == null) throw new Error("카드가 있어야 한다");
    // 정확히 같은 값(toStrictEqual): 칼로리·단백질·재료·평가·날짜·요일·확정 여부·사용자·앱 실행 값·buttons·social·itemContent가 없다
    expect(feedTemplateOf(share.card)).toStrictEqual({
      content: {
        title: "오늘 저녁",
        description: DINNER_B.name,
        imageUrl: "https://jipbap.vercel.app/share/kakao-feed-pork-v1.png",
        imageWidth: 800,
        imageHeight: 400,
        link: {
          webUrl: "https://jipbap.vercel.app/",
          mobileWebUrl: "https://jipbap.vercel.app/",
        },
      },
      buttonTitle: "집밥 앱 소개",
    });
  });

  it("링크 주소에 물음표 뒤 값이 없다", () => {
    const share = nowMealShareOf(
      weekWith({ lunch: LUNCH_A }),
      korea(`${WED}T12:00:00`),
    );
    if (share?.card == null) throw new Error("카드가 있어야 한다");
    const { link } = feedTemplateOf(share.card).content;
    expect(link.webUrl).not.toContain("?");
    expect(link.mobileWebUrl).not.toContain("?");
  });
});

function lunchOf(view: WeekPlanView): MealView {
  const meal = view.plan?.days[2]?.meals.find((m) => m.slot === "lunch");
  if (meal === undefined) throw new Error("수요일 점심 칸이 있어야 한다");
  return meal;
}

function withLunch(
  view: WeekPlanView,
  change: (meal: MealView) => MealView,
): WeekPlanView {
  if (view.plan === null) return view;
  return {
    ...view,
    plan: {
      ...view.plan,
      days: view.plan.days.map((day, index) =>
        index === 2
          ? {
              ...day,
              meals: day.meals.map((meal) =>
                meal.slot === "lunch" ? change(meal) : meal,
              ),
            }
          : day,
      ),
    },
  };
}

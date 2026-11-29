import { expect, type Page, test } from "@playwright/test";
import {
  insertE2eWeekPlan,
  resetE2eDatabase,
  updateE2eSettings,
} from "../db/e2e/prepare.ts";

/**
 * F-05 이번 주 식단: 외식/스킵 표시와 해제.
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다.
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// 수요일 저녁이 연어 구이 (F-05 1번)
const WEEK_1130: WeekSpec = {
  weekStart: "2026-11-30",
  status: "draft",
  days: {
    mon: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
    tue: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
    thu: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "새우 + 두부 + 밥"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
};

// 수요일 저녁 외식을 해제할 수 없는 주: 수요일 점심이 해산물이라 해산물 저녁 3개가 빠지고(규칙 3),
// 나머지 저녁 4개는 화·목의 점심·저녁과 이름이 같다(규칙 2)
const WEEK_NO_REFILL: WeekSpec = {
  weekStart: "2026-11-30",
  status: "confirmed",
  days: {
    mon: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    tue: [
      "차돌박이 숙주볶음 + 밥",
      "셰이크 2스쿱 + 바나나",
      "닭가슴살 스테이크 + 밥",
    ],
    wed: ["새우 볶음 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
    thu: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "돼지 목살 구이 + 밥"],
    fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "대구 구이 + 밥"],
    sat: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "새우 + 두부 + 밥"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
};

function main(page: Page) {
  return page.getByRole("main");
}

function dayCell(page: Page, name: string | RegExp) {
  return main(page).getByRole("button", { name });
}

function mealNames(page: Page) {
  return main(page).locator("li.rounded-card p.text-title");
}

function card(page: Page, index: number) {
  return main(page).locator("li.rounded-card").nth(index);
}

test.beforeEach(async ({ page }) => {
  await resetE2eDatabase();
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00+09:00"));
});

test("F-05 1번, 4번: 저녁을 외식으로 표시하면 외식 표시가 남고, 해제하면 메뉴가 다시 들어가 합계가 갱신된다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");
  await expect(mealNames(page).nth(2)).toHaveText("연어 구이 + 밥");

  await page.getByRole("button", { name: "저녁 외식으로 표시" }).click();
  await expect(mealNames(page).nth(2)).toHaveText("외식");
  await expect(card(page, 2)).toContainText("장보기에서 빠짐");
  await expect(
    page.getByText("판정 제외 · 치팅·외식·스킵이 있는 날"),
  ).toBeVisible();
  await expect(
    dayCell(
      page,
      /^\S+ \d+(?: \S+)?, 12월 2일 수요일, 오늘, 판정 제외, 선택됨/,
    ),
  ).toBeVisible();

  await page.reload();
  await expect(mealNames(page).nth(2)).toHaveText("외식");

  await page.getByRole("button", { name: "저녁 외식 해제" }).click();
  const notice = card(page, 2).getByRole("status");
  await expect(notice).toHaveText(/^메뉴를 다시 넣었습니다: .+ \+ 밥$/);
  const refilled = (await notice.textContent())?.replace(
    "메뉴를 다시 넣었습니다: ",
    "",
  );
  await expect(mealNames(page).nth(2)).toHaveText(refilled ?? "");
  await expect(
    page.getByText("판정 제외 · 치팅·외식·스킵이 있는 날"),
  ).toHaveCount(0);
  await expect(
    dayCell(
      page,
      /^\S+ \d+(?: \S+)?, 12월 2일 수요일, 오늘, 기준 충족, 선택됨/,
    ),
  ).toBeVisible();
});

test("F-05 2번: 외식으로 표시하고 확정한 주의 장보기에 그 끼니에만 쓰이던 연어가 없다", async ({
  page,
}) => {
  // WEEK_1130에서 연어는 수 저녁과 토 저녁에 쓰인다. 토 저녁을 다른 메뉴로 바꿔 수 저녁에만 쓰이게 한다
  await insertE2eWeekPlan({
    ...WEEK_1130,
    days: {
      ...WEEK_1130.days,
      sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    },
  });
  await page.goto("/");
  await expect(mealNames(page).nth(2)).toHaveText("연어 구이 + 밥");

  await page.getByRole("button", { name: "저녁 외식으로 표시" }).click();
  await expect(mealNames(page).nth(2)).toHaveText("외식");
  await main(page).getByRole("button", { name: "확정" }).click();
  await expect(page.getByText("이번 주 · 확정됨")).toBeVisible();
  await main(page).getByRole("link", { name: "장보기 보기" }).click();

  await expect(
    main(page).getByText("이번 주 · 11.30(월) ~ 12.6(일) · 확정됨"),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "목살 집에 있음" }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "연어 집에 있음" }),
  ).toHaveCount(0);
});

test("F-05 4번: 해제하면서 간식도 바뀌면 간식 카드에 design.md 2.6의 문구가 보인다", async ({
  page,
}) => {
  // 수요일: 점심 차돌박이 숙주볶음, 간식 셰이크 1스쿱 + 삶은 계란, 저녁 외식. 해제하면 하루 기준을 맞추려고 간식도 바뀐다
  await insertE2eWeekPlan({
    weekStart: "2026-11-30",
    status: "draft",
    days: {
      mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
      tue: [
        "두부 김치찌개 + 밥",
        "셰이크 2스쿱 + 바나나",
        "닭가슴살 스테이크 + 밥",
      ],
      wed: ["차돌박이 숙주볶음 + 밥", "셰이크 1스쿱 + 삶은 계란", "eat_out"],
      thu: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
      fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
      sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
      sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
    },
  });
  await page.goto("/");

  await page.getByRole("button", { name: "저녁 외식 해제" }).click();
  await expect(card(page, 1).getByRole("status")).toHaveText(
    "저녁 외식을 해제하면서 간식도 바뀌었습니다: 셰이크 1스쿱 + 삶은 계란 → 셰이크 2스쿱 + 바나나",
  );
  await expect(mealNames(page).nth(1)).toHaveText("셰이크 2스쿱 + 바나나");
  await expect(card(page, 2).getByRole("status")).toHaveText(
    /^메뉴를 다시 넣었습니다: /,
  );
});

test("F-05 3번: 스킵은 외식과 다른 글자로 보인다", async ({ page }) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");

  await page.getByRole("button", { name: "점심 스킵으로 표시" }).click();
  await expect(mealNames(page).first()).toHaveText("스킵");
  await expect(
    page.getByRole("button", { name: "점심 스킵 해제" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "저녁 외식으로 표시" }).click();
  await expect(mealNames(page)).toHaveText([
    "스킵",
    "셰이크 2스쿱 + 사과",
    "외식",
  ]);
  await expect(
    page.getByRole("button", { name: "저녁 외식 해제" }),
  ).toBeVisible();
});

test("F-05 4번: 넣을 메뉴가 없으면 해제가 거절되고 문구가 보이며 칸은 외식으로 남는다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_NO_REFILL);
  await page.goto("/");
  await expect(mealNames(page).nth(2)).toHaveText("외식");

  await page.getByRole("button", { name: "저녁 외식 해제" }).click();
  await expect(card(page, 2).getByRole("alert")).toHaveText(
    "넣을 수 있는 메뉴가 없어 해제하지 못했습니다. 앞뒤 날이나 같은 날 다른 끼니의 메뉴를 교체한 뒤 다시 시도해 주세요.",
  );
  await expect(mealNames(page).nth(2)).toHaveText("외식");
  // 확정된 주에서도 해제 버튼은 누를 수 있다 (Q6)
  await expect(
    page.getByRole("button", { name: "저녁 외식 해제" }),
  ).toBeEnabled();
});

test("F-05 5번: 치팅 칸에는 외식·스킵 버튼이 없다", async ({ page }) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");
  await dayCell(page, /^\S+ \d+(?: \S+)?, 12월 6일 일요일/).click();
  await expect(card(page, 0).getByRole("button")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "점심 외식으로 표시" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "저녁 외식으로 표시" }),
  ).toBeVisible();
});

test("F-05 6번: 기준 단백질 200 g에서 외식을 해제하면 거절되지 않고 메뉴가 들어가며 기준 벗어남과 사유가 보인다", async ({
  page,
}) => {
  await updateE2eSettings({ dailyProteinG: 200 });
  await insertE2eWeekPlan({
    ...WEEK_1130,
    days: {
      ...WEEK_1130.days,
      wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "eat_out"],
    },
  });
  await page.goto("/");

  await page.getByRole("button", { name: "저녁 외식 해제" }).click();
  await expect(card(page, 2).getByRole("status")).toHaveText(
    /^메뉴를 다시 넣었습니다: .+ \+ 밥\. 이 날은 하루 기준을 맞추지 못했습니다\.$/,
  );
  await expect(mealNames(page).nth(2)).not.toHaveText("외식");
  await expect(
    main(page).getByText(/^!\s*(?:칼로리 \S+ · )?단백질 부족$/),
  ).toBeVisible();
  await expect(
    dayCell(
      page,
      /^수 2 (?:단|칼단), 12월 2일 수요일, 오늘, .*단백질 부족, 선택됨/,
    ),
  ).toBeVisible();
});

test("fe 공통: 표시 중에는 버튼 글자가 바뀌고 누를 수 없다. 저장이 실패하면 카드는 그대로이고 문구가 보인다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1130);
  await page.goto("/");

  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/*", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    return route.abort();
  });

  await page.getByRole("button", { name: "점심 외식으로 표시" }).click();
  await expect(
    card(page, 0).getByRole("button", { name: "표시 중…" }),
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: "점심 교체" })).toBeDisabled();
  await expect(main(page).getByRole("button", { name: "확정" })).toBeDisabled();
  release();

  await expect(card(page, 0).getByRole("alert")).toHaveText(
    "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
  );
  await expect(mealNames(page).first()).toHaveText("두부 김치찌개 + 밥");
  await expect(
    page.getByRole("button", { name: "점심 외식으로 표시" }),
  ).toBeEnabled();
});

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  insertE2eWeekPlan,
  resetE2eDatabase,
  updateE2eSettings,
} from "../db/e2e/prepare.ts";

/**
 * F-03 이번 주 식단: 새로 짜기와 확정.
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다. 새로 짜기는 난수라 메뉴 이름은 확인하지 않는다.
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// 2026-11-30 주 초안. 금요일 저녁이 외식이다 (새로 짜도 남는지 본다, Q8)
const DRAFT_1130: WeekSpec = {
  weekStart: "2026-11-30",
  status: "draft",
  days: {
    mon: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "돼지 목살 구이 + 밥"],
    tue: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "차돌박이 숙주볶음 + 밥"],
    wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
    thu: ["차돌박이 숙주볶음 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    fri: ["소고기 등심 + 밥", "셰이크 2스쿱 + 사과", "eat_out"],
    sat: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "skip"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
};

const DAY_NAMES = [
  "11월 30일 월요일",
  "12월 1일 화요일",
  "12월 2일 수요일",
  "12월 3일 목요일",
  "12월 4일 금요일",
  "12월 5일 토요일",
  "12월 6일 일요일",
];

function main(page: Page) {
  return page.getByRole("main");
}

function dayCell(page: Page, name: string | RegExp) {
  return main(page).getByRole("button", { name });
}

function mealNames(page: Page) {
  return main(page).locator("li.rounded-card p.text-title");
}

/** 아래 고정 줄의 "새로 짜기" (확인 창의 같은 이름 버튼과 구분한다) */
function regenerateButton(page: Page) {
  return main(page).getByRole("button", { name: /새로 짜기|짜는 중/ });
}

test.beforeEach(async ({ page }) => {
  await resetE2eDatabase();
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00+09:00"));
});

test("F-03 1번: 식단이 없는 이번 주에서 새로 짜면 7일 모두 채워지고, 새로고침해도 같다", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("이번 주 · 식단 없음")).toBeVisible();

  await regenerateButton(page).click();
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();
  // 고른 요일은 그대로 오늘(수)이다 (2.6)
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 12월 2일 수요일, 오늘, .*선택됨/),
  ).toBeVisible();

  const before: string[][] = [];
  for (const name of DAY_NAMES) {
    const cell = dayCell(page, new RegExp(`^\\S+ \\d+(?: \\S+)?, ${name}`));
    await expect(cell).not.toHaveAccessibleName(/식단 없음/);
    await cell.click();
    await expect(mealNames(page)).toHaveCount(3);
    const names = await mealNames(page).allTextContents();
    expect(names.every((name) => name.length > 0)).toBe(true);
    before.push(names);
  }
  // 일요일 점심은 치팅 (기본 설정)
  expect(before[6][0]).toBe("치팅밀");

  await page.reload();
  for (const [index, name] of DAY_NAMES.entries()) {
    await dayCell(page, new RegExp(`^\\S+ \\d+(?: \\S+)?, ${name}`)).click();
    await expect(mealNames(page)).toHaveText(before[index]);
  }
});

test("F-03 2번: 초안이 있는 주를 새로 짜면 확인 창이 뜨고, 확인하면 바뀌며 외식·스킵 칸은 남는다", async ({
  page,
}) => {
  await insertE2eWeekPlan(DRAFT_1130);
  await page.goto("/");
  await dayCell(page, /^\S+ \d+(?: \S+)?, 12월 4일 금요일/).click();

  // 확인 창: 제목, 본문, 포커스는 "취소"
  await regenerateButton(page).click();
  const dialog = page.getByRole("alertdialog", { name: "식단을 새로 짤까요?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(
    "지금 초안의 메뉴가 모두 바뀝니다. 외식·스킵으로 표시한 끼니는 그대로 남습니다.",
  );
  await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();

  // Esc로 닫으면 아무것도 바뀌지 않는다
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(mealNames(page)).toHaveText(
    DRAFT_1130.days.fri.map((meal) => (meal === "eat_out" ? "외식" : meal)),
  );

  // 브라우저 뒤로 가기로도 닫힌다
  await regenerateButton(page).click();
  await expect(dialog).toBeVisible();
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();

  // 키보드로 "새로 짜기"를 눌러 진행
  await regenerateButton(page).click();
  await expect(dialog.getByRole("button", { name: "취소" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: "새로 짜기" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(regenerateButton(page)).toHaveText("새로 짜기");

  // 고른 요일(금)은 그대로이고, 외식 칸과 스킵 칸은 남는다 (Q8)
  await expect(
    dayCell(page, /^\S+ \d+(?: \S+)?, 12월 4일 금요일, .*선택됨/),
  ).toBeVisible();
  await expect(mealNames(page).nth(2)).toHaveText("외식");
  await dayCell(page, /^\S+ \d+(?: \S+)?, 12월 5일 토요일/).click();
  await expect(mealNames(page).nth(2)).toHaveText("스킵");
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();
});

test("F-03 3번, 4번: 확정하면 확정 상태가 보이고, 새로 짜기는 없고 교체·외식·스킵은 누를 수 있다", async ({
  page,
}) => {
  await insertE2eWeekPlan(DRAFT_1130);
  await page.goto("/");

  await main(page).getByRole("button", { name: "확정" }).click();
  await expect(page.getByText("이번 주 · 확정됨")).toBeVisible();
  await expect(page.getByText("새로 짜기는 할 수 없습니다")).toBeVisible();
  await expect(
    page.getByRole("status").filter({ hasText: "식단을 확정했습니다" }),
  ).toHaveText("식단을 확정했습니다. 장보기 목록이 만들어졌습니다");

  await expect(regenerateButton(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "점심 교체" })).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "점심 외식으로 표시" }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "점심 스킵으로 표시" }),
  ).toBeEnabled();

  await page.reload();
  await expect(page.getByText("이번 주 · 확정됨")).toBeVisible();
  await expect(
    main(page).getByRole("link", { name: "장보기 보기" }),
  ).toBeVisible();
});

test("F-03 3번: 확정한 뒤 장보기로 가면 방금 확정한 주의 목록이 보인다", async ({
  page,
}) => {
  // 다음 주(2026-12-07) 초안을 확정한다. 주를 싣지 않은 장보기는 이번 주라서, 다음 주 목록이 보이면 확정한 주를 따라간 것이다 (N4)
  await insertE2eWeekPlan({ ...DRAFT_1130, weekStart: "2026-12-07" });
  await page.goto("/");
  await page.getByRole("button", { name: "다음 주" }).click();
  await expect(page.getByText("다음 주 · 초안")).toBeVisible();

  await main(page).getByRole("button", { name: "확정" }).click();
  await expect(page.getByText("다음 주 · 확정됨")).toBeVisible();
  await main(page).getByRole("link", { name: "장보기 보기" }).click();

  await expect(page).toHaveURL(/\/shopping\?week=2026-12-07&on=2026-12-02$/);
  await expect(
    main(page).getByText("다음 주 · 12.7(월) ~ 12.13(일) · 확정됨"),
  ).toBeVisible();
  // DRAFT_1130의 목살: 월 저녁 200 + 화 점심 제육 180 + 수 점심 두부 김치찌개 130 + 토 점심 200
  await expect(
    main(page)
      .getByRole("listitem")
      .filter({ has: page.getByRole("checkbox", { name: "목살 집에 있음" }) }),
  ).toContainText("710 g");
});

test("F-03 5번: 짜는 동안 로딩 표시가 보이고 두 번 누를 수 없다. 실패하면 화면은 그대로이고 저장 실패 문구가 보인다", async ({
  page,
}) => {
  await page.goto("/");

  // 서버 액션(POST)을 잠깐 붙잡아 짜는 중 상태를 본다
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/*", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await held;
    return route.fallback();
  });

  await regenerateButton(page).click();
  await expect(regenerateButton(page)).toHaveText("짜는 중…");
  await expect(regenerateButton(page)).toBeDisabled();
  release();
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();
  await page.unroute("**/*");

  // 서버에 닿지 못하는 실패: 화면은 초안 그대로, 알림 줄에 저장 실패 문구
  await page.route("**/*", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
  const namesBefore = await mealNames(page).allTextContents();
  await regenerateButton(page).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "새로 짜기" })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "저장하지 못했습니다" }),
  ).toHaveText("저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();
  await expect(mealNames(page)).toHaveText(namesBefore);
  await expect(regenerateButton(page)).toBeEnabled();
});

test("F-03 6번: 기준을 못 맞춘 날이 요일 줄에서 기준 벗어남으로 보이고 사유가 글자로 보인다", async ({
  page,
}) => {
  // 기준 단백질 200 g(하한 180 g)은 시드 풀로 맞출 수 없다. 치팅이 있는 일요일을 뺀 6일이 단백질 부족이다 (B-13 13번)
  await updateE2eSettings({ dailyProteinG: 200 });
  await page.goto("/");
  await regenerateButton(page).click();

  await expect(
    page.getByRole("status").filter({ hasText: "기준을 맞추지 못한 날" }),
  ).toHaveText(
    "기준을 맞추지 못한 날이 6일 있습니다. 가장 가까운 메뉴로 채웠습니다. 요일 줄에 표시된 날을 확인해 주세요.",
  );
  for (const name of DAY_NAMES.slice(0, 6)) {
    await expect(
      dayCell(
        page,
        new RegExp(`^\\S+ \\d+ (?:단|칼단), ${name}, .*단백질 부족`),
      ),
    ).toBeVisible();
  }
  await expect(
    dayCell(page, /^일 6 제외, 12월 6일 일요일, 판정 제외/),
  ).toBeVisible();

  await dayCell(page, /^\S+ \d+ \S+, 12월 1일 화요일/).click();
  await expect(main(page).getByText(/^!\s*단백질 부족$/)).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fe 공통: 확인 창 접근성 자동 검사 (${colorScheme === "dark" ? "어두운" : "밝은"} 화면)`, () => {
    test.use({ colorScheme });

    test("새로 짜기 확인 창에서 axe 위반이 없다", async ({ page }) => {
      await insertE2eWeekPlan(DRAFT_1130);
      await page.goto("/");
      await regenerateButton(page).click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  });
}

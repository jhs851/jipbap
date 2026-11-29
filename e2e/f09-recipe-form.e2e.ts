import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { insertE2eWeekPlan, resetE2eDatabase } from "../db/e2e/prepare.ts";

/**
 * F-09 레시피 풀: 추가와 수정.
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다.
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 이번 주(2026-11-30) 확정 식단. 월 저녁만 바꿔 쓴다 */
function confirmedWeek(mondayDinner: string): WeekSpec {
  return {
    weekStart: "2026-11-30",
    status: "confirmed",
    days: {
      mon: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", mondayDinner],
      tue: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
      wed: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "대구 구이 + 밥"],
      thu: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "eat_out"],
      fri: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 사과", "skip"],
      sat: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
      sun: ["cheat", "셰이크 1스쿱 + 바나나", "eat_out"],
    },
  };
}

function main(page: Page) {
  return page.getByRole("main");
}

function group(page: Page, title: string) {
  return main(page)
    .locator("section")
    .filter({
      has: page.getByRole("heading", { level: 2, name: title, exact: true }),
    });
}

/** 목록에서 레시피 카드를 눌러 수정 폼을 연다 */
async function openEdit(page: Page, slotTitle: string, name: string) {
  await page.goto("/recipes");
  await group(page, slotTitle)
    .getByRole("link", { name: `${name} 수정`, exact: true })
    .click();
  await expect(field(page, "이름")).toHaveValue(name);
}

function field(page: Page, label: string) {
  return main(page).getByLabel(label, { exact: true });
}

/** 재료 카드들 (재료 묶음 안의 목록 줄) */
function lineCards(page: Page) {
  return main(page).getByRole("region", { name: "재료" }).getByRole("listitem");
}

function lineSelect(line: Locator) {
  return line.getByRole("combobox", { name: "재료 선택" });
}

function saveButton(page: Page) {
  return main(page).getByRole("button", { name: /^(저장|저장 중…)$/ });
}

/** 서버 액션(POST)을 끊는다. 돌려준 함수를 부르면 다시 통과시킨다 */
async function failSaves(page: Page) {
  const handler = (route: Parameters<Parameters<Page["route"]>[1]>[0]) =>
    route.request().method() === "POST" ? route.abort() : route.fallback();
  await page.route("**/*", handler);
  return () => page.unroute("**/*", handler);
}

/** 장보기에서 그 품목의 쿠팡 링크가 여는 검색어 */
async function coupangQueryOf(page: Page, itemName: string) {
  const link = main(page).getByRole("link", {
    name: `${itemName} 쿠팡에서 찾기, 새 탭`,
  });
  const href = await link.getAttribute("href");
  return new URL(href ?? "").searchParams.get("q");
}

test.beforeEach(async ({ page }) => {
  await resetE2eDatabase();
  await page.clock.setFixedTime(new Date("2026-12-02T12:00:00+09:00"));
});

test("F-09 1번, 4번, 8번(추가): 추가 폼에서 B-18 1번의 값을 넣고 저장하면 저녁 묶음 맨 뒤에 테스트 닭다리가 나온다", async ({
  page,
}) => {
  await page.goto("/recipes");
  await main(page).getByRole("link", { name: "레시피 추가" }).click();
  await expect(
    main(page).getByRole("heading", { level: 1, name: "레시피 추가" }),
  ).toBeVisible();

  // 4번: 입력 항목은 슬롯, 이름, 주 단백질, 재료와 분량, 칼로리, 단백질. 탄수화물·지방은 없다
  const slots = main(page).getByRole("group", { name: "슬롯" });
  await expect(slots.getByRole("radio")).toHaveCount(3);
  await expect(field(page, "이름")).toBeVisible();
  await expect(field(page, "주 단백질")).toBeVisible();
  await expect(field(page, "칼로리")).toBeVisible();
  await expect(field(page, "단백질")).toBeVisible();
  await expect(lineCards(page)).toHaveCount(1);
  await expect(main(page).getByText(/탄수화물|지방/)).toHaveCount(0);

  // 8번(추가): 슬롯은 처음에 아무것도 골라져 있지 않고, 키보드로 고른다
  for (const radio of await slots.getByRole("radio").all()) {
    await expect(radio).not.toBeChecked();
  }
  await slots.getByRole("radio", { name: "점심" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(slots.getByRole("radio", { name: "저녁" })).toBeChecked();

  await field(page, "이름").fill("테스트 닭다리");
  await field(page, "주 단백질").selectOption({ label: "닭" });
  await field(page, "칼로리").fill("700");
  await field(page, "단백질").fill("60");
  await lineSelect(lineCards(page).nth(0)).selectOption({ label: "닭가슴살" });
  await lineCards(page).nth(0).getByLabel("닭가슴살 분량").fill("200");
  await expect(lineCards(page).nth(0)).toContainText("g");
  await main(page).getByRole("button", { name: "+ 재료 추가" }).click();
  await expect(lineCards(page)).toHaveCount(2);
  // 새 카드의 선택 칸으로 포커스가 간다
  await expect(lineSelect(lineCards(page).nth(1))).toBeFocused();
  await lineSelect(lineCards(page).nth(1)).selectOption({ label: "현미밥" });
  await lineCards(page).nth(1).getByLabel("현미밥 분량").fill("1");
  await saveButton(page).click();

  await expect(page).toHaveURL(/\/recipes$/);
  const dinner = group(page, "저녁").getByRole("link");
  await expect(dinner).toHaveCount(8);
  await expect(dinner.last()).toHaveAccessibleName("테스트 닭다리 수정");
  await expect(dinner.last()).toContainText("닭 · 700 kcal · 단백질 60 g");
  await expect(group(page, "저녁")).toContainText("활성 8 / 전체 8");

  // 저장한 재료와 분량이 수정 폼에 그대로 보인다
  await dinner.last().click();
  await expect(lineCards(page)).toHaveCount(2);
  await expect(lineCards(page).nth(0).getByLabel("닭가슴살 분량")).toHaveValue(
    "200",
  );
  await expect(lineCards(page).nth(1).getByLabel("현미밥 분량")).toHaveValue(
    "1",
  );
});

test("F-09 2번: 소고기 안심 + 밥의 칼로리를 680으로 고쳐 저장하면 목록에 680이 보인다", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  await expect(field(page, "칼로리")).toHaveValue("650");
  await field(page, "칼로리").fill("680");
  await saveButton(page).click();

  await expect(page).toHaveURL(/\/recipes$/);
  await expect(
    group(page, "점심").getByRole("link", { name: "소고기 안심 + 밥 수정" }),
  ).toContainText("소 · 680 kcal · 단백질 53 g");
  // 다시 열면 680이다
  await openEdit(page, "점심", "소고기 안심 + 밥");
  await expect(field(page, "칼로리")).toHaveValue("680");
});

test("F-09 3번: 칼로리를 비우고 저장하면 저장되지 않고 칼로리 칸 아래에 문구가 보이며 포커스가 그 칸으로 간다", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  await field(page, "칼로리").fill("");
  await saveButton(page).click();

  await expect(field(page, "칼로리")).toHaveAccessibleDescription(
    "칼로리를 입력해 주세요.",
  );
  await expect(field(page, "칼로리")).toHaveAttribute("aria-invalid", "true");
  await expect(field(page, "칼로리")).toBeFocused();
  await expect(main(page).getByRole("alert")).toHaveText(
    "입력을 확인해 주세요. 고칠 곳이 1곳 있습니다.",
  );
  await expect(page).toHaveURL(/\/recipes\/\d+$/);

  // 저장되지 않았다
  await page.goto("/recipes");
  await expect(
    group(page, "점심").getByRole("link", { name: "소고기 안심 + 밥 수정" }),
  ).toContainText("650 kcal");
});

test("F-09 4.4: 여러 곳이 잘못되면 항목마다 문구가 나오고 포커스는 맨 위 오류로 간다", async ({
  page,
}) => {
  await page.goto("/recipes");
  await main(page).getByRole("link", { name: "레시피 추가" }).click();
  await field(page, "칼로리").fill("0");
  await field(page, "단백질").fill("-1");
  // 분량 소수 셋째 자리
  await lineSelect(lineCards(page).nth(0)).selectOption({ label: "두부" });
  await lineCards(page).nth(0).getByLabel("두부 분량").fill("0.333");
  // 같은 재료 두 줄
  await main(page).getByRole("button", { name: "+ 재료 추가" }).click();
  await lineSelect(lineCards(page).nth(1)).selectOption({ label: "두부" });
  await lineCards(page).nth(1).getByLabel("두부 분량").fill("1");
  // 새 재료끼리 같은 이름, 기존 재료와 같은 이름
  for (const name of ["부채살", "부채살", "등심"]) {
    await main(page).getByRole("button", { name: "+ 재료 추가" }).click();
    const line = lineCards(page).last();
    await lineSelect(line).selectOption({ label: "+ 새 재료 만들기" });
    await line.getByLabel("새 재료 이름").fill(name);
    await line.getByLabel("분량").fill("100");
  }
  // 고르지 않은 줄
  await main(page).getByRole("button", { name: "+ 재료 추가" }).click();
  await saveButton(page).click();

  await expect(main(page).getByRole("alert")).toContainText(
    "입력을 확인해 주세요. 고칠 곳이 ",
  );
  await expect(main(page).getByRole("group", { name: "슬롯" })).toContainText(
    "슬롯을 골라 주세요.",
  );
  await expect(main(page).getByRole("radio", { name: "점심" })).toBeFocused();
  await expect(field(page, "이름")).toHaveAccessibleDescription(
    "이름을 입력해 주세요.",
  );
  await expect(field(page, "칼로리")).toHaveAccessibleDescription(
    "칼로리는 1 이상의 숫자로 입력해 주세요.",
  );
  await expect(field(page, "단백질")).toHaveAccessibleDescription(
    "단백질은 0 이상의 숫자로 입력해 주세요.",
  );
  const lines = lineCards(page);
  await expect(
    lines.nth(0).getByLabel("두부 분량"),
  ).toHaveAccessibleDescription("분량은 소수 둘째 자리까지 입력해 주세요.");
  await expect(lineSelect(lines.nth(1))).toHaveAccessibleDescription(
    "같은 재료가 이미 있습니다. 한 줄로 합쳐 주세요.",
  );
  await expect(lines.nth(2)).not.toContainText("같은 이름");
  await expect(
    lines.nth(3).getByLabel("새 재료 이름"),
  ).toHaveAccessibleDescription(
    "같은 이름의 새 재료가 위 줄에 있습니다. 한 줄로 합쳐 주세요.",
  );
  await expect(
    lines.nth(4).getByLabel("새 재료 이름"),
  ).toHaveAccessibleDescription(
    "같은 이름의 재료가 이미 있습니다. 목록에서 골라 주세요.",
  );
  await expect(lines.nth(2).getByLabel("카테고리")).toHaveAccessibleDescription(
    "카테고리를 골라 주세요.",
  );
  await expect(lines.nth(2).getByLabel("단위")).toHaveAccessibleDescription(
    "단위를 골라 주세요.",
  );
  await expect(lineSelect(lines.nth(5))).toHaveAccessibleDescription(
    "재료를 골라 주세요.",
  );
  // 입력하던 값은 그대로 남는다
  await expect(field(page, "칼로리")).toHaveValue("0");
  await expect(lines.nth(0).getByLabel("두부 분량")).toHaveValue("0.333");

  // 줄을 지워도 문구는 그 줄을 따라간다 (다음 저장까지 남는다)
  await lines.nth(5).getByRole("button", { name: "재료 삭제" }).click();
  await lines.nth(0).getByRole("button", { name: "재료 삭제" }).click();
  await expect(lineSelect(lines.nth(0))).toHaveAccessibleDescription(
    "같은 재료가 이미 있습니다. 한 줄로 합쳐 주세요.",
  );

  // 재료를 모두 지우고 저장하면 재료 묶음 제목 아래에 문구
  while ((await lines.count()) > 0) {
    await lines.first().getByRole("button", { name: "재료 삭제" }).click();
  }
  await saveButton(page).click();
  await expect(
    main(page).getByRole("button", { name: "+ 재료 추가" }),
  ).toHaveAccessibleDescription("재료를 1개 이상 넣어 주세요.");
});

test("F-09 5번: 목록에 없는 새 재료를 이름·카테고리·단위·쿠팡 검색어와 함께 넣고 저장하면 장보기 링크가 그 검색어로 만들어진다", async ({
  page,
}) => {
  await page.goto("/recipes");
  await main(page).getByRole("link", { name: "레시피 추가" }).click();
  await main(page).getByRole("radio", { name: "저녁" }).check({ force: true });
  await field(page, "이름").fill("부채살 스테이크 + 밥");
  await field(page, "주 단백질").selectOption({ label: "소" });
  await field(page, "칼로리").fill("720");
  await field(page, "단백질").fill("55");
  const line = lineCards(page).nth(0);
  await lineSelect(line).selectOption({ label: "+ 새 재료 만들기" });
  await line.getByLabel("새 재료 이름").fill("부채살");
  await line.getByLabel("카테고리").selectOption({ label: "단백질" });
  await line.getByLabel("단위").selectOption({ label: "g" });
  await expect(line.getByLabel("쿠팡 검색어")).toHaveAttribute(
    "placeholder",
    "비우면 재료 이름으로 검색",
  );
  await line.getByLabel("쿠팡 검색어").fill("소고기 부채살 구이용");
  await line.getByLabel("분량").fill("200");
  await saveButton(page).click();
  await expect(page).toHaveURL(/\/recipes$/);
  await expect(group(page, "저녁")).toContainText("부채살 스테이크 + 밥");

  await insertE2eWeekPlan(confirmedWeek("부채살 스테이크 + 밥"));
  await page.goto("/shopping");
  expect(await coupangQueryOf(page, "부채살")).toBe("소고기 부채살 구이용");
});

test("F-09 6번: 기존 재료 등심의 쿠팡 검색어를 고쳐 저장하면 장보기의 등심 링크가 그 검색어로 열린다", async ({
  page,
}) => {
  await openEdit(page, "저녁", "소고기 등심 + 밥");
  const line = lineCards(page).filter({
    has: page.getByLabel("등심 분량"),
  });
  await expect(line).toContainText("쿠팡 검색어: 등심");
  await line.getByRole("button", { name: "고치기" }).click();
  await expect(line.getByLabel("쿠팡 검색어")).toHaveValue("등심");
  await expect(line).toContainText(
    "이 재료를 쓰는 모든 레시피의 장보기 링크에 적용됩니다. 비우면 재료 이름으로 검색합니다.",
  );
  await line.getByLabel("쿠팡 검색어").fill("소고기 등심 구이용");
  await saveButton(page).click();
  await expect(page).toHaveURL(/\/recipes$/);

  await insertE2eWeekPlan(confirmedWeek("소고기 등심 + 밥"));
  await page.goto("/shopping");
  expect(await coupangQueryOf(page, "등심")).toBe("소고기 등심 구이용");
});

test("F-09 7번: 싫어하는 재료 안내 문구가 보이고, 싫어하는 재료를 넣어도 저장된다", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  await expect(main(page).getByRole("region", { name: "재료" })).toContainText(
    "김치·양파·마늘·김·숙주를 뺀 채소는 싫어하는 재료입니다. 넣어도 저장은 됩니다.",
  );
  await main(page).getByRole("button", { name: "+ 재료 추가" }).click();
  const line = lineCards(page).last();
  await lineSelect(line).selectOption({ label: "+ 새 재료 만들기" });
  await line.getByLabel("새 재료 이름").fill("브로콜리");
  await line.getByLabel("카테고리").selectOption({ label: "채소·양념" });
  await line.getByLabel("단위").selectOption({ label: "g" });
  await line.getByLabel("분량").fill("50");
  await saveButton(page).click();
  await expect(page).toHaveURL(/\/recipes$/);

  await openEdit(page, "점심", "소고기 안심 + 밥");
  await expect(lineCards(page).last().getByLabel("브로콜리 분량")).toHaveValue(
    "50",
  );
});

test("F-09 8번(수정): 소고기 안심 + 밥의 수정 폼에서 슬롯은 점심이 글자로만 보이고 바꿀 수 없다", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  await expect(
    main(page).getByRole("heading", { level: 1, name: "레시피 수정" }),
  ).toBeVisible();
  await expect(main(page).getByRole("radio")).toHaveCount(0);
  await expect(main(page)).toContainText(
    "슬롯점심슬롯은 바꿀 수 없습니다. 다른 끼니에 쓰려면 새 레시피로 추가해 주세요.",
  );

  // 접근성 검사 (WCAG 2.2 AA 규칙)
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});

test("F-09 9번: 숫자인데 없는 레시피의 수정 주소로 들어오면 레시피를 찾을 수 없습니다가 보인다", async ({
  page,
}) => {
  await page.goto("/recipes/9999");
  await expect(
    main(page).getByRole("heading", { name: "레시피를 찾을 수 없습니다" }),
  ).toBeVisible();
  // 하단 탭에서 레시피가 지금 화면이다
  await expect(
    page
      .getByRole("navigation", { name: "주요 화면" })
      .getByRole("link", { name: "레시피" }),
  ).toHaveAttribute("aria-current", "page");
  await main(page).getByRole("link", { name: "레시피 목록으로" }).click();
  await expect(page).toHaveURL(/\/recipes$/);
});

test("F-09 9번: 레시피 수정 주소의 id가 숫자가 아니면 HTTP 404로 일반 404 화면이 보인다 (2026-11-29 심바 결정)", async ({
  page,
}) => {
  for (const url of ["/recipes/edit", "/recipes/abc", "/recipes/1.5"]) {
    const response = await page.goto(url);
    expect(response?.status()).toBe(404);
    // 기존 응답 헤더(검색 엔진 제외)는 그대로다
    expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "페이지를 찾을 수 없습니다",
      }),
    ).toBeVisible();
    await expect(
      main(page).getByRole("heading", { name: "레시피를 찾을 수 없습니다" }),
    ).toHaveCount(0);
    // 주소창은 들어온 주소 그대로다
    await expect(page).toHaveURL(new RegExp(`${url.replace(".", "\\.")}$`));
    // 하단 탭은 그대로 보이고, 레시피 아래 주소라 "레시피" 탭이 지금 화면이다 (2026-11-29 심바 결정)
    const tabs = page.getByRole("navigation", { name: "주요 화면" });
    await expect(tabs.getByRole("link")).toHaveCount(4);
    await expect(tabs.getByRole("link", { name: "레시피" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
});

test("fe 공통 (4.3, 1.6): 레시피 폼의 입력·선택 칸은 안쪽 왼쪽 12, 오른쪽 48이고 화살표는 20px로 오른쪽 끝에서 12다", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  const controls = main(page).locator("input[type=text], select");
  const count = await controls.count();
  expect(count).toBeGreaterThan(3);
  for (let index = 0; index < count; index += 1) {
    const control = controls.nth(index);
    await expect(control).toHaveCSS("padding-left", "12px");
    await expect(control).toHaveCSS("padding-right", "48px");
  }

  const select = main(page).locator("select").first();
  const arrow = select.locator("xpath=following-sibling::*[1]");
  const selectBox = await select.boundingBox();
  const arrowBox = await arrow.boundingBox();
  expect(arrowBox?.width).toBe(20);
  expect(
    (selectBox?.x ?? 0) +
      (selectBox?.width ?? 0) -
      ((arrowBox?.x ?? 0) + (arrowBox?.width ?? 0)),
  ).toBe(12);
});

test("fe 공통: 수정 주소에서도 하단 탭은 높이 56이고 레시피가 지금 화면이며, 다른 탭으로 갈 수 있다", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  const tabs = page.getByRole("navigation", { name: "주요 화면" });
  expect((await tabs.boundingBox())?.height).toBe(56);
  await expect(tabs.getByRole("link", { name: "레시피" })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // 처음 들어와도(새로고침) 같다
  await page.reload();
  await expect(tabs.getByRole("link", { name: "레시피" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect((await tabs.boundingBox())?.height).toBe(56);

  await tabs.getByRole("link", { name: "설정" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(tabs.getByRole("link", { name: "설정" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("F-09 공통: 분량 없는 재료는 분량 칸 대신 글자가 보이고, 고르기 전에 적던 분량이 있어도 저장된다", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  await main(page).getByRole("button", { name: "+ 재료 추가" }).click();
  const line = lineCards(page).last();
  // 분량을 적어 둔 뒤 분량 없는 재료(고추장)로 바꾼다
  await lineSelect(line).selectOption({ label: "양파" });
  await line.getByLabel("양파 분량").fill("2");
  await lineSelect(line).selectOption({ label: "고추장" });
  await expect(line).toContainText("분량 없음 · 상시 재고");
  await expect(line.getByRole("textbox")).toHaveCount(0);
  await saveButton(page).click();
  await expect(page).toHaveURL(/\/recipes$/);

  await openEdit(page, "점심", "소고기 안심 + 밥");
  await expect(
    lineCards(page).filter({ hasText: "쿠팡 검색어: 고추장" }),
  ).toContainText("분량 없음 · 상시 재고");
});

test("F-09 공통: 저장이 예상 못 한 오류로 실패하면 화면과 입력하던 값(재료 줄 포함)이 그대로 남고 저장 버튼 위에 문구가 나온다 (V5)", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  await field(page, "칼로리").fill("680");
  await main(page).getByRole("button", { name: "+ 재료 추가" }).click();
  await lineSelect(lineCards(page).last()).selectOption({ label: "양파" });
  await lineCards(page).last().getByLabel("양파 분량").fill("1");

  const restore = await failSaves(page);
  await saveButton(page).click();
  await expect(main(page).getByRole("alert")).toHaveText(SAVE_FAILED);
  await expect(page).toHaveURL(/\/recipes\/\d+$/);
  await expect(field(page, "칼로리")).toHaveValue("680");
  await expect(lineCards(page).last().getByLabel("양파 분량")).toHaveValue("1");
  await expect(saveButton(page)).toBeEnabled();

  // 다시 저장하면 저장된다
  await restore();
  await saveButton(page).click();
  await expect(page).toHaveURL(/\/recipes$/);
  await expect(
    group(page, "점심").getByRole("link", { name: "소고기 안심 + 밥 수정" }),
  ).toContainText("680 kcal");
});

test("F-09 공통: 고친 것이 있을 때 취소하면 확인 창이 뜨고, 계속 입력·뒤로 가기·버리기가 명세대로 동작한다", async ({
  page,
}) => {
  await openEdit(page, "점심", "소고기 안심 + 밥");
  // 고친 것이 없으면 바로 목록으로
  await main(page).getByRole("button", { name: "레시피", exact: true }).click();
  await expect(page).toHaveURL(/\/recipes$/);

  await openEdit(page, "점심", "소고기 안심 + 밥");
  await field(page, "칼로리").fill("999");
  await main(page).getByRole("button", { name: "취소" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: "입력한 내용을 버릴까요?",
  });
  await expect(dialog).toContainText("저장하지 않은 내용이 사라집니다.");
  await expect(dialog.getByRole("button", { name: "계속 입력" })).toBeFocused();
  await dialog.getByRole("button", { name: "계속 입력" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(field(page, "칼로리")).toHaveValue("999");

  // 브라우저 뒤로 가기로 닫힌다 (화면은 폼 그대로)
  await main(page).getByRole("button", { name: "레시피", exact: true }).click();
  await expect(dialog).toBeVisible();
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/recipes\/\d+$/);
  await expect(field(page, "칼로리")).toHaveValue("999");

  // 버리기: 목록으로 돌아가고 저장되지 않았다. 다시 열면 저장된 값이다
  await main(page).getByRole("button", { name: "취소" }).click();
  await dialog.getByRole("button", { name: "버리기" }).click();
  await expect(page).toHaveURL(/\/recipes$/);
  const card = group(page, "점심").getByRole("link", {
    name: "소고기 안심 + 밥 수정",
  });
  await expect(card).toContainText("650 kcal");
  await card.click();
  await expect(field(page, "칼로리")).toHaveValue("650");
});

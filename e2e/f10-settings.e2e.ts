import AxeBuilder from "@axe-core/playwright";
import {
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { FIXED_TODAY_COOKIE } from "../data/fixed-today.ts";
import { insertE2eWeekPlan, resetE2eDatabase } from "../db/e2e/prepare.ts";

/**
 * F-10 설정: 영양 기준, 치팅밀, 상시 재고 품목.
 * 서버의 오늘은 playwright.config.ts의 E2E_TODAY(2026-12-02, 수)다. 설정 저장과 상시 재고는 화면에서 직접 누른다
 * (docs/api.md 15장: 설정 화면 자체를 확인하는 테스트는 화면 조작으로 한다).
 */

type WeekSpec = Parameters<typeof insertE2eWeekPlan>[0];

// 양파는 월 점심 제육볶음, 수 점심 두부 김치찌개, 목 저녁 차돌박이 숙주볶음 3끼 → 3개 (F-06 5번과 같은 주)
const WEEK_ONION: WeekSpec = {
  weekStart: "2026-11-30",
  status: "confirmed",
  days: {
    mon: ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
    tue: ["돼지 목살 구이 + 밥", "셰이크 2스쿱 + 바나나", "대구 구이 + 밥"],
    wed: [
      "두부 김치찌개 + 밥",
      "셰이크 2스쿱 + 사과",
      "닭가슴살 스테이크 + 밥",
    ],
    thu: [
      "소고기 안심 + 밥",
      "셰이크 2스쿱 + 바나나",
      "차돌박이 숙주볶음 + 밥",
    ],
    fri: ["새우 볶음 + 밥", "셰이크 2스쿱 + 사과", "돼지 목살 구이 + 밥"],
    sat: ["소고기 안심 + 밥", "셰이크 2스쿱 + 바나나", "새우 + 두부 + 밥"],
    sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
  },
};

// 이미 저장된 다음 주. 기본 설정대로 일요일 점심이 치팅이다
const WEEK_1207: WeekSpec = { ...WEEK_ONION, weekStart: "2026-12-07" };

const NOT_REMOVABLE = ["김치", "다진마늘", "고추장", "올리브유", "소금·후추"];
const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
const GUIDE =
  "설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 다음에 새로 짤 때부터 반영됩니다. 하루 합계의 상태 표시는 바뀐 기준으로 바로 다시 판정됩니다.";

async function setToday(context: BrowserContext, page: Page, date: string) {
  await context.addCookies([
    { name: FIXED_TODAY_COOKIE, value: date, url: "http://localhost:3100" },
  ]);
  await page.clock.setFixedTime(new Date(`${date}T12:00:00+09:00`));
}

function main(page: Page) {
  return page.getByRole("main");
}

function kcalInput(page: Page) {
  return main(page).getByRole("textbox", { name: "칼로리", exact: true });
}

function proteinInput(page: Page) {
  return main(page).getByRole("textbox", { name: "단백질", exact: true });
}

function saveButton(page: Page) {
  return main(page).getByRole("button", { name: /^저장( 중…)?$/ });
}

/** 치팅 끼니의 칸 하나. 라디오는 숨기고 칸 전체를 라벨로 그렸으므로 라벨을 누른다 */
function slotChoice(page: Page, name: "점심" | "저녁") {
  return main(page)
    .getByRole("group", { name: "끼니" })
    .getByRole("radio", { name });
}

function tapLabel(radio: Locator) {
  return radio.locator("xpath=..").click();
}

function addSelect(page: Page) {
  return main(page).getByRole("combobox", { name: "상시 재고에 추가할 품목" });
}

function addButton(page: Page) {
  return main(page).getByRole("button", { name: /^추가( 중…)?$/ });
}

function releaseButton(page: Page, name: string) {
  return main(page).getByRole("button", {
    name: `${name} 상시 재고 해제`,
    exact: true,
  });
}

/** 상시 재고 카드의 품목 줄 하나 */
function stapleRow(page: Page, name: string) {
  return main(page)
    .getByRole("region", { name: "상시 재고 품목" })
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
}

/** 장보기의 품목 카드 첫 줄 (이름, 살 양 또는 재고 확인). F-06 테스트와 같은 방법으로 찾는다 */
function shoppingFirstLine(page: Page, name: string) {
  return main(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("checkbox", {
        name: `${name} 집에 있음`,
        exact: true,
      }),
    })
    .locator(".min-h-8");
}

/**
 * 요일 줄의 칸 하나 (읽기용 날짜, 예: "12월 5일 토요일"). 칸 이름은 "{요일} {날짜 숫자}[ 상태 글자], {읽기용 날짜}, ..."이다
 * (design.md 1.8). 같은 날짜를 이름에 가진 날 이동 버튼("토 12.5, 이전 날, …")과 구분하려고 형식을 맞춰 찾는다.
 */
function dayCell(page: Page, date: string) {
  return main(page).getByRole("button", {
    name: new RegExp(`^\\S+ \\d+(?: \\S+)?, ${date}`),
  });
}

function mealNames(page: Page) {
  return main(page).locator("li.rounded-card p.text-title");
}

/** 서버 액션(POST)을 끊는다. 돌려준 함수를 부르면 다시 통과시킨다 */
async function failSaves(page: Page) {
  const handler = (route: Parameters<Parameters<Page["route"]>[1]>[0]) =>
    route.request().method() === "POST" ? route.abort() : route.fallback();
  await page.route("**/*", handler);
  return () => page.unroute("**/*", handler);
}

async function saveNutrition(page: Page, kcal: string, protein: string) {
  await kcalInput(page).fill(kcal);
  await proteinInput(page).fill(protein);
  await saveButton(page).click();
  await expect(saveButton(page)).toHaveText("저장");
}

test.beforeEach(async ({ context, page }) => {
  await resetE2eDatabase();
  await setToday(context, page, "2026-12-02");
});

test("F-10 1번: 칼로리 1,800과 단백질 165가 보이고, 2,000으로 저장하면 새로고침 뒤에도 2,000이다", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(kcalInput(page)).toHaveValue("1800");
  await expect(proteinInput(page)).toHaveValue("165");
  // 탄수화물·지방 입력 항목은 없다 (5.1)
  await expect(main(page).getByRole("textbox")).toHaveCount(2);

  await kcalInput(page).fill("2000");
  await saveButton(page).click();
  await expect(main(page).getByRole("status")).toHaveText("저장했습니다.");

  // 값을 다시 고치기 시작하면 완료 알림이 사라진다 (5.3)
  await kcalInput(page).fill("20001");
  await expect(main(page).getByText("저장했습니다.")).toHaveCount(0);

  await page.reload();
  await expect(kcalInput(page)).toHaveValue("2000");
  await expect(proteinInput(page)).toHaveValue("165");
});

test("F-10 2번: 범위 밖·정수가 아닌 값은 저장되지 않고 항목 아래에 5.3의 문구가 보이며, 경계값은 저장된다", async ({
  page,
}) => {
  await page.goto("/settings");

  const KCAL_RANGE = "칼로리는 1,000~5,000 kcal 사이로 입력해 주세요.";
  const PROTEIN_RANGE = "단백질은 30~400 g 사이로 입력해 주세요.";
  // [칼로리, 단백질, 잘못된 항목, 그 항목 아래 문구]
  const rejected: [string, string, "kcal" | "protein", string][] = [
    ["0", "165", "kcal", KCAL_RANGE],
    ["999", "165", "kcal", KCAL_RANGE],
    ["5001", "165", "kcal", KCAL_RANGE],
    ["1800.5", "165", "kcal", "칼로리는 숫자만 입력해 주세요."],
    ["", "165", "kcal", "칼로리를 입력해 주세요."],
    ["1800", "29", "protein", PROTEIN_RANGE],
    ["1800", "401", "protein", PROTEIN_RANGE],
  ];
  for (const [kcal, protein, field, text] of rejected) {
    await saveNutrition(page, kcal, protein);
    const input = field === "kcal" ? kcalInput(page) : proteinInput(page);
    // 항목 바로 아래 문구 (입력 칸이 aria-describedby로 가리킨다), 버튼 아래에 "입력을 확인해 주세요."
    await expect(input).toHaveAccessibleDescription(text);
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(main(page).getByRole("alert")).toHaveText(
      "입력을 확인해 주세요.",
    );
    // 포커스는 오류 항목으로 가고, 입력하던 값은 그대로다
    await expect(input).toBeFocused();
    await expect(kcalInput(page)).toHaveValue(kcal);
    await expect(proteinInput(page)).toHaveValue(protein);
  }

  // 저장되지 않았다
  await page.reload();
  await expect(kcalInput(page)).toHaveValue("1800");
  await expect(proteinInput(page)).toHaveValue("165");

  // 경계값은 저장된다 (L3)
  for (const [kcal, protein] of [
    ["1000", "30"],
    ["5000", "400"],
  ]) {
    await saveNutrition(page, kcal, protein);
    await expect(main(page).getByRole("status")).toHaveText("저장했습니다.");
    await expect(main(page).getByRole("alert")).toHaveCount(0);
    await page.reload();
    await expect(kcalInput(page)).toHaveValue(kcal);
    await expect(proteinInput(page)).toHaveValue(protein);
  }
});

test("F-10 3번: 치팅 끼니는 점심·저녁뿐이고, 토요일 저녁으로 저장하면 식단 없는 주를 새로 짤 때 토요일 저녁이 치팅이며 저장된 주는 그대로다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_1207);
  await page.goto("/settings");

  const radios = main(page)
    .getByRole("group", { name: "끼니" })
    .getByRole("radio");
  await expect(radios).toHaveCount(2);
  await expect(slotChoice(page, "점심")).toBeChecked();
  await expect(main(page).getByRole("radio", { name: "간식" })).toHaveCount(0);

  await main(page)
    .getByRole("combobox", { name: "요일" })
    .selectOption({ label: "토요일" });
  await tapLabel(slotChoice(page, "저녁"));
  await expect(slotChoice(page, "저녁")).toBeChecked();
  await saveButton(page).click();
  await expect(main(page).getByRole("status")).toHaveText("저장했습니다.");

  // 식단이 없는 이번 주(11.30)를 새로 짠다
  await page
    .getByRole("navigation", { name: "주요 화면" })
    .getByRole("link", { name: "식단" })
    .click();
  await expect(page.getByText("이번 주 · 식단 없음")).toBeVisible();
  await main(page)
    .getByRole("button", { name: /새로 짜기|짜는 중/ })
    .click();
  await expect(page.getByText("이번 주 · 초안")).toBeVisible();

  await dayCell(page, "12월 5일 토요일").click();
  await expect(mealNames(page)).toHaveCount(3);
  await expect(mealNames(page).nth(2)).toHaveText("치팅밀");
  await expect(mealNames(page).nth(0)).not.toHaveText("치팅밀");
  await dayCell(page, "12월 6일 일요일").click();
  await expect(mealNames(page)).toHaveCount(3);
  await expect(mealNames(page).nth(0)).not.toHaveText("치팅밀");

  // 이미 저장된 12.7 주의 치팅 칸(일요일 점심)은 바뀌지 않았다
  await page.goto("/?week=2026-12-07&day=2026-12-13&on=2026-12-02");
  await expect(mealNames(page)).toHaveCount(3);
  await expect(mealNames(page).nth(0)).toHaveText("치팅밀");
  await dayCell(page, "12월 12일 토요일").click();
  await expect(mealNames(page).nth(2)).not.toHaveText("치팅밀");
});

test("F-10 4번: 양파를 상시 재고에 추가하면 장보기에서 재고 확인으로, 해제하면 3개로 돌아온다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_ONION);
  await page.goto("/shopping");
  await expect(shoppingFirstLine(page, "양파")).toHaveText("양파3개");

  await page.goto("/settings");
  await expect(addButton(page)).toBeDisabled();
  await addSelect(page).selectOption({ label: "양파" });
  await addButton(page).click();
  // 바로 저장되고 품목 줄에 나타나며, 선택 칸은 "품목 고르기"로 돌아간다 (5.5)
  await expect(releaseButton(page, "양파")).toBeVisible();
  await expect(addSelect(page)).toHaveValue("");
  await expect(
    addSelect(page).getByRole("option", { name: "양파" }),
  ).toHaveCount(0);

  await page.goto("/shopping");
  await expect(shoppingFirstLine(page, "양파")).toHaveText("양파재고 확인");

  await page.goto("/settings");
  await releaseButton(page, "양파").click();
  await expect(stapleRow(page, "양파")).toHaveCount(0);
  await expect(
    addSelect(page).getByRole("option", { name: "양파" }),
  ).toHaveCount(1);

  await page.goto("/shopping");
  await expect(shoppingFirstLine(page, "양파")).toHaveText("양파3개");
});

test("F-10 5번: 다음 생성부터 반영된다는 안내 문구가 보인다", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(main(page).getByText(GUIDE)).toBeVisible();
});

test("F-10 6번: 분량이 없는 5개는 해제할 수 없고, 단백질 파우더는 해제하면 장보기에서 스쿱 수 합계로 보인다", async ({
  page,
}) => {
  await insertE2eWeekPlan(WEEK_ONION);
  await page.goto("/settings");

  for (const name of NOT_REMOVABLE) {
    await expect(stapleRow(page, name)).toContainText("해제 불가");
    await expect(stapleRow(page, name).getByRole("button")).toHaveCount(0);
  }
  await expect(
    main(page).getByText("분량을 정하지 않는 품목은 해제할 수 없습니다."),
  ).toBeVisible();

  await page.goto("/shopping");
  await expect(shoppingFirstLine(page, "단백질 파우더")).toHaveText(
    "단백질 파우더재고 확인",
  );

  await page.goto("/settings");
  await releaseButton(page, "단백질 파우더").click();
  await expect(stapleRow(page, "단백질 파우더")).toHaveCount(0);

  await page.goto("/shopping");
  await expect(shoppingFirstLine(page, "단백질 파우더")).toHaveText(
    /^단백질 파우더\d+스쿱$/,
  );
});

test("fe 공통: 설정 저장이 실패하면 버튼 아래에 저장 실패 문구가 보이고 입력하던 값이 남으며 저장되지 않는다", async ({
  page,
}) => {
  await page.goto("/settings");
  const restore = await failSaves(page);

  await kcalInput(page).fill("2000");
  await saveButton(page).click();
  await expect(main(page).getByRole("alert")).toHaveText(SAVE_FAILED);
  await expect(kcalInput(page)).toHaveValue("2000");
  // 항목 아래에는 아무 문구도 붙지 않는다 (5.3)
  await expect(kcalInput(page)).not.toHaveAttribute("aria-invalid", "true");
  await expect(saveButton(page)).toBeEnabled();

  await restore();
  await page.reload();
  await expect(kcalInput(page)).toHaveValue("1800");
});

test("fe 공통: 상시 재고 추가·해제가 실패하면 그 자리에 저장 실패 문구가 보이고 품목 줄은 그대로다", async ({
  page,
}) => {
  await page.goto("/settings");
  const restore = await failSaves(page);

  await addSelect(page).selectOption({ label: "양파" });
  await addButton(page).click();
  await expect(main(page).getByRole("alert")).toHaveText(SAVE_FAILED);
  await expect(stapleRow(page, "양파")).toHaveCount(0);
  // 골라 둔 값은 그대로 남는다
  await expect(addSelect(page).locator("option:checked")).toHaveText("양파");

  await releaseButton(page, "단백질 파우더").click();
  // 해제 실패 문구는 그 품목 줄 아래에 나오고, 품목은 줄에 남는다
  await expect(stapleRow(page, "단백질 파우더").getByRole("alert")).toHaveText(
    SAVE_FAILED,
  );
  await expect(releaseButton(page, "단백질 파우더")).toBeVisible();

  await restore();
  await page.reload();
  await expect(stapleRow(page, "양파")).toHaveCount(0);
  await expect(releaseButton(page, "단백질 파우더")).toBeVisible();
});

/** 하단 탭으로 장보기에 갔다가 설정으로 돌아온다. 떠난 화면은 숨겨진 채 남아 있다가 다시 보인다 (Activity) */
async function leaveAndReturn(page: Page) {
  const tabs = page.getByRole("navigation", { name: "주요 화면" });
  await tabs.getByRole("link", { name: "장보기" }).click();
  await expect(page).toHaveURL(/\/shopping/);
  await tabs.getByRole("link", { name: "설정" }).click();
  await expect(page).toHaveURL(/\/settings/);
  await expect(kcalInput(page)).toBeVisible();
}

test("fe 공통 (1.9): 하단 탭으로 떠났다 돌아오면 알림 줄, 항목 오류, 저장하지 않은 입력값, 추가 선택 칸이 처음 상태다", async ({
  page,
}) => {
  await page.goto("/settings");

  // 완료 알림은 떠나면 사라진다
  await saveNutrition(page, "2000", "165");
  await expect(main(page).getByRole("status")).toHaveText("저장했습니다.");
  await leaveAndReturn(page);
  await expect(main(page).getByText("저장했습니다.")).toHaveCount(0);
  await expect(kcalInput(page)).toHaveValue("2000");

  // 거절된 입력과 그 오류, 저장하지 않은 치팅밀, 골라 둔 추가 품목은 떠나면 저장된 값과 처음 값으로 돌아간다
  await saveNutrition(page, "0", "401");
  await expect(main(page).getByRole("alert")).toHaveText(
    "입력을 확인해 주세요.",
  );
  await tapLabel(slotChoice(page, "저녁"));
  await addSelect(page).selectOption({ label: "양파" });
  await leaveAndReturn(page);
  await expect(kcalInput(page)).toHaveValue("2000");
  await expect(proteinInput(page)).toHaveValue("165");
  await expect(kcalInput(page)).not.toHaveAttribute("aria-invalid", "true");
  await expect(proteinInput(page)).not.toHaveAttribute("aria-invalid", "true");
  await expect(main(page).getByRole("alert")).toHaveCount(0);
  await expect(slotChoice(page, "점심")).toBeChecked();
  await expect(addSelect(page).locator("option:checked")).toHaveText(
    "품목 고르기",
  );
  await expect(addButton(page)).toBeDisabled();
});

test("fe 공통 (1.9): 상시 재고 저장 실패 문구는 하단 탭으로 떠났다 돌아오면 사라진다", async ({
  page,
}) => {
  await page.goto("/settings");
  const restore = await failSaves(page);
  await releaseButton(page, "단백질 파우더").click();
  await expect(stapleRow(page, "단백질 파우더").getByRole("alert")).toHaveText(
    SAVE_FAILED,
  );
  await restore();

  await leaveAndReturn(page);
  await expect(main(page).getByRole("alert")).toHaveCount(0);
  await expect(releaseButton(page, "단백질 파우더")).toBeVisible();
});

test("fe 공통 (1.3): 추가 줄 선택 칸의 처음 값은 ink-muted이고, 품목을 고르면 ink다", async ({
  page,
}) => {
  await page.goto("/settings");
  const colorOf = (token: string) =>
    page.evaluate((name) => {
      const probe = document.createElement("span");
      probe.style.color = `var(--color-${name})`;
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    }, token);

  await expect(addSelect(page)).toHaveCSS("color", await colorOf("ink-muted"));
  await addSelect(page).selectOption({ label: "양파" });
  await expect(addSelect(page)).toHaveCSS("color", await colorOf("ink"));
});

test("fe 공통: 키보드(Enter, Space, 화살표)로 값을 고치고 저장하며, 끼니를 화살표로 고르고 해제를 누를 수 있다. 포커스 테두리가 보인다", async ({
  page,
}) => {
  await page.goto("/settings");

  await kcalInput(page).focus();
  await expect(kcalInput(page)).toHaveCSS("outline-style", "solid");
  await expect(kcalInput(page)).toHaveCSS("outline-width", "2px");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("2100");
  // 입력 칸에서 Enter로 저장한다
  await page.keyboard.press("Enter");
  await expect(main(page).getByRole("status")).toHaveText("저장했습니다.");

  // 끼니: 고른 칸에 포커스를 두고 화살표로 바꾼다. 포커스 테두리는 칸(라벨)에 그린다
  await slotChoice(page, "점심").focus();
  await expect(slotChoice(page, "점심").locator("xpath=..")).toHaveCSS(
    "outline-style",
    "solid",
  );
  await page.keyboard.press("ArrowRight");
  await expect(slotChoice(page, "저녁")).toBeChecked();

  // 저장 버튼을 Space로 누른다
  await saveButton(page).focus();
  await expect(saveButton(page)).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Space");
  await expect(main(page).getByRole("status")).toHaveText("저장했습니다.");

  // 해제 버튼을 Enter로 누른다. 해제한 뒤 포커스는 추가 선택 칸으로 간다
  await releaseButton(page, "단백질 파우더").focus();
  await page.keyboard.press("Enter");
  await expect(stapleRow(page, "단백질 파우더")).toHaveCount(0);
  await expect(addSelect(page)).toBeFocused();

  await page.reload();
  await expect(kcalInput(page)).toHaveValue("2100");
  await expect(slotChoice(page, "저녁")).toBeChecked();
});

test("fe 공통: 가로 스크롤이 없고, 해제 버튼의 누르는 영역이 44 이상이다", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(kcalInput(page)).toBeVisible();
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

  const box = await releaseButton(page, "단백질 파우더").boundingBox();
  // 보이는 높이 36 (5.5). 누르는 영역은 ::after로 44까지 넓힌다
  expect(box?.height).toBeCloseTo(36, 0);
  const hit = await releaseButton(page, "단백질 파우더").evaluate((element) => {
    const after = getComputedStyle(element, "::after");
    return { width: after.width, height: after.height };
  });
  expect(Number.parseFloat(hit.height)).toBeGreaterThanOrEqual(44);
  expect(Number.parseFloat(hit.width)).toBeGreaterThanOrEqual(44);
});

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fe 공통: 설정 화면 접근성 자동 검사 (${colorScheme === "dark" ? "어두운" : "밝은"} 화면)`, () => {
    test.use({ colorScheme });

    // 추가 줄 선택 칸의 처음 값 "품목 고르기"도 ink-muted라 대비 검사에서 빼지 않는다 (design.md 1.3)
    function axe(page: Page) {
      return new AxeBuilder({ page });
    }

    test("평소 화면과 입력 오류가 난 화면에서 axe 위반이 없다", async ({
      page,
    }) => {
      await page.goto("/settings");
      await expect(kcalInput(page)).toBeVisible();
      expect((await axe(page).analyze()).violations).toEqual([]);

      await saveNutrition(page, "0", "401");
      await expect(main(page).getByRole("alert")).toHaveText(
        "입력을 확인해 주세요.",
      );
      expect((await axe(page).analyze()).violations).toEqual([]);
    });
  });
}
